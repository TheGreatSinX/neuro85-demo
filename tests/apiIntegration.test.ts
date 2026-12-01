import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { initDatabase, db } from '../server/db.ts';
import { createApiRouter } from '../server/routes.ts';
import type { VerifiedFirebaseIdentity } from '../server/firebaseAdmin.ts';
import { DEFAULT_QUESTIONS } from '../src/shared/framework.ts';

let server: http.Server;
let baseUrl = '';
const createdUserIds: string[] = [];
const createdAssessmentIds: string[] = [];

const testTokens = new Map<string, VerifiedFirebaseIdentity>();

test.before(async () => {
  initDatabase();
  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createApiRouter({
      verifyIdToken: async (idToken: string) => testTokens.get(idToken) ?? null,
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

test('First-run admin claim requires verified authentication and locks once claimed', async () => {
  const adminUid = `fb-admin-${Date.now()}`;
  const adminToken = `mock-admin-token-${Date.now()}`;
  const secondUid = `fb-second-${Date.now()}`;
  const secondToken = `mock-second-token-${Date.now()}`;

  testTokens.set(adminToken, {
    uid: adminUid,
    email: `admin-${Date.now()}@example.com`,
    emailVerified: true,
    name: 'Initial Admin',
  });
  testTokens.set(secondToken, {
    uid: secondUid,
    email: `second-${Date.now()}@example.com`,
    emailVerified: true,
    name: 'Second User',
  });
  createdUserIds.push(adminUid, secondUid);

  const existingFirebaseAdmins = (
    db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin' AND firebase_uid IS NOT NULL").get() as {
      count: number;
    }
  ).count;

  if (existingFirebaseAdmins === 0) {
    // Unauthenticated claim must fail (401)
    const unauthClaim = await fetch(`${baseUrl}/api/auth/claim-admin`, { method: 'POST' });
    assert.equal(unauthClaim.status, 401);

    // First authenticated user claims admin
    const claimRes = await fetch(`${baseUrl}/api/auth/claim-admin`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(claimRes.status, 200);

    // Second user attempting to claim admin is blocked (403)
    const secondClaim = await fetch(`${baseUrl}/api/auth/claim-admin`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${secondToken}` },
    });
    assert.equal(secondClaim.status, 403);
  }
});
