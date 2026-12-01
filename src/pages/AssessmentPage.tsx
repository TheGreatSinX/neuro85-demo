import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../context/AppContext.tsx';
import {
  LIKERT_5_LABELS,
  LIKERT_7_LABELS,
} from '../shared/framework.ts';
import { apiRequest, type StoredAssessmentResponse } from '../lib/api.ts';

export const AssessmentPage: React.FC = () => {
  const {
    questions,
    scoringConfig,
    authToken,
    navigate,
    saveGuestResult,
    siteSettings,
  } = useApp();

  const activeQuestions = useMemo(
    () => questions.filter((q) => q.active).sort((a, b) => a.orderIndex - b.orderIndex),
    [questions]
  );

  const scaleOptions = scoringConfig.likertPoints === 5 ? LIKERT_5_LABELS : LIKERT_7_LABELS;

  const [started, setStarted] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentQuestion = activeQuestions[currentIndex];
  const answeredCount = activeQuestions.filter((q) => answers[q.id] !== undefined).length;
  const progressPct =
    activeQuestions.length > 0 ? Math.round((answeredCount / activeQuestions.length) * 100) : 0;

  const allAnswered = activeQuestions.length > 0 && answeredCount === activeQuestions.length;

  useEffect(() => {
    if (!started || !currentQuestion) return;
    const handleKey = (e: KeyboardEvent) => {
      const maxNum = scoringConfig.likertPoints;
      const num = Number(e.key);
      if (num >= 1 && num <= maxNum) {
        setAnswers((prev) => ({ ...prev, [currentQuestion.id]: num }));
      } else if (e.key === 'ArrowRight' && currentIndex < activeQuestions.length - 1) {
        setCurrentIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [started, currentQuestion, currentIndex, activeQuestions.length, scoringConfig.likertPoints]);

  const handleSelectAnswer = (value: number) => {
    if (!currentQuestion) return;
    setErrorMsg(null);
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: value }));
    if (currentIndex < activeQuestions.length - 1) {
      window.setTimeout(() => {
        setCurrentIndex((i) => Math.min(activeQuestions.length - 1, i + 1));
      }, 150);
    }
  };

  const handleRestart = () => {
    setAnswers({});
    setCurrentIndex(0);
    setErrorMsg(null);
  };

  const handleJumpToFirstUnanswered = () => {
    const idx = activeQuestions.findIndex((q) => answers[q.id] === undefined);
    if (idx !== -1) setCurrentIndex(idx);
  };

  const handleSubmit = async () => {
    if (!allAnswered) {
      setErrorMsg('Please answer all questions before viewing your personality report.');
      handleJumpToFirstUnanswered();
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const response = await apiRequest<StoredAssessmentResponse>('/api/assessments/submit', {
        method: 'POST',
        token: authToken,
        body: {
          answers,
          consentAccepted: true,
        },
      });
      saveGuestResult(response);
      navigate(`/results/${response.id}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to submit assessment right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (activeQuestions.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Assessment Temporarily Unavailable
        </h1>
        <p className="text-sm text-slate-600">
          No active assessment questions are currently published. Please check back shortly.
        </p>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-8">
          <div className="space-y-3">
            <div className="text-xs font-medium text-blue-700 tracking-wide">
              {scoringConfig.versionName} · {activeQuestions.length} Questions
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Before you begin your personality assessment
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Answer each statement based on how you naturally tend to operate—not how you feel pressured to behave in a specific role. There are no right or wrong poles.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-b border-slate-200 py-6">
            <div>
              <div className="text-xs font-medium text-slate-500">Length</div>
              <div className="font-display text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                {activeQuestions.length} items
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Scale</div>
              <div className="font-display text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                {scoringConfig.likertPoints}-point Likert
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Privacy</div>
              <div className="font-display text-lg font-bold text-slate-900 mt-0.5">
                Private by default
              </div>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-600 leading-relaxed space-y-1.5">
                <p className="font-semibold text-slate-900">
                  Informed Consent & Ethical Notice
                </p>
                <p>
                  This assessment is an educational self-reflection instrument and does not diagnose medical, psychiatric, or personality conditions. Your responses are used solely to compute your 6-dimension scores. {siteSettings.privacyJurisdictionNotice}
                </p>
              </div>
            </div>

            <label className="flex items-start gap-3 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
              />
              <span className="text-xs sm:text-sm text-slate-700">
                I understand this is a non-clinical preference assessment and consent to processing my responses to generate my report.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => navigate('/methodology')}
              className="text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Read scoring methodology
            </button>
            <button
              type="button"
              disabled={!consentChecked}
              onClick={() => setStarted(true)}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
            >
              Begin Assessment
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const selectedValue = currentQuestion ? answers[currentQuestion.id] : undefined;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      {/* Progress Header */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
          <span className="font-medium text-slate-900">
            Question {String(currentIndex + 1).padStart(2, '0')} of{' '}
            {String(activeQuestions.length).padStart(2, '0')}
          </span>
          <span>
            {answeredCount} of {activeQuestions.length} answered ({progressPct}%)
          </span>
        </div>
        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-700 transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Question Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentQuestion.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-6"
          >
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 leading-snug text-balance min-h-[4.5rem]">
              {currentQuestion.prompt}
            </h2>

            {/* Likert Controls — responsive vertical stack on mobile, crisp horizontal buttons on desktop */}
            <div className="space-y-3">
              <div className="hidden sm:flex items-center justify-between text-xs text-slate-500 px-1">
                <span>Strongly Disagree</span>
                <span>Neutral</span>
                <span>Strongly Agree</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-7 gap-2.5">
                {scaleOptions.map((opt) => {
                  const isSelected = selectedValue === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelectAnswer(opt.value)}
                      aria-pressed={isSelected}
                      className={`min-h-[46px] px-3 py-2.5 rounded-lg border text-left sm:text-center transition-colors flex sm:flex-col items-center justify-between sm:justify-center gap-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                        isSelected
                          ? 'bg-blue-700 border-blue-700 text-white'
                          : 'bg-white border-slate-200 text-slate-800 hover:border-blue-400 hover:bg-blue-50/40'
                      }`}
                    >
                      <span className="font-mono text-sm font-semibold tabular-nums">
                        {opt.value}
                      </span>
                      <span
                        className={`text-xs sm:text-[11px] leading-tight ${
                          isSelected ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        {opt.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="hidden sm:block text-[11px] text-slate-400 text-center">
                Tip: Press keys 1–{scoringConfig.likertPoints} to answer, or Left/Right arrows to navigate.
              </p>
            </div>
          </motion.div>
        </AnimatePresence>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        {/* Navigation Controls */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Previous
            </button>
            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restart
            </button>
          </div>

          <div className="flex items-center gap-3">
            {currentIndex < activeQuestions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.min(activeQuestions.length - 1, i + 1))}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Next
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : null}

            <button
              type="button"
              disabled={!allAnswered || submitting}
              onClick={handleSubmit}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Calculating...' : 'Complete & View Report'}
            </button>
          </div>
        </div>
      </div>

      {/* Question Navigator Dots */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Question Map</span>
          {!allAnswered && (
            <button
              type="button"
              onClick={handleJumpToFirstUnanswered}
              className="text-blue-700 hover:text-blue-800 font-medium cursor-pointer"
            >
              Jump to next unanswered
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {activeQuestions.map((q, idx) => {
            const isAnswered = answers[q.id] !== undefined;
            const isCurrent = idx === currentIndex;
            return (
              <button
                key={q.id}
                type="button"
                aria-label={`Jump to question ${idx + 1}`}
                onClick={() => setCurrentIndex(idx)}
                className={`w-7 h-7 rounded text-[11px] font-mono tabular-nums border transition-colors cursor-pointer ${
                  isCurrent
                    ? 'border-blue-700 bg-blue-700 text-white font-semibold'
                    : isAnswered
                    ? 'border-blue-200 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
