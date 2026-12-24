import { z } from 'zod';

export const positionCategorySchema = z.enum(['GK', 'DF', 'MF', 'FW']);

export const teamTacticsSchema = z.object({
  teamPlaystyle: z.enum([
    'Possession Game',
    'Quick Counter',
    'Long Ball Counter',
    'Out Wide',
    'Long Ball',
  ]),
  attackingApproach: z.string().trim().min(1).max(60),
  defensiveApproach: z.enum([
    'High Counter-Press',
    'Mid-Block Compact',
    'Low Block',
    'Aggressive Ball-Winning',
  ]),
  buildUpApproach: z.enum([
    'Short Passing',
    'Mixed',
    'Direct Vertical',
    'Wing Progression',
  ]),
  passingStyle: z.enum(['Short', 'Balanced', 'Direct']),
  tempo: z.enum(['Patient', 'Balanced', 'Fast']),
  pressingIntensity: z.number().int().min(1).max(10),
  defensiveLine: z.number().int().min(1).max(10),
  width: z.number().int().min(1).max(10),
});

export const assignedPlayerSchema = z.object({
  playerId: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(80),
  naturalPosition: z.string().trim().min(1).max(16),
  playablePositions: z.array(z.string().trim().min(1).max(16)).max(13).optional(),
  playerPlaystyle: z.string().trim().max(48).optional(),
  attackingPlaystyle: z.string().trim().max(48).optional(),
  defendingPlaystyle: z.string().trim().max(48).optional(),
  overallRating: z.number().int().min(40).max(120).optional(),
  cardType: z.string().trim().max(40).optional(),
  club: z.string().trim().max(64).optional(),
  imageUrl: z.string().trim().max(500).optional(),
});

export const defensivePositionSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  code: z.string().trim().min(1).max(8),
  role: z.string().trim().min(1).max(48),
  cat: positionCategorySchema,
  zoneId: z.number().int().min(1).max(20).optional(),
});

export const benchPlayerSlotSchema = z.object({
  benchSlot: z.number().int().min(1).max(12),
  code: z.string().trim().min(1).max(8),
  role: z.string().trim().min(1).max(48),
  cat: positionCategorySchema,
  assignedPlayer: assignedPlayerSchema.optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(5).optional(),
});

export const playerSlotSchema = z.object({
  id: z.number().int().min(1).max(11),
  code: z.string().trim().min(1).max(8),
  role: z.string().trim().min(1).max(48),
  cat: positionCategorySchema,
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  defensivePosition: defensivePositionSchema.optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(5),
  instructions: z.array(z.string().trim().min(1).max(40)).max(3).optional(),
  zoneId: z.number().int().min(1).max(20).optional(),
  assignedPlayer: assignedPlayerSchema.optional(),
});

