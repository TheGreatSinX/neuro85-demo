import { CLUSTER_CATALOG, type ClusterId } from './framework.ts';
import { resolveClusterFromCode } from './scoringEngine.ts';

export interface ProfileSections {
  overview: string;
  coreCharacteristics: string[];
  naturalStrengths: string[];
  potentialChallenges: string[];
  decisionMaking: string;
  communicationPreferences: string;
  socialInteraction: string;
  learningPreferences: string;
  workplaceBehavior: string;
  relationshipTendencies: string;
  careerEnvironments: string[];
  developmentRecommendations: string[];
}

export interface PersonalityProfile {
  code: string;
  formattedCode: string;
  archetypeName: string;
  tagline: string;
  clusterId: ClusterId;
  clusterName: string;
  traits: string[];
  sections: ProfileSections;
}

export interface ProfileOverride {
  code: string;
  archetypeName?: string;
  tagline?: string;
  overview?: string;
}

const ARCHETYPE_NAMES: Record<string, { name: string; tagline: string }> = {
  // Systems Architects (A + L) — 16 types
  OALSDV: { name: 'The Executive Strategist', tagline: 'Mobilizes teams around rigorous long-range frameworks with direct conviction.' },
  OALSDC: { name: 'The Systems Diplomat', tagline: 'Builds coherent architectural plans while orchestrating alignment with poised clarity.' },
  OALSMV: { name: 'The Candid Planner', tagline: 'Tests strategic blueprints openly through thorough structural scrutiny.' },
  OALSMC: { name: 'The Deliberate Organizer', tagline: 'Turns complex conceptual models into calm, stress-tested roadmaps.' },
  OALFDV: { name: 'The Venture Synthesist', tagline: 'Connects disparate ideas into bold initiatives and rallies momentum quickly.' },
  OALFDC: { name: 'The Adaptive Convenor', tagline: 'Navigates rapid conceptual shifts while guiding groups with measured composure.' },
  OALFMV: { name: 'The Dialectical Explorer', tagline: 'Challenges conventional assumptions aloud to surface stronger systemic patterns.' },
  OALFMC: { name: 'The Curious Integrator', tagline: 'Explores wide networks of ideas and synthesizes patterns with quiet precision.' },
  RALSDV: { name: 'The Sovereign Architect', tagline: 'Designs comprehensive systems independently and articulates decisions without ambiguity.' },
  RALSDC: { name: 'The Quiet Masterbuilder', tagline: 'Constructs enduring conceptual structures with disciplined foresight and restraint.' },
  RALSMV: { name: 'The Rigorous Critic', tagline: 'Evaluates theories methodically and voices structural flaws with unvarnished clarity.' },
  RALSMC: { name: 'The Archival Theorist', tagline: 'Refines intricate mental models through solitary study and careful verification.' },
  RALFDV: { name: 'The Independent Pioneer', tagline: 'Pursues unconventional prototypes rapidly once an internal thesis clicks.' },
  RALFDC: { name: 'The Silent Catalyst', tagline: 'Spots asymmetric opportunities early and adapts quietly ahead of shifting trends.' },
  RALFMV: { name: 'The Conceptual Skeptic', tagline: 'Probes underlying logic with candid inquiry while resisting premature closure.' },
  RALFMC: { name: 'The Reflective Polymath', tagline: 'Weaves cross-disciplinary insights privately at a patient, unhurried cadence.' },

  // Relational Catalysts (A + E) — 16 types
  OAESDV: { name: 'The Galvanizing Mentor', tagline: 'Articulates shared purpose with warmth, urgency, and structured direction.' },
  OAESDC: { name: 'The Guiding Orchestrator', tagline: 'Turns visionary human goals into organized milestones with calm authority.' },
  OAESMV: { name: 'The Principled Advocate', tagline: 'Champions people-centered structures through earnest dialogue and steady pacing.' },
  OAESMC: { name: 'The Purposeful Steward', tagline: 'Cultivates long-term community alignment with patient, dependable care.' },
  OAEFDV: { name: 'The Expressive Visionary', tagline: 'Sparks imaginative collaboration and leaps toward meaningful possibilities.' },
  OAEFDC: { name: 'The Resonant Connector', tagline: 'Bridges diverse circles effortlessly, adapting gracefully to emerging human needs.' },
  OAEFMV: { name: 'The Candid Idealist', tagline: 'Invites open reflection on shared values while keeping pathways exploratory.' },
  OAEFMC: { name: 'The Empathic Interpreter', tagline: 'Reads nuanced interpersonal currents and translates ideals into gentle consensus.' },
  RAESDV: { name: 'The Convicted Counselor', tagline: 'Holds deep personal insight and delivers clear, decisive guidance when called.' },
  RAESDC: { name: 'The Quiet Visionary', tagline: 'Nurtures meaningful long-term visions behind the scenes with steady resolve.' },
  RAESMV: { name: 'The Thoughtful Ethicist', tagline: 'Examines human impact carefully and speaks directly when core values are at stake.' },
  RAESMC: { name: 'The Reflective Confidant', tagline: 'Offers deeply considered perspective grounded in empathy and quiet continuity.' },
  RAEFDV: { name: 'The Independent Storyteller', tagline: 'Pursues authentic creative expression quickly once personal resonance is felt.' },
  RAEFDC: { name: 'The Subtle Alchemist', tagline: 'Transforms abstract emotional nuance into adaptive, understated support.' },
  RAEFMV: { name: 'The Earnest Seeker', tagline: 'Explores meaning openly and questions surface conventions with heartfelt candor.' },
  RAEFMC: { name: 'The Contemplative Idealist', tagline: 'Dwells in rich inner reflection, honoring complexity and unforced growth.' },

  // Structured Stewards (G + L) — 16 types
  OGLSDV: { name: 'The Operational Commander', tagline: 'Drives tangible execution with clear standards, brisk tempo, and direct feedback.' },
  OGLSDC: { name: 'The Executive Anchor', tagline: 'Maintains steady operational rhythm and decisive coordination under pressure.' },
  OGLSMV: { name: 'The Standards Auditor', tagline: 'Protects quality through verifiable benchmarks and candid procedural review.' },
  OGLSMC: { name: 'The Methodical Coordinator', tagline: 'Aligns practical logistics reliably with calm, measured consistency.' },
  OGLFDV: { name: 'The Tactical Pragmatist', tagline: 'Solves real-world bottlenecks rapidly using hands-on experimentation.' },
  OGLFDC: { name: 'The Agile Operator', tagline: 'Responds smoothly to shifting ground realities while keeping execution clear.' },
  OGLFMV: { name: 'The Practical Troubleshooter', tagline: 'Diagnoses concrete inefficiencies aloud and adapts workflows on the fly.' },
  OGLFMC: { name: 'The Grounded Observer', tagline: 'Tracks factual patterns across teams and adjusts processes without friction.' },
  RGLSDV: { name: 'The Precision Engineer', tagline: 'Executes complex technical standards independently with decisive accuracy.' },
  RGLSDC: { name: 'The Dependable Custodian', tagline: 'Guards institutional continuity through quiet, methodical thoroughness.' },
  RGLSMV: { name: 'The Empirical Analyst', tagline: 'Verifies facts rigorously and states objective conclusions without embellishment.' },
  RGLSMC: { name: 'The Quiet Specialist', tagline: 'Builds deep domain mastery through patient repetition and disciplined focus.' },
  RGLFDV: { name: 'The Autonomous Fixer', tagline: 'Steps in decisively to repair concrete problems with minimal procedural drag.' },
  RGLFDC: { name: 'The Composed Craftsman', tagline: 'Adapts tools and techniques fluidly in quiet pursuit of tangible quality.' },
  RGLFMV: { name: 'The Candid Realist', tagline: 'Points out practical realities plainly while remaining open to iterative fixes.' },
  RGLFMC: { name: 'The Measured Artisan', tagline: 'Works unobtrusively with concrete materials, testing each step carefully.' },

  // Exploratory Harmonizers (G + E) — 16 types
  OGESDV: { name: 'The Energetic Host', tagline: 'Organizes welcoming environments decisively so people feel supported in action.' },
  OGESDC: { name: 'The Community Pillar', tagline: 'Blends practical reliability with warm, composed attentiveness to others.' },
  OGESMV: { name: 'The Caring Organizer', tagline: 'Checks in thoughtfully on team well-being while maintaining dependable structure.' },
  OGESMC: { name: 'The Gracious Keeper', tagline: 'Preserves shared traditions and everyday harmony through steady, quiet care.' },
  OGEFDV: { name: 'The Spontaneous Collaborator', tagline: 'Brings immediate warmth and lively momentum to shared real-world experiences.' },
  OGEFDC: { name: 'The Attentive Facilitator', tagline: 'Creates relaxed social flow while reading and supporting practical group needs.' },
  OGEFMV: { name: 'The Warm Conversationalist', tagline: 'Engages openly with people in the moment, valuing candid human connection.' },
  OGEFMC: { name: 'The Gentle Companion', tagline: 'Moves easily with everyday rhythms, offering calm presence and sincere care.' },
  RGESDV: { name: 'The Devoted Protector', tagline: 'Acts decisively on practical commitments made to the people they trust.' },
  RGESDC: { name: 'The Steadfast Caretaker', tagline: 'Supports loved ones and teams reliably through quiet, consistent action.' },
  RGESMV: { name: 'The Grounded Ally', tagline: 'Balances thoughtful caution with honest, practical loyalty in close circles.' },
  RGESMC: { name: 'The Serene Preserver', tagline: 'Tends to concrete details and interpersonal peace with unhurried grace.' },
  RGEFDV: { name: 'The Tactile Creator', tagline: 'Follows immediate aesthetic and human instincts into hands-on creation.' },
  RGEFDC: { name: 'The Quiet Responder', tagline: 'Notices unspoken practical needs and steps in gracefully without fanfare.' },
  RGEFMV: { name: 'The Authentic Experientialist', tagline: 'Stays true to lived sensation and speaks honestly from personal experience.' },
  RGEFMC: { name: 'The Peaceful Harmonizer', tagline: 'Brings calm, grounded empathy to everyday moments without forcing structure.' },
};

