import { DEFAULT_DIMENSIONS, type DimensionId } from './framework.ts';
import { getProfileByCode, type PersonalityProfile, type ProfileOverride } from './profiles64.ts';

export type PairingRelation = 'Aligned' | 'Complementary' | 'Dynamic Contrast';

export interface DimensionPairingInsight {
  dimensionId: DimensionId;
  dimensionName: string;
  poleA: string;
  poleB: string;
  relation: PairingRelation;
  summary: string;
}

export interface CompatibilityReport {
  profileA: PersonalityProfile;
  profileB: PersonalityProfile;
  alignedCount: number;
  complementaryCount: number;
  dimensionPairings: DimensionPairingInsight[];
  communicationCompatibility: string;
  collaborationTendencies: string;
  potentialDifferences: string[];
  complementaryCharacteristics: string[];
  possibleFrictionPoints: string[];
  relationshipConsiderations: string;
  practicalRecommendations: string[];
  disclaimer: string;
}

export function computeCompatibility(
  codeA: string,
  codeB: string,
  overrides: Record<string, ProfileOverride> = {}
): CompatibilityReport {
  const profileA = getProfileByCode(codeA, overrides[codeA]);
  const profileB = getProfileByCode(codeB, overrides[codeB]);

  const sortedDims = [...DEFAULT_DIMENSIONS].sort((a, b) => a.orderIndex - b.orderIndex);
  const dimensionPairings: DimensionPairingInsight[] = sortedDims.map((dim, idx) => {
    const letterA = profileA.code[idx];
    const letterB = profileB.code[idx];
    const labelA = letterA === dim.poleACode ? dim.poleALabel : dim.poleBLabel;
    const labelB = letterB === dim.poleACode ? dim.poleALabel : dim.poleBLabel;

    let relation: PairingRelation = 'Aligned';
    let summary = '';

    if (letterA === letterB) {
      relation = 'Aligned';
      summary = `Both lean ${labelA}, creating natural mutual shorthand around ${dim.shortName.toLowerCase()}.`;
    } else if (dim.id === 'execution' || dim.id === 'processing' || dim.id === 'tempo') {
      relation = 'Complementary';
      summary = `${labelA} and ${labelB} preferences balance blind spots when expectations are made explicit.`;
    } else {
      relation = 'Dynamic Contrast';
      summary = `Contrasting ${labelA} and ${labelB} habits require intentional translation to stay synchronized.`;
    }

    return {
      dimensionId: dim.id,
      dimensionName: dim.name,
      poleA: labelA,
      poleB: labelB,
      relation,
      summary,
    };
  });

  const alignedCount = dimensionPairings.filter((d) => d.relation === 'Aligned').length;
  const complementaryCount = dimensionPairings.length - alignedCount;

  const sameEnergy = profileA.code[0] === profileB.code[0];
  const sameProcessing = profileA.code[1] === profileB.code[1];
  const sameReasoning = profileA.code[2] === profileB.code[2];
  const sameExecution = profileA.code[3] === profileB.code[3];
  const sameTempo = profileA.code[4] === profileB.code[4];
  const sameExpression = profileA.code[5] === profileB.code[5];

  const communicationCompatibility = sameExpression
    ? `Both share a ${profileA.traits[5]} expressive posture, so conversational tone and candor levels tend to match intuitively. ${
        sameProcessing
          ? 'Sharing an information lens further reduces translation effort during complex discussions.'
          : 'Bridging abstract ideas with concrete examples keeps dialogue grounded for both.'
      }`
    : `${profileA.archetypeName} communicates with a ${profileA.traits[5]} posture while ${profileB.archetypeName} leans ${profileB.traits[5]}. Naming preferred feedback timing—direct in the moment versus private and measured—prevents unnecessary misreading of intent.`;

  const collaborationTendencies = sameExecution && sameTempo
    ? `Work rhythms align closely across execution (${profileA.traits[3]}) and decision tempo (${profileA.traits[4]}), supporting smooth coordination—though inviting outside review helps counter shared blind spots.`
    : `In shared projects, differences in ${
        !sameExecution ? 'execution structure' : 'decision pace'
      } allow one partner to generate momentum or flexibility while the other anchors milestones or risk checks.`;

  const potentialDifferences: string[] = [];
  if (!sameEnergy) {
    potentialDifferences.push('Social recharging needs differ: balancing active discussion with protected quiet processing time.');
  }
  if (!sameProcessing) {
    potentialDifferences.push('Attention priorities diverge between overarching conceptual models and immediate tangible details.');
  }
  if (!sameReasoning) {
    potentialDifferences.push('Disagreements may reflect competing lenses—objective consistency versus relational impact.');
  }
  if (!sameExecution) {
    potentialDifferences.push('Workflow friction can arise between predetermined checklists and adaptive, emergent pacing.');
  }
  if (potentialDifferences.length === 0) {
    potentialDifferences.push('High behavioral similarity means blind spots around unchosen poles may go unchallenged unless deliberately invited.');
  }

  const complementaryCharacteristics: string[] = [];
  if (!sameProcessing) {
    complementaryCharacteristics.push('Pairs strategic pattern-spotting with grounded attention to real-world execution details.');
  }
  if (!sameReasoning) {
    complementaryCharacteristics.push('Balances rigorous analytical criteria with thoughtful stewardship of human impact.');
  }
  if (!sameTempo) {
    complementaryCharacteristics.push('Combines timely directional momentum with careful stress-testing of downsides.');
  }
  if (complementaryCharacteristics.length === 0) {
    complementaryCharacteristics.push('Mutual clarity of expectations creates fast trust and low friction in day-to-day coordination.');
  }

  const possibleFrictionPoints = [
    !sameTempo
      ? 'Decision cadence: one person may feel rushed while the other feels stalled during high-stakes choices.'
      : 'Shared pace: agreeing too quickly or deliberating too long without an external checkpoint.',
    !sameExpression
      ? 'Feedback tone: direct candor being misheard as harshness, or diplomatic caution being misread as hesitation.'
      : 'Echoing communication habits that leave subtle concerns unspoken or overly blunt.',
  ];

  const relationshipConsiderations = `Compatibility reflects how two sets of behavioral preferences interact—not whether a partnership will succeed. ${profileA.archetypeName} and ${profileB.archetypeName} share ${alignedCount} of 6 dimensions and differ across ${complementaryCount}. Mutual respect grows fastest when differences are treated as complementary tools rather than personal flaws.`;

  const practicalRecommendations = [
    !sameEnergy
      ? 'Agree explicitly on decompression windows after intense collaborative sessions or social gatherings.'
      : 'Schedule regular open retrospectives to check whether either person needs a change in pace.',
    !sameExecution
      ? 'Separate exploratory brainstorming from commitment milestones so structure supports rather than stifles creativity.'
      : 'Assign a rotating devil’s advocate role before finalizing major plans to cover opposite-pole perspectives.',
    !sameReasoning
      ? 'In important decisions, check both criteria intentionally: "Is this logically sound?" and "How does this affect the people involved?"'
      : 'Make a conscious habit of testing decisions from both analytical fairness and human context.',
  ];

  return {
    profileA,
    profileB,
    alignedCount,
    complementaryCount,
    dimensionPairings,
    communicationCompatibility,
    collaborationTendencies,
    potentialDifferences,
    complementaryCharacteristics,
    possibleFrictionPoints,
    relationshipConsiderations,
    practicalRecommendations,
    disclaimer:
      'Exploratory Framework Notice: This comparison explores how behavioral preferences interact for communication and collaboration awareness. It does not scientifically predict relationship or team outcomes.',
  };
}
