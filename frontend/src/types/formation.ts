export type PositionCategory = 'GK' | 'DF' | 'MF' | 'FW';

export type SkillFilter = 'ALL' | PositionCategory;

export type WorkspaceTab = 'lab' | 'experiments' | 'analytics' | 'intel' | 'memory';

export type TeamPlaystyle =
  | 'Possession Game'
  | 'Quick Counter'
  | 'Long Ball Counter'
  | 'Out Wide'
  | 'Long Ball';

export type BuildUpApproach =
  | 'Short Passing'
  | 'Mixed'
  | 'Direct Vertical'
  | 'Wing Progression';

export type DefensiveApproach =
  | 'High Counter-Press'
  | 'Mid-Block Compact'
  | 'Low Block'
  | 'Aggressive Ball-Winning';

export type PassingStyle = 'Short' | 'Balanced' | 'Direct';
export type TempoLevel = 'Patient' | 'Balanced' | 'Fast';

export interface TeamTacticsConfig {
  teamPlaystyle: TeamPlaystyle;
  attackingApproach: string;
  defensiveApproach: DefensiveApproach;
  buildUpApproach: BuildUpApproach;
  passingStyle: PassingStyle;
  tempo: TempoLevel;
  pressingIntensity: number;
  defensiveLine: number;
  width: number;
}

export interface AssignedPlayerRef {
  playerId?: string;
  name: string;
  naturalPosition: string;
  playablePositions?: string[];
  playerPlaystyle?: string;
  attackingPlaystyle?: string;
  defendingPlaystyle?: string;
  overallRating?: number;
  cardType?: string;
  club?: string;
  imageUrl?: string;
}

export interface PlayerProgressionData {
  budget?: number;
  allocation: Partial<Record<
    | 'shooting'
    | 'passing'
    | 'dribbling'
    | 'dexterity'
    | 'lowerBody'
    | 'aerial'
    | 'defending'
    | 'gk1'
    | 'gk2'
    | 'gk3',
    number
  >>;
}

export interface PlayerCatalogRecord {
  id: string;
  name: string;
  naturalPosition: string;
  playablePositions: string[];
  playerPlaystyle: string;
  attackingPlaystyle: string;
  defendingPlaystyle: string;
  overallRating: number;
  cardType: string;
  club: string;
  nationality?: string;
  weakFoot?: string;
  heightCm?: number;
  booster?: string;
  attributes?: Record<string, number>;
  progression?: PlayerProgressionData;
  efhubUrl?: string;
  packName?: string;
  skills: string[];
  imageUrl?: string;
  pesdbId?: string;
  source: 'seed' | 'custom' | 'vision_scan' | 'imported';
  createdAt: string;
  updatedAt: string;
}

export interface DefensiveSlotPosition {
  x: number;
  y: number;
  code: string;
  role: string;
  cat: PositionCategory;
  zoneId?: number;
}

export interface BenchPlayerSlot {
  benchSlot: number; // 1..12
  code: string;
  role: string;
  cat: PositionCategory;
  assignedPlayer?: AssignedPlayerRef;
  skills?: string[];
}

export interface PlayerSlot {
  id: number;
  code: string;
  role: string;
  cat: PositionCategory;
  x: number;
  y: number;
  defensivePosition?: DefensiveSlotPosition;
  skills: string[];
  instructions?: string[];
  zoneId?: number;
  assignedPlayer?: AssignedPlayerRef;
}

export interface FormationDefinition {
  name: string;
  players: PlayerSlot[];
  bench?: BenchPlayerSlot[];
  fluidFormationEnabled?: boolean;
  teamTactics?: TeamTacticsConfig;
  version?: number;
  parentFormationId?: string | null;
  notes?: string;
}

export type FormationMap = Record<string, FormationDefinition>;

export interface SkillDefinition {
  name: string;
  cat: PositionCategory;
  desc: string;
}

export interface InstructionDefinition {
  name: string;
  category: 'Attacking' | 'Defensive';
  desc: string;
}

