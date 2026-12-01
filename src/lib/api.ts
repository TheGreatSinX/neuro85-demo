import type {
  AssessmentComputationResult,
  AssessmentQuestion,
  DimensionDefinition,
  ScoringConfig,
} from '../shared/framework.ts';
import type { ProfileOverride } from '../shared/profiles64.ts';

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
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.assessmentSecret) {
    headers['X-Assessment-Secret'] = options.assessmentSecret;
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(res.status, String(data.error || 'Request failed.'));
  }
  return data as T;
}
