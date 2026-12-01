import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const rootDir = process.cwd();
const envPath = path.join(rootDir, '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, override: false });
}

const EMAIL_PATTERN = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

function resolveConfiguredAdminEmail() {
  const raw = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!raw) {
    return null;
  }
  if (raw.length > 254 || raw.includes("'") || raw.includes('"') || raw.includes('\\') || !EMAIL_PATTERN.test(raw)) {
    throw new Error('ADMIN_EMAIL must be a valid email address without quotes or backslashes.');
  }
  return raw;
}

export function buildFirestoreRules(adminEmail) {
  const configuredAdminCheck = adminEmail
    ? `isVerifiedUser()
        && request.auth.token.email is string
        && request.auth.token.email.lower() == '${adminEmail}';`
    : 'false;';

  return `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Global fail-closed default deny catch-all
    match /{document=**} {
      allow read, write: if false;
    }

    function isValidId(id) {
      return id is string && id.size() >= 1 && id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\\\-]+$');
    }

    function incoming() {
      return request.resource.data;
    }

    function existing() {
      return resource.data;
    }

    function isSignedIn() {
      return request.auth != null;
    }

    function isVerifiedUser() {
      return isSignedIn() && request.auth.token.email_verified == true;
    }

    // Derived from process.env.ADMIN_EMAIL via scripts/generate-firestore-rules.mjs (fails closed when unset)
    function isConfiguredAdminEmail() {
      return ${configuredAdminCheck}
    }

    function isValidAssessment(data, assessmentId) {
      return data.keys().hasAll([
          'id',
          'userId',
          'versionId',
          'resultCode',
          'clusterId',
          'clarityIndex',
          'isShared',
          'createdAt'
        ])
        && data.keys().hasOnly([
          'id',
          'userId',
          'versionId',
          'resultCode',
          'clusterId',
          'clarityIndex',
          'isShared',
          'createdAt',
          'updatedAt'
        ])
        && data.id is string
        && data.id == assessmentId
        && isValidId(data.id)
        && data.userId is string
        && isValidId(data.userId)
        && data.versionId is string
        && data.versionId.size() >= 1
        && data.versionId.size() <= 64
        && data.resultCode is string
        && data.resultCode.size() == 6
        && data.resultCode.matches('^[A-Z]{6}$')
        && data.clusterId is string
        && data.clusterId.size() >= 1
        && data.clusterId.size() <= 64
        && data.clarityIndex is number
        && data.clarityIndex >= 0
        && data.clarityIndex <= 100
        && data.isShared is bool
        && data.createdAt is timestamp
        && (!('updatedAt' in data) || data.updatedAt is timestamp);
    }

    // Users can only read their own assessment documents; administrative access is restricted to the designated ADMIN_EMAIL.
    match /assessments/{assessmentId} {
      allow get: if isValidId(assessmentId)
        && isVerifiedUser()
        && (existing().userId == request.auth.uid || isConfiguredAdminEmail());

      allow list: if isVerifiedUser()
        && (existing().userId == request.auth.uid || isConfiguredAdminEmail());

      allow create: if isValidId(assessmentId)
        && isVerifiedUser()
        && isValidAssessment(incoming(), assessmentId)
        && incoming().userId == request.auth.uid
        && incoming().createdAt == request.time
        && (!('updatedAt' in incoming()) || incoming().updatedAt == request.time);

      allow update: if isValidId(assessmentId)
        && isVerifiedUser()
        && isValidAssessment(incoming(), assessmentId)
        && incoming().userId == existing().userId
        && incoming().id == existing().id
        && incoming().createdAt == existing().createdAt
        && incoming().updatedAt == request.time
        && (
          (existing().userId == request.auth.uid
            && incoming().diff(existing()).affectedKeys().hasOnly(['isShared', 'updatedAt']))
          || (isConfiguredAdminEmail()
            && incoming().diff(existing()).affectedKeys().hasOnly([
              'isShared',
              'updatedAt',
              'versionId',
              'resultCode',
              'clusterId',
              'clarityIndex'
            ]))
        );

      allow delete: if isValidId(assessmentId)
        && isVerifiedUser()
        && (existing().userId == request.auth.uid || isConfiguredAdminEmail());
    }

    // Read-only server-verified admin records keyed by UID; no client writes or collection listing allowed.
    match /admins/{adminId} {
      allow get: if isValidId(adminId)
        && isVerifiedUser()
        && (request.auth.uid == adminId || isConfiguredAdminEmail());
      allow list: if false;
      allow create, update, delete: if false;
    }
  }
}
`;
}

const adminEmail = resolveConfiguredAdminEmail();
const rulesText = buildFirestoreRules(adminEmail);
const outputPath = path.join(rootDir, 'firestore.rules');
fs.writeFileSync(outputPath, rulesText, 'utf8');
console.log(
  adminEmail
    ? 'Generated firestore.rules with ADMIN_EMAIL restriction from environment.'
    : 'Generated firestore.rules in fail-closed admin mode (ADMIN_EMAIL is not set).'
);
