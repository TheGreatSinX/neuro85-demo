import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Info } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { ALL_CODES_64, getAllProfiles } from '../shared/profiles64.ts';
import { computeCompatibility } from '../shared/compatibilityEngine.ts';
import { TypeEmblem } from '../components/TypeEmblem.tsx';

export const CompatibilityPage: React.FC = () => {
  const { profileOverrides, navigate } = useApp();

  const initialParams = new URLSearchParams(window.location.search);
  const paramA = initialParams.get('a')?.toUpperCase();
  const paramB = initialParams.get('b')?.toUpperCase();

  const [codeA, setCodeA] = useState<string>(
    paramA && ALL_CODES_64.includes(paramA) ? paramA : 'OALSDV'
  );
  const [codeB, setCodeB] = useState<string>(
    paramB && ALL_CODES_64.includes(paramB) ? paramB : 'RAEFMC'
  );

  const profiles = useMemo(() => getAllProfiles(profileOverrides), [profileOverrides]);
  const report = useMemo(
    () => computeCompatibility(codeA, codeB, profileOverrides),
    [codeA, codeB, profileOverrides]
  );

  const handleSwap = () => {
    setCodeA(codeB);
    setCodeB(codeA);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div className="space-y-2 max-w-2xl">
        <div className="text-xs font-medium text-blue-700 tracking-wide">
          Exploratory Interaction Analysis
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
          Personality Compatibility Explorer
        </h1>
        <p className="text-sm sm:text-base text-slate-600">
          Compare any two of the 64 personality profiles across six behavioral axes to understand communication habits, collaboration dynamics, and complementary strengths.
        </p>
      </div>

      {/* Selector Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-end">
          <div className="md:col-span-5 space-y-2">
            <label htmlFor="select-type-a" className="block text-xs font-semibold text-slate-700">
              First Profile
            </label>
            <select
              id="select-type-a"
              value={codeA}
              onChange={(e) => setCodeA(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-700"
            >
              {profiles.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.formattedCode} — {p.archetypeName}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap selected profiles"
              className="w-10 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          <div className="md:col-span-5 space-y-2">
            <label htmlFor="select-type-b" className="block text-xs font-semibold text-slate-700">
              Second Profile
            </label>
            <select
              id="select-type-b"
              value={codeB}
              onChange={(e) => setCodeB(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-700"
            >
              {profiles.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.formattedCode} — {p.archetypeName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Paired Identity Preview */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
          {[report.profileA, report.profileB].map((prof, idx) => (
            <div key={`${prof.code}-${idx}`} className="flex items-start gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200">
              <TypeEmblem code={prof.code} size={56} className="shrink-0" />
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-mono text-slate-500">
                  {prof.formattedCode} · {prof.clusterName}
                </div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  {prof.archetypeName}
                </h2>
                <p className="text-xs text-slate-600">{prof.tagline}</p>
                <button
                  type="button"
                  onClick={() => navigate(`/types/${prof.code}`)}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-800 pt-1 cursor-pointer"
                >
                  Open full profile
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
          <span>
            <strong className="text-slate-900">{report.alignedCount}</strong> of 6 dimensions aligned ·{' '}
            <strong className="text-slate-900">{report.complementaryCount}</strong> contrasting or complementary
          </span>
        </div>
      </section>

      {/* Dimension-by-Dimension Pairing Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Dimension Pairing Matrix
          </h2>
        </div>
        <div className="divide-y divide-slate-200">
          {report.dimensionPairings.map((row) => (
            <div key={row.dimensionId} className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="md:col-span-3">
                <div className="text-sm font-semibold text-slate-900">{row.dimensionName}</div>
                <div
                  className={`text-xs font-medium mt-0.5 ${
                    row.relation === 'Aligned'
                      ? 'text-emerald-700'
                      : row.relation === 'Complementary'
                      ? 'text-blue-700'
                      : 'text-amber-700'
                  }`}
                >
                  {row.relation}
                </div>
              </div>
              <div className="md:col-span-3 text-xs font-mono text-slate-700">
                {row.poleA} <span className="text-slate-400">vs.</span> {row.poleB}
              </div>
              <div className="md:col-span-6 text-xs sm:text-sm text-slate-600 leading-relaxed">
                {row.summary}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Narrative Compatibility Sections — Editorial Layout */}
      <article className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Communication Compatibility
            </h2>
            <p className="text-[15px] text-slate-700 leading-[1.7]">{report.communicationCompatibility}</p>
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Collaboration Tendencies
            </h2>
            <p className="text-[15px] text-slate-700 leading-[1.7]">{report.collaborationTendencies}</p>
          </div>
        </div>

        <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Complementary Characteristics
            </h2>
            <ul className="space-y-2 text-[15px] text-slate-700 leading-[1.7] list-disc pl-5">
              {report.complementaryCharacteristics.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Potential Differences & Friction Points
            </h2>
            <ul className="space-y-2 text-[15px] text-slate-700 leading-[1.7] list-disc pl-5">
              {[...report.potentialDifferences, ...report.possibleFrictionPoints].map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Relationship Considerations
            </h2>
            <p className="text-[15px] text-slate-700 leading-[1.7]">{report.relationshipConsiderations}</p>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Practical Recommendations
            </h2>
            <ul className="space-y-2 text-[15px] text-slate-700 leading-[1.7] list-disc pl-5">
              {report.practicalRecommendations.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </article>

      {/* Exploratory Disclaimer */}
      <div className="border-t border-slate-200 pt-5 flex items-start gap-3 text-xs text-slate-600 leading-relaxed">
        <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
        <p>{report.disclaimer}</p>
      </div>
    </div>
  );
};
