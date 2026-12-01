import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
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
import { CLUSTER_CATALOG, type ClusterId } from '../shared/framework.ts';
import { getProfileByCode } from '../shared/profiles64.ts';
import { TypeEmblem } from '../components/TypeEmblem.tsx';

const CLUSTER_IMAGES: Record<ClusterId, string> = {
  architects: '/src/assets/images/cluster_architects_1796105086578.jpg',
  diplomats: '/src/assets/images/cluster_diplomats_1796105087331.jpg',
  stewards: '/src/assets/images/cluster_stewards_1796105086993.jpg',
  artisans: '/src/assets/images/cluster_catalysts_1796105087311.jpg',
};

const SAMPLE_PRESETS = [
  {
    code: 'OALSDV',
    scores: [
      { axis: 'Energy', A: 68 },
      { axis: 'Processing', A: 76 },
      { axis: 'Reasoning', A: 72 },
      { axis: 'Execution', A: 64 },
      { axis: 'Tempo', A: 70 },
      { axis: 'Expression', A: 66 },
    ],
  },
  {
    code: 'RAEFMC',
    scores: [
      { axis: 'Energy', A: 32 },
      { axis: 'Processing', A: 78 },
      { axis: 'Reasoning', A: 26 },
      { axis: 'Execution', A: 34 },
      { axis: 'Tempo', A: 38 },
      { axis: 'Expression', A: 28 },
    ],
  },
  {
    code: 'RGLSMC',
    scores: [
      { axis: 'Energy', A: 36 },
      { axis: 'Processing', A: 28 },
      { axis: 'Reasoning', A: 74 },
      { axis: 'Execution', A: 79 },
      { axis: 'Tempo', A: 33 },
      { axis: 'Expression', A: 35 },
    ],
  },
];

const FAQS = [
  {
    q: 'How does the 64-type classification system work?',
    a: 'Neuro85 evaluates six independent behavioral preference axes: Social Energy, Information Processing, Evaluative Reasoning, Execution Style, Decision Tempo, and Expressive Posture. Because each axis yields two primary orientations, combining all six yields 64 distinct profiles.',
  },
  {
    q: 'Is this a clinical or medical personality assessment?',
    a: 'No. Neuro85 is strictly designed for educational reflection and personal development. It does not diagnose mental health conditions, personality disorders, or cognitive aptitude, nor does it predict career or relationship outcomes.',
  },
  {
    q: 'How are my results calculated?',
    a: 'Every score is computed deterministically from your Likert-scale answers using positive and reverse-keyed weights across the active question bank. Borderline scores near the 50% midpoint are transparently flagged.',
  },
  {
    q: 'Do I need to create an account to take the assessment?',
    a: 'No. You can complete the full assessment and download your PDF report as a guest. Your results remain private by default and are never published unless you explicitly enable a share link.',
  },
  {
    q: 'How is my personal data protected?',
    a: 'We collect only the minimum information required to calculate or save your report, authenticate accounts via Firebase Google Sign-In without storing passwords, and support instant JSON data export and permanent account deletion in alignment with the Philippine Data Privacy Act of 2012 (RA 10173).',
  },
];