function buildSections(code: string, archetypeName: string): ProfileSections {
  const [e, p, r, x, t, v] = code.split('');
  const clusterId = resolveClusterFromCode(code);
  const cluster = CLUSTER_CATALOG[clusterId];

  const isOutward = e === 'O';
  const isAbstract = p === 'A';
  const isLogical = r === 'L';
  const isStructured = x === 'S';
  const isDecisive = t === 'D';
  const isVocal = v === 'V';

  const overview = `${archetypeName} (${code.split('').join('-')}) belongs to the ${cluster.name} cluster (${cluster.axisSignature}). ${
    isOutward
      ? 'This profile tends to gain momentum from active exchange and visible collaboration,'
      : 'This profile tends to do its deepest synthesis in quiet, uninterrupted focus,'
  } ${
    isAbstract
      ? 'gravitating naturally toward conceptual patterns, systemic possibilities, and long-horizon themes.'
      : 'anchoring naturally in concrete facts, observable evidence, and immediate practical utility.'
  } When evaluating trade-offs, ${
    isLogical
      ? 'internal consistency and causal clarity usually serve as the primary compass,'
      : 'human context, shared values, and relational impact usually lead the evaluation,'
  } paired with ${
    isStructured
      ? 'a preference for deliberate milestones and clear closure.'
      : 'an adaptive workflow that leaves room for emerging discoveries.'
  }`;

  const coreCharacteristics = [
    isOutward
      ? 'Gains cognitive energy from active conversation, live sounding boards, and shared momentum.'
      : 'Replenishes focus through solitude, preferring time to refine ideas internally before presenting them.',
    isAbstract
      ? 'Spots overarching patterns, second-order implications, and conceptual connections quickly.'
      : 'Attends closely to verifiable details, lived context, and realistic implementation constraints.',
    isLogical
      ? 'Evaluates options against consistent principles, structural coherence, and objective criteria.'
      : 'Weighs decisions through interpersonal resonance, emotional nuance, and stakeholder well-being.',
    isStructured
      ? 'Establishes clear expectations, ordered sequences, and reliable follow-through.'
      : 'Keeps plans responsive so methods can evolve as real-time feedback arrives.',
    isDecisive
      ? 'Comfortable committing directionally under uncertainty and refining course during motion.'
      : 'Prefers stress-testing assumptions and mapping contingencies prior to locking in commitments.',
    isVocal
      ? 'Communicates perspectives candidly and transparently, reducing guesswork for collaborators.'
      : 'Modulates expression thoughtfully, choosing timing and framing to preserve constructive space.',
  ];

  const naturalStrengths = [
    isAbstract && isLogical
      ? 'Synthesizing ambiguous, multi-variable challenges into coherent conceptual architectures.'
      : isAbstract && !isLogical
      ? 'Connecting long-range purpose with human motivation so people understand why a path matters.'
      : !isAbstract && isLogical
      ? 'Translating broad objectives into dependable, verifiable operational steps.'
      : 'Noticing immediate human needs and responding with practical, reassuring care.',
    isStructured && isDecisive
      ? 'Converting plans into timely execution without losing sight of milestones.'
      : !isStructured && isDecisive
      ? 'Responding swiftly to unexpected shifts and seizing emerging windows of opportunity.'
      : isStructured && !isDecisive
      ? 'Maintaining high reliability and catching procedural risks before they compound.'
      : 'Holding space for nuance and discovering creative alternatives when rigid plans stall.',
    isVocal
      ? 'Surfacing critical assumptions early through direct, unambiguous communication.'
      : 'De-escalating tension and listening deeply before offering measured, high-signal input.',
  ];

  const potentialChallenges = [
    isDecisive
      ? 'Under time pressure, may commit to a direction before quieter or more cautious stakeholders feel fully heard.'
      : 'Under ambiguity, may extend analysis or contingency review longer than fast-moving collaborators expect.',
    isVocal
      ? 'Direct candor can occasionally feel abrupt to more composed teammates unless paired with explicit context.'
      : 'Diplomatic restraint can sometimes leave collaborators unsure of true reservations until later in a project.',
    isStructured
      ? 'Unexpected scope changes may create friction if new information disrupts carefully sequenced plans.'
      : 'Open-ended exploration can occasionally delay final closure or documentation on routine tasks.',
  ];

  const decisionMaking = `Decisions tend to begin by ${
    isAbstract ? 'scanning for broader patterns and future implications' : 'gathering concrete facts and proven precedents'
  }, then filtering alternatives through ${
    isLogical ? 'analytical consistency and cause-and-effect rigor' : 'human impact and alignment with core values'
  }. Because your tempo leans ${
    isDecisive ? 'Decisive' : 'Measured'
  }, you typically ${
    isDecisive
      ? 'favor directional momentum—making a timely call and adjusting through feedback rather than waiting for exhaustive certainty.'
      : 'prefer deliberate verification—checking blind spots, consulting key inputs, and confirming contingencies before committing.'
  }`;

  const communicationPreferences = `In conversation, ${archetypeName} leans ${
    isVocal ? 'Vocal' : 'Composed'
  } and ${isOutward ? 'Outward' : 'Reflective'}. ${
    isVocal
      ? 'You tend to appreciate straightforward dialogue where disagreements are named plainly and expectations are explicit.'
      : 'You tend to appreciate thoughtful pacing, private space for sensitive feedback, and language that respects interpersonal tone.'
  } Pairing ${
    isAbstract ? 'big-picture framing' : 'concrete examples'
  } with ${
    isLogical ? 'clear reasoning' : 'acknowledgment of people affected'
  } helps your ideas land most effectively across different listeners.`;

  const socialInteraction = `${
    isOutward
      ? 'Broad engagement and active group dialogue often feel invigorating, making it natural to initiate connections and build shared energy.'
      : 'Smaller, high-trust exchanges and intentional one-on-one conversations generally feel more restorative than large, unscheduled crowds.'
  } Across social settings, ${
    isVocal
      ? 'others usually know where you stand quickly, appreciating your openness and clarity.'
      : 'people often experience you as observant, calm, and selective with personal disclosure until trust deepens.'
  }`;

  const learningPreferences = `Learning flows best when ${
    isAbstract
      ? 'conceptual frameworks and underlying principles are introduced early so details have a mental map to attach to'
      : 'hands-on examples, real-world demonstrations, and step-by-step practice anchor the material immediately'
  }. ${
    isOutward
      ? 'Discussing concepts aloud, teaching peers, or workshopping ideas in a group accelerates retention.'
      : 'Uninterrupted reading, personal note synthesis, and quiet experimentation accelerate retention.'
  } ${
    isStructured
      ? 'Clear syllabi and progressive milestones keep study momentum steady.'
      : 'Self-directed exploration and following curiosity across adjacent topics keep engagement high.'
  }`;

  const workplaceBehavior = `At work, this profile tends to gravitate toward ${
    isStructured
      ? 'well-defined ownership, clear accountability, and predictable review cadences'
      : 'autonomous problem-solving, evolving briefs, and room to iterate on methods'
  }. ${
    isLogical
      ? 'Peers often rely on you for fair, objective judgment when priorities compete.'
      : 'Peers often rely on you to maintain psychological safety and keep human realities visible.'
  } ${
    isDecisive
      ? 'You help teams break deadlocks and move from discussion into action.'
      : 'You help teams avoid costly oversights by asking the stabilizing questions others skip.'
  }`;

  const relationshipTendencies = `In close partnerships and friendships, ${archetypeName} values ${
    isLogical ? 'honesty, reliability, and shared intellectual respect' : 'emotional attunement, mutual care, and authentic presence'
  }. ${
    isOutward
      ? 'Shared activities and active conversation keep connection vibrant, though building in quiet decompression helps balance energy.'
      : 'Unrushed quality time and steady loyalty form the backbone of trust, especially when expectations around solitude are communicated clearly.'
  } ${
    isVocal
      ? 'Naming needs directly prevents unspoken resentment, while softening delivery during tense moments deepens mutual safety.'
      : 'Thoughtful listening nurtures peace, while voicing boundaries earlier helps partners understand your inner world.'
  }`;

  const careerEnvironments = [
    isAbstract && isLogical
      ? 'Systems architecture, research strategy, product design, or organizational modeling'
      : isAbstract && !isLogical
      ? 'Advisory leadership, learning design, organizational development, or editorial strategy'
      : !isAbstract && isLogical
      ? 'Operations engineering, quality assurance, financial analysis, or technical project delivery'
      : 'Client stewardship, community programs, healthcare coordination, or craft-oriented services',
    isStructured
      ? 'Environments with clear quality benchmarks, long-term roadmaps, and respected standards'
      : 'Environments with iterative workflows, cross-functional problem solving, and adaptive autonomy',
    isOutward
      ? 'Collaborative teams featuring regular dialogue, facilitation, or stakeholder engagement'
      : 'Focused roles protecting deep-work blocks alongside small, high-trust collaboration circles',
  ];

  const developmentRecommendations = [
    isDecisive
      ? 'Build a brief deliberate pause before major commitments to invite quieter viewpoints and surface hidden assumptions.'
      : 'Practice setting clear decision deadlines for reversible choices so thoroughness remains an asset rather than a bottleneck.',
    isVocal
      ? 'Pair candid critiques with explicit intent and curiosity questions so directness invites dialogue rather than defensiveness.'
      : 'Share emerging thoughts slightly earlier in draft form so collaborators can benefit from your perspective sooner.',
    isStructured
      ? 'Leave intentional buffer blocks in your schedule to accommodate unexpected insights without eroding calm.'
      : 'Adopt lightweight closure habits—brief weekly checklists or written recaps—to anchor creative exploration.',
  ];

  return {
    overview,
    coreCharacteristics,
    naturalStrengths,
    potentialChallenges,
    decisionMaking,
    communicationPreferences,
    socialInteraction,
    learningPreferences,
    workplaceBehavior,
    relationshipTendencies,
    careerEnvironments,
    developmentRecommendations,
  };
}

