import React, { useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';

export const MethodologyPage: React.FC = () => {
  const { dimensions, scoringConfig, questions, navigate } = useApp();
  const activeCount = questions.filter((q) => q.active).length;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-10">
      <div className="space-y-3">
        <div className="text-xs font-medium text-blue-700 tracking-wide">
          Psychometric Architecture
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
          Methodology & Scoring Specification
        </h1>
        <p className="text-base text-slate-700 leading-[1.75]">
          Neuro85 is built on an explicit, deterministic scoring specification. We separate well-established concepts in behavioral preference research from our custom 6-dimension 64-type classification design.
        </p>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900">
          01. Six Bipolar Behavioral Dimensions
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          The active framework ({scoringConfig.versionName}) measures {activeCount} statements across six independent axes on a {scoringConfig.likertPoints}-point Likert scale. Each axis contains both positive-keyed and reverse-scored items to reduce acquiescence bias.
        </p>
        <div className="divide-y divide-slate-200 border-t border-slate-200 pt-2">
          {dimensions.map((d) => (
            <div key={d.id} className="py-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-slate-900">{d.name}</h3>
                <span className="font-mono text-xs text-blue-700">
                  {d.poleACode}: {d.poleALabel} vs. {d.poleBCode}: {d.poleBLabel}
                </span>
              </div>
              <p className="text-sm text-slate-600">{d.summary}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs text-slate-600">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <strong className="text-slate-900">{d.poleALabel} ({d.poleACode}):</strong> {d.poleADescription}
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <strong className="text-slate-900">{d.poleBLabel} ({d.poleBCode}):</strong> {d.poleBDescription}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900">
          02. Deterministic Scoring & Tie-Breaking Logic
        </h2>
        <ul className="space-y-2.5 text-sm text-slate-700 leading-relaxed list-disc pl-5">
          <li>
            <strong>Centered Likert Normalization:</strong> For a 7-point scale, responses are centered around Neutral (4), yielding -3 to +3 before multiplying by item weight and polarity (+1 for Pole A, -1 for reverse-scored Pole B).
          </li>
          <li>
            <strong>Percentage Mapping:</strong> Raw totals are normalized against each dimension’s maximum possible magnitude into a 0–100% Pole A balance score (Pole B = 100 - Pole A).
          </li>
          <li>
            <strong>Threshold & Tie-Breaking:</strong> Scores above {scoringConfig.threshold}% assign Pole A; scores below assign Pole B. Exact midpoint ties resolve deterministically via the <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">{scoringConfig.tieBreaker}</code> rule without randomness.
          </li>
          <li>
            <strong>Confidence & Borderline Transparency:</strong> Dimensions within ±10 points of 50% are explicitly labeled <em>Balanced / Borderline</em> so users recognize flexible middle-range preferences.
          </li>
        </ul>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => navigate('/assessment')}
          className="px-6 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
        >
          Take the Assessment
        </button>
      </div>
    </div>
  );
};

export const PrivacyPage: React.FC = () => {
  const { siteSettings } = useApp();
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-6">
      <h1 className="font-display text-3xl font-bold text-slate-900">Privacy Policy</h1>
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5 text-[15.5px] text-slate-700 leading-[1.75]">
        <p>
          Neuro85 treats personality assessment responses and behavioral profiles as sensitive personal information. {siteSettings.privacyJurisdictionNotice}
        </p>
        <h2 className="font-display text-lg font-bold text-slate-900">1. Data Minimization & Purpose</h2>
        <p>
          We collect only the assessment responses required to compute your 6-dimension scores and, if you choose to sign in via Firebase Google Authentication, your display name, email address, and verified account identifier. Neuro85 does not store passwords.
        </p>
        <h2 className="font-display text-lg font-bold text-slate-900">2. Private-by-Default Results</h2>
        <p>
          Completed reports are private by default and blocked from search engine indexing. Sharing links are only active when explicitly enabled by the assessment owner and can be revoked at any time.
        </p>
        <h2 className="font-display text-lg font-bold text-slate-900">3. Data Subject Rights (RA 10173 & International Standards)</h2>
        <p>
          Account holders can review saved reports, export all personal records in portable JSON format, or permanently delete their account and associated assessments directly from the Account page.
        </p>
      </div>
    </div>
  );
};

export const TermsPage: React.FC = () => (
  <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-6">
    <h1 className="font-display text-3xl font-bold text-slate-900">Terms of Use</h1>
    <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4 text-[15.5px] text-slate-700 leading-[1.75]">
      <p>
        By accessing Neuro85, you agree to use the platform solely for lawful personal reflection, educational exploration, and constructive team dialogue.
      </p>
      <p>
        You retain ownership of your assessment responses and exported reports. You may not attempt automated scraping, unauthorized access to private reports, or abusive traffic against the service.
      </p>
    </div>
  </div>
);

export const DisclaimerPage: React.FC = () => (
  <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-6">
    <h1 className="font-display text-3xl font-bold text-slate-900">
      Psychological & Ethical Disclaimer
    </h1>
    <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4 text-[15.5px] text-slate-700 leading-[1.75]">
      <p>
        Neuro85 is an educational self-discovery platform. It does not provide psychological, medical, psychiatric, or clinical diagnoses, nor should it be used as a sole criterion for hiring, promotion, clinical treatment, or legal decisions.
      </p>
      <p>
        Classifications reflect self-reported preferences across six behavioral axes at a point in time. They do not measure intelligence, competence, leadership ceiling, or predict relationship success.
      </p>
    </div>
  </div>
);

export const ContactPage: React.FC = () => {
  const { authToken, user } = useApp();
  const [email, setEmail] = useState(user?.email || '');
  const [category, setCategory] = useState<'general' | 'methodology' | 'privacy' | 'bug' | 'partnership'>('general');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiRequest('/api/feedback', {
        method: 'POST',
        token: authToken,
        body: { email, category, message },
      });
      setSent(true);
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit message.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-slate-900">Contact & Feedback</h1>
        <p className="text-sm text-slate-600">
          Share methodology questions, privacy requests, or product feedback with the Neuro85 team.
        </p>
      </div>

      {sent ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
          <h2 className="font-display text-lg font-bold text-slate-900">Message Received</h2>
          <p className="text-sm text-slate-600">
            Thank you for your feedback. Our team reviews submissions in the administration queue.
          </p>
          <button
            type="button"
            onClick={() => setSent(false)}
            className="px-4 py-2 text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
          >
            Send another message
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}
          <div className="space-y-1.5">
            <label htmlFor="fb-email" className="block text-xs font-semibold text-slate-700">
              Email Address (optional)
            </label>
            <input
              id="fb-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="fb-cat" className="block text-xs font-semibold text-slate-700">
              Topic
            </label>
            <select
              id="fb-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as typeof category)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="general">General Feedback</option>
              <option value="methodology">Psychometric Methodology</option>
              <option value="privacy">Privacy & Data Request (RA 10173)</option>
              <option value="bug">Technical Issue</option>
              <option value="partnership">Research / Team Partnership</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="fb-msg" className="block text-xs font-semibold text-slate-700">
              Message
            </label>
            <textarea
              id="fb-msg"
              rows={5}
              required
              minLength={10}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {busy ? 'Sending...' : 'Submit Feedback'}
          </button>
        </form>
      )}
    </div>
  );
};
