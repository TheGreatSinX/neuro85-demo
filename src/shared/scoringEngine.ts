import {
  type AssessmentComputationResult,
  type AssessmentQuestion,
  type ClarityBand,
  type ClusterId,
  type DimensionDefinition,
  type DimensionScoreResult,
  type ScoringConfig,
} from './framework.ts';

export function resolveClusterFromCode(code: string): ClusterId {
  // Code positions: 0=Energy(O/R), 1=Processing(A/G), 2=Reasoning(L/E), 3=Execution(S/F), 4=Tempo(D/M), 5=Expression(V/C)
  const proc = code[1] || 'A';
  const reas = code[2] || 'L';
  if (proc === 'A' && reas === 'L') return 'architects';
  if (proc === 'A' && reas === 'E') return 'diplomats';
  if (proc === 'G' && reas === 'L') return 'stewards';
  return 'artisans';
}

export function classifyClarityBand(marginFromMidpoint: number): ClarityBand {
  if (marginFromMidpoint >= 25) return 'Clear Preference';
  if (marginFromMidpoint >= 10) return 'Moderate Preference';
  return 'Balanced / Borderline';
}

export function validateAssessmentAnswers(
  questions: AssessmentQuestion[],
  answers: Record<string, number>,
  likertPoints: 5 | 7 = 7
): { valid: boolean; missingQuestionIds: string[]; invalidQuestionIds: string[] } {
  const activeQuestions = questions.filter((q) => q.active);
  const missingQuestionIds: string[] = [];
  const invalidQuestionIds: string[] = [];

  for (const q of activeQuestions) {
    const val = answers[q.id];
    if (val === undefined || val === null) {
      missingQuestionIds.push(q.id);
    } else if (!Number.isInteger(val) || val < 1 || val > likertPoints) {
      invalidQuestionIds.push(q.id);
    }
  }

  return {
    valid: missingQuestionIds.length === 0 && invalidQuestionIds.length === 0,
    missingQuestionIds,
    invalidQuestionIds,
  };
}

export function computeAssessmentResult(
  questions: AssessmentQuestion[],
  dimensions: DimensionDefinition[],
  answers: Record<string, number>,
  config: ScoringConfig
): AssessmentComputationResult {
  const activeQuestions = questions.filter((q) => q.active);
  const sortedDimensions = [...dimensions].sort((a, b) => a.orderIndex - b.orderIndex);

  const midpoint = config.likertPoints === 5 ? 3 : 4;
  const maxStep = config.likertPoints === 5 ? 2 : 3;

  const dimensionResults: DimensionScoreResult[] = [];
  let answeredTotal = 0;

  for (const dim of sortedDimensions) {
    const dimQuestions = activeQuestions.filter((q) => q.dimensionId === dim.id);
    let rawScore = 0;
    let maxPossibleScore = 0;
    let answeredCount = 0;

    for (const q of dimQuestions) {
      const weight = Number.isFinite(q.weight) && q.weight > 0 ? q.weight : 1;
      maxPossibleScore += maxStep * weight;
      const answerVal = answers[q.id];
      if (typeof answerVal === 'number' && Number.isFinite(answerVal)) {
        const clamped = Math.max(1, Math.min(config.likertPoints, answerVal));
        const centered = clamped - midpoint;
        const contribution = q.polarity === 'positive' ? centered * weight : -centered * weight;
        rawScore += contribution;
        answeredCount += 1;
        answeredTotal += 1;
      }
    }

    let poleAPercentage = 50;
    if (maxPossibleScore > 0) {
      const normalized = ((rawScore + maxPossibleScore) / (2 * maxPossibleScore)) * 100;
      poleAPercentage = Math.max(0, Math.min(100, Math.round(normalized)));
    }
    const poleBPercentage = 100 - poleAPercentage;

    let selectedIsPoleA: boolean;
    let tieBroken = false;

    if (poleAPercentage > config.threshold) {
      selectedIsPoleA = true;
    } else if (poleAPercentage < config.threshold) {
      selectedIsPoleA = false;
    } else {
      // Exact percentage match to threshold (typically 50)
      if (rawScore > 0) {
        selectedIsPoleA = true;
      } else if (rawScore < 0) {
        selectedIsPoleA = false;
      } else {
        tieBroken = true;
        if (config.tieBreaker === 'pole-a') {
          selectedIsPoleA = true;
        } else if (config.tieBreaker === 'pole-b') {
          selectedIsPoleA = false;
        } else {
          // 'primary-item': inspect anchor question (or highest-weight item)
          const anchor =
            dimQuestions.find((q) => q.isAnchor) ??
            [...dimQuestions].sort((a, b) => b.weight - a.weight)[0];
          if (anchor && typeof answers[anchor.id] === 'number') {
            const centered = answers[anchor.id] - midpoint;
            const anchorDir = anchor.polarity === 'positive' ? centered : -centered;
            selectedIsPoleA = anchorDir >= 0;
          } else {
            selectedIsPoleA = false;
          }
        }
      }
    }

    const marginFromMidpoint = Math.abs(poleAPercentage - 50);
    const clarityBand = classifyClarityBand(marginFromMidpoint);

    dimensionResults.push({
      dimensionId: dim.id,
      dimensionName: dim.name,
      poleACode: dim.poleACode,
      poleALabel: dim.poleALabel,
      poleBCode: dim.poleBCode,
      poleBLabel: dim.poleBLabel,
      poleAPercentage,
      poleBPercentage,
      selectedPoleCode: selectedIsPoleA ? dim.poleACode : dim.poleBCode,
      selectedPoleLabel: selectedIsPoleA ? dim.poleALabel : dim.poleBLabel,
      rawScore: Number(rawScore.toFixed(3)),
      maxPossibleScore: Number(maxPossibleScore.toFixed(3)),
      marginFromMidpoint,
      clarityBand,
      tieBroken,
      answeredCount,
    });
  }

  const code = dimensionResults.map((d) => d.selectedPoleCode).join('');
  const clusterId = resolveClusterFromCode(code);
  const clarityIndex =
    dimensionResults.length > 0
      ? Math.round(
          dimensionResults.reduce((acc, d) => acc + Math.min(100, d.marginFromMidpoint * 2), 0) /
            dimensionResults.length
        )
      : 0;
  const borderlineCount = dimensionResults.filter(
    (d) => d.clarityBand === 'Balanced / Borderline'
  ).length;

  return {
    code,
    clusterId,
    dimensions: dimensionResults,
    clarityIndex,
    totalQuestions: activeQuestions.length,
    answeredQuestions: answeredTotal,
    borderlineCount,
    versionId: config.versionId,
  };
}
