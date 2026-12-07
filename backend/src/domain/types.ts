export type PositionCategory = 'GK' | 'DF' | 'MF' | 'FW';

export type SkillFilter = 'ALL' | PositionCategory;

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

export interface PlayerSlot {
  id: number;
  code: string;
  role: string;
  cat: PositionCategory;
  x: number;
  y: number;
  skills: string[];
  instructions?: string[];
  zoneId?: number;
}

export interface FormationDefinition {
  name: string;
  players: PlayerSlot[];
  teamTactics?: TeamTacticsConfig;
}

export type FormationMap = Record<string, FormationDefinition>;

export interface SkillDefinition {
  name: string;
  cat: PositionCategory;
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

export interface PitchZoneDefinition {
  id: number;
  name: string;
  shortRole: string;
  tacticalMeaning: string;
  channel: PitchChannelName;
  level: PitchLevelName;
  position: {
    code: string;
    role: string;
    cat: PositionCategory;
  };
  /** Percentages relative to the touchline rectangle (inset 2.5% of pitch-canvas). */
  rect: PitchZoneRect;
}

export interface SavedFormationRecord {
  id: string;
  name: string;
  version: number;
  parentFormationId: string | null;
  notes: string;
  players: PlayerSlot[];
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

export interface GoalEvent {
  minute?: number;
  zoneId: number;
  method: string;
  scorerRole?: string;
  notes?: string;
}

export interface PlayerRatingEntry {
  slotId: number;
  code: string;
  rating: number;
}

export interface MatchLogInput {
  opponent: string;
  result: MatchResult;
  goalsFor: number;
  goalsAgainst: number;
  possessionPct?: number;
  shots?: number;
  shotsOnTarget?: number;
  xgFor?: number;
  xgAgainst?: number;
  passAccuracyPct?: number;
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
  playerRatings: PlayerRatingEntry[];
  scoredGoals: GoalEvent[];
  concededGoals: GoalEvent[];
  notes: string;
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
  extractedMetrics: Record<string, unknown> | null;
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

export interface TacticalAnalysisReport {
  id: string;
  blockId: string;
  previousBlockId: string | null;
  provider: 'gemini' | 'heuristic';
  summary: string;
  strengths: string[];
  weaknesses: string[];
  zoneRecommendations: ZoneRecommendation[];
  comparison: BlockComparisonDeltas | null;
  createdAt: string;
}

export interface MatchBlockDetail {
  id: string;
  formationId: string | null;
  formationName: string;
  name: string;
  targetMatches: number;
  status: 'active' | 'completed';
  notes: string;
  players: PlayerSlot[];
  teamTactics: TeamTacticsConfig;
  tacticalBreakdown: TacticalBreakdown;
  summary: MatchBlockSummary;
  matches: MatchLogRecord[];
  screenshots: BlockScreenshotRecord[];
  latestAnalysis: TacticalAnalysisReport | null;
  previousComparison: BlockComparisonDeltas | null;
  createdAt: string;
  completedAt: string | null;
}