export const createFormationSchema = z.object({
  name: z.string().trim().min(1).max(48),
  players: z.array(playerSlotSchema).length(11),
  bench: z.array(benchPlayerSlotSchema).max(12).optional(),
  fluidFormationEnabled: z.boolean().optional(),
  teamTactics: teamTacticsSchema.optional(),
  parentFormationId: z.string().trim().min(1).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const updateFormationSchema = z.object({
  name: z.string().trim().min(1).max(48).optional(),
  players: z.array(playerSlotSchema).length(11),
  bench: z.array(benchPlayerSlotSchema).max(12).optional(),
  fluidFormationEnabled: z.boolean().optional(),
  teamTactics: teamTacticsSchema.optional(),
  notes: z.string().trim().max(500).optional(),
});

export const cloneFormationSchema = z.object({
  name: z.string().trim().min(1).max(48).optional(),
  notes: z.string().trim().max(500).optional(),
});

const optRoundedInt = (min: number, max: number) =>
  z
    .number()
    .min(min)
    .max(max)
    .transform((v) => Math.round(v))
    .optional();

export const goalEventSchema = z.object({
  minute: z
    .number()
    .min(0)
    .max(130)
    .transform((v) => Math.round(v))
    .optional(),
  stoppageMinute: z
    .number()
    .min(1)
    .max(20)
    .transform((v) => Math.round(v))
    .optional(),
  zoneId: z.number().int().min(1).max(20),
  originZoneId: z.number().int().min(1).max(20).optional(),
  involvedZoneIds: z.array(z.number().int().min(1).max(20)).max(8).optional(),
  method: z.string().trim().min(1).max(120),
  scorerRole: z.string().trim().min(1).max(24).optional(),
  scorerCode: z.string().trim().min(1).max(24).optional(),
  assistCode: z.string().trim().min(1).max(24).optional(),
  buildUpPattern: z
    .enum([
      'unknown',
      'counterattack',
      'quick_counter',
      'long_ball',
      'positional',
      'through_ball',
      'lofted_through_ball',
      'combination',
      'wing_play',
      'crossing',
      'cutback',
      'pressing_turnover',
      'long_shot',
      'set_piece',
      'penalty',
      'own_goal',
      'rebound',
      'individual',
    ])
    .optional(),
  involvedPlayerCodes: z.array(z.string().trim().min(1).max(24)).max(6).optional(),
  concedeCause: z
    .enum([
      'unknown',
      'defensive_error',
      'positional_mistake',
      'counterattack',
      'transition',
      'through_ball',
      'wing_overload',
      'crossing_header',
      'marking_failure',
      'possession_loss',
      'pressing_bypassed',
      'long_shot',
      'set_piece',
      'penalty',
      'gk_error',
      'rebound',
      'individual_brilliance',
    ])
    .optional(),
  notes: z.string().trim().max(500).optional(),
});

export const positionTransitionSchema = z.object({
  position: z.string().trim().min(1).max(16),
  zoneId: z.number().int().min(1).max(20).optional(),
  fromMinute: optRoundedInt(0, 130),
  toMinute: optRoundedInt(0, 130),
});

export const playerRatingSchema = z.object({
  slotId: z.number().int().min(1).max(30),
  playerId: z.string().trim().max(64).optional(),
  playerName: z.string().trim().max(80).optional(),
  playerPlaystyle: z.string().trim().max(48).optional(),
  code: z.string().trim().min(1).max(16),
  appearanceRole: z.enum(['starter', 'sub_on']).optional(),
  minuteOn: optRoundedInt(0, 130),
  minuteOff: optRoundedInt(0, 130),
  replacedPlayerName: z.string().trim().max(80).optional(),
  switchedPositions: z.array(positionTransitionSchema).max(6).optional(),
  rating: z.number().min(0).max(10),
  goals: optRoundedInt(0, 50),
  assists: optRoundedInt(0, 50),
  keyPasses: optRoundedInt(0, 50),
  defensiveContributions: optRoundedInt(0, 100),
  isMom: z.boolean().optional(),
  performanceTag: z.enum(['standout', 'neutral', 'underperformed']).optional(),
  observation: z.string().trim().max(500).optional(),
});

export const createBlockSchema = z.object({
  formationId: z.string().trim().min(1).optional(),
  formationName: z.string().trim().min(1).max(48),
  name: z.string().trim().min(1).max(64),
  targetMatches: z.number().int().min(1).max(20).optional(),
  notes: z.string().trim().max(500).optional(),
  players: z.array(playerSlotSchema).length(11),
  bench: z.array(benchPlayerSlotSchema).max(12).optional(),
  fluidFormationEnabled: z.boolean().optional(),
  teamTactics: teamTacticsSchema.optional(),
});

export const syncBlockTacticsSchema = z.object({
  formationId: z.string().trim().min(1).optional(),
  formationName: z.string().trim().min(1).max(48).optional(),
  players: z.array(playerSlotSchema).length(11),
  bench: z.array(benchPlayerSlotSchema).max(12).optional(),
  fluidFormationEnabled: z.boolean().optional(),
  teamTactics: teamTacticsSchema.optional(),
});

export const createMatchLogSchema = z.object({
  opponent: z.string().trim().min(1).max(120),
  opponentFormation: z.string().trim().max(120).optional(),
  opponentApproach: z.string().trim().max(120).optional(),
  result: z.enum(['W', 'D', 'L']),
  goalsFor: z
    .number()
    .min(0)
    .max(50)
    .transform((v) => Math.round(v)),
  goalsAgainst: z
    .number()
    .min(0)
    .max(50)
    .transform((v) => Math.round(v)),
  matchEndType: z.enum(['full_time', 'in_game_forfeit', 'rage_quit_disconnect']).optional(),
  endedAtMinute: optRoundedInt(1, 120),
  possessionPct: z.number().min(0).max(100).optional(),
  shots: optRoundedInt(0, 200),
  shotsOnTarget: optRoundedInt(0, 200),
  xgFor: z.number().min(0).max(50).optional(),
  xgAgainst: z.number().min(0).max(50).optional(),
  totalPasses: optRoundedInt(0, 2000),
  successfulPasses: optRoundedInt(0, 2000),
  passAccuracyPct: z.number().min(0).max(100).optional(),
  tackles: optRoundedInt(0, 300),
  interceptions: optRoundedInt(0, 300),
  clearances: optRoundedInt(0, 300),
  crosses: optRoundedInt(0, 200),
  corners: optRoundedInt(0, 100),
  fouls: optRoundedInt(0, 100),
  offsides: optRoundedInt(0, 100),
  freeKicks: optRoundedInt(0, 100),
  saves: optRoundedInt(0, 100),
  avgRating: z.number().min(0).max(10).optional(),
  playerRatings: z.array(playerRatingSchema).max(23).optional(),
  scoredGoals: z.array(goalEventSchema).max(30).optional(),
  concededGoals: z.array(goalEventSchema).max(30).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export const analyzeBlockSchema = z.object({
  previousBlockId: z.string().trim().min(1).optional(),
  focus: z.string().trim().max(400).optional(),
  preliminary: z.boolean().optional(),
  customPrompt: z.string().trim().max(65000).optional(),
  promptId: z.string().trim().min(1).optional(),
  promptName: z.string().trim().max(80).optional(),
});

export const upsertPromptSchema = z.object({
  name: z.string().trim().min(1).max(80),
  systemPrompt: z.string().trim().min(10).max(65000),
});

export const coachAttachmentMetaSchema = z.object({
  name: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z.number().nonnegative(),
  isImage: z.boolean(),
  previewDataUrl: z.string().max(45000).optional(),
});

export const coachChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().max(8000),
  attachments: z.array(coachAttachmentMetaSchema).max(6).optional(),
});

export const coachChatSchema = z.object({
  message: z.string().trim().max(4000).default(''),
  history: z.array(coachChatMessageSchema).max(24).optional(),
  sessionId: z.string().trim().max(80).optional(),
  sessionTitle: z.string().trim().max(120).optional(),
});

export const updateCoachSessionSchema = z.object({
  title: z.string().trim().min(1).max(120),
});

export const playerProgressionSchema = z.object({
  budget: z.number().int().min(0).max(200).optional(),
  allocation: z
    .object({
      shooting: z.number().int().min(0).max(28).optional(),
      passing: z.number().int().min(0).max(28).optional(),
      dribbling: z.number().int().min(0).max(28).optional(),
      dexterity: z.number().int().min(0).max(28).optional(),
      lowerBody: z.number().int().min(0).max(28).optional(),
      aerial: z.number().int().min(0).max(28).optional(),
      defending: z.number().int().min(0).max(28).optional(),
      gk1: z.number().int().min(0).max(28).optional(),
      gk2: z.number().int().min(0).max(28).optional(),
      gk3: z.number().int().min(0).max(28).optional(),
    })
    .default({}),
});

export const upsertPlayerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  naturalPosition: z.string().trim().min(1).max(16),
  playablePositions: z.array(z.string().trim().min(1).max(16)).max(13).optional(),
  playerPlaystyle: z.string().trim().max(48).optional(),
  attackingPlaystyle: z.string().trim().max(48).optional(),
  defendingPlaystyle: z.string().trim().max(48).optional(),
  overallRating: z.number().int().min(40).max(120).optional(),
  cardType: z.string().trim().max(40).optional(),
  club: z.string().trim().max(64).optional(),
  nationality: z.string().trim().max(48).optional(),
  weakFoot: z.string().trim().max(24).optional(),
  heightCm: z.number().int().min(140).max(220).optional(),
  booster: z.string().trim().max(80).optional(),
  attributes: z.record(z.number().min(1).max(120)).optional(),
  progression: playerProgressionSchema.optional(),
  efhubUrl: z.string().trim().max(300).optional(),
  packName: z.string().trim().max(80).optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  pesdbId: z.string().trim().max(24).optional(),
  source: z.enum(['seed', 'custom', 'vision_scan', 'imported']).optional(),
});

