import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  Lock,
  Plus,
  Settings,
  ShieldAlert,
  Sliders,
  Trash2,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext.tsx';
import {
  apiRequest,
  isStaticPreviewMode,
  type AdminOverviewPayload,
  type UserProfile,
} from '../lib/api.ts';
import {
  CLUSTER_CATALOG,
  type ClusterId,
  type DimensionId,
  type TieBreakerMode,
} from '../shared/framework.ts';
import { ALL_CODES_64, getProfileByCode } from '../shared/profiles64.ts';

type AdminTab = 'overview' | 'questions' | 'scoring' | 'profiles' | 'users' | 'audit';

export const AdminPage: React.FC = () => {
  const { user, authToken, authLoading, setSession, signInWithGoogle, refreshFramework, navigate } = useApp();

  const [adminStatus, setAdminStatus] = useState<{
    hasAdmin: boolean;
    envPasscodeConfigured: boolean;
  } | null>(null);
  const [claimPasscode, setClaimPasscode] = useState('');
  const [signInBusy, setSignInBusy] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);

  // Dashboard state
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // New question form
  const [newQPrompt, setNewQPrompt] = useState('');
  const [newQDim, setNewQDim] = useState<DimensionId>('energy');
  const [newQPolarity, setNewQPolarity] = useState<'positive' | 'negative'>('positive');
  const [newQWeight, setNewQWeight] = useState(1);

  // Scoring form
  const [versionId, setVersionId] = useState('');
  const [versionName, setVersionName] = useState('');
  const [threshold, setThreshold] = useState(50);
  const [tieBreaker, setTieBreaker] = useState<TieBreakerMode>('primary-item');
  const [likertPoints, setLikertPoints] = useState<5 | 7>(7);

  // Profile editor
  const [selectedCode, setSelectedCode] = useState('OALSDV');
  const [profName, setProfName] = useState('');
  const [profTagline, setProfTagline] = useState('');
  const [profOverview, setProfOverview] = useState('');

  // Settings form
  const [siteName, setSiteName] = useState('Neuro85');
  const [privacyNotice, setPrivacyNotice] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [allowGuests, setAllowGuests] = useState<'true' | 'false'>('true');

  const loadOverview = useCallback(async () => {
    if (!authToken || user?.role !== 'admin') return;
    setLoading(true);
    setErrMsg(null);
    try {
      const res = await apiRequest<AdminOverviewPayload>('/api/admin/overview', {
        token: authToken,
      });
      setData(res);
      setVersionId(res.scoringConfig.versionId);
      setVersionName(res.scoringConfig.versionName);
      setThreshold(res.scoringConfig.threshold);
      setTieBreaker(res.scoringConfig.tieBreaker);
      setLikertPoints(res.scoringConfig.likertPoints);
      setSiteName(res.siteSettings.platformName || 'Neuro85');
      setPrivacyNotice(res.siteSettings.privacyJurisdictionNotice || '');
      setAnnouncement(res.siteSettings.announcementBanner || '');
      setAllowGuests(res.siteSettings.allowGuestAssessments === 'false' ? 'false' : 'true');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, [authToken, user]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!data) return;
    const base = getProfileByCode(selectedCode, data.profileOverrides[selectedCode]);
    setProfName(base.archetypeName);
    setProfTagline(base.tagline);
    setProfOverview(base.sections.overview);
  }, [selectedCode, data]);

  useEffect(() => {
    void apiRequest<{ hasAdmin: boolean; envPasscodeConfigured: boolean }>('/api/auth/admin-status')
      .then(setAdminStatus)
      .catch(() => setAdminStatus({ hasAdmin: true, envPasscodeConfigured: false }));
  }, []);

  const handleGoogleAdminSignIn = async () => {
    setSignInBusy(true);
    setSignInError(null);
    try {
      await signInWithGoogle(true);
    } catch (err) {
      setSignInError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSignInBusy(false);
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setSignInBusy(true);
    setSignInError(null);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/claim-admin', {
        method: 'POST',
        token: authToken,
        body: { passcode: claimPasscode || undefined },
      });
      setSession(authToken, res.user);
      setAdminStatus({
        hasAdmin: true,
        envPasscodeConfigured: Boolean(adminStatus?.envPasscodeConfigured),
      });
    } catch (err) {
      setSignInError(err instanceof Error ? err.message : 'Unable to claim administrator access.');
    } finally {
      setSignInBusy(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-16">
        <div className="h-56 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    const canClaimAdmin = Boolean(
      user && adminStatus && (!adminStatus.hasAdmin || adminStatus.envPasscodeConfigured)
    );
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-14 space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto text-slate-700">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {canClaimAdmin ? 'Initialize Administrator Access' : 'Administrator Access Required'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {!user
              ? 'Sign in with your Google account to access or initialize the Neuro85 administration console.'
              : canClaimAdmin
              ? `Signed in as ${user.email}. No administrator has been configured yet—claim the initial administrator role below.`
              : `Signed in as ${user.email}, which does not hold administrator privileges.`}
          </p>

          {signInError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 text-left">
              {signInError}
            </div>
          )}

          {!user ? (
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <button
                type="button"
                disabled={signInBusy}
                onClick={() => void handleGoogleAdminSignIn()}
                className="inline-flex items-center justify-center gap-2.5 px-5 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                {signInBusy ? 'Signing in...' : 'Sign in with Google'}
              </button>
            </div>
          ) : canClaimAdmin ? (
            <form onSubmit={handleClaimAdmin} className="space-y-3 text-left pt-1">
              {adminStatus?.envPasscodeConfigured && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Server Setup Passcode (ADMIN_PASSCODE)
                  </label>
                  <input
                    type="password"
                    required
                    value={claimPasscode}
                    onChange={(e) => setClaimPasscode(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={signInBusy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                {signInBusy ? 'Claiming Role...' : 'Claim Administrator Role'}
              </button>
            </form>
          ) : (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => navigate('/account')}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Return to Account Workspace
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setErrMsg(null);
    setBannerMsg(null);
    try {
      await apiRequest('/api/admin/questions', {
        method: 'POST',
        token: authToken,
        body: {
          prompt: newQPrompt,
          dimensionId: newQDim,
          polarity: newQPolarity,
          weight: Number(newQWeight),
          active: true,
          isAnchor: false,
        },
      });
      setNewQPrompt('');
      setBannerMsg('Question added and active assessment bank updated.');
      await loadOverview();
      await refreshFramework();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to add question.');
    }
  };

  const handleToggleQuestion = async (id: string, currentActive: boolean) => {
    if (!authToken) return;
    try {
      await apiRequest(`/api/admin/questions/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        token: authToken,
        body: { active: !currentActive },
      });
      await loadOverview();
      await refreshFramework();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to update question.');
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    if (!authToken) return;
    try {
      await apiRequest(`/api/admin/questions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        token: authToken,
      });
      await loadOverview();
      await refreshFramework();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to delete question.');
    }
  };

  const handleSaveScoring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setErrMsg(null);
    setBannerMsg(null);
    try {
      await apiRequest('/api/admin/scoring-config', {
        method: 'PATCH',
        token: authToken,
        body: { versionId, versionName, threshold: Number(threshold), tieBreaker, likertPoints },
      });
      setBannerMsg('Scoring configuration and version updated.');
      await loadOverview();
      await refreshFramework();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to save scoring configuration.');
    }
  };

  const handleSaveProfileOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setErrMsg(null);
    setBannerMsg(null);
    try {
      await apiRequest(`/api/admin/profiles/${encodeURIComponent(selectedCode)}`, {
        method: 'PUT',
        token: authToken,
        body: {
          archetypeName: profName,
          tagline: profTagline,
          overview: profOverview,
        },
      });
      setBannerMsg(`Profile ${selectedCode} updated across directory and reports.`);
      await loadOverview();
      await refreshFramework();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to update profile.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setErrMsg(null);
    setBannerMsg(null);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        token: authToken,
        body: {
          platformName: siteName,
          privacyJurisdictionNotice: privacyNotice,
          announcementBanner: announcement,
          allowGuestAssessments: allowGuests,
        },
      });
      setBannerMsg('Website settings saved.');
      await loadOverview();
      await refreshFramework();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const handleRoleToggle = async (targetUserId: string, nextRole: 'user' | 'admin') => {
    if (!authToken) return;
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(targetUserId)}/role`, {
        method: 'PATCH',
        token: authToken,
        body: { role: nextRole },
      });
      await loadOverview();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Role update failed.');
    }
  };

  const handleFeedbackStatus = async (fbId: string, status: 'open' | 'reviewed' | 'resolved') => {
    if (!authToken) return;
    try {
      await apiRequest(`/api/admin/feedback/${encodeURIComponent(fbId)}`, {
        method: 'PATCH',
        token: authToken,
        body: { status },
      });
      await loadOverview();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Feedback status update failed.');
    }
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'questions', label: 'Questions', icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'scoring', label: 'Scoring & Dimensions', icon: <Sliders className="w-4 h-4" /> },
    { id: 'profiles', label: '64 Profiles', icon: <ShieldAlert className="w-4 h-4" /> },
    { id: 'users', label: 'Users & Feedback', icon: <Users className="w-4 h-4" /> },
    { id: 'audit', label: 'Audit & Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const clusterChartData = (data?.stats.clusterBreakdown || []).map((c) => ({
    name: CLUSTER_CATALOG[c.clusterId as ClusterId]?.name || c.clusterId,
    count: c.count,
  }));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="text-xs font-medium text-blue-700">Role-Based Administration</div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Neuro85 Administration Console
          </h1>
        </div>
        <div className="text-xs text-slate-500">
          Signed in as <strong className="text-slate-900">{user.email}</strong>
        </div>
      </div>

      {isStaticPreviewMode() && (
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
          Static Preview Mode: Changes made here are simulated in browser memory because this URL is serving static files without the Express/SQLite server.
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
              tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {bannerMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          {bannerMsg}
        </div>
      )}
      {errMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {errMsg}
        </div>
      )}

      {loading && !data ? (
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : data ? (
        <>
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Completed Assessments', val: data.stats.totalAssessments },
                  { label: 'Active Questions', val: data.stats.activeQuestionsCount },
                  { label: 'Registered Accounts', val: data.stats.totalUsers },
                  { label: 'Open Feedback', val: data.stats.openFeedback },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-5">
                    <div className="text-xs text-slate-500">{kpi.label}</div>
                    <div className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1">
                      {kpi.val}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Aggregate Cluster Distribution
                  </h2>
                  {clusterChartData.length === 0 ? (
                    <p className="text-xs text-slate-500 py-10 text-center">
                      No completed assessments recorded yet.
                    </p>
                  ) : (
                    <div className="h-60 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={clusterChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                          <Tooltip />
                          <Bar dataKey="count" fill="#1D4ED8" radius={[4, 4, 0, 0]} barSize={36} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Top Observed Profiles
                  </h2>
                  {data.stats.topTypes.length === 0 ? (
                    <p className="text-xs text-slate-500">No assessment data yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {data.stats.topTypes.map((t) => (
                        <div key={t.code} className="py-2.5 flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-slate-900">{t.code}</span>
                          <span className="tabular-nums text-slate-600">{t.count} results</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'questions' && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddQuestion}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <h2 className="font-display text-base font-bold text-slate-900">
                  Add Assessment Question
                </h2>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Neutral Statement Prompt
                  </label>
                  <input
                    type="text"
                    required
                    minLength={10}
                    value={newQPrompt}
                    onChange={(e) => setNewQPrompt(e.target.value)}
                    placeholder="e.g., I prefer confirming project criteria before drafting solutions."
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Dimension</label>
                    <select
                      value={newQDim}
                      onChange={(e) => setNewQDim(e.target.value as DimensionId)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {data.dimensions.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Polarity</label>
                    <select
                      value={newQPolarity}
                      onChange={(e) => setNewQPolarity(e.target.value as 'positive' | 'negative')}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="positive">Positive (Pole A)</option>
                      <option value="negative">Reverse-Scored (Pole B)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Weight</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.5"
                      max="3"
                      value={newQWeight}
                      onChange={(e) => setNewQWeight(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Question
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Question Bank ({data.questions.filter((q) => q.active).length} active / {data.questions.length} total)
                  </h2>
                </div>
                <div className="divide-y divide-slate-200">
                  {data.questions.map((q) => (
                    <div key={q.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-xs font-mono text-slate-500 tabular-nums">
                          #{q.orderIndex} · {q.dimensionId} · {q.polarity === 'positive' ? 'Pole A (+)' : 'Reverse (-)'} · weight {q.weight}
                        </div>
                        <p className={`text-sm ${q.active ? 'text-slate-900' : 'text-slate-400 line-through'}`}>
                          {q.prompt}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleQuestion(q.id, q.active)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                            q.active
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-slate-100 border-slate-200 text-slate-600'
                          }`}
                        >
                          {q.active ? 'Active' : 'Disabled'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete question ${q.orderIndex}`}
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="p-2 text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'scoring' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleSaveScoring}
                className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit"
              >
                <h2 className="font-display text-base font-bold text-slate-900">
                  Scoring & Assessment Version
                </h2>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Version ID</label>
                  <input
                    type="text"
                    required
                    value={versionId}
                    onChange={(e) => setVersionId(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Version Name</label>
                  <input
                    type="text"
                    required
                    value={versionName}
                    onChange={(e) => setVersionName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Pole A Classification Threshold (%)
                  </label>
                  <input
                    type="number"
                    min={35}
                    max={65}
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Exact-Tie Resolution Rule
                  </label>
                  <select
                    value={tieBreaker}
                    onChange={(e) => setTieBreaker(e.target.value as TieBreakerMode)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="primary-item">Primary Anchor Item Direction</option>
                    <option value="pole-a">Default to Pole A</option>
                    <option value="pole-b">Default to Pole B</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Likert Scale</label>
                  <select
                    value={likertPoints}
                    onChange={(e) => setLikertPoints(Number(e.target.value) === 5 ? 5 : 7)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value={7}>7-Point Scale</option>
                    <option value={5}>5-Point Scale</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  Save Scoring Rules
                </button>
              </form>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Configured Behavioral Dimensions
                </h2>
                <div className="divide-y divide-slate-200">
                  {data.dimensions.map((d) => (
                    <div key={d.id} className="py-3.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-bold text-slate-900">{d.name}</span>
                        <span className="font-mono text-xs text-blue-700">
                          {d.poleACode} ({d.poleALabel}) / {d.poleBCode} ({d.poleBLabel})
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{d.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'profiles' && (
            <form
              onSubmit={handleSaveProfileOverride}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-2xl"
            >
              <h2 className="font-display text-base font-bold text-slate-900">
                Customize Any of the 64 Personality Profiles
              </h2>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Select Profile Code</label>
                <select
                  value={selectedCode}
                  onChange={(e) => setSelectedCode(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                >
                  {ALL_CODES_64.map((c) => {
                    const p = getProfileByCode(c, data.profileOverrides[c]);
                    return (
                      <option key={c} value={c}>
                        {c} — {p.archetypeName}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Archetype Name</label>
                <input
                  type="text"
                  required
                  value={profName}
                  onChange={(e) => setProfName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Tagline</label>
                <input
                  type="text"
                  required
                  value={profTagline}
                  onChange={(e) => setProfTagline(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Overview Narrative</label>
                <textarea
                  rows={4}
                  required
                  value={profOverview}
                  onChange={(e) => setProfOverview(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Save Profile Customization
              </button>
            </form>
          )}

          {tab === 'users' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Registered Accounts ({data.users.length})
                  </h2>
                </div>
                <div className="divide-y divide-slate-200">
                  {data.users.map((u) => (
                    <div key={u.id} className="px-6 py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{u.name}</div>
                        <div className="text-xs text-slate-500 truncate">{u.email}</div>
                      </div>
                      <button
                        type="button"
                        disabled={u.id === user.id}
                        onClick={() => handleRoleToggle(u.id, u.role === 'admin' ? 'user' : 'admin')}
                        className="px-3 py-1 text-xs font-semibold rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        {u.role === 'admin' ? 'Admin' : 'Member'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Submitted Feedback ({data.feedbackItems.length})
                  </h2>
                </div>
                {data.feedbackItems.length === 0 ? (
                  <p className="p-6 text-xs text-slate-500">No feedback messages submitted yet.</p>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {data.feedbackItems.map((f) => (
                      <div key={f.id} className="px-6 py-4 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">
                            {f.category} · {f.email || 'Anonymous'}
                          </span>
                          <select
                            value={f.status}
                            onChange={(e) =>
                              handleFeedbackStatus(f.id, e.target.value as 'open' | 'reviewed' | 'resolved')
                            }
                            className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          >
                            <option value="open">Open</option>
                            <option value="reviewed">Reviewed</option>
                            <option value="resolved">Resolved</option>
                          </select>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">{f.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleSaveSettings}
                className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit"
              >
                <h2 className="font-display text-base font-bold text-slate-900">
                  Website & Privacy Settings
                </h2>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Platform Name</label>
                  <input
                    type="text"
                    required
                    value={siteName}
                    onChange={(e) => setSiteName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Jurisdiction Privacy Notice
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={privacyNotice}
                    onChange={(e) => setPrivacyNotice(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Top Announcement Banner (optional)
                  </label>
                  <input
                    type="text"
                    value={announcement}
                    onChange={(e) => setAnnouncement(e.target.value)}
                    placeholder="Leave blank to hide"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Allow Guest Assessments
                  </label>
                  <select
                    value={allowGuests}
                    onChange={(e) => setAllowGuests(e.target.value === 'false' ? 'false' : 'true')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="true">Enabled (Recommended)</option>
                    <option value="false">Require Sign-In</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  Save Settings
                </button>
              </form>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Administrative Audit Log
                  </h2>
                </div>
                <div className="divide-y divide-slate-200 max-h-[500px] overflow-y-auto">
                  {data.auditLogs.map((log) => (
                    <div key={log.id} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-mono font-semibold text-slate-900">{log.action}</div>
                        <div className="text-slate-500">
                          {log.actorEmail || 'System'} · {log.targetType}
                          {log.targetId ? ` (${log.targetId})` : ''}
                        </div>
                      </div>
                      <span className="font-mono text-slate-400 tabular-nums shrink-0">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};