export interface RoleSubCount {
  label: string;
  count: number;
}

export interface TacticalBreakdown {
  goalkeeper: number;
  pivot: number;
  defenders: {
    total: number;
    roles: [RoleSubCount, RoleSubCount];
  };
  midfielders: {
    total: number;
    roles: [RoleSubCount, RoleSubCount, RoleSubCount];
  };
  wingers: {
    total: number;
    roles: [RoleSubCount, RoleSubCount];
  };
  forwards: {
    total: number;
    roles: [RoleSubCount, RoleSubCount];
  };
}

export type PitchChannelName =
  | 'Left Wide Channel'
  | 'Left Half-Space'
  | 'Central Channel'
  | 'Right Half-Space'
  | 'Right Wide Channel';

export type PitchLevelName =
  | 'Defensive Line'
  | 'Build-Up / Defensive Midfield Line'
  | 'Advanced Midfield / Attacking Line'
  | 'Final Third / Penalty Box';

export interface PitchZoneRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ZonePositionOption {
  code: string;
  role: string;
  cat: PositionCategory;
}

export interface PitchZoneDefinition {
  id: number;
  name: string;
  shortRole: string;
  tacticalMeaning: string;
  channel: PitchChannelName;
  level: PitchLevelName;
  position: ZonePositionOption;
  allowedPositions?: readonly ZonePositionOption[];
  rect: PitchZoneRect;
}

export interface SavedFormationRecord {
  id: string;
  name: string;
  version: number;
  parentFormationId: string | null;
  notes: string;
  players: PlayerSlot[];
  bench: BenchPlayerSlot[];
  fluidFormationEnabled: boolean;
  teamTactics: TeamTacticsConfig;
  tacticalBreakdown: TacticalBreakdown;
  createdAt: string;
  updatedAt: string;
}

export interface PlayerChangeDiff {
  slotId: number;
  fromCode: string;
  toCode: string;
  fromZoneId: number;
  toZoneId: number;
  movedDistance: number;
  addedSkills: string[];
  removedSkills: string[];
  addedInstructions: string[];
  removedInstructions: string[];
}

export interface TacticChangeDiff {
  field: keyof TeamTacticsConfig;
  label: string;
  from: string | number;
  to: string | number;
}

export interface FormationDiffSummary {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  playerChanges: PlayerChangeDiff[];
  tacticChanges: TacticChangeDiff[];
  summaryLines: string[];
}

export type MatchResult = 'W' | 'D' | 'L';

export type BuildUpPattern =
  | 'unknown'
  | 'counterattack'
  | 'quick_counter'
  | 'long_ball'
  | 'positional'
  | 'through_ball'
  | 'lofted_through_ball'
  | 'combination'
  | 'wing_play'
  | 'crossing'
  | 'cutback'
  | 'pressing_turnover'
  | 'long_shot'
  | 'set_piece'
  | 'penalty'
  | 'own_goal'
  | 'rebound'
  | 'individual';

export type ConcedeCause =
  | 'unknown'
  | 'defensive_error'
  | 'positional_mistake'
  | 'counterattack'
  | 'transition'
  | 'through_ball'
  | 'wing_overload'
  | 'crossing_header'
  | 'marking_failure'
  | 'possession_loss'
  | 'pressing_bypassed'
  | 'long_shot'
  | 'set_piece'
  | 'penalty'
  | 'gk_error'
  | 'rebound'
  | 'individual_brilliance';

export type PlayerPerformanceTag = 'standout' | 'neutral' | 'underperformed';

export type ScreenshotScreenType =
  | 'dribbling'
  | 'defending'
  | 'shooting'
  | 'goal_type'
  | 'passing'
  | 'special_controls'
  | 'conceded_goal_type'
  | 'attacking'
  | 'possession_passing'
  | 'defensive'
  | 'heatmap_zones'
  | 'match_record'
  | 'player_ratings'
  | 'unknown';

export type ScreenshotScope = 'last_10_matches' | 'single_match' | 'unknown';