export const patchPlayerSchema = upsertPlayerSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one player field must be updated' }
);

export const importPlayersSchema = z.object({
  players: z.array(upsertPlayerSchema).min(1).max(500),
});

export const screenshotScreenTypeSchema = z.enum([
  'dribbling',
  'defending',
  'shooting',
  'goal_type',
  'passing',
  'special_controls',
  'conceded_goal_type',
  'attacking',
  'possession_passing',
  'defensive',
  'heatmap_zones',
  'match_record',
  'player_ratings',
  'unknown',
]);

export const extractedScreenshotEntrySchema = z.object({
  key: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(80),
  value: z.union([z.number(), z.string(), z.null()]),
  unit: z.string().trim().max(24).optional(),
  divisionComparison: z.string().trim().max(160).optional(),
  uncertain: z.boolean().optional(),
});

export const updateScreenshotSchema = z.object({
  screenType: screenshotScreenTypeSchema.optional(),
  screenTitle: z.string().trim().max(120).optional(),
  scope: z.enum(['last_10_matches', 'single_match', 'unknown']).optional(),
  matchNumber: z.number().int().min(1).max(20).nullable().optional(),
  confidence: z.enum(['high', 'medium', 'low']).optional(),
  entries: z.array(extractedScreenshotEntrySchema).max(32).optional(),
  divisionBenchmarks: z.array(z.string().trim().max(240)).max(12).optional(),
  extractedMetrics: z.record(z.unknown()).optional(),
  discrepancies: z.array(z.string().trim().max(240)).max(12).optional(),
  clarificationQuestions: z.array(z.string().trim().max(240)).max(12).optional(),
  userConfirmed: z.boolean().optional(),
});

