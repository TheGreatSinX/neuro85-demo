import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export type FirebaseTokenVerifier = (
  idToken: string
) => Promise<VerifiedFirebaseIdentity | null>;

interface FirebaseAppletConfig {
  projectId?: string;
}

let cachedAdminApp: App | null = null;

function readConfiguredProjectId(): string | null {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) return null;
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    const projectId = parsed.projectId?.trim();
    if (!projectId || projectId === 'remixed-project-id') return null;
    return projectId;
  } catch {
    return null;
  }
}

function getFirebaseAdminApp(): App | null {
  if (cachedAdminApp) return cachedAdminApp;
  const projectId = readConfiguredProjectId();
  if (!projectId) return null;

  cachedAdminApp = getApps().length
    ? getApp()
    : initializeApp({ projectId });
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
    return {
      uid: decoded.uid,
      email: decoded.email.toLowerCase(),
      emailVerified: Boolean(decoded.email_verified),
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
    };
  } catch {
    return null;
  }
}