export interface ExtractedScreenshotEntry {
  key: string;
  label: string;
  value: number | string | null;
  unit?: string;
  divisionComparison?: string;
  uncertain?: boolean;
}

export interface GoalEvent {
  minute?: number;
  stoppageMinute?: number;
  zoneId: number;
  originZoneId?: number;
  involvedZoneIds?: number[];
  method: string;
  scorerRole?: string;
  scorerCode?: string;
  assistCode?: string;
  buildUpPattern?: BuildUpPattern;
  involvedPlayerCodes?: string[];
  concedeCause?: ConcedeCause;
  notes?: string;
}

export interface PositionTransition {
  position: string;
  zoneId?: number;
  fromMinute?: number;
  toMinute?: number;
}

export interface PlayerRatingEntry {
  slotId: number;
  playerId?: string;
  playerName?: string;
  playerPlaystyle?: string;
  code: string;
  appearanceRole?: 'starter' | 'sub_on';
  minuteOn?: number;
  minuteOff?: number;
  replacedPlayerName?: string;
  switchedPositions?: PositionTransition[];
  rating: number;
  goals?: number;
  assists?: number;
  keyPasses?: number;
  defensiveContributions?: number;
  isMom?: boolean;
  performanceTag?: PlayerPerformanceTag;
  observation?: string;
}

export type MatchEndType = 'full_time' | 'in_game_forfeit' | 'rage_quit_disconnect';

export interface MatchLogInput {
  opponent: string;
  opponentFormation?: string;
  opponentApproach?: string;
  result: MatchResult;
  goalsFor: number;
  goalsAgainst: number;
  matchEndType?: MatchEndType;
  endedAtMinute?: number;
  possessionPct?: number;
  shots?: number;
  shotsOnTarget?: number;
  xgFor?: number;
  xgAgainst?: number;
  totalPasses?: number;
  successfulPasses?: number;
  passAccuracyPct?: number;
  tackles?: number;
  interceptions?: number;
  clearances?: number;
  crosses?: number;
  corners?: number;
  fouls?: number;
  offsides?: number;
  freeKicks?: number;
  saves?: number;
  avgRating?: number;
  playerRatings?: PlayerRatingEntry[];
  scoredGoals?: GoalEvent[];
  concededGoals?: GoalEvent[];
  notes?: string;
}

export interface MatchLogRecord extends MatchLogInput {
  id: string;
  blockId: string;
  matchNumber: number;
  matchEndType: MatchEndType;
  playerRatings: PlayerRatingEntry[];
  scoredGoals: GoalEvent[];
  concededGoals: GoalEvent[];
  opponentFormation: string;
  opponentApproach: string;
  notes: string;
  completenessScore: number;
  missingFields: string[];
  createdAt: string;
}

export interface MatchTrendPoint {
  matchNumber: number;
  result: MatchResult;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  possessionPct: number | null;
  avgRating: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  passAccuracyPct: number | null;
  totalPasses: number | null;
  successfulPasses: number | null;
  tackles: number | null;
  interceptions: number | null;
  clearances: number | null;
  crosses: number | null;
  offsides: number | null;
  freeKicks: number | null;
  saves: number | null;
  xgFor: number | null;
  xgAgainst: number | null;
}

export interface ZoneFrequency {
  zoneId: number;
  zoneName: string;
  count: number;
}

export interface MatchBlockSummary {
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  winRatePct: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  avgPossessionPct: number | null;
  avgRating: number | null;
  avgShots: number | null;
  avgShotsOnTarget: number | null;
  shotConversionPct: number | null;
  avgPassAccuracyPct: number | null;
  avgTotalPasses: number | null;
  avgSuccessfulPasses: number | null;
  avgCrosses: number | null;
  avgTackles: number | null;
  avgInterceptions: number | null;
  avgClearances: number | null;
  avgCorners: number | null;
  avgFouls: number | null;
  avgOffsides: number | null;
  avgFreeKicks: number | null;
  avgSaves: number | null;
  avgCompletenessPct: number;
  fullTimeMatches?: number;
  inGameForfeitMatches?: number;
  rageQuitMatches?: number;
  trendSeries: MatchTrendPoint[];
  topScoredZones: ZoneFrequency[];
  topConcededZones: ZoneFrequency[];
}

