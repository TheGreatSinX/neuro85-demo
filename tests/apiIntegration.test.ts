import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { initDatabase, db } from '../server/db.ts';
import { createApiRouter } from '../server/routes.ts';
import { getClientIp } from '../server/security.ts';
import type { VerifiedFirebaseIdentity } from '../server/firebaseAdmin.ts';
import { DEFAULT_QUESTIONS } from '../src/shared/framework.ts';

let server: http.Server;
let baseUrl = '';
const createdUserIds: string[] = [];
const createdAssessmentIds: string[] = [];

const testTokens = new Map<string, VerifiedFirebaseIdentity>();

const testFirestoreAdmins = new Set<string>();

test.before(async () => {
  initDatabase();
  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createApiRouter({
      verifyIdToken: async (idToken: string) => testTokens.get(idToken) ?? null,
      checkFirestoreAdmin: async (uid: string) => testFirestoreAdmins.has(uid),
    })
  );

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

test.after(async () => {
  for (const id of createdAssessmentIds) {
    db.prepare('DELETE FROM assessments WHERE id = ?').run(id);
  }
  for (const uid of createdUserIds) {
    db.prepare('DELETE FROM audit_logs WHERE actor_user_id = ?').run(uid);
    db.prepare('DELETE FROM users WHERE id = ?').run(uid);
  }
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('POST /api/assessments/submit computes deterministic result and protects privacy by default', async () => {
  const answers: Record<string, number> = {};
  for (const q of DEFAULT_QUESTIONS) {
    answers[q.id] = q.polarity === 'positive' ? 6 : 2;
  }

  const submitRes = await fetch(`${baseUrl}/api/assessments/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers, consentAccepted: true }),
  });
  assert.equal(submitRes.status, 201);
  const submitJson = (await submitRes.json()) as {
    id: string;
    accessSecret: string;
    isShared: boolean;
    result: { code: string };
  };

  createdAssessmentIds.push(submitJson.id);
  assert.equal(submitJson.result.code, 'OALSDV');
  assert.equal(submitJson.isShared, false);

  // Unauthorized read without secret or owner session must fail (403)
  const unauthRes = await fetch(`${baseUrl}/api/assessments/${submitJson.id}`);
  assert.equal(unauthRes.status, 403);

  // Authorized read with X-Assessment-Secret succeeds
  const authRes = await fetch(`${baseUrl}/api/assessments/${submitJson.id}`, {
    headers: { 'X-Assessment-Secret': submitJson.accessSecret },
  });
  assert.equal(authRes.status, 200);

  // Toggle explicit share link ON and verify public shared route
  const shareRes = await fetch(`${baseUrl}/api/assessments/${submitJson.id}/share`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'X-Assessment-Secret': submitJson.accessSecret,
    },
    body: JSON.stringify({ isShared: true }),
  });
  assert.equal(shareRes.status, 200);
  const shareJson = (await shareRes.json()) as { isShared: boolean; shareToken: string };
  assert.equal(shareJson.isShared, true);
  assert.ok(shareJson.shareToken);

  const sharedView = await fetch(`${baseUrl}/api/assessments/shared/${shareJson.shareToken}`);
  assert.equal(sharedView.status, 200);
});

test('Firebase Auth provisioning, RBAC enforcement, data export, and account deletion work end-to-end', async () => {
  const memberUid = `fb-member-${Date.now()}`;
  const memberEmail = `qa-${Date.now()}@example.com`;
  const memberToken = `mock-member-token-${Date.now()}`;

  testTokens.set(memberToken, {
    uid: memberUid,
    email: memberEmail,
    emailVerified: true,
    name: 'QA Researcher',
  });
  createdUserIds.push(memberUid);

  // Unauthenticated /api/auth/me must return 401
  const unauthMe = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(unauthMe.status, 401);

  // Sync Firebase user & record consent
  const syncRes = await fetch(`${baseUrl}/api/auth/firebase-sync`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${memberToken}`,
    },
    body: JSON.stringify({ consentAccepted: true }),
  });
  assert.equal(syncRes.status, 200);
  const syncJson = (await syncRes.json()) as {
    user: { id: string; role: string; consentAcceptedAt: string | null };
  };
  assert.equal(syncJson.user.id, memberUid);
  assert.equal(syncJson.user.role, 'user');
  assert.ok(syncJson.user.consentAcceptedAt);

  // Non-admin user must be blocked from admin endpoints (403)
  const adminRes = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Authorization: `Bearer ${memberToken}` },
  });
  assert.equal(adminRes.status, 403);

  // Data export works for authenticated owner
  const exportRes = await fetch(`${baseUrl}/api/account/export`, {
    headers: { Authorization: `Bearer ${memberToken}` },
  });
  assert.equal(exportRes.status, 200);

  // Self-deletion deletes account from SQLite
  const delRes = await fetch(`${baseUrl}/api/account`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${memberToken}` },
  });
  assert.equal(delRes.status, 200);

  const rowAfterDel = db.prepare('SELECT id FROM users WHERE id = ?').get(memberUid);
  assert.equal(rowAfterDel, undefined);
});

test('Server-side admin verification enforces custom claims, ADMIN_EMAIL, or Firestore admin doc and blocks legacy claim-admin', async () => {
  const previousAdminEmail = process.env.ADMIN_EMAIL;
  const stamp = Date.now();

  const claimUserUid = `fb-claim-admin-${stamp}`;
  const claimUserToken = `mock-claim-admin-token-${stamp}`;
  const envUserUid = `fb-env-admin-${stamp}`;
  const envUserToken = `mock-env-admin-token-${stamp}`;
  const unverifiedEnvUid = `fb-unverified-env-${stamp}`;
  const unverifiedEnvToken = `mock-unverified-env-token-${stamp}`;
  const firestoreAdminUid = `fb-fs-admin-${stamp}`;
  const firestoreAdminToken = `mock-fs-admin-token-${stamp}`;
  const regularUid = `fb-regular-${stamp}`;
  const regularToken = `mock-regular-token-${stamp}`;

  const designatedEmail = `designated-admin-${stamp}@example.com`;

  testTokens.set(claimUserToken, {
    uid: claimUserUid,
    email: `claim-${stamp}@example.com`,
    emailVerified: true,
    name: 'Custom Claim Admin',
    isAdminClaim: true,
  });
  testTokens.set(envUserToken, {
    uid: envUserUid,
    email: designatedEmail,
    emailVerified: true,
    name: 'Env Admin',
  });
  testTokens.set(unverifiedEnvToken, {
    uid: unverifiedEnvUid,
    email: designatedEmail,
    emailVerified: false,
    name: 'Unverified Env Spoof',
  });
  testTokens.set(firestoreAdminToken, {
    uid: firestoreAdminUid,
    email: `fs-admin-${stamp}@example.com`,
    emailVerified: true,
    name: 'Firestore Admin',
  });
  testTokens.set(regularToken, {
    uid: regularUid,
    email: `regular-${stamp}@example.com`,
    emailVerified: true,
    name: 'Regular User',
  });

  testFirestoreAdmins.add(firestoreAdminUid);
  createdUserIds.push(claimUserUid, envUserUid, unverifiedEnvUid, firestoreAdminUid, regularUid);

  try {
    // Legacy claim-admin endpoint must no longer exist
    const legacyClaimRes = await fetch(`${baseUrl}/api/auth/claim-admin`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${regularToken}` },
    });
    assert.equal(legacyClaimRes.status, 404);

    // Unauthenticated verify-session must fail (401)
    const unauthVerify = await fetch(`${baseUrl}/api/admin/verify-session`, { method: 'POST' });
    assert.equal(unauthVerify.status, 401);

    // Standard verified non-admin user must be denied (403) without leaking admin methods and be recorded in audit_logs
    const regularVerify = await fetch(`${baseUrl}/api/admin/verify-session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${regularToken}` },
    });
    assert.equal(regularVerify.status, 403);
    const regularJson = (await regularVerify.json()) as { authorized: boolean; error: string };
    assert.equal(regularJson.authorized, false);
    assert.match(regularJson.error, /This action has been recorded\./);
    assert.doesNotMatch(regularJson.error, /ADMIN_EMAIL|custom claim|Firestore/i);

    const deniedAuditRow = db
      .prepare(
        "SELECT action, target_type, actor_user_id FROM audit_logs WHERE actor_user_id = ? AND action = 'ADMIN_ACCESS_DENIED' ORDER BY created_at DESC LIMIT 1"
      )
      .get(regularUid) as { action: string; target_type: string; actor_user_id: string } | undefined;
    assert.ok(deniedAuditRow);
    assert.equal(deniedAuditRow.action, 'ADMIN_ACCESS_DENIED');
    assert.equal(deniedAuditRow.target_type, 'admin_console');

    // Verified Firebase custom claim succeeds
    const claimVerify = await fetch(`${baseUrl}/api/admin/verify-session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${claimUserToken}` },
    });
    assert.equal(claimVerify.status, 200);
    const claimJson = (await claimVerify.json()) as {
      authorized: boolean;
      verificationMethod: string;
      user: { role: string };
    };
    assert.equal(claimJson.authorized, true);
    assert.equal(claimJson.verificationMethod, 'firebase-custom-claim');
    assert.equal(claimJson.user.role, 'admin');

    // Designated ADMIN_EMAIL succeeds only when emailVerified is true
    process.env.ADMIN_EMAIL = designatedEmail;
    const unverifiedVerify = await fetch(`${baseUrl}/api/admin/verify-session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${unverifiedEnvToken}` },
    });
    assert.equal(unverifiedVerify.status, 403);

    const envVerify = await fetch(`${baseUrl}/api/admin/verify-session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${envUserToken}` },
    });
    assert.equal(envVerify.status, 200);
    const envJson = (await envVerify.json()) as {
      authorized: boolean;
      verificationMethod: string;
      user: { role: string };
    };
    assert.equal(envJson.authorized, true);
    assert.equal(envJson.verificationMethod, 'env-admin-email');
    assert.equal(envJson.user.role, 'admin');

    // Secure Firestore /admins/{uid} verification succeeds
    const fsVerify = await fetch(`${baseUrl}/api/admin/verify-session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${firestoreAdminToken}` },
    });
    assert.equal(fsVerify.status, 200);
    const fsJson = (await fsVerify.json()) as {
      authorized: boolean;
      verificationMethod: string;
      user: { role: string };
    };
    assert.equal(fsJson.authorized, true);
    assert.equal(fsJson.verificationMethod, 'firestore-admin-doc');
    assert.equal(fsJson.user.role, 'admin');
  } finally {
    testFirestoreAdmins.delete(firestoreAdminUid);
    if (previousAdminEmail === undefined) {
      delete process.env.ADMIN_EMAIL;
    } else {
      process.env.ADMIN_EMAIL = previousAdminEmail;
    }
  }
});

test('API responses enforce Cloudflare CDN cache-bypass headers and safe CF-Connecting-IP parsing', async () => {
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.match(healthRes.headers.get('cache-control') || '', /no-store/);
  assert.equal(healthRes.headers.get('cloudflare-cdn-cache-control'), 'no-store');
  assert.equal(healthRes.headers.get('cdn-cache-control'), 'no-store');

  const validReq = {
    headers: { 'cf-ray': '8a12345-SIN', 'cf-connecting-ip': '203.0.113.42' },
    ip: '172.68.1.10',
    socket: { remoteAddress: '172.68.1.10' },
  } as unknown as express.Request;
  assert.equal(getClientIp(validReq), '203.0.113.42');

  const spoofedReq = {
    headers: { 'cf-ray': '8a12345-SIN', 'cf-connecting-ip': 'not-an-ip-address' },
    ip: '172.68.1.10',
    socket: { remoteAddress: '172.68.1.10' },
  } as unknown as express.Request;
  assert.equal(getClientIp(spoofedReq), '172.68.1.10');
});
