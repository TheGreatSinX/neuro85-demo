import { db } from './db.ts';
import { verifyFirestoreAdminDoc, type VerifiedFirebaseIdentity } from './firebaseAdmin.ts';
import {
  isDesignatedAdminEmail,
  recordAuditLog,
  type AuthenticatedUser,
} from './security.ts';

export type AdminVerificationMethod =
  | 'firebase-custom-claim'
  | 'env-admin-email'
  | 'firestore-admin-doc'
  | 'database-rbac';

export type FirestoreAdminChecker = (uid: string, idToken: string) => Promise<boolean>;

export interface AdminVerificationResult {
  authorized: boolean;
  verificationMethod?: AdminVerificationMethod;
  user?: AuthenticatedUser;
}

export async function verifyServerAdminSession(params: {
  user: AuthenticatedUser;
  identity?: VerifiedFirebaseIdentity;
  rawIdToken?: string;
  checkFirestoreAdmin?: FirestoreAdminChecker;
}): Promise<AdminVerificationResult> {
  const { user, identity, rawIdToken } = params;
  const emailVerified = identity ? identity.emailVerified : true;

  if (!emailVerified) {
    return { authorized: false };
  }

  let method: AdminVerificationMethod | undefined;

  if (identity?.isAdminClaim) {
    method = 'firebase-custom-claim';
  } else if (isDesignatedAdminEmail(user.email, emailVerified)) {
    method = 'env-admin-email';
  } else if (user.role === 'admin') {
    method = 'database-rbac';
  } else if (rawIdToken) {
    const checker = params.checkFirestoreAdmin ?? verifyFirestoreAdminDoc;
    const hasAdminDoc = await checker(identity?.uid ?? user.id, rawIdToken);
    if (hasAdminDoc) {
      method = 'firestore-admin-doc';
    }
  }

  if (!method) {
    return { authorized: false };
  }

  let updatedUser = user;
  if (user.role !== 'admin') {
    const now = new Date().toISOString();
    db.prepare("UPDATE users SET role = 'admin', updated_at = ? WHERE id = ?").run(now, user.id);
    updatedUser = { ...user, role: 'admin' };
    recordAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'ADMIN_ROLE_VERIFIED',
      targetType: 'user',
      targetId: user.id,
      details: { method },
    });
  }

  return {
    authorized: true,
    verificationMethod: method,
    user: updatedUser,
  };
}