export interface BlockScreenshotRecord {
  id: string;
  blockId: string;
  slotIndex: number;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  screenType: ScreenshotScreenType;
  screenTitle: string;
  scope: ScreenshotScope;
  matchNumber: number | null;
  confidence: 'high' | 'medium' | 'low' | null;
  entries: ExtractedScreenshotEntry[];
  divisionBenchmarks: string[];
  extractedMetrics: Record<string, unknown> | null;
  discrepancies: string[];
  clarificationQuestions: string[];
  userConfirmed: boolean;
  updatedAt: string | null;
  createdAt: string;
}

export interface BlockComparisonDeltas {
  previousBlockId: string;
  previousBlockName: string;
  previousFormationName: string;
  winRateDelta: number;
  goalsForPerGameDelta: number;
  goalsAgainstPerGameDelta: number;
  possessionDelta: number | null;
  avgRatingDelta: number | null;
}

export interface ZoneRecommendation {
  priority: 'high' | 'medium' | 'low';
  targetZoneId: number;
  targetZoneName: string;
  currentIssue: string;
  suggestedAdjustment: string;
  recommendedRoles: string[];
}

export interface SixPartRecommendation {
  priority: 'high' | 'medium' | 'low';
  title: string;
  whatToChange: string;
  whyNeeded: string;
  supportingEvidence: string;
  affectedPlayersAndZones: string;
  expectedUpside: string;
  potentialTradeOff: string;
  targetZoneId: number;
  targetZoneName: string;
  recommendedRoles: string[];
  addInstruction?: string;
}

export interface ReportEvidenceProvenance {
  confirmedStats: string[];
  userObservations: string[];
  aiInferences: string[];
  missingDataWarnings: string[];
}

export interface ScorecardCategory {
  category: string;
  score: number | null;
  basis: 'data_derived' | 'ai_assessed' | 'insufficient_data';
  reasoning: string;
}

export interface MatchBreakdownItem {
  matchNumber: number;
  result: MatchResult;
  scoreline: string;
  opponent: string;
  opponentFormation: string;
  extractedStatsSummary: string;
  attackingPattern: string;
  defensivePattern: string;
  observation: string;
  assessment: string;
}

export interface PriorityRecommendation {
  priorityLevel: 1 | 2 | 3;
  priorityLabel: 'Critical Improvement' | 'Tactical Improvement' | 'Optional Experiment';
  title: string;
  whatToChange: string;
  whyNeeded: string;
  weaknessAddressed: string;
  expectedImprovement: string;
  howToVerify: string;
  targetZoneId?: number;
  recommendedRoles?: string[];
}

export interface AiPromptProfile {
  id: string;
  name: string;
  systemPrompt: string;
  isDefault?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ClubTacticalReport {
  isPreliminary: boolean;
  customPromptResponse?: string;
  promptUsedName?: string;
  evidence: ReportEvidenceProvenance;
  sections: {
    executiveSummary: string;
    formationOverview: string;
    tenMatchResultsAnalysis: string;
    screenshotExtractionSummary: string;
    attackingPerformance: string;
    defensivePerformance: string;
    midfieldPerformanceAnalysis: string;
    specialControlsAndHabitsAnalysis: string;
    positionalPlay20ZoneAnalysis: string;
    playerPerformanceReview: string;
    goalsScoredAndConcededAnalysis: string;
    experimentComparisonSummary: string;
    strengths: string[];
    weaknesses: string[];
    keyTacticalProblems: string[];
    suggestedNextExperiment: string;
    overallVerdict: string;
  };
  scorecard: ScorecardCategory[];
  matchBreakdown: MatchBreakdownItem[];
  priorityRecommendations: PriorityRecommendation[];
  finalVerdictChecklist: {
    suitableForPlaystyle: string;
    shouldContinueUsing: string;
    biggestStrengths: string[];
    biggestWeakness: string;
    topThreeImprovements: string[];
    worthTestingAlternative: string;
  };
  recommendations: SixPartRecommendation[];
}

export interface CoachAttachmentMeta {
  name: string;
  mimeType: string;
  sizeBytes: number;
  isImage: boolean;
  previewDataUrl?: string;
}

export interface CoachChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  attachments?: CoachAttachmentMeta[];
  createdAt: string;
  provider?: 'gemini' | 'heuristic';
  modelUsed?: string;
  providerReason?: string;
}