export const memoryQuerySchema = z.object({
  question: z.string().trim().min(2).max(400),
});

export const aiZoneRecommendationSchema = z.object({
  priority: z.enum(['high', 'medium', 'low']),
  targetZoneId: z.number().int().min(1).max(20),
  targetZoneName: z.string().trim().min(1),
  currentIssue: z.string().trim().min(1),
  suggestedAdjustment: z.string().trim().min(1),
  recommendedRoles: z.array(z.string().trim().min(1)).min(1).max(4),
});

export const sixPartRecommendationSchema = z.object({
  priority: z.enum(['high', 'medium', 'low']),
  title: z.string().trim().min(1),
  whatToChange: z.string().trim().min(1),
  whyNeeded: z.string().trim().min(1),
  supportingEvidence: z.string().trim().min(1),
  affectedPlayersAndZones: z.string().trim().min(1),
  expectedUpside: z.string().trim().min(1),
  potentialTradeOff: z.string().trim().min(1),
  targetZoneId: z.number().int().min(1).max(20),
  targetZoneName: z.string().trim().min(1),
  recommendedRoles: z.array(z.string().trim().min(1)).min(1).max(4),
  addInstruction: z.string().trim().optional(),
});

export const scorecardCategorySchema = z.object({
  category: z.string().trim().min(1),
  score: z.number().min(0).max(100).nullable(),
  basis: z.enum(['data_derived', 'ai_assessed', 'insufficient_data']),
  reasoning: z.string().trim().min(1),
});

