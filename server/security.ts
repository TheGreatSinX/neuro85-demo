import crypto from 'node:crypto';
import net from 'node:net';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';
import type { FirebaseTokenVerifier, VerifiedFirebaseIdentity } from './firebaseAdmin.ts';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  consentAcceptedAt: string | null;
  createdAt: string;
}

export interface AuthedRequest extends Request {
  user?: AuthenticatedUser;
  firebaseIdentity?: VerifiedFirebaseIdentity;
  rawIdToken?: string;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  next();
}

export function apiNoStoreHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
  res.setHeader('Vary', 'Authorization, X-Assessment-Secret');
  next();
}

export function getClientIp(req: Request): string {
  const cfRay = req.headers['cf-ray'];
  const cfConnectingIp = req.headers['cf-connecting-ip'];
  if (typeof cfRay === 'string' && cfRay.length > 0 && typeof cfConnectingIp === 'string') {
    const candidate = cfConnectingIp.split(',')[0].trim();
    if (net.isIP(candidate) !== 0) {
      return candidate;
    }
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

export function createRateLimiter(maxRequests: number, windowMs: number, prefix: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const clientIp = getClientIp(req);
    const key = `${prefix}:${clientIp}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);

    if (!existing || now > existing.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
      });
      return;
    }

    existing.count += 1;
    next();
  };
}

export function isDesignatedAdminEmail(email: string, emailVerified: boolean): boolean {
  if (!emailVerified) return false;
  const configured = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!configured) return false;
  return email.toLowerCase() === configured;
}

function resolveOrProvisionUser(identity: VerifiedFirebaseIdentity): AuthenticatedUser {
  const normalizedEmail = identity.email.trim().toLowerCase();
  const shouldBeAdminFromToken =
    Boolean(identity.emailVerified && identity.isAdminClaim) ||
    isDesignatedAdminEmail(normalizedEmail, identity.emailVerified);

  const row = db
    .prepare(
      `SELECT id, email, name, role, consent_accepted_at, created_at, firebase_uid
       FROM users WHERE firebase_uid = ? OR email = ? LIMIT 1`
    )
    .get(identity.uid, normalizedEmail) as
    | {
        id: string;
        email: string;
        name: string;
        role: 'user' | 'admin';
        consent_accepted_at: string | null;
        created_at: string;
        firebase_uid: string | null;
      }
    | undefined;

  const now = new Date().toISOString();

  if (!row) {
    const displayName =
      (identity.name && identity.name.trim().slice(0, 80)) ||
      normalizedEmail.split('@')[0] ||
      'Member';
    const role: 'user' | 'admin' = shouldBeAdminFromToken ? 'admin' : 'user';
    const id = identity.uid;

    db.prepare(
      `INSERT INTO users (
        id, firebase_uid, email, name, password_hash, role, consent_accepted_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, '', ?, NULL, ?, ?)`
    ).run(id, identity.uid, normalizedEmail, displayName, role, now, now);

    if (role === 'admin') {
      recordAuditLog({
        actorUserId: id,
        actorEmail: normalizedEmail,
        action: 'ADMIN_PROVISIONED',
        targetType: 'user',
        targetId: id,
      });
    }

    return {
      id,
      email: normalizedEmail,
      name: displayName,
      role,
      consentAcceptedAt: null,
      createdAt: now,
    };
  }

  let nextRole: 'user' | 'admin' = row.role === 'admin' ? 'admin' : 'user';
  if (shouldBeAdminFromToken && nextRole !== 'admin') {
    nextRole = 'admin';
    db.prepare("UPDATE users SET role = 'admin', updated_at = ? WHERE id = ?").run(now, row.id);
    recordAuditLog({
      actorUserId: row.id,
      actorEmail: normalizedEmail,
      action: 'ADMIN_PROMOTED',
      targetType: 'user',
      targetId: row.id,
    });
  }

  if (row.firebase_uid !== identity.uid) {
    db.prepare('UPDATE users SET firebase_uid = ?, updated_at = ? WHERE id = ?').run(
      identity.uid,
      now,
      row.id
    );
  }

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: nextRole,
    consentAcceptedAt: row.consent_accepted_at,
    createdAt: row.created_at,
  };
}

export function createAttachOptionalUser(verifyTokenFn: FirebaseTokenVerifier) {
  return async (req: AuthedRequest, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next();
      return;
    }

    const rawToken = authHeader.slice(7).trim();
    if (!rawToken) {
      next();
      return;
    }

    try {
      const identity = await verifyTokenFn(rawToken);
      if (identity) {
        req.firebaseIdentity = identity;
        req.rawIdToken = rawToken;
        req.user = resolveOrProvisionUser(identity);
      }
    } catch {
      // Leave req.user undefined if token verification fails
    }
    next();
  };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

export function recordAuditLog(params: {
  actorUserId?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
}): void {
  db.prepare(
    `INSERT INTO audit_logs (
      id, actor_user_id, actor_email, action, target_type, target_id, details_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    params.actorUserId ?? null,
    params.actorEmail ?? null,
    params.action,
    params.targetType,
    params.targetId ?? null,
    params.details ? JSON.stringify(params.details) : null,
    new Date().toISOString()
  );
}