export interface CoachChatSessionSummary {
  id: string;
  blockId: string;
  title: string;
  messageCount: number;
  lastMessagePreview: string;
  createdAt: string;
  updatedAt: string;
}

export interface CoachChatSessionRecord extends CoachChatSessionSummary {
  messages: CoachChatMessage[];
}

export interface CoachChatResponse {
  reply: string;
  provider: 'gemini' | 'heuristic';
  modelUsed?: string;
  providerReason?: string;
  suggestedQuestions: string[];
  attachments?: CoachAttachmentMeta[];
  sessionId?: string;
  session?: CoachChatSessionRecord;
}

export interface TacticalAnalysisReport {
  id: string;
  blockId: string;
  previousBlockId: string | null;
  provider: 'gemini' | 'heuristic';
  modelUsed?: string;
  providerReason?: string;
  isPreliminary: boolean;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  zoneRecommendations: ZoneRecommendation[];
  structuredReport: ClubTacticalReport | null;
  comparison: BlockComparisonDeltas | null;
  createdAt: string;
}

export interface MatchBlockListItem {
  id: string;
  formationId: string | null;
  formationName: string;
  name: string;
  targetMatches: number;
  status: 'active' | 'completed';
  teamTactics: TeamTacticsConfig;
  summary: MatchBlockSummary;
  screenshotCount: number;
  createdAt: string;
  completedAt: string | null;
}

export interface MatchBlockDetail extends MatchBlockListItem {
  notes: string;
  players: PlayerSlot[];
  bench: BenchPlayerSlot[];
  fluidFormationEnabled: boolean;
  tacticalBreakdown: TacticalBreakdown;
  matches: MatchLogRecord[];
  screenshots: BlockScreenshotRecord[];
  latestAnalysis: TacticalAnalysisReport | null;
  previousComparison: BlockComparisonDeltas | null;
}

export interface ZoneDiffMetric {
  zoneId: number;
  zoneName: string;
  occupiedA: number;
  occupiedB: number;
  scoredA: number;
  scoredB: number;
  concededA: number;
  concededB: number;
}

export interface RadarDimensionPoint {
  dimension: string;
  valueA: number;
  valueB: number;
}

export interface CompareBlocksResponse {
  blockA: MatchBlockDetail;
  blockB: MatchBlockDetail;
  deltas: {
    winRateDelta: number;
    pointsDelta: number;
    goalsForPerGameDelta: number;
    goalsAgainstPerGameDelta: number;
    possessionDelta: number | null;
    shotsPerGameDelta: number | null;
    passAccuracyDelta: number | null;
    avgRatingDelta: number | null;
  };
  formationDiff: FormationDiffSummary;
  zoneHeatmapDiff: ZoneDiffMetric[];
  radarSeries: RadarDimensionPoint[];
}

export interface TacticalMemoryCitation {
  blockId: string;
  blockName: string;
  formationName: string;
  teamPlaystyle: TeamPlaystyle;
  record: string;
  keyStat: string;
}

export interface TacticalMemoryQueryResult {
  provider: 'gemini' | 'heuristic';
  answer: string;
  citations: TacticalMemoryCitation[];
  suggestedFollowUps: string[];
}

