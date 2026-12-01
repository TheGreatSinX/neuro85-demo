import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import { db } from './db.ts';
import {
  attachOptionalUser,
  createRateLimiter,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  recordAuditLog,
  requireAdmin,
  requireAuth,
  verifyPassword,
  type AuthedRequest,
} from './security.ts';
import type {
  AssessmentQuestion,
  DimensionDefinition,
  DimensionId,
  PoleLetter,
  ScoringConfig,
  TieBreakerMode,
} from '../src/shared/framework.ts';
import {
  computeAssessmentResult,
  validateAssessmentAnswers,
} from '../src/shared/scoringEngine.ts';
import { ALL_CODES_64, type ProfileOverride } from '../src/shared/profiles64.ts';

function loadDimensionsFromDb(): DimensionDefinition[] {
  const rows = db
    .prepare('SELECT * FROM dimensions ORDER BY order_index ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as DimensionId,
    orderIndex: Number(r.order_index),
    name: String(r.name),
    shortName: String(r.short_name),
    summary: String(r.summary),
    poleACode: String(r.pole_a_code) as PoleLetter,
    poleALabel: String(r.pole_a_label),
    poleADescription: String(r.pole_a_description),
    poleBCode: String(r.pole_b_code) as PoleLetter,
    poleBLabel: String(r.pole_b_label),
    poleBDescription: String(r.pole_b_description),
  }));
}

function loadQuestionsFromDb(includeInactive = false): AssessmentQuestion[] {
  const sql = includeInactive
    ? 'SELECT * FROM questions ORDER BY order_index ASC'
    : 'SELECT * FROM questions WHERE active = 1 ORDER BY order_index ASC';
  const rows = db.prepare(sql).all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    prompt: String(r.prompt),
    dimensionId: r.dimension_id as DimensionId,
    polarity: r.polarity === 'negative' ? 'negative' : 'positive',
    weight: Number(r.weight),
    orderIndex: Number(r.order_index),
    active: Number(r.active) === 1,
    isAnchor: Number(r.is_anchor) === 1,
  }));
}

function loadScoringConfigFromDb(): ScoringConfig {
  const row = db.prepare('SELECT * FROM scoring_config WHERE id = 1').get() as Record<string, unknown>;
  return {
    versionId: String(row.version_id),
    versionName: String(row.version_name),
    threshold: Number(row.threshold),
    tieBreaker: (row.tie_breaker as TieBreakerMode) || 'primary-item',
    likertPoints: Number(row.likert_points) === 5 ? 5 : 7,
  };
}

function loadProfileOverridesMap(): Record<string, ProfileOverride> {
  const rows = db.prepare('SELECT * FROM profile_overrides').all() as Array<Record<string, unknown>>;
  const map: Record<string, ProfileOverride> = {};
  for (const r of rows) {
    const code = String(r.code);
    map[code] = {
      code,
      archetypeName: r.archetype_name ? String(r.archetype_name) : undefined,
      tagline: r.tagline ? String(r.tagline) : undefined,
      overview: r.overview ? String(r.overview) : undefined,
    };
  }
  return map;
}

function loadSiteSettingsMap(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM site_settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const out: Record<string, string> = {};
  for (const r of rows) {
    out[r.key] = r.value;
  }
  return out;
}

function createSessionForUser(userId: string): string {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    'INSERT INTO sessions (id, token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), tokenHash, userId, expiresAt, now.toISOString());
  return rawToken;
}

