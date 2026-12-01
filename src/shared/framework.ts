export type DimensionId =
  | 'energy'
  | 'processing'
  | 'reasoning'
  | 'execution'
  | 'tempo'
  | 'expression';

export type PoleLetter =
  | 'O'
  | 'R'
  | 'A'
  | 'G'
  | 'L'
  | 'E'
  | 'S'
  | 'F'
  | 'D'
  | 'M'
  | 'V'
  | 'C';

export type ClusterId = 'architects' | 'diplomats' | 'stewards' | 'artisans';

export interface DimensionDefinition {
  id: DimensionId;
  orderIndex: number;
  name: string;
  shortName: string;
  summary: string;
  poleACode: PoleLetter;
  poleALabel: string;
  poleADescription: string;
  poleBCode: PoleLetter;
  poleBLabel: string;
  poleBDescription: string;
}

export interface AssessmentQuestion {
  id: string;
  prompt: string;
  dimensionId: DimensionId;
  polarity: 'positive' | 'negative';
  weight: number;
  orderIndex: number;
  active: boolean;
  isAnchor?: boolean;
}

export type TieBreakerMode = 'primary-item' | 'pole-a' | 'pole-b';

export interface ScoringConfig {
  versionId: string;
  versionName: string;
  threshold: number; // default 50
  tieBreaker: TieBreakerMode;
  likertPoints: 5 | 7;
}

export type ClarityBand = 'Clear Preference' | 'Moderate Preference' | 'Balanced / Borderline';

export interface DimensionScoreResult {
  dimensionId: DimensionId;
  dimensionName: string;
  poleACode: PoleLetter;
  poleALabel: string;
  poleBCode: PoleLetter;
  poleBLabel: string;
  poleAPercentage: number;
  poleBPercentage: number;
  selectedPoleCode: PoleLetter;
  selectedPoleLabel: string;
  rawScore: number;
  maxPossibleScore: number;
  marginFromMidpoint: number;
  clarityBand: ClarityBand;
  tieBroken: boolean;
  answeredCount: number;
}

export interface AssessmentComputationResult {
  code: string;
  clusterId: ClusterId;
  dimensions: DimensionScoreResult[];
  clarityIndex: number;
  totalQuestions: number;
  answeredQuestions: number;
  borderlineCount: number;
  versionId: string;
}

export interface ClusterMeta {
  id: ClusterId;
  name: string;
  axisSignature: string;
  description: string;
  coreFocus: string;
  accentHex: string;
  surfaceTint: string;
}

export const CLUSTER_CATALOG: Record<ClusterId, ClusterMeta> = {
  architects: {
    id: 'architects',
    name: 'Systems Architects',
    axisSignature: 'Abstract · Logical',
    description:
      'Drawn to conceptual frameworks, structural coherence, and long-horizon problem solving through analytical synthesis.',
    coreFocus: 'Conceptual modeling, causal clarity, and independent systems design',
    accentHex: '#1E3A8A',
    surfaceTint: '#EFF6FF',
  },
  diplomats: {
    id: 'diplomats',
    name: 'Relational Catalysts',
    axisSignature: 'Abstract · Empathic',
    description:
      'Oriented toward human potential, narrative meaning, and aligning diverse perspectives around shared purpose.',
    coreFocus: 'Values-guided synthesis, psychological insight, and collaborative alignment',
    accentHex: '#0F766E',
    surfaceTint: '#F0FDFA',
  },
  stewards: {
    id: 'stewards',
    name: 'Structured Stewards',
    axisSignature: 'Grounded · Logical',
    description:
      'Focused on empirical reliability, verifiable standards, and turning complex goals into dependable operations.',
    coreFocus: 'Operational precision, evidence-based judgment, and durable execution',
    accentHex: '#334155',
    surfaceTint: '#F1F5F9',
  },
  artisans: {
    id: 'artisans',
    name: 'Exploratory Harmonizers',
    axisSignature: 'Grounded · Empathic',
    description:
      'Attuned to lived experience, practical care, and responsive action that adapts gracefully to people in the moment.',
    coreFocus: 'Tangible stewardship, interpersonal warmth, and adaptable responsiveness',
    accentHex: '#B45309',
    surfaceTint: '#FFFBEB',
  },
};