export interface PlayerStatSlice {
  appearances: number;
  starts: number;
  subOns: number;
  goals: number;
  assists: number;
  momCount: number;
  avgRating: number | null;
  bestRating: number | null;
}

export interface PlayerBlockLeaderboardMeta {
  blockId: string;
  blockName: string;
  formationId: string | null;
  formationName: string;
  status: 'active' | 'completed';
  matchesPlayed: number;
  createdAt: string;
  maxGoals: number;
  maxAssists: number;
  maxMom: number;
  maxAvgRating: number | null;
}

export interface PlayerBlockStats extends PlayerStatSlice {
  blockId: string;
  blockName: string;
  formationName: string;
  status: 'active' | 'completed';
  isTopGoalScorer: boolean;
  isTopAssister: boolean;
  isTopMom: boolean;
  isTopAvgRating: boolean;
}

export interface PlayerTelemetryRecord {
  playerKey: string;
  playerId?: string;
  playerName: string;
  normalizedName: string;
  overall: PlayerStatSlice & {
    isTopGoalScorer: boolean;
    isTopAssister: boolean;
    isTopMom: boolean;
    isTopAvgRating: boolean;
  };
  byBlock: Record<string, PlayerBlockStats>;
}

export interface PlayerTelemetryResponse {
  experimentCount: number;
  totalMatchesAnalyzed: number;
  overallLeaders: {
    maxGoals: number;
    maxAssists: number;
    maxMom: number;
    maxAvgRating: number | null;
  };
  blocksMeta: PlayerBlockLeaderboardMeta[];
  players: PlayerTelemetryRecord[];
}

export type FormationCoachMode =
  | 'general'
  | 'formation_audit'
  | 'pack_eval'
  | 'build_optimize'
  | 'player_compare'
  | 'experiment_learnings';

export interface KnowledgePatternItem {
  id: string;
  title: string;
  detail: string;
  evidenceLevel: 'confirmed' | 'experimental' | 'insufficient_data';
  category: 'strength' | 'weakness' | 'habit' | 'role' | 'formation';
}

export interface PositionPerformanceInsight {
  code: string;
  zoneId?: number;
  avgRating: number | null;
  ratingVolatility: number | null;
  appearances: number;
  goals: number;
  assists: number;
  momCount: number;
  concededExposure: number;
  status: 'strong' | 'solid' | 'weak' | 'insufficient_data';
  topPlayers: string[];
}

export interface FormationExperimentRecordSummary {
  blockId: string;
  blockName: string;
  formationName: string;
  teamPlaystyle: string;
  status: 'active' | 'completed';
  matchesPlayed: number;
  targetMatches: number;
  record: string;
  winRatePct: number;
  gfPerGame: number;
  gaPerGame: number;
  avgPossessionPct: number | null;
  avgPassAccuracyPct: number | null;
  avgShots: number | null;
  avgRating: number | null;
  screenshotsConfirmed: number;
  hasFinalReport: boolean;
  topConcededZones: ZoneFrequency[];
  topScoredZones: ZoneFrequency[];
  primaryWeakness?: string;
}

export interface PersistentGameplayKnowledge {
  totalExperiments: number;
  finalizedExperiments: number;
  totalMatchesLogged: number;
  totalScreenshots: number;
  preferredPlaystyle: string | null;
  bestExperiment: FormationExperimentRecordSummary | null;
  weakestExperiment: FormationExperimentRecordSummary | null;
  patterns: KnowledgePatternItem[];
  positionInsights: PositionPerformanceInsight[];
  priorityUpgradePositions: Array<{
    code: string;
    reason: string;
    severity: 'high' | 'medium' | 'low';
    recommendedPlaystyles: string[];
  }>;
  recurringConcedeCauses: Array<{ cause: string; count: number }>;
  recurringBuildUpPatterns: Array<{ pattern: string; count: number }>;
  commandHabitNotes: string[];
  recentExperiments: FormationExperimentRecordSummary[];
  missingDataNotes: string[];
}