export const matchBreakdownItemSchema = z.object({
  matchNumber: z.number().int().min(1),
  result: z.enum(['W', 'D', 'L']),
  scoreline: z.string().trim().min(1),
  opponent: z.string().trim().min(1),
  opponentFormation: z.string(),
  extractedStatsSummary: z.string(),
  attackingPattern: z.string(),
  defensivePattern: z.string(),
  observation: z.string(),
  assessment: z.string(),
});

export const priorityRecommendationSchema = z.object({
  priorityLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  priorityLabel: z.enum(['Critical Improvement', 'Tactical Improvement', 'Optional Experiment']),
  title: z.string().trim().min(1),
  whatToChange: z.string().trim().min(1),
  whyNeeded: z.string().trim().min(1),
  weaknessAddressed: z.string().trim().min(1),
  expectedImprovement: z.string().trim().min(1),
  howToVerify: z.string().trim().min(1),
  targetZoneId: z.number().int().min(1).max(20).optional(),
  recommendedRoles: z.array(z.string().trim().min(1)).optional(),
});

export const clubTacticalReportSchema = z.object({
  isPreliminary: z.boolean(),
  customPromptResponse: z.string().trim().optional(),
  promptUsedName: z.string().trim().optional(),
  evidence: z.object({
    confirmedStats: z.array(z.string()),
    userObservations: z.array(z.string()),
    aiInferences: z.array(z.string()),
    missingDataWarnings: z.array(z.string()),
  }),
  sections: z.object({
    executiveSummary: z.string().trim().min(1),
    formationOverview: z.string().trim().min(1),
    tenMatchResultsAnalysis: z.string().trim().min(1),
    screenshotExtractionSummary: z.string().trim().min(1),
    attackingPerformance: z.string().trim().min(1),
    defensivePerformance: z.string().trim().min(1),
    midfieldPerformanceAnalysis: z.string().trim().min(1),
    specialControlsAndHabitsAnalysis: z.string().trim().min(1),
    positionalPlay20ZoneAnalysis: z.string().trim().min(1),
    playerPerformanceReview: z.string().trim().min(1),
    goalsScoredAndConcededAnalysis: z.string().trim().min(1),
    experimentComparisonSummary: z.string().trim().min(1),
    strengths: z.array(z.string().trim().min(1)).min(1).max(8),
    weaknesses: z.array(z.string().trim().min(1)).min(1).max(8),
    keyTacticalProblems: z.array(z.string().trim().min(1)).min(1).max(8),
    suggestedNextExperiment: z.string().trim().min(1),
    overallVerdict: z.string().trim().min(1),
  }),
  scorecard: z.array(scorecardCategorySchema).min(1).max(10),
  matchBreakdown: z.array(matchBreakdownItemSchema).max(20),
  priorityRecommendations: z.array(priorityRecommendationSchema).min(1).max(9),
  finalVerdictChecklist: z.object({
    suitableForPlaystyle: z.string().trim().min(1),
    shouldContinueUsing: z.string().trim().min(1),
    biggestStrengths: z.array(z.string().trim().min(1)).min(1).max(5),
    biggestWeakness: z.string().trim().min(1),
    topThreeImprovements: z.array(z.string().trim().min(1)).min(1).max(4),
    worthTestingAlternative: z.string().trim().min(1),
  }),
  recommendations: z.array(sixPartRecommendationSchema).min(1).max(6),
});

export const aiAnalysisResponseSchema = z.object({
  summary: z.string().trim().min(1),
  strengths: z.array(z.string().trim().min(1)).min(1).max(6),
  weaknesses: z.array(z.string().trim().min(1)).min(1).max(6),
  zoneRecommendations: z.array(aiZoneRecommendationSchema).min(1).max(5),
  structuredReport: clubTacticalReportSchema.optional(),
});