const POLES: Array<[string, string]> = [
  ['O', 'R'],
  ['A', 'G'],
  ['L', 'E'],
  ['S', 'F'],
  ['D', 'M'],
  ['V', 'C'],
];

export const ALL_CODES_64: string[] = (() => {
  const codes: string[] = [];
  for (const e of POLES[0]) {
    for (const p of POLES[1]) {
      for (const r of POLES[2]) {
        for (const x of POLES[3]) {
          for (const t of POLES[4]) {
            for (const v of POLES[5]) {
              codes.push(`${e}${p}${r}${x}${t}${v}`);
            }
          }
        }
      }
    }
  }
  return codes;
})();

const POLE_LABELS: Record<string, string> = {
  O: 'Outward',
  R: 'Reflective',
  A: 'Abstract',
  G: 'Grounded',
  L: 'Logical',
  E: 'Empathic',
  S: 'Structured',
  F: 'Flexible',
  D: 'Decisive',
  M: 'Measured',
  V: 'Vocal',
  C: 'Composed',
};

export function getProfileByCode(code: string, override?: ProfileOverride | null): PersonalityProfile {
  const normalized = code.toUpperCase().replace(/[^A-Z]/g, '');
  const validCode = ARCHETYPE_NAMES[normalized] ? normalized : ALL_CODES_64[0];
  const clusterId = resolveClusterFromCode(validCode);
  const cluster = CLUSTER_CATALOG[clusterId];
  const base = ARCHETYPE_NAMES[validCode];
  const archetypeName = override?.archetypeName?.trim() || base.name;
  const tagline = override?.tagline?.trim() || base.tagline;
  const sections = buildSections(validCode, archetypeName);

  if (override?.overview?.trim()) {
    sections.overview = override.overview.trim();
  }

  return {
    code: validCode,
    formattedCode: validCode.split('').join('-'),
    archetypeName,
    tagline,
    clusterId,
    clusterName: cluster.name,
    traits: validCode.split('').map((letter) => POLE_LABELS[letter] || letter),
    sections,
  };
}

export function getAllProfiles(overridesMap: Record<string, ProfileOverride> = {}): PersonalityProfile[] {
  return ALL_CODES_64.map((code) => getProfileByCode(code, overridesMap[code]));
}
