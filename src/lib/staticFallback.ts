import {
  DEFAULT_DIMENSIONS,
  DEFAULT_QUESTIONS,
  DEFAULT_SCORING_CONFIG,
  type AssessmentQuestion,
  type DimensionDefinition,
  type ScoringConfig,
} from '../shared/framework.ts';
import { computeAssessmentResult, validateAssessmentAnswers } from '../shared/scoringEngine.ts';
import type { ProfileOverride } from '../shared/profiles64.ts';

// In-memory sandbox store used ONLY when the app is served from a static-only preview CDN
// (where /api/* returns HTTP 405 or text/html instead of Express JSON).
// Never pretends to be a production backend; strictly lives in JS memory for the active tab.

interface SimUser {
  id: string;
  email: string;
  name: string;
  password: string;
  role: 'user' | 'admin';
  consentAcceptedAt: string;
  createdAt: string;
}

interface SimAssessment {
  id: string;
  userId: string | null;
  accessSecret: string;
  isShared: boolean;
  shareToken: string | null;
  createdAt: string;
  result: ReturnType<typeof computeAssessmentResult>;
}

const simState: {
  users: SimUser[];
  sessions: Map<string, string>; // token -> userId
  assessments: SimAssessment[];
  dimensions: DimensionDefinition[];
  questions: AssessmentQuestion[];
  scoringConfig: ScoringConfig;
  profileOverrides: Record<string, ProfileOverride>;
  siteSettings: Record<string, string>;
  feedbackItems: Array<{
    id: string;
    email: string | null;
    category: string;
    message: string;
    status: string;
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    actorEmail: string | null;
    action: string;
    targetType: string;
    targetId: string | null;
    details: Record<string, unknown> | null;
    createdAt: string;
  }>;
} = {
  users: [],
  sessions: new Map(),
  assessments: [],
  dimensions: [...DEFAULT_DIMENSIONS],
  questions: [...DEFAULT_QUESTIONS],
  scoringConfig: { ...DEFAULT_SCORING_CONFIG },
  profileOverrides: {},
  siteSettings: {
    platformName: 'Neuro85',
    privacyJurisdictionNotice:
      'Compliant with RA 10173 (Data Privacy Act of 2012) & international privacy-by-design principles.',
    announcementBanner: '',
    allowGuestAssessments: 'true',
  },
  feedbackItems: [],
  auditLogs: [],
};

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function getUserByToken(token?: string | null): SimUser | null {
  if (!token) return null;
  const uid = simState.sessions.get(token);
  if (!uid) return null;
  return simState.users.find((u) => u.id === uid) || null;
}

function toPublicUser(u: SimUser) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    consentAcceptedAt: u.consentAcceptedAt,
    createdAt: u.createdAt,
  };
}

