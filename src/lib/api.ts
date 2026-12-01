import type {
  AssessmentComputationResult,
  AssessmentQuestion,
  DimensionDefinition,
  ScoringConfig,
} from '../shared/framework.ts';
import type { ProfileOverride } from '../shared/profiles64.ts';
import { getFreshFirebaseIdToken } from './firebase.ts';
import { handleStaticFallbackRequest } from './staticFallback.ts';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  consentAcceptedAt: string | null;
  createdAt: string;
}

export interface FrameworkPayload {
  dimensions: DimensionDefinition[];
  questions: AssessmentQuestion[];
  scoringConfig: ScoringConfig;
  profileOverrides: Record<string, ProfileOverride>;
  siteSettings: Record<string, string>;
}

export interface StoredAssessmentResponse {
  id: string;
  userId?: string | null;
  accessSecret?: string;
  isShared: boolean;
  shareToken?: string | null;
  createdAt: string;
  result: AssessmentComputationResult;
}

export interface AssessmentHistoryItem {
  id: string;
  versionId: string;
  resultCode: string;
  clusterId: string;
  clarityIndex: number;
  isShared: boolean;
  shareToken: string | null;
  createdAt: string;
}

export interface AdminOverviewPayload {
  stats: {
    totalAssessments: number;
    totalUsers: number;
    openFeedback: number;
    activeQuestionsCount: number;
    clusterBreakdown: Array<{ clusterId: string; count: number }>;
    topTypes: Array<{ code: string; count: number }>;
  };
  questions: AssessmentQuestion[];
  dimensions: DimensionDefinition[];
  scoringConfig: ScoringConfig;
  profileOverrides: Record<string, ProfileOverride>;
  siteSettings: Record<string, string>;
  users: Array<{
    id: string;
    email: string;
    name: string;
    role: 'user' | 'admin';
    createdAt: string;
  }>;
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
}

let staticPreviewDetected = false;

export function isStaticPreviewMode(): boolean {
  return staticPreviewDetected;
}

class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    token?: string | null;
    assessmentSecret?: string | null;
  } = {}
): Promise<T> {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  let bearerToken = options.token ?? null;
  if (bearerToken) {
    const fresh = await getFreshFirebaseIdToken().catch(() => null);
    if (fresh) bearerToken = fresh;
  }

  if (staticPreviewDetected) {
    return handleStaticFallbackRequest<T>(cleanPath, { ...options, token: bearerToken });
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (bearerToken) {
    headers['Authorization'] = `Bearer ${bearerToken}`;
  }
  if (options.assessmentSecret) {
    headers['X-Assessment-Secret'] = options.assessmentSecret;
  }

  const res = await fetch(cleanPath, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  // If a static preview host responds with 405 Method Not Allowed or HTML SPA fallback
  // instead of Express JSON, switch cleanly to the in-browser development sandbox.
  if (res.status === 405 || !isJson) {
    staticPreviewDetected = true;
    return handleStaticFallbackRequest<T>(cleanPath, { ...options, token: bearerToken });
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(res.status, String(data.error || 'Request failed.'));
  }
  return data as T;
}
