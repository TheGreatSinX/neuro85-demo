import React, { useEffect, useState } from 'react';
import { Download, LogOut, ShieldCheck, Trash2, User } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  apiRequest,
  type AssessmentHistoryItem,
  type UserProfile,
} from '../lib/api.ts';
import { getProfileByCode } from '../shared/profiles64.ts';

type AuthMode = 'login' | 'register' | 'forgot';

export const AccountPage: React.FC = () => {
  const {
    user,
    authToken,
    setSession,
    logout,
    navigate,
    profileOverrides,
    latestGuestAssessmentId,
    guestResults,
    siteSettings,
  } = useApp();

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Authenticated view state
  const [history, setHistory] = useState<AssessmentHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [editName, setEditName] = useState(user?.name || '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setEditName(user?.name || '');
  }, [user]);

  useEffect(() => {
    if (!authToken) {
      setHistory([]);
      return;
    }
    let cancelled = false;
    async function loadHistory() {
      setLoadingHistory(true);
      try {
        const res = await apiRequest<{ assessments: AssessmentHistoryItem[] }>(
          '/api/account/assessments',
          { token: authToken }
        );
        if (!cancelled) setHistory(res.assessments);
      } catch {
        // ignore
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    }
    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [authToken]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setSession(res.token, res.user);
      setPassword('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentAccepted) {
      setErrorMsg('Please review and accept the privacy notice to create an account.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: { name, email, password, consentAccepted: true },
      });
      setSession(res.token, res.user);
      setPassword('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setDevPreviewCode(null);
    try {
      const res = await apiRequest<{
        message: string;
        devPreviewResetCode?: string;
      }>('/api/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
      setInfoMsg(res.message);
      if (res.devPreviewResetCode) {
        setDevPreviewCode(res.devPreviewResetCode);
        setResetCode(res.devPreviewResetCode);
      }
      setResetStep('confirm');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to initiate password reset.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: { email, resetCode, newPassword },
      });
      setInfoMsg('Password updated. You can now sign in with your new password.');
      setMode('login');
      setResetStep('request');
      setDevPreviewCode(null);
      setNewPassword('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/account/profile', {
        method: 'PATCH',
        token: authToken,
        body: { name: editName },
      });
      setSession(authToken, res.user);
      setInfoMsg('Profile updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimLatestGuest = async () => {
    if (!authToken || !latestGuestAssessmentId) return;
    const guest = guestResults[latestGuestAssessmentId];
    if (!guest?.accessSecret) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiRequest(`/api/assessments/${encodeURIComponent(latestGuestAssessmentId)}/claim`, {
        method: 'POST',
        token: authToken,
        assessmentSecret: guest.accessSecret,
      });
      const res = await apiRequest<{ assessments: AssessmentHistoryItem[] }>(
        '/api/account/assessments',
        { token: authToken }
      );
      setHistory(res.assessments);
      setInfoMsg('Latest guest assessment saved to your account.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to claim guest assessment.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportData = async () => {
    if (!authToken) return;
    try {
      const data = await apiRequest<Record<string, unknown>>('/api/account/export', {
        token: authToken,
      });
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `neuro85-personal-data-export.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Data export failed.');
    }
  };

  const handleDeleteAccount = async () => {
    if (!authToken) return;
    setBusy(true);
    try {
      await apiRequest('/api/account', { method: 'DELETE', token: authToken });
      setSession(null, null);
      setConfirmDelete(false);
      setInfoMsg('Your account and saved assessments have been permanently deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Account deletion failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {mode === 'login'
                ? 'Sign in to your account'
                : mode === 'register'
                ? 'Create a Neuro85 account'
                : 'Recover your password'}
            </h1>
            <p className="text-sm text-slate-600">
              Save assessment reports privately across sessions, track changes over time, or manage your personal data.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {[
              { id: 'login' as AuthMode, label: 'Sign In' },
              { id: 'register' as AuthMode, label: 'Register' },
              { id: 'forgot' as AuthMode, label: 'Reset Password' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                  mode === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800 space-y-1.5">
              <p>{infoMsg}</p>
              {devPreviewCode && (
                <p className="font-mono text-[11px] bg-white border border-blue-200 rounded p-2">
                  Development preview reset code (no SMTP relay configured): <strong>{devPreviewCode}</strong>
                </p>
              )}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-400 rounded-lg cursor-pointer"
              >
                {busy ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700">
                  Full Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700">
                  Password (minimum 8 characters)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
              </div>
              <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                />
                <span>
                  I consent to storing my profile and private assessment results in accordance with the Privacy Policy ({siteSettings.privacyJurisdictionNotice}).
                </span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-400 rounded-lg cursor-pointer"
              >
                {busy ? 'Creating Account...' : 'Create Account'}
              </button>
            </form>
          )}

          {mode === 'forgot' && resetStep === 'request' && (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="forgot-email" className="block text-xs font-semibold text-slate-700">
                  Account Email Address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-400 rounded-lg cursor-pointer"
              >
                {busy ? 'Requesting...' : 'Request Reset Code'}
              </button>
            </form>
          )}

          {mode === 'forgot' && resetStep === 'confirm' && (
            <form onSubmit={handleCompleteReset} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reset-code" className="block text-xs font-semibold text-slate-700">
                  Recovery Code
                </label>
                <input
                  id="reset-code"
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reset-new-pw" className="block text-xs font-semibold text-slate-700">
                  New Password (8+ characters)
                </label>
                <input
                  id="reset-new-pw"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-400 rounded-lg cursor-pointer"
              >
                {busy ? 'Updating...' : 'Set New Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-blue-700">
            Account Workspace · {user.role === 'admin' ? 'Administrator' : 'Member'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Welcome, {user.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Open Admin Console
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {errorMsg}
        </div>
      )}
      {infoMsg && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
          {infoMsg}
        </div>
      )}

      {latestGuestAssessmentId && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-blue-900">
            You completed a guest assessment during this session. Save it to your account history before closing the tab.
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleClaimLatestGuest}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shrink-0 cursor-pointer"
          >
            Save Latest Result
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Saved Assessment History */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900">
              Saved Assessment History
            </h2>
            <button
              type="button"
              onClick={() => navigate('/assessment')}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              New Assessment
            </button>
          </div>

          {loadingHistory ? (
            <div className="p-6 text-sm text-slate-500">Loading assessment history...</div>
          ) : history.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-medium text-slate-900">No saved assessments yet.</p>
              <p className="text-xs text-slate-500">
                Complete the 30-question assessment while signed in to build your longitudinal profile log.
              </p>
              <button
                type="button"
                onClick={() => navigate('/assessment')}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Start Assessment
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {history.map((item) => {
                const prof = getProfileByCode(item.resultCode, profileOverrides[item.resultCode]);
                return (
                  <div
                    key={item.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50"
                  >
                    <div className="space-y-0.5">
                      <div className="text-sm font-semibold text-slate-900">
                        <span className="font-mono text-blue-700 mr-2">{prof.formattedCode}</span>
                        {prof.archetypeName}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {new Date(item.createdAt).toLocaleString()} · Clarity {item.clarityIndex}% ·{' '}
                        {item.isShared ? 'Shared Link Active' : 'Private'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/results/${item.id}`)}
                      className="px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 shrink-0 cursor-pointer"
                    >
                      Open Report
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Profile & Privacy Controls */}
        <div className="lg:col-span-4 space-y-6">
          <form onSubmit={handleSaveName} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-slate-900 font-display text-base font-bold">
              <User className="w-4 h-4 text-slate-500" />
              Profile Details
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Email</label>
              <input
                type="email"
                readOnly
                value={user.email}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-600"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="edit-name" className="block text-xs font-semibold text-slate-700">
                Display Name
              </label>
              <input
                id="edit-name"
                type="text"
                required
                minLength={2}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              Save Profile
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-slate-900 font-display text-base font-bold">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              Data Privacy & Portability
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Export all profile and assessment records in portable JSON format, or permanently delete your account and personal records.
            </p>
            <button
              type="button"
              onClick={handleExportData}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Personal Data (JSON)
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Account
              </button>
            ) : (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 space-y-2.5">
                <p className="text-xs text-red-800 font-medium">
                  This permanently erases your account and saved assessments. Confirm deletion?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDeleteAccount}
                    className="flex-1 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
