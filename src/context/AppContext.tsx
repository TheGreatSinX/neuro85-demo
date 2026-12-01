import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_DIMENSIONS,
  DEFAULT_QUESTIONS,
  DEFAULT_SCORING_CONFIG,
  type AssessmentQuestion,
  type DimensionDefinition,
  type ScoringConfig,
} from '../shared/framework.ts';
import type { ProfileOverride } from '../shared/profiles64.ts';
import {
  apiRequest,
  type FrameworkPayload,
  type StoredAssessmentResponse,
  type UserProfile,
} from '../lib/api.ts';
import {
  signInWithGooglePopup,
  signOutFirebase,
  subscribeToIdTokenChanges,
} from '../lib/firebase.ts';

interface AppContextValue {
  currentPath: string;
  navigate: (path: string) => void;
  user: UserProfile | null;
  authToken: string | null;
  authLoading: boolean;
  setSession: (token: string | null, user: UserProfile | null) => void;
  signInWithGoogle: (consentAccepted?: boolean) => Promise<UserProfile>;
  logout: () => Promise<void>;
  dimensions: DimensionDefinition[];
  questions: AssessmentQuestion[];
  scoringConfig: ScoringConfig;
  profileOverrides: Record<string, ProfileOverride>;
  siteSettings: Record<string, string>;
  frameworkLoading: boolean;
  refreshFramework: () => Promise<void>;
  guestResults: Record<string, StoredAssessmentResponse>;
  saveGuestResult: (record: StoredAssessmentResponse) => void;
  latestGuestAssessmentId: string | null;
}

const AppContext = createContext<AppContextValue | null>(null);

