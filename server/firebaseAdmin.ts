import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  isAdminClaim?: boolean;
}

export type FirebaseTokenVerifier = (
  idToken: string
) => Promise<VerifiedFirebaseIdentity | null>;

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

let cachedAdminApp: App | null = null;
let cachedConfig: FirebaseAppletConfig | null | undefined;

function readFirebaseConfig(): FirebaseAppletConfig | null {
  if (cachedConfig !== undefined) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    cachedConfig = null;
    return null;
  }
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    const projectId = parsed.projectId?.trim();
    if (!projectId || projectId === 'remixed-project-id') {
      cachedConfig = null;
      return null;
    }
    cachedConfig = {
      projectId,
      firestoreDatabaseId: parsed.firestoreDatabaseId?.trim() || '(default)',
    };
    return cachedConfig;
  } catch {
    cachedConfig = null;
    return null;
  }
}

function getFirebaseAdminApp(): App | null {
  if (cachedAdminApp) return cachedAdminApp;
  const config = readFirebaseConfig();
  if (!config?.projectId) return null;

  cachedAdminApp = getApps().length
    ? getApp()
    : initializeApp({ projectId: config.projectId });
  return cachedAdminApp;
}

export async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseIdentity | null> {
  const adminApp = getFirebaseAdminApp();
  if (!adminApp || !idToken) return null;

  try {
    // Verifying an ID token without checkRevoked requires no IAM permissions and works across projects.
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    if (!decoded.uid || !decoded.email) return null;
    const isAdminClaim = decoded.admin === true || decoded.role === 'admin';
    return {
      uid: decoded.uid,
      email: decoded.email.toLowerCase(),
      emailVerified: Boolean(decoded.email_verified),
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
      isAdminClaim,
    };
  } catch {
    return null;
  }
}

export async function verifyFirestoreAdminDoc(
  uid: string,
  idToken: string
): Promise<boolean> {
  const config = readFirebaseConfig();
  if (!config?.projectId || !uid || !idToken) return false;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return false;

  const databaseId = config.firestoreDatabaseId || '(default)';
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    config.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(uid)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}