export const DEFAULT_DIMENSIONS: DimensionDefinition[] = [
  {
    id: 'energy',
    orderIndex: 1,
    name: 'Social Energy Orientation',
    shortName: 'Social Energy',
    summary:
      'How you tend to replenish attention and process emerging thoughts across social versus solitary settings.',
    poleACode: 'O',
    poleALabel: 'Outward',
    poleADescription:
      'Tends to gain momentum from active dialogue, collaborative environments, and thinking aloud with others.',
    poleBCode: 'R',
    poleBLabel: 'Reflective',
    poleBDescription:
      'Tends to recharge in quiet focus, preferring internal reflection before sharing finalized thoughts.',
  },
  {
    id: 'processing',
    orderIndex: 2,
    name: 'Information Processing',
    shortName: 'Processing',
    summary:
      'Whether your attention gravitates first toward overarching patterns and possibilities or concrete facts and details.',
    poleACode: 'A',
    poleALabel: 'Abstract',
    poleADescription:
      'Naturally notices underlying themes, conceptual connections, and hypothetical future trajectories.',
    poleBCode: 'G',
    poleBLabel: 'Grounded',
    poleBDescription:
      'Naturally anchors on observable evidence, practical precedent, and direct sensory specifics.',
  },
  {
    id: 'reasoning',
    orderIndex: 3,
    name: 'Evaluative Reasoning',
    shortName: 'Reasoning',
    summary:
      'Which primary lens you consult first when weighing trade-offs, resolving disagreements, or judging fairness.',
    poleACode: 'L',
    poleALabel: 'Logical',
    poleADescription:
      'Leans on internal consistency, objective criteria, and cause-and-effect analysis when evaluating choices.',
    poleBCode: 'E',
    poleBLabel: 'Empathic',
    poleBDescription:
      'Leans on relational context, human impact, and alignment with personal or communal values.',
  },
  {
    id: 'execution',
    orderIndex: 4,
    name: 'Execution Style',
    shortName: 'Execution',
    summary:
      'How you prefer to organize time, structure open-ended projects, and move toward completion.',
    poleACode: 'S',
    poleALabel: 'Structured',
    poleADescription:
      'Prefers clear milestones, defined expectations, and steady closure ahead of deadlines.',
    poleBCode: 'F',
    poleBLabel: 'Flexible',
    poleBDescription:
      'Prefers adaptive workflows, keeping options open as new information surfaces during execution.',
  },
  {
    id: 'tempo',
    orderIndex: 5,
    name: 'Decision Tempo & Risk',
    shortName: 'Decision Tempo',
    summary:
      'Your characteristic pacing when committing to a course of action under incomplete information.',
    poleACode: 'D',
    poleALabel: 'Decisive',
    poleADescription:
      'Comfortable committing early with directional confidence and iterating rapidly once underway.',
    poleBCode: 'M',
    poleBLabel: 'Measured',
    poleBDescription:
      'Prefers stress-testing assumptions, gathering contingencies, and pacing commitments deliberately.',
  },
  {
    id: 'expression',
    orderIndex: 6,
    name: 'Expressive Posture',
    shortName: 'Expression',
    summary:
      'How directly or diplomatically you surface viewpoints, disagreement, and personal reactions in conversation.',
    poleACode: 'V',
    poleALabel: 'Vocal',
    poleADescription:
      'Communicates candidly and explicitly, surfacing critiques and enthusiasm without much filtering.',
    poleBCode: 'C',
    poleBLabel: 'Composed',
    poleBDescription:
      'Communicates with measured tact and selective disclosure, reading room dynamics before speaking.',
  },
];

export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  versionId: 'v1.0-standard',
  versionName: 'Standard 30-Item Framework',
  threshold: 50,
  tieBreaker: 'primary-item',
  likertPoints: 7,
};

