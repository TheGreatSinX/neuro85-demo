import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  GitCompare,
  Lock,
  Printer,
  RefreshCw,
  Share2,
  UserPlus,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest, type StoredAssessmentResponse } from '../lib/api.ts';
import { downloadPersonalityReportPdf } from '../lib/pdfGenerator.ts';
import { getProfileByCode } from '../shared/profiles64.ts';
import { TypeEmblem } from '../components/TypeEmblem.tsx';

interface ResultsPageProps {
  assessmentId?: string;
  shareToken?: string;
}

export const ResultsPage: React.FC<ResultsPageProps> = ({ assessmentId, shareToken }) => {
  const {
    authToken,
    user,
    guestResults,
    saveGuestResult,
    profileOverrides,
    navigate,
  } = useApp();

  const [record, setRecord] = useState<StoredAssessmentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<'bar' | 'radar'>('bar');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [sharingBusy, setSharingBusy] = useState(false);
  const [claimingBusy, setClaimingBusy] = useState(false);
  const [claimedMsg, setClaimedMsg] = useState<string | null>(null);

  const guestEntry = assessmentId ? guestResults[assessmentId] : undefined;
  const accessSecret = guestEntry?.accessSecret;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        if (shareToken) {
          const data = await apiRequest<StoredAssessmentResponse>(
            `/api/assessments/shared/${encodeURIComponent(shareToken)}`
          );
          if (!cancelled) setRecord(data);
        } else if (assessmentId) {
          if (guestEntry && !authToken) {
            if (!cancelled) setRecord(guestEntry);
          } else {
            const data = await apiRequest<StoredAssessmentResponse>(
              `/api/assessments/${encodeURIComponent(assessmentId)}`,
              {
                token: authToken,
                assessmentSecret: accessSecret,
              }
            );
            if (!cancelled) {
              setRecord({
                ...data,
                accessSecret: accessSecret ?? data.accessSecret,
              });
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          if (guestEntry) {
            setRecord(guestEntry);
          } else {
            setError(
              err instanceof Error
                ? err.message
                : 'This report is private or unavailable.'
            );
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [assessmentId, shareToken, authToken, accessSecret, guestEntry]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 space-y-6">
        <div className="h-36 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto text-slate-600">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Unable to Access Report
        </h1>
        <p className="text-[15px] text-slate-700 leading-relaxed">
          {error || 'Private assessment reports require the owner account or original session secret.'}
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/account')}
            className="px-4 py-2 text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Sign In to Account
          </button>
          <button
            type="button"
            onClick={() => navigate('/assessment')}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            Take Assessment
          </button>
        </div>
      </div>
    );
  }

  const { result } = record;
  const profile = getProfileByCode(result.code, profileOverrides[result.code]);
  const isOwnerOrCreator = Boolean(!shareToken && (accessSecret || (user && record.userId === user.id)));

  const chartData = result.dimensions.map((d) => ({
    axis: d.dimensionName.replace(' Orientation', '').replace(' Style', '').replace(' & Risk', ''),
    poleAPct: d.poleAPercentage,
    poleBPct: d.poleBPercentage,
  }));

  const handleToggleShare = async () => {
    if (!assessmentId) return;
    setSharingBusy(true);
    try {
      const next = await apiRequest<{ isShared: boolean; shareToken: string | null }>(
        `/api/assessments/${encodeURIComponent(assessmentId)}/share`,
        {
          method: 'PATCH',
          token: authToken,
          assessmentSecret: accessSecret,
          body: { isShared: !record.isShared },
        }
      );
      const updated = {
        ...record,
        isShared: next.isShared,
        shareToken: next.shareToken,
      };
      setRecord(updated);
      if (guestEntry) {
        saveGuestResult({ ...updated, accessSecret });
      }
    } catch {
      // ignore
    } finally {
      setSharingBusy(false);
    }
  };

  const handleClaimToAccount = async () => {
    if (!assessmentId || !authToken || !accessSecret) return;
    setClaimingBusy(true);
    try {
      await apiRequest(`/api/assessments/${encodeURIComponent(assessmentId)}/claim`, {
        method: 'POST',
        token: authToken,
        assessmentSecret: accessSecret,
      });
      setRecord((prev) => (prev ? { ...prev, userId: user?.id ?? null } : prev));
      setClaimedMsg('Saved to your account history.');
    } catch (err) {
      setClaimedMsg(err instanceof Error ? err.message : 'Unable to save to account.');
    } finally {
      setClaimingBusy(false);
    }
  };

  const handleCopySummary = async () => {
    const dimSummary = result.dimensions
      .map((d) => `${d.dimensionName}: ${d.selectedPoleLabel} (${d.poleAPercentage}% / ${d.poleBPercentage}%)`)
      .join('\n');
    const text = `Neuro85 Profile: ${profile.archetypeName} (${profile.formattedCode})\nCluster: ${profile.clusterName}\n\n${profile.tagline}\n\n${dimSummary}`;
    await navigator.clipboard.writeText(text);
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 2000);
  };

  const shareUrl = record.shareToken
    ? `${window.location.origin}/shared/${record.shareToken}`
    : '';

  const handleCopyShareLink = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      {/* 1. Personality Identity Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-5">
            <TypeEmblem code={profile.code} size={76} className="shrink-0" />
            <div className="space-y-2">
              <div className="text-xs font-mono text-slate-500 tabular-nums">
                {profile.formattedCode} · {profile.clusterName} · Clarity Index {result.clarityIndex}%
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight">
                {profile.archetypeName}
              </h1>
              <p className="text-base text-slate-700 leading-relaxed max-w-2xl">{profile.tagline}</p>
            </div>
          </div>

          <div className="text-xs text-slate-500 tabular-nums shrink-0">
            {record.isShared ? 'Public Share Link Enabled' : 'Private Report'} ·{' '}
            {new Date(record.createdAt).toLocaleDateString()}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-700">
          {profile.traits.map((trait, idx) => (
            <span key={trait} className="inline-flex items-center gap-1.5">
              <span className="font-mono font-semibold text-blue-700">{profile.code[idx]}</span>
              <span>{trait}</span>
              {idx < profile.traits.length - 1 && (
                <span aria-hidden="true" className="text-slate-300 ml-2">
                  ·
                </span>
              )}
            </span>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2.5 no-print">
          <button
            type="button"
            onClick={() => downloadPersonalityReportPdf(profile, result, record.createdAt)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedSummary ? 'Copied Summary' : 'Copy Result'}
          </button>
          <button
            type="button"
            onClick={() => navigate(`/compatibility?a=${profile.code}`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <GitCompare className="w-3.5 h-3.5" />
            Compare Compatibility
          </button>
          <button
            type="button"
            onClick={() => navigate('/assessment')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retake
          </button>
        </div>

        {isOwnerOrCreator && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
            <div className="space-y-1 text-xs">
              <div className="font-semibold text-slate-900">
                {record.isShared
                  ? 'Shareable URL Active (Read-Only Summary)'
                  : 'Private Result Protection'}
              </div>
              <p className="text-slate-600">
                {record.isShared
                  ? 'Anyone with this link can view your 6-dimension profile scores without seeing your individual answers.'
                  : 'Your assessment results are private and never indexed by search engines unless you turn on sharing.'}
              </p>
              {record.isShared && shareUrl && (
                <div className="pt-1 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    aria-label="Shareable report URL"
                    className="w-full sm:w-80 px-2.5 py-1 text-xs font-mono bg-white border border-slate-300 rounded text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                  >
                    {copiedLink ? 'Copied' : 'Copy Link'}
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {user && !record.userId && accessSecret && (
                <button
                  type="button"
                  disabled={claimingBusy}
                  onClick={handleClaimToAccount}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {claimingBusy ? 'Saving...' : 'Save to Account'}
                </button>
              )}
              <button
                type="button"
                disabled={sharingBusy}
                onClick={handleToggleShare}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                {record.isShared ? 'Disable Share Link' : 'Enable Share Link'}
              </button>
            </div>
          </div>
        )}

        {claimedMsg && (
          <div className="text-xs text-emerald-700 font-medium">{claimedMsg}</div>
        )}
      </section>

      {/* 2. Six-Dimension Interactive Analysis */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-8 print-break-inside-avoid">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Six-Dimension Behavioral Breakdown
            </h2>
            <p className="text-sm text-slate-600">
              Scores reflect relative preference intensity between opposing behavioral poles.
              {result.borderlineCount > 0 && (
                <span className="ml-1 font-medium text-amber-700">
                  {result.borderlineCount} dimension{result.borderlineCount > 1 ? 's' : ''} scored near the 50% midpoint (Balanced / Borderline).
                </span>
              )}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 no-print">
            <button
              type="button"
              onClick={() => setChartMode('bar')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                chartMode === 'bar' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Balance Chart
            </button>
            <button
              type="button"
              onClick={() => setChartMode('radar')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                chartMode === 'radar' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Radar Profile
            </button>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === 'bar' ? (
              <BarChart data={chartData} layout="vertical" margin={{ top: 8, right: 24, left: 24, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis dataKey="axis" type="category" width={108} tick={{ fontSize: 12, fill: '#0F172A' }} />
                <Tooltip
                  formatter={(value, name) => [`${String(value)}%`, String(name)]}
                  contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                />
                <Bar dataKey="poleAPct" name="Pole A %" stackId="a" fill="#1D4ED8" radius={[4, 0, 0, 4]} barSize={20} />
                <Bar dataKey="poleBPct" name="Pole B %" stackId="a" fill="#CBD5E1" radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            ) : (
              <RadarChart cx="50%" cy="50%" outerRadius="72%" data={chartData}>
                <PolarGrid stroke="#CBD5E1" />
                <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11, fill: '#334155' }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 10, fill: '#64748B' }} />
                <Radar name="Pole A Preference %" dataKey="poleAPct" stroke="#1D4ED8" fill="#1D4ED8" fillOpacity={0.22} />
                <Tooltip />
              </RadarChart>
            )}
          </ResponsiveContainer>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6 border-t border-slate-200 pt-6">
          {result.dimensions.map((d) => {
            const isA = d.selectedPoleCode === d.poleACode;
            return (
              <div key={d.dimensionId} className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-[15px] font-bold text-slate-900">
                      {d.dimensionName}
                    </h3>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Preference: <span className="font-semibold text-slate-900">{d.selectedPoleLabel} ({d.selectedPoleCode})</span>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium tabular-nums ${
                      d.clarityBand === 'Balanced / Borderline'
                        ? 'text-amber-700'
                        : 'text-slate-500'
                    }`}
                  >
                    {d.clarityBand}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className={isA ? 'font-semibold text-blue-700' : 'text-slate-500'}>
                      {d.poleALabel} ({d.poleACode}) · {d.poleAPercentage}%
                    </span>
                    <span className={!isA ? 'font-semibold text-slate-900' : 'text-slate-500'}>
                      {d.poleBPercentage}% · {d.poleBLabel} ({d.poleBCode})
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-200 rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-blue-700"
                      style={{ width: `${d.poleAPercentage}%` }}
                    />
                  </div>
                </div>

                {d.tieBroken && (
                  <p className="text-[12px] text-amber-700">
                    Exact midpoint score resolved deterministically via anchor tie-breaker rule.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. All 12 Comprehensive Report Sections — Clean Editorial Monograph */}
      <article className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        <div className="p-6 sm:p-10 space-y-3">
          <h2 className="font-display text-xl font-bold text-slate-900">
            01. Personality Overview
          </h2>
          <p className="text-[15.5px] sm:text-base text-slate-700 leading-[1.75] max-w-[70ch]">
            {profile.sections.overview}
          </p>
        </div>

        <div className="p-6 sm:p-10 grid grid-cols-1 md:grid-cols-2 gap-10">
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              02. Core Characteristics
            </h2>
            <ul className="space-y-2.5 text-[15px] text-slate-700 leading-[1.7] list-disc pl-5">
              {profile.sections.coreCharacteristics.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-8">
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                03. Natural Strengths
              </h2>
              <ul className="space-y-2.5 text-[15px] text-slate-700 leading-[1.7] list-disc pl-5">
                {profile.sections.naturalStrengths.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-3 pt-6 border-t border-slate-200">
              <h2 className="font-display text-lg font-bold text-slate-900">
                04. Potential Challenges
              </h2>
              <ul className="space-y-2.5 text-[15px] text-slate-700 leading-[1.7] list-disc pl-5">
                {profile.sections.potentialChallenges.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-10 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8">
          {[
            { title: '05. Decision-Making Tendencies', body: profile.sections.decisionMaking },
            { title: '06. Communication Preferences', body: profile.sections.communicationPreferences },
            { title: '07. Social Interaction Tendencies', body: profile.sections.socialInteraction },
            { title: '08. Learning Preferences', body: profile.sections.learningPreferences },
            { title: '09. Workplace Behavior', body: profile.sections.workplaceBehavior },
            { title: '10. Relationship Tendencies', body: profile.sections.relationshipTendencies },
          ].map((sec) => (
            <div key={sec.title} className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900">{sec.title}</h2>
              <p className="text-[15px] text-slate-700 leading-[1.7]">{sec.body}</p>
            </div>
          ))}
        </div>

        <div className="p-6 sm:p-10 grid grid-cols-1 md:grid-cols-2 gap-10">
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              11. Career Environment Preferences
            </h2>
            <ul className="space-y-2.5 text-[15px] text-slate-700 leading-[1.7] list-disc pl-5">
              {profile.sections.careerEnvironments.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              12. Personal Development Recommendations
            </h2>
            <ul className="space-y-2.5 text-[15px] text-slate-700 leading-[1.7] list-disc pl-5">
              {profile.sections.developmentRecommendations.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </article>

      {/* Ethical Reminder */}
      <section className="border-t border-slate-200 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-600">
        <p className="max-w-2xl leading-relaxed">
          Interpretation Note: Behavioral dimensions reflect current self-reported preferences, not permanent ceilings or clinical diagnoses. Any preference can be intentionally flexed as contexts demand.
        </p>
        <button
          type="button"
          onClick={() => navigate('/types')}
          className="text-blue-700 hover:text-blue-800 font-semibold whitespace-nowrap cursor-pointer no-print"
        >
          Explore all 64 types
        </button>
      </section>
    </div>
  );
};