export function createApiRouter(): express.Router {
  const router = express.Router();
  router.use(attachOptionalUser);

  const authLimiter = createRateLimiter(25, 15 * 60 * 1000, 'auth');
  const submitLimiter = createRateLimiter(30, 10 * 60 * 1000, 'submit');
  const feedbackLimiter = createRateLimiter(15, 15 * 60 * 1000, 'feedback');

  // Health check
  router.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Public framework data (active questions, dimensions, scoring config, overrides, site settings)
  router.get('/framework', (_req: Request, res: Response) => {
    const dimensions = loadDimensionsFromDb();
    const questions = loadQuestionsFromDb(false);
    const scoringConfig = loadScoringConfigFromDb();
    const profileOverrides = loadProfileOverridesMap();
    const siteSettings = loadSiteSettingsMap();
    res.json({
      dimensions,
      questions,
      scoringConfig,
      profileOverrides,
      siteSettings,
    });
  });

  // Submit assessment deterministically
  const submitSchema = z.object({
    answers: z.record(z.string(), z.number().int().min(1).max(7)),
    consentAccepted: z.literal(true),
  });

  router.post('/assessments/submit', submitLimiter, (req: AuthedRequest, res: Response) => {
    const parsed = submitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid assessment submission or missing consent.' });
      return;
    }

    const siteSettings = loadSiteSettingsMap();
    if (!req.user && siteSettings.allowGuestAssessments === 'false') {
      res.status(401).json({ error: 'Please sign in to submit an assessment.' });
      return;
    }

    const questions = loadQuestionsFromDb(false);
    const dimensions = loadDimensionsFromDb();
    const config = loadScoringConfigFromDb();

    const validation = validateAssessmentAnswers(questions, parsed.data.answers, config.likertPoints);
    if (!validation.valid) {
      res.status(400).json({
        error: 'Please answer every active question within the valid scale before submitting.',
        missingCount: validation.missingQuestionIds.length,
      });
      return;
    }

    const result = computeAssessmentResult(questions, dimensions, parsed.data.answers, config);
    const id = crypto.randomUUID();
    const accessSecret = generateOpaqueToken(24);
    const accessSecretHash = hashToken(accessSecret);
    const createdAt = new Date().toISOString();

    // Only store answers belonging to active questions
    const cleanAnswers: Record<string, number> = {};
    for (const q of questions) {
      cleanAnswers[q.id] = parsed.data.answers[q.id];
    }

    db.prepare(
      `INSERT INTO assessments (
        id, user_id, access_secret_hash, share_token, is_shared, version_id,
        answers_json, result_code, cluster_id, scores_json, clarity_index, created_at
      ) VALUES (?, ?, ?, NULL, 0, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user ? req.user.id : null,
      accessSecretHash,
      result.versionId,
      JSON.stringify(cleanAnswers),
      result.code,
      result.clusterId,
      JSON.stringify(result.dimensions),
      result.clarityIndex,
      createdAt
    );

    res.status(201).json({
      id,
      accessSecret,
      isShared: false,
      shareToken: null,
      createdAt,
      result,
    });
  });

  // Retrieve private assessment (requires owner account OR valid X-Assessment-Secret)
  router.get('/assessments/:id', (req: AuthedRequest, res: Response) => {
    const assessmentId = String(req.params.id || '');
    const row = db
      .prepare('SELECT * FROM assessments WHERE id = ?')
      .get(assessmentId) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Assessment record not found.' });
      return;
    }

    const secretHeader = req.headers['x-assessment-secret'];
    const providedSecret = typeof secretHeader === 'string' ? secretHeader : '';
    const secretMatches =
      providedSecret.length > 0 && hashToken(providedSecret) === String(row.access_secret_hash);
    const ownerMatches = Boolean(req.user && row.user_id && req.user.id === String(row.user_id));

    if (!ownerMatches && !secretMatches) {
      res.status(403).json({ error: 'You do not have permission to view this private assessment.' });
      return;
    }

    const dimensions = JSON.parse(String(row.scores_json));
    res.json({
      id: String(row.id),
      userId: row.user_id ? String(row.user_id) : null,
      isShared: Number(row.is_shared) === 1,
      shareToken: row.share_token ? String(row.share_token) : null,
      createdAt: String(row.created_at),
      result: {
        code: String(row.result_code),
        clusterId: String(row.cluster_id),
        dimensions,
        clarityIndex: Number(row.clarity_index),
        versionId: String(row.version_id),
        totalQuestions: Object.keys(JSON.parse(String(row.answers_json))).length,
        answeredQuestions: Object.keys(JSON.parse(String(row.answers_json))).length,
        borderlineCount: dimensions.filter(
          (d: { clarityBand: string }) => d.clarityBand === 'Balanced / Borderline'
        ).length,
      },
    });
  });

  // Toggle explicit sharing on/off
  const shareSchema = z.object({ isShared: z.boolean() });
  router.patch('/assessments/:id/share', (req: AuthedRequest, res: Response) => {
    const parsed = shareSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid share toggle request.' });
      return;
    }

    const assessmentId = String(req.params.id || '');
    const row = db
      .prepare('SELECT id, user_id, access_secret_hash, share_token FROM assessments WHERE id = ?')
      .get(assessmentId) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Assessment record not found.' });
      return;
    }

    const secretHeader = req.headers['x-assessment-secret'];
    const providedSecret = typeof secretHeader === 'string' ? secretHeader : '';
    const secretMatches =
      providedSecret.length > 0 && hashToken(providedSecret) === String(row.access_secret_hash);
    const ownerMatches = Boolean(req.user && row.user_id && req.user.id === String(row.user_id));

    if (!ownerMatches && !secretMatches) {
      res.status(403).json({ error: 'Authorization required to update sharing settings.' });
      return;
    }

    const nextShareToken = parsed.data.isShared
      ? row.share_token
        ? String(row.share_token)
        : generateOpaqueToken(16)
      : null;

    db.prepare('UPDATE assessments SET is_shared = ?, share_token = ? WHERE id = ?').run(
      parsed.data.isShared ? 1 : 0,
      nextShareToken,
      assessmentId
    );

    res.json({
      isShared: parsed.data.isShared,
      shareToken: nextShareToken,
    });
  });

  // Claim a guest assessment after signing in
  router.post('/assessments/:id/claim', requireAuth, (req: AuthedRequest, res: Response) => {
    const assessmentId = String(req.params.id || '');
    const secretHeader = req.headers['x-assessment-secret'];
    const providedSecret = typeof secretHeader === 'string' ? secretHeader : '';
    if (!providedSecret) {
      res.status(400).json({ error: 'Assessment access secret is required.' });
      return;
    }

    const row = db
      .prepare('SELECT id, user_id, access_secret_hash FROM assessments WHERE id = ?')
      .get(assessmentId) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Assessment not found.' });
      return;
    }
    if (hashToken(providedSecret) !== String(row.access_secret_hash)) {
      res.status(403).json({ error: 'Invalid assessment secret.' });
      return;
    }
    if (row.user_id && String(row.user_id) !== req.user!.id) {
      res.status(409).json({ error: 'Assessment already belongs to another account.' });
      return;
    }

    db.prepare('UPDATE assessments SET user_id = ? WHERE id = ?').run(req.user!.id, assessmentId);
    res.json({ claimed: true });
  });

  // Public shared result (only when explicitly shared; excludes raw answers and owner PII)
  router.get('/assessments/shared/:shareToken', (req: Request, res: Response) => {
    const token = String(req.params.shareToken || '');
    const row = db
      .prepare(
        `SELECT id, version_id, result_code, cluster_id, scores_json, clarity_index, created_at
         FROM assessments WHERE share_token = ? AND is_shared = 1`
      )
      .get(token) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Shared result link is unavailable or has been revoked.' });
      return;
    }

    const dimensions = JSON.parse(String(row.scores_json));
    res.json({
      id: String(row.id),
      isShared: true,
      createdAt: String(row.created_at),
      result: {
        code: String(row.result_code),
        clusterId: String(row.cluster_id),
        dimensions,
        clarityIndex: Number(row.clarity_index),
        versionId: String(row.version_id),
        totalQuestions: 0,
        answeredQuestions: 0,
        borderlineCount: dimensions.filter(
          (d: { clarityBand: string }) => d.clarityBand === 'Balanced / Borderline'
        ).length,
      },
    });
  });

  // Admin bootstrap status (follows first-run admin setup pattern)
  router.get('/auth/admin-status', (_req: Request, res: Response) => {
    const adminRow = db
      .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'")
      .get() as { count: number };
    const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    res.json({
      hasAdmin: adminRow.count > 0,
      envPasscodeConfigured: envPasscodeSet,
    });
  });

  // One-time first-run admin claim OR ADMIN_PASSCODE verification
  const claimAdminSchema = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(120),
    password: z.string().min(8).max(128),
    passcode: z.string().optional(),
  });

  router.post('/auth/claim-admin', authLimiter, (req: Request, res: Response) => {
    const parsed = claimAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid name, email, and password (8+ characters).' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const adminCountRow = db
      .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'")
      .get() as { count: number };

    if (envPasscode) {
      const provided = parsed.data.passcode ?? '';
      const a = Buffer.from(provided);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid administrator setup passcode.' });
        return;
      }
    } else if (adminCountRow.count > 0) {
      res.status(403).json({
        error: 'An administrator account has already been claimed. Sign in with your admin credentials.',
      });
      return;
    }

    const existingUser = db.prepare('SELECT id, role FROM users WHERE email = ?').get(email) as
      | { id: string; role: string }
      | undefined;

    const now = new Date().toISOString();
    const passwordHash = hashPassword(parsed.data.password);
    let userId: string;

    if (existingUser) {
      userId = existingUser.id;
      db.prepare(
        "UPDATE users SET name = ?, password_hash = ?, role = 'admin', updated_at = ? WHERE id = ?"
      ).run(parsed.data.name, passwordHash, now, userId);
    } else {
      userId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO users (id, email, name, password_hash, role, consent_accepted_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'admin', ?, ?, ?)`
      ).run(userId, email, parsed.data.name, passwordHash, now, now, now);
    }

    const token = createSessionForUser(userId);
    recordAuditLog({
      actorUserId: userId,
      actorEmail: email,
      action: 'ADMIN_BOOTSTRAP_CLAIMED',
      targetType: 'user',
      targetId: userId,
    });

    res.status(201).json({
      token,
      user: {
        id: userId,
        email,
        name: parsed.data.name,
        role: 'admin',
        consentAcceptedAt: now,
        createdAt: now,
      },
    });
  });

  // Register standard user account
  const registerSchema = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(120),
    password: z.string().min(8).max(128),
    consentAccepted: z.literal(true),
  });

  router.post('/auth/register', authLimiter, (req: Request, res: Response) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please enter a valid name, email address, password (8+ characters), and accept the privacy notice.',
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(parsed.data.password);

    db.prepare(
      `INSERT INTO users (id, email, name, password_hash, role, consent_accepted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'user', ?, ?, ?)`
    ).run(userId, email, parsed.data.name, passwordHash, now, now, now);

    const token = createSessionForUser(userId);

    res.status(201).json({
      token,
      user: {
        id: userId,
        email,
        name: parsed.data.name,
        role: 'user',
        consentAcceptedAt: now,
        createdAt: now,
      },
    });
  });

  // Login
  const loginSchema = z.object({
    email: z.string().trim().email().max(120),
    password: z.string().min(1).max(128),
  });

  router.post('/auth/login', authLimiter, (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid email or password.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const userRow = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email) as Record<string, unknown> | undefined;

    if (!userRow || !verifyPassword(parsed.data.password, String(userRow.password_hash))) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSessionForUser(String(userRow.id));
    res.json({
      token,
      user: {
        id: String(userRow.id),
        email: String(userRow.email),
        name: String(userRow.name),
        role: userRow.role === 'admin' ? 'admin' : 'user',
        consentAcceptedAt: userRow.consent_accepted_at ? String(userRow.consent_accepted_at) : null,
        createdAt: String(userRow.created_at),
      },
    });
  });

  // Logout
  router.post('/auth/logout', (req: AuthedRequest, res: Response) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const tokenHash = hashToken(authHeader.slice(7).trim());
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    }
    res.json({ loggedOut: true });
  });

  // Current user
  router.get('/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: req.user });
  });

  // Request password recovery
  const forgotSchema = z.object({ email: z.string().trim().email().max(120) });
  router.post('/auth/forgot-password', authLimiter, (req: Request, res: Response) => {
    const parsed = forgotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const userRow = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
      | { id: string }
      | undefined;

    let devPreviewResetCode: string | undefined;
    if (userRow) {
      const rawCode = generateOpaqueToken(12);
      const tokenHash = hashToken(rawCode);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
      db.prepare(
        `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
         VALUES (?, ?, ?, ?, NULL, ?)`
      ).run(crypto.randomUUID(), userRow.id, tokenHash, expiresAt, now.toISOString());

      // Only provide local sandbox preview token when no external SMTP provider is configured
      if (!process.env.SMTP_HOST && process.env.NODE_ENV !== 'production') {
        devPreviewResetCode = rawCode;
      }
    }

    res.json({
      message:
        'If an account exists for that email address, recovery instructions have been generated.',
      ...(devPreviewResetCode
        ? {
            devPreviewResetCode,
            deliveryMode: 'development-preview-no-smtp',
          }
        : {}),
    });
  });

  // Complete password reset
  const resetSchema = z.object({
    email: z.string().trim().email().max(120),
    resetCode: z.string().trim().min(6).max(128),
    newPassword: z.string().min(8).max(128),
  });

  router.post('/auth/reset-password', authLimiter, (req: Request, res: Response) => {
    const parsed = resetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email, reset code, and new password (8+ characters) required.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const tokenHash = hashToken(parsed.data.resetCode);
    const nowIso = new Date().toISOString();

    const row = db
      .prepare(
        `SELECT t.id as token_id, u.id as user_id
         FROM password_reset_tokens t
         JOIN users u ON u.id = t.user_id
         WHERE u.email = ? AND t.token_hash = ? AND t.used_at IS NULL AND t.expires_at > ?`
      )
      .get(email, tokenHash, nowIso) as { token_id: string; user_id: string } | undefined;

    if (!row) {
      res.status(400).json({ error: 'Reset code is invalid or expired.' });
      return;
    }

    const nextHash = hashPassword(parsed.data.newPassword);
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      nextHash,
      nowIso,
      row.user_id
    );
    db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').run(nowIso, row.token_id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);

    res.json({ passwordReset: true });
  });

  // Account: saved assessment history
  router.get('/account/assessments', requireAuth, (req: AuthedRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT id, version_id, result_code, cluster_id, clarity_index, is_shared, share_token, created_at
         FROM assessments WHERE user_id = ? ORDER BY created_at DESC`
      )
      .all(req.user!.id) as Array<Record<string, unknown>>;

    res.json({
      assessments: rows.map((r) => ({
        id: String(r.id),
        versionId: String(r.version_id),
        resultCode: String(r.result_code),
        clusterId: String(r.cluster_id),
        clarityIndex: Number(r.clarity_index),
        isShared: Number(r.is_shared) === 1,
        shareToken: r.share_token ? String(r.share_token) : null,
        createdAt: String(r.created_at),
      })),
    });
  });

  // Account: update profile name
  const updateProfileSchema = z.object({
    name: z.string().trim().min(2).max(80),
  });
  router.patch('/account/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare('UPDATE users SET name = ?, updated_at = ? WHERE id = ?').run(
      parsed.data.name,
      now,
      req.user!.id
    );
    res.json({
      user: {
        ...req.user!,
        name: parsed.data.name,
      },
    });
  });

  // Account: personal data export (RA 10173 / data portability)
  router.get('/account/export', requireAuth, (req: AuthedRequest, res: Response) => {
    const assessments = db
      .prepare(
        `SELECT id, version_id, result_code, cluster_id, scores_json, clarity_index, is_shared, created_at
         FROM assessments WHERE user_id = ? ORDER BY created_at DESC`
      )
      .all(req.user!.id) as Array<Record<string, unknown>>;

    res.json({
      exportedAt: new Date().toISOString(),
      account: req.user,
      assessments: assessments.map((a) => ({
        id: String(a.id),
        versionId: String(a.version_id),
        resultCode: String(a.result_code),
        clusterId: String(a.cluster_id),
        clarityIndex: Number(a.clarity_index),
        isShared: Number(a.is_shared) === 1,
        dimensions: JSON.parse(String(a.scores_json)),
        createdAt: String(a.created_at),
      })),
    });
  });

  // Account: permanent deletion
  router.delete('/account', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.user!.id;
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
      db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(userId);
      db.prepare('DELETE FROM assessments WHERE user_id = ?').run(userId);
      db.prepare('DELETE FROM users WHERE id = ?').run(userId);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    recordAuditLog({
      action: 'USER_SELF_DELETED',
      targetType: 'user',
      targetId: userId,
    });
    res.json({ deleted: true });
  });

  // Feedback / Contact submission
  const feedbackSchema = z.object({
    email: z.string().trim().email().max(120).optional().or(z.literal('')),
    category: z.enum(['general', 'methodology', 'privacy', 'bug', 'partnership']),
    message: z.string().trim().min(10).max(2000),
  });

  router.post('/feedback', feedbackLimiter, (req: AuthedRequest, res: Response) => {
    const parsed = feedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please include a category and message (10–2000 characters).' });
      return;
    }

    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const contactEmail = parsed.data.email || req.user?.email || null;

    db.prepare(
      'INSERT INTO feedback (id, user_id, email, category, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(id, req.user?.id ?? null, contactEmail, parsed.data.category, parsed.data.message, 'open', createdAt);

    res.status(201).json({ id, submitted: true, createdAt });
  });

  // ======================== ADMIN ROUTES (RBAC) ========================
  router.get('/admin/overview', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const totalAssessments = (
      db.prepare('SELECT COUNT(*) as count FROM assessments').get() as { count: number }
    ).count;
    const totalUsers = (
      db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }
    ).count;
    const openFeedback = (
      db.prepare("SELECT COUNT(*) as count FROM feedback WHERE status = 'open'").get() as {
        count: number;
      }
    ).count;
    const activeQuestionsCount = (
      db.prepare('SELECT COUNT(*) as count FROM questions WHERE active = 1').get() as {
        count: number;
      }
    ).count;

    const clusterBreakdown = db
      .prepare('SELECT cluster_id as clusterId, COUNT(*) as count FROM assessments GROUP BY cluster_id')
      .all() as Array<{ clusterId: string; count: number }>;

    const topTypes = db
      .prepare(
        'SELECT result_code as code, COUNT(*) as count FROM assessments GROUP BY result_code ORDER BY count DESC LIMIT 8'
      )
      .all() as Array<{ code: string; count: number }>;

    const questions = loadQuestionsFromDb(true);
    const dimensions = loadDimensionsFromDb();
    const scoringConfig = loadScoringConfigFromDb();
    const profileOverrides = loadProfileOverridesMap();
    const siteSettings = loadSiteSettingsMap();

    const users = (
      db
        .prepare('SELECT id, email, name, role, created_at FROM users ORDER BY created_at DESC LIMIT 100')
        .all() as Array<Record<string, unknown>>
    ).map((u) => ({
      id: String(u.id),
      email: String(u.email),
      name: String(u.name),
      role: u.role === 'admin' ? 'admin' : 'user',
      createdAt: String(u.created_at),
    }));

    const feedbackItems = (
      db.prepare('SELECT * FROM feedback ORDER BY created_at DESC LIMIT 100').all() as Array<
        Record<string, unknown>
      >
    ).map((f) => ({
      id: String(f.id),
      email: f.email ? String(f.email) : null,
      category: String(f.category),
      message: String(f.message),
      status: String(f.status),
      createdAt: String(f.created_at),
    }));

    const auditLogs = (
      db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 60').all() as Array<
        Record<string, unknown>
      >
    ).map((a) => ({
      id: String(a.id),
      actorEmail: a.actor_email ? String(a.actor_email) : null,
      action: String(a.action),
      targetType: String(a.target_type),
      targetId: a.target_id ? String(a.target_id) : null,
      details: a.details_json ? JSON.parse(String(a.details_json)) : null,
      createdAt: String(a.created_at),
    }));

    res.json({
      stats: {
        totalAssessments,
        totalUsers,
        openFeedback,
        activeQuestionsCount,
        clusterBreakdown,
        topTypes,
      },
      questions,
      dimensions,
      scoringConfig,
      profileOverrides,
      siteSettings,
      users,
      feedbackItems,
      auditLogs,
    });
  });

  // Admin: create question
  const questionSchema = z.object({
    prompt: z.string().trim().min(10).max(400),
    dimensionId: z.enum(['energy', 'processing', 'reasoning', 'execution', 'tempo', 'expression']),
    polarity: z.enum(['positive', 'negative']),
    weight: z.number().min(0.5).max(3),
    active: z.boolean().default(true),
    isAnchor: z.boolean().default(false),
  });

  router.post('/admin/questions', requireAdmin, (req: AuthedRequest, res: Response) => {
    const parsed = questionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question payload.' });
      return;
    }

    const maxRow = db.prepare('SELECT MAX(order_index) as m FROM questions').get() as {
      m: number | null;
    };
    const nextOrder = (maxRow.m ?? 0) + 1;
    const id = `q-${parsed.data.dimensionId}-${crypto.randomUUID().slice(0, 8)}`;

    db.prepare(
      `INSERT INTO questions (id, prompt, dimension_id, polarity, weight, order_index, active, is_anchor)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      parsed.data.prompt,
      parsed.data.dimensionId,
      parsed.data.polarity,
      parsed.data.weight,
      nextOrder,
      parsed.data.active ? 1 : 0,
      parsed.data.isAnchor ? 1 : 0
    );

    recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'QUESTION_CREATED',
      targetType: 'question',
      targetId: id,
      details: { dimensionId: parsed.data.dimensionId },
    });

    res.status(201).json({ questions: loadQuestionsFromDb(true) });
  });

  // Admin: update question
  const questionPatchSchema = questionSchema.partial().extend({
    orderIndex: z.number().int().min(1).max(500).optional(),
  });

  router.patch('/admin/questions/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const qId = String(req.params.id || '');
    const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(qId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    const parsed = questionPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question update payload.' });
      return;
    }

    db.prepare(
      `UPDATE questions
       SET prompt = ?, dimension_id = ?, polarity = ?, weight = ?, order_index = ?, active = ?, is_anchor = ?
       WHERE id = ?`
    ).run(
      parsed.data.prompt ?? String(existing.prompt),
      parsed.data.dimensionId ?? String(existing.dimension_id),
      parsed.data.polarity ?? String(existing.polarity),
      parsed.data.weight ?? Number(existing.weight),
      parsed.data.orderIndex ?? Number(existing.order_index),
      parsed.data.active !== undefined ? (parsed.data.active ? 1 : 0) : Number(existing.active),
      parsed.data.isAnchor !== undefined
        ? parsed.data.isAnchor
          ? 1
          : 0
        : Number(existing.is_anchor),
      qId
    );

    recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'QUESTION_UPDATED',
      targetType: 'question',
      targetId: qId,
    });

    res.json({ questions: loadQuestionsFromDb(true) });
  });

  // Admin: delete question
  router.delete('/admin/questions/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const qId = String(req.params.id || '');
    const result = db.prepare('DELETE FROM questions WHERE id = ?').run(qId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'QUESTION_DELETED',
      targetType: 'question',
      targetId: qId,
    });

    res.json({ questions: loadQuestionsFromDb(true) });
  });

  // Admin: update dimension metadata
  const dimensionPatchSchema = z.object({
    name: z.string().trim().min(3).max(80).optional(),
    shortName: z.string().trim().min(2).max(40).optional(),
    summary: z.string().trim().min(10).max(400).optional(),
    poleALabel: z.string().trim().min(2).max(40).optional(),
    poleADescription: z.string().trim().min(10).max(400).optional(),
    poleBLabel: z.string().trim().min(2).max(40).optional(),
    poleBDescription: z.string().trim().min(10).max(400).optional(),
  });

  router.patch('/admin/dimensions/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const dimId = String(req.params.id || '');
    const existing = db.prepare('SELECT * FROM dimensions WHERE id = ?').get(dimId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Dimension not found.' });
      return;
    }

    const parsed = dimensionPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid dimension payload.' });
      return;
    }

    db.prepare(
      `UPDATE dimensions
       SET name = ?, short_name = ?, summary = ?,
           pole_a_label = ?, pole_a_description = ?,
           pole_b_label = ?, pole_b_description = ?
       WHERE id = ?`
    ).run(
      parsed.data.name ?? String(existing.name),
      parsed.data.shortName ?? String(existing.short_name),
      parsed.data.summary ?? String(existing.summary),
      parsed.data.poleALabel ?? String(existing.pole_a_label),
      parsed.data.poleADescription ?? String(existing.pole_a_description),
      parsed.data.poleBLabel ?? String(existing.pole_b_label),
      parsed.data.poleBDescription ?? String(existing.pole_b_description),
      dimId
    );

    recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'DIMENSION_UPDATED',
      targetType: 'dimension',
      targetId: dimId,
    });

    res.json({ dimensions: loadDimensionsFromDb() });
  });

  // Admin: update scoring configuration & assessment version
  const scoringPatchSchema = z.object({
    versionId: z.string().trim().min(2).max(40),
    versionName: z.string().trim().min(3).max(80),
    threshold: z.number().int().min(35).max(65),
    tieBreaker: z.enum(['primary-item', 'pole-a', 'pole-b']),
    likertPoints: z.union([z.literal(5), z.literal(7)]),
  });

  router.patch('/admin/scoring-config', requireAdmin, (req: AuthedRequest, res: Response) => {
    const parsed = scoringPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid scoring configuration.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE scoring_config
       SET version_id = ?, version_name = ?, threshold = ?, tie_breaker = ?, likert_points = ?, updated_at = ?
       WHERE id = 1`
    ).run(
      parsed.data.versionId,
      parsed.data.versionName,
      parsed.data.threshold,
      parsed.data.tieBreaker,
      parsed.data.likertPoints,
      now
    );

    recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'SCORING_CONFIG_UPDATED',
      targetType: 'scoring_config',
      targetId: parsed.data.versionId,
      details: {
        threshold: parsed.data.threshold,
        tieBreaker: parsed.data.tieBreaker,
        likertPoints: parsed.data.likertPoints,
      },
    });

    res.json({ scoringConfig: loadScoringConfigFromDb() });
  });

  // Admin: customize any of the 64 profiles
  const profileOverrideSchema = z.object({
    archetypeName: z.string().trim().min(2).max(80).optional(),
    tagline: z.string().trim().min(5).max(200).optional(),
    overview: z.string().trim().min(10).max(1200).optional(),
  });

  router.put('/admin/profiles/:code', requireAdmin, (req: AuthedRequest, res: Response) => {
    const code = String(req.params.code || '').toUpperCase();
    if (!ALL_CODES_64.includes(code)) {
      res.status(400).json({ error: 'Invalid 6-letter personality code.' });
      return;
    }

    const parsed = profileOverrideSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile customization fields.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO profile_overrides (code, archetype_name, tagline, overview, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(code) DO UPDATE SET
         archetype_name = excluded.archetype_name,
         tagline = excluded.tagline,
         overview = excluded.overview,
         updated_at = excluded.updated_at`
    ).run(
      code,
      parsed.data.archetypeName ?? null,
      parsed.data.tagline ?? null,
      parsed.data.overview ?? null,
      now
    );

    recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'PROFILE_CUSTOMIZED',
      targetType: 'profile',
      targetId: code,
    });

    res.json({ profileOverrides: loadProfileOverridesMap() });
  });

  // Admin: user role management
  const rolePatchSchema = z.object({ role: z.enum(['user', 'admin']) });
  router.patch('/admin/users/:id/role', requireAdmin, (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '');
    const parsed = rolePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    if (targetId === req.user!.id && parsed.data.role !== 'admin') {
      res.status(400).json({ error: 'You cannot remove your own administrator privileges.' });
      return;
    }

    const result = db
      .prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?')
      .run(parsed.data.role, new Date().toISOString(), targetId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'USER_ROLE_CHANGED',
      targetType: 'user',
      targetId,
      details: { role: parsed.data.role },
    });

    res.json({ updated: true });
  });

  // Admin: update feedback status
  const feedbackPatchSchema = z.object({ status: z.enum(['open', 'reviewed', 'resolved']) });
  router.patch('/admin/feedback/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const fbId = String(req.params.id || '');
    const parsed = feedbackPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid feedback status.' });
      return;
    }
    const result = db.prepare('UPDATE feedback SET status = ? WHERE id = ?').run(parsed.data.status, fbId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Feedback entry not found.' });
      return;
    }

    recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'FEEDBACK_STATUS_UPDATED',
      targetType: 'feedback',
      targetId: fbId,
      details: { status: parsed.data.status },
    });

    res.json({ updated: true });
  });

  // Admin: update website settings
  const settingsSchema = z.object({
    platformName: z.string().trim().min(2).max(60),
    privacyJurisdictionNotice: z.string().trim().min(10).max(400),
    announcementBanner: z.string().trim().max(240),
    allowGuestAssessments: z.enum(['true', 'false']),
  });

  router.patch('/admin/settings', requireAdmin, (req: AuthedRequest, res: Response) => {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid website settings payload.' });
      return;
    }

    const upsert = db.prepare(
      'INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );
    upsert.run('platformName', parsed.data.platformName);
    upsert.run('privacyJurisdictionNotice', parsed.data.privacyJurisdictionNotice);
    upsert.run('announcementBanner', parsed.data.announcementBanner);
    upsert.run('allowGuestAssessments', parsed.data.allowGuestAssessments);

    recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'SITE_SETTINGS_UPDATED',
      targetType: 'site_settings',
    });

    res.json({ siteSettings: loadSiteSettingsMap() });
  });

  return router;
}