function updateDocumentMeta(path: string): void {
  let title = 'Neuro85 — 64-Type Personality Assessment & Behavioral Explorer';
  let robots = 'index, follow';

  if (path.startsWith('/assessment')) {
    title = 'Personality Assessment — Neuro85';
  } else if (path.startsWith('/results/') || path.startsWith('/shared/')) {
    title = 'Personality Report — Neuro85';
    robots = 'noindex, nofollow';
  } else if (path.startsWith('/types/')) {
    const code = path.replace('/types/', '').toUpperCase();
    title = `${code} Personality Profile — Neuro85`;
  } else if (path.startsWith('/types')) {
    title = '64 Personality Types Directory — Neuro85';
  } else if (path.startsWith('/compatibility')) {
    title = 'Personality Compatibility Explorer — Neuro85';
  } else if (path.startsWith('/methodology')) {
    title = 'Psychometric Methodology & Ethics — Neuro85';
  } else if (path.startsWith('/account')) {
    title = 'Account & Saved Reports — Neuro85';
    robots = 'noindex, nofollow';
  } else if (path.startsWith('/admin')) {
    title = 'Administration — Neuro85';
    robots = 'noindex, nofollow';
  } else if (path.startsWith('/privacy')) {
    title = 'Privacy Policy — Neuro85';
  } else if (path.startsWith('/terms')) {
    title = 'Terms of Use — Neuro85';
  } else if (path.startsWith('/disclaimer')) {
    title = 'Ethical & Psychological Disclaimer — Neuro85';
  } else if (path.startsWith('/contact')) {
    title = 'Contact & Feedback — Neuro85';
  }

  document.title = title;
  let robotsMeta = document.querySelector('meta[name="robots"]');
  if (!robotsMeta) {
    robotsMeta = document.createElement('meta');
    robotsMeta.setAttribute('name', 'robots');
    document.head.appendChild(robotsMeta);
  }
  robotsMeta.setAttribute('content', robots);
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname || '/');
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [dimensions, setDimensions] = useState<DimensionDefinition[]>(DEFAULT_DIMENSIONS);
  const [questions, setQuestions] = useState<AssessmentQuestion[]>(DEFAULT_QUESTIONS);
  const [scoringConfig, setScoringConfig] = useState<ScoringConfig>(DEFAULT_SCORING_CONFIG);
  const [profileOverrides, setProfileOverrides] = useState<Record<string, ProfileOverride>>({});
  const [siteSettings, setSiteSettings] = useState<Record<string, string>>({
    platformName: 'Neuro85',
    privacyJurisdictionNotice:
      'Aligned with RA 10173 (Philippine Data Privacy Act of 2012) and privacy-by-design data minimization.',
    announcementBanner: '',
    allowGuestAssessments: 'true',
  });
  const [frameworkLoading, setFrameworkLoading] = useState<boolean>(true);
  const [guestResults, setGuestResults] = useState<Record<string, StoredAssessmentResponse>>({});
  const [latestGuestAssessmentId, setLatestGuestAssessmentId] = useState<string | null>(null);

  const navigate = useCallback((path: string) => {
    const clean = path.startsWith('/') ? path : `/${path}`;
    if (clean !== window.location.pathname + window.location.search) {
      window.history.pushState({}, '', clean);
    }
    setCurrentPath(clean.split('?')[0]);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handlePop = () => {
      setCurrentPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  useEffect(() => {
    updateDocumentMeta(currentPath);
  }, [currentPath]);

  const refreshFramework = useCallback(async () => {
    setFrameworkLoading(true);
    try {
      const data = await apiRequest<FrameworkPayload>('/api/framework');
      if (data.dimensions?.length) setDimensions(data.dimensions);
      if (data.questions?.length) setQuestions(data.questions);
      if (data.scoringConfig) setScoringConfig(data.scoringConfig);
      if (data.profileOverrides) setProfileOverrides(data.profileOverrides);
      if (data.siteSettings) setSiteSettings(data.siteSettings);
    } catch {
      // Fall back gracefully to bundled default framework definitions
    } finally {
      setFrameworkLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshFramework();
  }, [refreshFramework]);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeToIdTokenChanges((fbUser) => {
      void (async () => {
        if (!fbUser) {
          if (active) {
            setAuthToken(null);
            setUser(null);
            setAuthLoading(false);
          }
          return;
        }
        try {
          const idToken = await fbUser.getIdToken();
          const synced = await apiRequest<{ user: UserProfile }>('/api/auth/firebase-sync', {
            method: 'POST',
            token: idToken,
            body: {},
          });
          if (active) {
            setAuthToken(idToken);
            setUser(synced.user);
          }
        } catch {
          if (active) {
            setAuthToken(null);
            setUser(null);
          }
        } finally {
          if (active) setAuthLoading(false);
        }
      })();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const setSession = useCallback((token: string | null, nextUser: UserProfile | null) => {
    setAuthToken(token);
    setUser(nextUser);
  }, []);

  const signInWithGoogle = useCallback(async (consentAccepted = true): Promise<UserProfile> => {
    const fbUser = await signInWithGooglePopup();
    const idToken = await fbUser.getIdToken();
    const synced = await apiRequest<{ user: UserProfile }>('/api/auth/firebase-sync', {
      method: 'POST',
      token: idToken,
      body: { consentAccepted },
    });
    setAuthToken(idToken);
    setUser(synced.user);
    return synced.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await signOutFirebase();
      if (authToken) {
        await apiRequest('/api/auth/logout', { method: 'POST', token: authToken });
      }
    } catch {
      // Ignore network errors during logout cleanup
    }
    setAuthToken(null);
    setUser(null);
  }, [authToken]);

  const saveGuestResult = useCallback((record: StoredAssessmentResponse) => {
    setGuestResults((prev) => ({ ...prev, [record.id]: record }));
    setLatestGuestAssessmentId(record.id);
  }, []);

  return (
    <AppContext.Provider
      value={{
        currentPath,
        navigate,
        user,
        authToken,
        authLoading,
        setSession,
        signInWithGoogle,
        logout,
        dimensions,
        questions,
        scoringConfig,
        profileOverrides,
        siteSettings,
        frameworkLoading,
        refreshFramework,
        guestResults,
        saveGuestResult,
        latestGuestAssessmentId,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