export interface CandidatePlayerProfile {
  name: string;
  cardType?: string;
  club?: string;
  naturalPosition: string;
  playablePositions?: string[];
  overallRating?: number;
  attackingPlaystyle?: string;
  defendingPlaystyle?: string;
  heightCm?: number;
  weakFoot?: string;
  booster?: string;
  skills?: string[];
  attributes?: Record<string, number>;
  progression?: PlayerProgressionData;
  efhubUrl?: string;
  packName?: string;
  source?: 'player_db' | 'vision_extract' | 'manual_input';
  missingFields?: string[];
}

export interface PlayerEvaluationResult {
  candidate: CandidatePlayerProfile;
  fitScore: number;
  verdict: 'top_pick' | 'strong_alt' | 'situational' | 'avoid';
  positionFitScore: number;
  playstyleFitScore: number;
  attributeFitScore: number | null;
  upgradeNeedScore: number;
  targetSlotId?: number;
  targetPosition: string;
  replacesPlayerName?: string;
  replacesPlayerRating?: number | null;
  summary: string;
  pros: string[];
  cons: string[];
  missingDataWarnings: string[];
}

export interface BuildDiffCategoryRow {
  key: string;
  label: string;
  shortLabel: string;
  attributes: readonly string[];
  originalLevel: number;
  recommendedLevel: number;
  levelDelta: number;
  originalCost: number;
  recommendedCost: number;
  costDelta: number;
}

export interface BuildAttributeDeltaRow {
  attribute: string;
  baseValue: number;
  originalValue: number;
  recommendedValue: number;
  delta: number;
}

export interface BuildOptimizationResult {
  playerName?: string;
  position: string;
  playstyle?: string;
  teamPlaystyle?: string;
  budget: number;
  originalPointsUsed: number;
  recommendedPointsUsed: number;
  originalValid: boolean;
  recommendedValid: boolean;
  inefficiencies: string[];
  targetedWeakAreas: string[];
  verdict: 'keep' | 'adjust' | 'rebuild';
  verdictReason: string;
  categoryRows: BuildDiffCategoryRow[];
  attributeDeltas: BuildAttributeDeltaRow[];
  benefits: string[];
  tradeOffs: string[];
  adjustedFromAi?: boolean;
}

export interface FormationCoachStructuredPayload {
  kind: 'pack_eval' | 'build_optimize' | 'formation_audit' | 'player_compare';
  playerEvaluations?: PlayerEvaluationResult[];
  buildReport?: BuildOptimizationResult;
  extractedPlayers?: CandidatePlayerProfile[];
  missingEfhubPlayers?: string[];
  evidenceSourcesUsed?: string[];
}

export interface FormationCoachAttachmentMeta {
  name: string;
  mimeType: string;
  sizeBytes: number;
  isImage: boolean;
  previewDataUrl?: string;
}

export interface FormationCoachMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: FormationCoachMode;
  attachments?: FormationCoachAttachmentMeta[];
  structuredPayload?: FormationCoachStructuredPayload;
  provider?: 'gemini' | 'heuristic';
  modelUsed?: string;
  providerReason?: string;
  createdAt: string;
}

export interface FormationCoachSessionSummary {
  id: string;
  formationKey: string;
  formationName: string;
  title: string;
  mode: FormationCoachMode;
  messageCount: number;
  lastMessagePreview: string;
  createdAt: string;
  updatedAt: string;
}

export interface FormationCoachSessionRecord extends FormationCoachSessionSummary {
  messages: FormationCoachMessage[];
}

export interface FormationCoachChatResponse {
  reply: string;
  provider: 'gemini' | 'heuristic';
  modelUsed?: string;
  providerReason?: string;
  mode: FormationCoachMode;
  suggestedQuestions: string[];
  attachments?: FormationCoachAttachmentMeta[];
  structuredPayload?: FormationCoachStructuredPayload;
  knowledgeSummary: {
    totalExperiments: number;
    finalizedExperiments: number;
    totalMatchesLogged: number;
  };
  sessionId: string;
  session: FormationCoachSessionRecord;
}
