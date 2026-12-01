import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_DIMENSIONS,
  DEFAULT_QUESTIONS,
  DEFAULT_SCORING_CONFIG,
} from '../src/shared/framework.ts';
import {
  computeAssessmentResult,
  validateAssessmentAnswers,
} from '../src/shared/scoringEngine.ts';
import { ALL_CODES_64, getAllProfiles, getProfileByCode } from '../src/shared/profiles64.ts';
import { computeCompatibility } from '../src/shared/compatibilityEngine.ts';

test('64-type catalog contains exactly 64 unique codes and 64 unique archetype names', () => {
  const profiles = getAllProfiles();
  assert.equal(profiles.length, 64);

  const uniqueCodes = new Set(profiles.map((p) => p.code));
  const uniqueNames = new Set(profiles.map((p) => p.archetypeName));
  assert.equal(uniqueCodes.size, 64);
  assert.equal(uniqueNames.size, 64);
});

test('all 64 personality combinations are deterministically reachable through valid Likert answers', () => {
  const reachedCodes = new Set<string>();

  for (const targetCode of ALL_CODES_64) {
    const answers: Record<string, number> = {};
    DEFAULT_DIMENSIONS.forEach((dim, dimIdx) => {
      const wantPoleA = targetCode[dimIdx] === dim.poleACode;
      const dimQuestions = DEFAULT_QUESTIONS.filter((q) => q.dimensionId === dim.id);
      for (const q of dimQuestions) {
        if (q.polarity === 'positive') {
          answers[q.id] = wantPoleA ? 7 : 1;
        } else {
          answers[q.id] = wantPoleA ? 1 : 7;
        }
      }
    });

    const validation = validateAssessmentAnswers(DEFAULT_QUESTIONS, answers, 7);
    assert.equal(validation.valid, true, `Validation failed for target ${targetCode}`);

    const result = computeAssessmentResult(
      DEFAULT_QUESTIONS,
      DEFAULT_DIMENSIONS,
      answers,
      DEFAULT_SCORING_CONFIG
    );
    assert.equal(result.code, targetCode);
    reachedCodes.add(result.code);
  }

  assert.equal(reachedCodes.size, 64);
});

test('reverse-scored questions invert polarity accurately and neutral answers resolve deterministically', () => {
  // All neutral (4) -> exact midpoint tie -> tieBreaker 'primary-item' checks anchor (centered 0 >= 0 => Pole A)
  const neutralAnswers: Record<string, number> = {};
  for (const q of DEFAULT_QUESTIONS) {
    neutralAnswers[q.id] = 4;
  }

  const neutralResultPrimary = computeAssessmentResult(
    DEFAULT_QUESTIONS,
    DEFAULT_DIMENSIONS,
    neutralAnswers,
    { ...DEFAULT_SCORING_CONFIG, tieBreaker: 'primary-item' }
  );
  assert.equal(neutralResultPrimary.borderlineCount, 6);
  assert.equal(neutralResultPrimary.clarityIndex, 0);
  assert.equal(neutralResultPrimary.code, 'OALSDV');

  const neutralResultPoleB = computeAssessmentResult(
    DEFAULT_QUESTIONS,
    DEFAULT_DIMENSIONS,
    neutralAnswers,
    { ...DEFAULT_SCORING_CONFIG, tieBreaker: 'pole-b' }
  );
  assert.equal(neutralResultPoleB.code, 'RGEFMC');
});

test('validation rejects missing or out-of-range answers', () => {
  const partial: Record<string, number> = { [DEFAULT_QUESTIONS[0].id]: 6 };
  const missingCheck = validateAssessmentAnswers(DEFAULT_QUESTIONS, partial, 7);
  assert.equal(missingCheck.valid, false);
  assert.equal(missingCheck.missingQuestionIds.length, 29);

  const outOfRange: Record<string, number> = {};
  for (const q of DEFAULT_QUESTIONS) outOfRange[q.id] = 4;
  outOfRange[DEFAULT_QUESTIONS[0].id] = 9;
  const rangeCheck = validateAssessmentAnswers(DEFAULT_QUESTIONS, outOfRange, 7);
  assert.equal(rangeCheck.valid, false);
  assert.equal(rangeCheck.invalidQuestionIds.length, 1);
});

test('compatibility engine compares two profiles deterministically with non-predictive disclaimer', () => {
  const report = computeCompatibility('OALSDV', 'RGEFMC');
  assert.equal(report.alignedCount, 0);
  assert.equal(report.complementaryCount, 6);
  assert.equal(report.dimensionPairings.length, 6);
  assert.match(report.disclaimer, /does not scientifically predict/i);

  const identical = computeCompatibility('OALSDV', 'OALSDV');
  assert.equal(identical.alignedCount, 6);
  assert.equal(identical.complementaryCount, 0);
  assert.ok(getProfileByCode('OALSDV').sections.overview.length > 50);
});