export async function handleStaticFallbackRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
    assessmentSecret?: string | null;
  }
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body = (options.body || {}) as Record<string, unknown>;
  const currentUser = getUserByToken(options.token);

  if (path === '/api/framework' && method === 'GET') {
    return {
      dimensions: simState.dimensions,
      questions: simState.questions.filter((q) => q.active),
      scoringConfig: simState.scoringConfig,
      profileOverrides: simState.profileOverrides,
      siteSettings: simState.siteSettings,
    } as T;
  }

  if (path === '/api/auth/admin-status' && method === 'GET') {
    return {
      hasAdmin: simState.users.some((u) => u.role === 'admin'),
      envPasscodeConfigured: false,
    } as T;
  }

  if (path === '/api/auth/claim-admin' && method === 'POST') {
    if (simState.users.some((u) => u.role === 'admin')) {
      throw new Error('An administrator account has already been claimed in this session.');
    }
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (name.length < 2 || !email.includes('@') || password.length < 8) {
      throw new Error('Provide a valid name, email, and password (8+ characters).');
    }
    const now = new Date().toISOString();
    const newUser: SimUser = {
      id: makeId('usr'),
      name,
      email,
      password,
      role: 'admin',
      consentAcceptedAt: now,
      createdAt: now,
    };
    simState.users.push(newUser);
    const token = makeId('tok');
    simState.sessions.set(token, newUser.id);
    simState.auditLogs.unshift({
      id: makeId('log'),
      actorEmail: email,
      action: 'ADMIN_BOOTSTRAP_CLAIMED',
      targetType: 'user',
      targetId: newUser.id,
      details: { mode: 'static-preview-sandbox' },
      createdAt: now,
    });
    return { token, user: toPublicUser(newUser) } as T;
  }

  if (path === '/api/auth/register' && method === 'POST') {
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (name.length < 2 || !email.includes('@') || password.length < 8) {
      throw new Error('Enter a valid name, email, and password (8+ characters).');
    }
    if (simState.users.some((u) => u.email === email)) {
      throw new Error('An account with this email already exists.');
    }
    const now = new Date().toISOString();
    const newUser: SimUser = {
      id: makeId('usr'),
      name,
      email,
      password,
      role: 'user',
      consentAcceptedAt: now,
      createdAt: now,
    };
    simState.users.push(newUser);
    const token = makeId('tok');
    simState.sessions.set(token, newUser.id);
    return { token, user: toPublicUser(newUser) } as T;
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const found = simState.users.find((u) => u.email === email && u.password === password);
    if (!found) {
      throw new Error('Invalid email or password.');
    }
    const token = makeId('tok');
    simState.sessions.set(token, found.id);
    return { token, user: toPublicUser(found) } as T;
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    if (options.token) simState.sessions.delete(options.token);
    return { loggedOut: true } as T;
  }

  if (path === '/api/assessments/submit' && method === 'POST') {
    const answers = (body.answers || {}) as Record<string, number>;
    const validation = validateAssessmentAnswers(
      simState.questions,
      answers,
      simState.scoringConfig.likertPoints
    );
    if (!validation.valid) {
      throw new Error('Please answer every active question before submitting.');
    }
    const result = computeAssessmentResult(
      simState.questions,
      simState.dimensions,
      answers,
      simState.scoringConfig
    );
    const record: SimAssessment = {
      id: makeId('asm'),
      userId: currentUser?.id ?? null,
      accessSecret: makeId('sec'),
      isShared: false,
      shareToken: null,
      createdAt: new Date().toISOString(),
      result,
    };
    simState.assessments.unshift(record);
    return record as T;
  }

  if (path.startsWith('/api/assessments/') && path.endsWith('/share') && method === 'PATCH') {
    const id = path.split('/')[3];
    const target = simState.assessments.find((a) => a.id === id);
    if (!target) throw new Error('Assessment record not found.');
    const nextShared = Boolean(body.isShared);
    target.isShared = nextShared;
    target.shareToken = nextShared ? target.shareToken || makeId('shr') : null;
    return { isShared: target.isShared, shareToken: target.shareToken } as T;
  }

  if (path.startsWith('/api/assessments/shared/') && method === 'GET') {
    const token = path.split('/').pop();
    const target = simState.assessments.find((a) => a.shareToken === token && a.isShared);
    if (!target) throw new Error('Shared result link is unavailable.');
    return target as T;
  }

  if (path.startsWith('/api/assessments/') && method === 'GET') {
    const id = path.split('/').pop();
    const target = simState.assessments.find((a) => a.id === id);
    if (!target) throw new Error('Assessment record not found.');
    const authorized =
      (currentUser && target.userId === currentUser.id) ||
      (options.assessmentSecret && options.assessmentSecret === target.accessSecret);
    if (!authorized) throw new Error('You do not have permission to view this private assessment.');
    return target as T;
  }

  if (path === '/api/account/assessments' && method === 'GET') {
    if (!currentUser) throw new Error('Authentication required.');
    return {
      assessments: simState.assessments
        .filter((a) => a.userId === currentUser.id)
        .map((a) => ({
          id: a.id,
          versionId: a.result.versionId,
          resultCode: a.result.code,
          clusterId: a.result.clusterId,
          clarityIndex: a.result.clarityIndex,
          isShared: a.isShared,
          shareToken: a.shareToken,
          createdAt: a.createdAt,
        })),
    } as T;
  }

  if (path === '/api/account/export' && method === 'GET') {
    if (!currentUser) throw new Error('Authentication required.');
    return {
      exportedAt: new Date().toISOString(),
      account: toPublicUser(currentUser),
      assessments: simState.assessments.filter((a) => a.userId === currentUser.id),
    } as T;
  }

  if (path === '/api/account' && method === 'DELETE') {
    if (!currentUser) throw new Error('Authentication required.');
    simState.users = simState.users.filter((u) => u.id !== currentUser.id);
    simState.assessments = simState.assessments.filter((a) => a.userId !== currentUser.id);
    if (options.token) simState.sessions.delete(options.token);
    return { deleted: true } as T;
  }

  if (path === '/api/feedback' && method === 'POST') {
    const id = makeId('fb');
    const createdAt = new Date().toISOString();
    simState.feedbackItems.unshift({
      id,
      email: String(body.email || '') || null,
      category: String(body.category || 'general'),
      message: String(body.message || ''),
      status: 'open',
      createdAt,
    });
    return { id, submitted: true, createdAt } as T;
  }

  if (path === '/api/admin/overview' && method === 'GET') {
    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('Administrator privileges required.');
    }
    return {
      stats: {
        totalAssessments: simState.assessments.length,
        totalUsers: simState.users.length,
        openFeedback: simState.feedbackItems.filter((f) => f.status === 'open').length,
        activeQuestionsCount: simState.questions.filter((q) => q.active).length,
        clusterBreakdown: [],
        topTypes: [],
      },
      questions: simState.questions,
      dimensions: simState.dimensions,
      scoringConfig: simState.scoringConfig,
      profileOverrides: simState.profileOverrides,
      siteSettings: simState.siteSettings,
      users: simState.users.map(toPublicUser),
      feedbackItems: simState.feedbackItems,
      auditLogs: simState.auditLogs,
    } as T;
  }

  if (path === '/api/admin/questions' && method === 'POST') {
    if (!currentUser || currentUser.role !== 'admin') throw new Error('Administrator privileges required.');
    simState.questions.push({
      id: makeId('q'),
      prompt: String(body.prompt || ''),
      dimensionId: body.dimensionId as AssessmentQuestion['dimensionId'],
      polarity: body.polarity === 'negative' ? 'negative' : 'positive',
      weight: Number(body.weight || 1),
      orderIndex: simState.questions.length + 1,
      active: true,
      isAnchor: false,
    });
    return { questions: simState.questions } as T;
  }

  if (path.startsWith('/api/admin/questions/') && method === 'PATCH') {
    if (!currentUser || currentUser.role !== 'admin') throw new Error('Administrator privileges required.');
    const qid = path.split('/').pop();
    const target = simState.questions.find((q) => q.id === qid);
    if (target && body.active !== undefined) target.active = Boolean(body.active);
    return { questions: simState.questions } as T;
  }

  if (path.startsWith('/api/admin/questions/') && method === 'DELETE') {
    if (!currentUser || currentUser.role !== 'admin') throw new Error('Administrator privileges required.');
    const qid = path.split('/').pop();
    simState.questions = simState.questions.filter((q) => q.id !== qid);
    return { questions: simState.questions } as T;
  }

  if (path === '/api/admin/scoring-config' && method === 'PATCH') {
    if (!currentUser || currentUser.role !== 'admin') throw new Error('Administrator privileges required.');
    simState.scoringConfig = {
      versionId: String(body.versionId || simState.scoringConfig.versionId),
      versionName: String(body.versionName || simState.scoringConfig.versionName),
      threshold: Number(body.threshold ?? simState.scoringConfig.threshold),
      tieBreaker: (body.tieBreaker as ScoringConfig['tieBreaker']) || simState.scoringConfig.tieBreaker,
      likertPoints: body.likertPoints === 5 ? 5 : 7,
    };
    return { scoringConfig: simState.scoringConfig } as T;
  }

  if (path.startsWith('/api/admin/profiles/') && method === 'PUT') {
    if (!currentUser || currentUser.role !== 'admin') throw new Error('Administrator privileges required.');
    const code = (path.split('/').pop() || '').toUpperCase();
    simState.profileOverrides[code] = {
      code,
      archetypeName: body.archetypeName ? String(body.archetypeName) : undefined,
      tagline: body.tagline ? String(body.tagline) : undefined,
      overview: body.overview ? String(body.overview) : undefined,
    };
    return { profileOverrides: simState.profileOverrides } as T;
  }

  if (path === '/api/admin/settings' && method === 'PATCH') {
    if (!currentUser || currentUser.role !== 'admin') throw new Error('Administrator privileges required.');
    simState.siteSettings = {
      platformName: String(body.platformName || 'Neuro85'),
      privacyJurisdictionNotice: String(body.privacyJurisdictionNotice || ''),
      announcementBanner: String(body.announcementBanner || ''),
      allowGuestAssessments: String(body.allowGuestAssessments || 'true'),
    };
    return { siteSettings: simState.siteSettings } as T;
  }

  throw new Error('This operation requires the Node.js backend server.');
}
