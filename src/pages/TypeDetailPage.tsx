import React from 'react';
import { ArrowLeft, Download, GitCompare } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { DEFAULT_DIMENSIONS } from '../shared/framework.ts';
import { ALL_CODES_64, getProfileByCode } from '../shared/profiles64.ts';
import { downloadPersonalityReportPdf } from '../lib/pdfGenerator.ts';
import { TypeEmblem } from '../components/TypeEmblem.tsx';

interface TypeDetailPageProps {
  code: string;
}

export const TypeDetailPage: React.FC<TypeDetailPageProps> = ({ code }) => {
  const { navigate, profileOverrides, dimensions } = useApp();
  const upper = code.toUpperCase();
  const isValid = ALL_CODES_64.includes(upper);
  const profile = getProfileByCode(upper, profileOverrides[upper]);
  const sortedDims = [...(dimensions.length ? dimensions : DEFAULT_DIMENSIONS)].sort(
    (a, b) => a.orderIndex - b.orderIndex
  );

  if (!isValid) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Profile Code Not Found
        </h1>
        <p className="text-[15px] text-slate-700 leading-relaxed">
          Each Neuro85 code consists of six behavioral pole letters (for example, OALSDV or RGEFMC).
        </p>
        <button
          type="button"
          onClick={() => navigate('/types')}
          className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
        >
          Return to Directory
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <button
        type="button"
        onClick={() => navigate('/types')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer no-print"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to all 64 types
      </button>

      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-5">
            <TypeEmblem code={profile.code} size={76} className="shrink-0" />
            <div className="space-y-2">
              <div className="text-xs font-mono text-slate-500">
                {profile.formattedCode} · {profile.clusterName}
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight">
                {profile.archetypeName}
              </h1>
              <p className="text-base text-slate-700 leading-relaxed max-w-2xl">{profile.tagline}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0 no-print">
            <button
              type="button"
              onClick={() => downloadPersonalityReportPdf(profile, null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              PDF Guide
            </button>
            <button
              type="button"
              onClick={() => navigate(`/compatibility?a=${profile.code}`)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <GitCompare className="w-3.5 h-3.5" />
              Compare Compatibility
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-5 border-t border-slate-200">
          {sortedDims.map((dim, idx) => {
            const letter = profile.code[idx];
            const isA = letter === dim.poleACode;
            return (
              <div key={dim.id} className="space-y-0.5">
                <div className="text-xs text-slate-500 truncate">{dim.shortName}</div>
                <div className="font-display text-sm font-bold text-slate-900">
                  <span className="font-mono text-blue-700 mr-1.5">{letter}</span>
                  {isA ? dim.poleALabel : dim.poleBLabel}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Editorial Monograph Body */}
      <article className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        <div className="p-6 sm:p-10 space-y-3">
          <h2 className="font-display text-xl font-bold text-slate-900">Overview</h2>
          <p className="text-[15.5px] sm:text-base text-slate-700 leading-[1.75] max-w-[70ch]">
            {profile.sections.overview}
          </p>
        </div>

        <div className="p-6 sm:p-10 grid grid-cols-1 md:grid-cols-2 gap-10">
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">Core Characteristics</h2>
            <ul className="space-y-2.5 text-[15px] text-slate-700 leading-[1.7] list-disc pl-5">
              {profile.sections.coreCharacteristics.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-8">
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold text-slate-900">Natural Strengths</h2>
              <ul className="space-y-2.5 text-[15px] text-slate-700 leading-[1.7] list-disc pl-5">
                {profile.sections.naturalStrengths.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-3 pt-6 border-t border-slate-200">
              <h2 className="font-display text-lg font-bold text-slate-900">Potential Challenges</h2>
              <ul className="space-y-2.5 text-[15px] text-slate-700 leading-[1.7] list-disc pl-5">
                {profile.sections.potentialChallenges.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-10 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8">
          {[
            { title: 'Communication Preferences', body: profile.sections.communicationPreferences },
            { title: 'Workplace Behavior', body: profile.sections.workplaceBehavior },
            { title: 'Relationship Tendencies', body: profile.sections.relationshipTendencies },
            { title: 'Decision-Making & Learning', body: `${profile.sections.decisionMaking} ${profile.sections.learningPreferences}` },
          ].map((block) => (
            <div key={block.title} className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900">{block.title}</h2>
              <p className="text-[15px] text-slate-700 leading-[1.7]">{block.body}</p>
            </div>
          ))}
        </div>
      </article>
    </div>
  );
};
