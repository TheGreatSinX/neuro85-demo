import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { initDatabase, db } from '../server/db.ts';
import { createApiRouter } from '../server/routes.ts';
import { DEFAULT_QUESTIONS } from '../src/shared/framework.ts';

let server: http.Server;
let baseUrl = '';
const createdUserIds: string[] = [];
const createdAssessmentIds: string[] = [];

test.before(async () => {
  initDatabase();
  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter());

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
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(uid);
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

test('User registration, login, data export, and non-admin RBAC enforcement work end-to-end', async () => {
  const uniqueEmail = `qa-${Date.now()}@example.com`;
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'QA Researcher',
      email: uniqueEmail,
      password: 'StrongPassword123',
      consentAccepted: true,
    }),
  });
  assert.equal(regRes.status, 201);
  const regJson = (await regRes.json()) as { token: string; user: { id: string; role: string } };
  createdUserIds.push(regJson.user.id);
  assert.equal(regJson.user.role, 'user');

  // Non-admin user must be blocked from admin endpoints (403)
  const adminRes = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Authorization: `Bearer ${regJson.token}` },
  });
  assert.equal(adminRes.status, 403);

  // Data export works for authenticated owner
  const exportRes = await fetch(`${baseUrl}/api/account/export`, {
    headers: { Authorization: `Bearer ${regJson.token}` },
  });
  assert.equal(exportRes.status, 200);

  // Self-deletion deletes account and invalidates token
  const delRes = await fetch(`${baseUrl}/api/account`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${regJson.token}` },
  });
  assert.equal(delRes.status, 200);

  const meAfterDel = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${regJson.token}` },
  });
  assert.equal(meAfterDel.status, 401);
});