export const HomePage: React.FC = () => {
  const { navigate, questions, profileOverrides, siteSettings } = useApp();
  const [sampleIndex, setSampleIndex] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const activePreset = SAMPLE_PRESETS[sampleIndex];
  const sampleProfile = getProfileByCode(activePreset.code, profileOverrides[activePreset.code]);

  const clusters = [
    { id: 'architects' as ClusterId, sampleCode: 'OALSDV', count: 16 },
    { id: 'diplomats' as ClusterId, sampleCode: 'OAESDC', count: 16 },
    { id: 'stewards' as ClusterId, sampleCode: 'RGLSMC', count: 16 },
    { id: 'artisans' as ClusterId, sampleCode: 'OGEFDC', count: 16 },
  ];

  return (
    <div>
      {siteSettings.announcementBanner ? (
        <div className="bg-slate-900 text-white text-xs py-2.5 px-4 text-center">
          {siteSettings.announcementBanner}
        </div>
      ) : null}

      {/* 1. Hero Section */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 lg:py-22">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="text-xs font-medium text-slate-500 tracking-wide">
                Six Behavioral Axes · Sixty-Four Profiles · Deterministic Scoring
              </div>
              <h1
                className="font-display font-bold tracking-tight text-slate-900 text-balance leading-[1.12]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)' }}
              >
                Understand how you think, decide, and collaborate.
              </h1>
              <p className="text-base sm:text-[17px] text-slate-700 leading-[1.7] max-w-xl">
                Neuro85 maps six independent behavioral preferences into 64 clear, descriptive personality profiles—giving you plain language for your natural work and communication rhythms.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/assessment')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
                >
                  Discover Your Personality
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/types')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                >
                  Explore Personality Types
                </button>
              </div>
              <div className="pt-1 text-xs text-slate-500 tabular-nums">
                {questions.filter((q) => q.active).length} neutral questions · ~6 minutes · Private by default
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_dimensions_sculpture_1796105086016.jpg"
                    alt="Sculptural representation of six balanced personality dimensions in frosted lapis glass and matte stone"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-10 bg-slate-100 text-slate-500 text-sm">
                    Six Balanced Behavioral Dimensions
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Introduction: Editorial Specification List */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-22 border-b border-slate-200">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="text-xs font-semibold text-blue-700 tracking-wide">
              The 64-Type Framework
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              Beyond four-letter shortcuts: adding decision tempo and expressive posture.
            </h2>
            <p className="text-[15.5px] text-slate-700 leading-[1.7]">
              Four-letter typologies often group very different people under the same label. By adding two observable behavioral axes—Decision Tempo and Expressive Posture—Neuro85 distinguishes between deliberate planners and fast movers, or candid debaters and composed listeners.
            </p>
          </div>

          <div className="lg:col-span-7 border-t border-b border-slate-200 divide-y divide-slate-200 bg-white rounded-xl px-6">
            {[
              {
                index: '01',
                title: 'Social Energy Orientation',
                poles: 'Outward (O) / Reflective (R)',
                desc: 'Where attention replenishes across collaborative dialogue and solitary deep work.',
              },
              {
                index: '02',
                title: 'Information Processing',
                poles: 'Abstract (A) / Grounded (G)',
                desc: 'Whether perception anchors first on conceptual models or concrete observable details.',
              },
              {
                index: '03',
                title: 'Evaluative Reasoning',
                poles: 'Logical (L) / Empathic (E)',
                desc: 'How trade-offs are weighed between structural consistency and human context.',
              },
              {
                index: '04',
                title: 'Execution Style',
                poles: 'Structured (S) / Flexible (F)',
                desc: 'Preference for sequenced milestones and closure versus adaptive emergence.',
              },
              {
                index: '05',
                title: 'Decision Tempo & Risk',
                poles: 'Decisive (D) / Measured (M)',
                desc: 'Pacing between rapid directional commitment and deliberate contingency checking.',
              },
              {
                index: '06',
                title: 'Expressive Posture',
                poles: 'Vocal (V) / Composed (C)',
                desc: 'Candid, explicit articulation of stance versus calibrated, observant disclosure.',
              },
            ].map((dim) => (
              <div
                key={dim.index}
                className="py-4 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-baseline"
              >
                <div className="sm:col-span-5 flex items-baseline gap-2.5">
                  <span className="font-mono text-xs text-slate-400 tabular-nums">{dim.index}</span>
                  <h3 className="font-display text-[15px] font-semibold text-slate-900">
                    {dim.title}
                  </h3>
                </div>
                <div className="sm:col-span-3 font-mono text-xs text-blue-700">
                  {dim.poles}
                </div>
                <p className="sm:col-span-4 text-sm text-slate-600 leading-relaxed">{dim.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. How It Works: Hairline-Ruled Sequence */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-22 border-b border-slate-200">
        <div className="max-w-2xl space-y-3 mb-12">
          <div className="text-xs font-semibold text-blue-700 tracking-wide">How It Works</div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Transparent scoring from first question to personal report.
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {[
            {
              num: '01',
              step: 'Answer Neutral Questions',
              body: 'Respond to balanced behavioral statements on a 7-point scale with zero leading phrasing or time pressure.',
            },
            {
              num: '02',
              step: 'Analyze Six Dimensions',
              body: 'A deterministic weighted engine scores positive and reverse-keyed items across all six behavioral axes.',
            },
            {
              num: '03',
              step: 'Discover Your Profile',
              body: 'Receive your 6-letter code, archetype overview, and explicit clarity indicators for borderline axes.',
            },
            {
              num: '04',
              step: 'Explore Compatibility',
              body: 'Download your PDF report, browse all 64 archetypes, and compare dynamics with collaborators or partners.',
            },
          ].map((item) => (
            <div key={item.num} className="border-t-2 border-slate-900 pt-5 space-y-2.5">
              <div className="font-mono text-xs text-blue-700 tabular-nums">{item.num}</div>
              <h3 className="font-display text-base font-bold text-slate-900">{item.step}</h3>
              <p className="text-[14.5px] text-slate-700 leading-[1.65]">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Personality Categories Preview */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-22 border-b border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-semibold text-blue-700 tracking-wide">
              Four Archetype Clusters
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Sixty-four profiles organized across four cognitive families.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/types')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Browse all 64 types
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {clusters.map(({ id, sampleCode, count }) => {
            const meta = CLUSTER_CATALOG[id];
            const sample = getProfileByCode(sampleCode, profileOverrides[sampleCode]);
            return (
              <div
                key={id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-slate-100 overflow-hidden border-b border-slate-200">
                  <img
                    src={CLUSTER_IMAGES[id]}
                    alt={`${meta.name} architectural sculpture`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="text-xs text-slate-500 tabular-nums">
                      {meta.axisSignature} · {count} profiles
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900">{meta.name}</h3>
                    <p className="text-sm text-slate-700 leading-relaxed">{meta.description}</p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="font-mono text-slate-600">
                      e.g. {sample.formattedCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate(`/types?cluster=${id}`)}
                      className="font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
                    >
                      View 16 types
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Why Take the Assessment: Clean Editorial Columns */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-22 border-b border-slate-200">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-4 space-y-3">
            <div className="text-xs font-semibold text-blue-700 tracking-wide">
              Practical Self-Reflection
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Why take a structured preference assessment?
            </h2>
            <p className="text-[15.5px] text-slate-700 leading-[1.7]">
              Naming behavioral tendencies gives teams, partners, and individuals a neutral vocabulary for differences that might otherwise be misread as friction.
            </p>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-8">
            {[
              {
                title: 'Self-Awareness',
                text: 'Separate authentic habits from situational adaptation, and spot where your preferences sit near the midpoint.',
              },
              {
                title: 'Personal Growth',
                text: 'Receive concrete, non-limiting suggestions for stretching into your less-used behavioral poles without losing balance.',
              },
              {
                title: 'Career Environments',
                text: 'Identify workplace rhythms—autonomy, structure, feedback cadence, and scope—where your focus lasts.',
              },
              {
                title: 'Communication & Relationships',
                text: 'Translate contrasting pacing, candor, and reasoning styles in partnerships, friendships, and cross-functional teams.',
              },
            ].map((item) => (
              <div key={item.title} className="border-t border-slate-300 pt-4 space-y-2">
                <h3 className="font-display text-base font-bold text-slate-900">{item.title}</h3>
                <p className="text-[14.5px] text-slate-700 leading-[1.65]">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Sample Personality Report Preview */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-22 border-b border-slate-200">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-semibold text-blue-700 tracking-wide">
              Report Preview
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Inside a 12-section Neuro85 personality report.
            </h2>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {SAMPLE_PRESETS.map((preset, idx) => (
              <button
                key={preset.code}
                type="button"
                onClick={() => setSampleIndex(idx)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sampleIndex === idx
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {preset.code}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="flex items-start gap-4">
              <TypeEmblem code={sampleProfile.code} size={60} className="shrink-0" />
              <div className="space-y-1">
                <div className="text-xs font-mono text-slate-500">
                  {sampleProfile.formattedCode} · {sampleProfile.clusterName}
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                  {sampleProfile.archetypeName}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">{sampleProfile.tagline}</p>
              </div>
            </div>

            <div className="space-y-2 pt-4 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-900">Decision-Making Excerpt</div>
              <p className="text-[15px] text-slate-700 leading-[1.7]">
                {sampleProfile.sections.decisionMaking}
              </p>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => navigate(`/types/${sampleProfile.code}`)}
                className="px-4 py-2 text-xs font-semibold text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Read Full {sampleProfile.code} Profile
              </button>
              <button
                type="button"
                onClick={() => navigate('/assessment')}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Generate Your Own Report
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={activePreset.scores}
                  layout="vertical"
                  margin={{ top: 8, right: 20, left: 20, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis
                    dataKey="axis"
                    type="category"
                    width={84}
                    tick={{ fontSize: 12, fill: '#334155' }}
                  />
                  <Tooltip
                    formatter={(value) => [`${String(value)}% Pole A Score`, 'Preference']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="A" fill="#1D4ED8" radius={[0, 4, 4, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Methodology & Ethical Grounding */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-22 border-b border-slate-200">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5">
            <div className="aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src="/src/assets/images/editorial_methodology_1796105088176.jpg"
                alt="Precision brass compass and geometric polyhedron on archival paper"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-7 space-y-4">
            <div className="text-xs font-semibold text-blue-700 tracking-wide">
              Psychometric Transparency & Ethics
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Preferences, not fixed boxes.
            </h2>
            <p className="text-base text-slate-700 leading-[1.75] max-w-2xl">
              Neuro85 uses a documented, deterministic scoring model with balanced reverse-keyed statements and explicit threshold rules. We distinguish conceptual personality frameworks from clinical diagnostics: your profile describes how you currently prefer to gather energy, process patterns, evaluate decisions, and communicate—never what you are incapable of becoming.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => navigate('/methodology')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
              >
                Read the full methodology specification
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Frequently Asked Questions */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-16 lg:py-22 border-b border-slate-200">
        <div className="space-y-2 mb-8">
          <div className="text-xs font-semibold text-blue-700 tracking-wide">
            Frequently Asked Questions
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Clarity on scoring, privacy, and scope.
          </h2>
        </div>

        <div className="divide-y divide-slate-200 border-t border-b border-slate-200 bg-white rounded-xl px-6">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <span className="font-display text-base font-semibold text-slate-900">
                    {item.q}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-5 h-5 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-slate-500 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <p className="mt-3 text-[15px] text-slate-700 leading-[1.7] pr-8">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 9. Quiet Editorial Final CTA */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              Ready to map your six behavioral dimensions?
            </h2>
            <p className="text-[15.5px] text-slate-700 leading-relaxed">
              Complete the structured assessment in about six minutes and receive a downloadable 12-part profile report.
            </p>
          </div>
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => navigate('/assessment')}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Start Assessment
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