export const DEFAULT_QUESTIONS: AssessmentQuestion[] = [
  // Dimension 1: Social Energy Orientation (O vs R)
  {
    id: 'q-energy-1',
    dimensionId: 'energy',
    polarity: 'positive',
    weight: 1.2,
    orderIndex: 1,
    active: true,
    isAnchor: true,
    prompt: 'Working through a complex problem in live conversation with colleagues leaves me more energized than working alone.',
  },
  {
    id: 'q-energy-2',
    dimensionId: 'energy',
    polarity: 'negative',
    weight: 1,
    orderIndex: 2,
    active: true,
    prompt: 'After a full day of group meetings or social gatherings, I need extended quiet time to feel restored.',
  },
  {
    id: 'q-energy-3',
    dimensionId: 'energy',
    polarity: 'positive',
    weight: 1,
    orderIndex: 3,
    active: true,
    prompt: 'I find it natural to introduce myself and start conversations with unfamiliar people at professional events.',
  },
  {
    id: 'q-energy-4',
    dimensionId: 'energy',
    polarity: 'negative',
    weight: 1,
    orderIndex: 4,
    active: true,
    prompt: 'I prefer to refine my thoughts privately in writing before bringing them to a group discussion.',
  },
  {
    id: 'q-energy-5',
    dimensionId: 'energy',
    polarity: 'positive',
    weight: 1,
    orderIndex: 5,
    active: true,
    prompt: 'Variety in social interactions throughout the week keeps my motivation higher than long stretches of solitary focus.',
  },

  // Dimension 2: Information Processing (A vs G)
  {
    id: 'q-proc-1',
    dimensionId: 'processing',
    polarity: 'positive',
    weight: 1.2,
    orderIndex: 6,
    active: true,
    isAnchor: true,
    prompt: 'When learning a new topic, I want to grasp the overarching theory or pattern before diving into specific examples.',
  },
  {
    id: 'q-proc-2',
    dimensionId: 'processing',
    polarity: 'negative',
    weight: 1,
    orderIndex: 7,
    active: true,
    prompt: 'I trust step-by-step practical experience more than speculative models about how things might work in the future.',
  },
  {
    id: 'q-proc-3',
    dimensionId: 'processing',
    polarity: 'positive',
    weight: 1,
    orderIndex: 8,
    active: true,
    prompt: 'I frequently notice subtle analogies between unrelated fields and enjoy exploring what could exist beyond current norms.',
  },
  {
    id: 'q-proc-4',
    dimensionId: 'processing',
    polarity: 'negative',
    weight: 1,
    orderIndex: 9,
    active: true,
    prompt: 'In project reviews, I focus primarily on concrete metrics, observable details, and what has proven reliable.',
  },
  {
    id: 'q-proc-5',
    dimensionId: 'processing',
    polarity: 'positive',
    weight: 1,
    orderIndex: 10,
    active: true,
    prompt: 'Conversations about long-term possibilities and conceptual shifts hold my attention longer than operational logistics.',
  },

  // Dimension 3: Evaluative Reasoning (L vs E)
  {
    id: 'q-reas-1',
    dimensionId: 'reasoning',
    polarity: 'positive',
    weight: 1.2,
    orderIndex: 11,
    active: true,
    isAnchor: true,
    prompt: 'When making a difficult policy choice, consistent principles should carry more weight than individual exceptions.',
  },
  {
    id: 'q-reas-2',
    dimensionId: 'reasoning',
    polarity: 'negative',
    weight: 1,
    orderIndex: 12,
    active: true,
    prompt: 'Before settling on a decision, I instinctively consider how it will feel to everyone affected by the outcome.',
  },
  {
    id: 'q-reas-3',
    dimensionId: 'reasoning',
    polarity: 'positive',
    weight: 1,
    orderIndex: 13,
    active: true,
    prompt: 'I find it straightforward to separate the logical merits of an argument from my personal affinity for the speaker.',
  },
  {
    id: 'q-reas-4',
    dimensionId: 'reasoning',
    polarity: 'negative',
    weight: 1,
    orderIndex: 14,
    active: true,
    prompt: 'Preserving mutual trust and goodwill within a team matters to me at least as much as winning a technical debate.',
  },
  {
    id: 'q-reas-5',
    dimensionId: 'reasoning',
    polarity: 'positive',
    weight: 1,
    orderIndex: 15,
    active: true,
    prompt: 'Constructive feedback feels most respectful to me when it is direct, analytical, and focused on objective standards.',
  },

  // Dimension 4: Execution Style (S vs F)
  {
    id: 'q-exec-1',
    dimensionId: 'execution',
    polarity: 'positive',
    weight: 1.2,
    orderIndex: 16,
    active: true,
    isAnchor: true,
    prompt: 'I do my best work when milestones, responsibilities, and timelines are clearly mapped out before starting.',
  },
  {
    id: 'q-exec-2',
    dimensionId: 'execution',
    polarity: 'negative',
    weight: 1,
    orderIndex: 17,
    active: true,
    prompt: 'I prefer leaving parts of my schedule unscripted so I can adapt spontaneously when a better opportunity appears.',
  },
  {
    id: 'q-exec-3',
    dimensionId: 'execution',
    polarity: 'positive',
    weight: 1,
    orderIndex: 18,
    active: true,
    prompt: 'Unfinished tasks linger in my mind until I reach a clear sense of completion or documented closure.',
  },
  {
    id: 'q-exec-4',
    dimensionId: 'execution',
    polarity: 'negative',
    weight: 1,
    orderIndex: 19,
    active: true,
    prompt: 'Rigid checklists feel more constraining than helpful when I am exploring a creative or evolving challenge.',
  },
  {
    id: 'q-exec-5',
    dimensionId: 'execution',
    polarity: 'positive',
    weight: 1,
    orderIndex: 20,
    active: true,
    prompt: 'I naturally organize files, notes, and commitments into predictable systems I can rely on consistently.',
  },

  // Dimension 5: Decision Tempo & Risk (D vs M)
  {
    id: 'q-tempo-1',
    dimensionId: 'tempo',
    polarity: 'positive',
    weight: 1.2,
    orderIndex: 21,
    active: true,
    isAnchor: true,
    prompt: 'Once I see a promising direction, I prefer to commit and adjust in motion rather than wait for complete certainty.',
  },
  {
    id: 'q-tempo-2',
    dimensionId: 'tempo',
    polarity: 'negative',
    weight: 1,
    orderIndex: 22,
    active: true,
    prompt: 'I feel most confident when I have thoroughly mapped potential downsides and fallback plans before committing.',
  },
  {
    id: 'q-tempo-3',
    dimensionId: 'tempo',
    polarity: 'positive',
    weight: 1,
    orderIndex: 23,
    active: true,
    prompt: 'In ambiguous situations, I would rather make a bold reversible move quickly than risk missing a window of momentum.',
  },
  {
    id: 'q-tempo-4',
    dimensionId: 'tempo',
    polarity: 'negative',
    weight: 1,
    orderIndex: 24,
    active: true,
    prompt: 'Important choices benefit from sleeping on them and checking additional perspectives before locking in a path.',
  },
  {
    id: 'q-tempo-5',
    dimensionId: 'tempo',
    polarity: 'positive',
    weight: 1,
    orderIndex: 25,
    active: true,
    prompt: 'Calculated uncertainty feels stimulating to me when there is room for meaningful upside.',
  },

  // Dimension 6: Expressive Posture (V vs C)
  {
    id: 'q-expr-1',
    dimensionId: 'expression',
    polarity: 'positive',
    weight: 1.2,
    orderIndex: 26,
    active: true,
    isAnchor: true,
    prompt: 'When I disagree with an approach in a meeting, I voice my perspective openly and directly in the moment.',
  },
  {
    id: 'q-expr-2',
    dimensionId: 'expression',
    polarity: 'negative',
    weight: 1,
    orderIndex: 27,
    active: true,
    prompt: 'I usually observe the emotional tone of a room carefully before deciding how much of my reaction to share.',
  },
  {
    id: 'q-expr-3',
    dimensionId: 'expression',
    polarity: 'positive',
    weight: 1,
    orderIndex: 28,
    active: true,
    prompt: 'People rarely have to guess where I stand because I state my expectations and impressions transparently.',
  },
  {
    id: 'q-expr-4',
    dimensionId: 'expression',
    polarity: 'negative',
    weight: 1,
    orderIndex: 29,
    active: true,
    prompt: 'I prefer conveying sensitive feedback privately and diplomatically rather than challenging someone in front of peers.',
  },
  {
    id: 'q-expr-5',
    dimensionId: 'expression',
    polarity: 'positive',
    weight: 1,
    orderIndex: 30,
    active: true,
    prompt: 'Candid debate energizes me and helps clarify ideas faster than overly cautious politeness.',
  },
];

export const LIKERT_7_LABELS: Array<{ value: number; label: string; shortLabel: string }> = [
  { value: 1, label: 'Strongly Disagree', shortLabel: 'Strongly Disagree' },
  { value: 2, label: 'Disagree', shortLabel: 'Disagree' },
  { value: 3, label: 'Slightly Disagree', shortLabel: 'Slightly' },
  { value: 4, label: 'Neutral', shortLabel: 'Neutral' },
  { value: 5, label: 'Slightly Agree', shortLabel: 'Slightly' },
  { value: 6, label: 'Agree', shortLabel: 'Agree' },
  { value: 7, label: 'Strongly Agree', shortLabel: 'Strongly Agree' },
];

export const LIKERT_5_LABELS: Array<{ value: number; label: string; shortLabel: string }> = [
  { value: 1, label: 'Strongly Disagree', shortLabel: 'Strongly Disagree' },
  { value: 2, label: 'Disagree', shortLabel: 'Disagree' },
  { value: 3, label: 'Neutral', shortLabel: 'Neutral' },
  { value: 4, label: 'Agree', shortLabel: 'Agree' },
  { value: 5, label: 'Strongly Agree', shortLabel: 'Strongly Agree' },
];
