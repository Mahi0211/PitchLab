export type PositionCategory = 'GK' | 'DF' | 'MF' | 'FW';

export type SkillFilter = 'ALL' | PositionCategory;

export interface PlayerSlot {
  id: number;
  code: string;
  role: string;
  cat: PositionCategory;
  x: number;
  y: number;
  skills: string[];
}

export interface FormationDefinition {
  name: string;
  players: PlayerSlot[];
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
  players: PlayerSlot[];
  tacticalBreakdown: TacticalBreakdown;
  createdAt: string;
  updatedAt: string;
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
  tacticalBreakdown: TacticalBreakdown;
  summary: MatchBlockSummary;
  matches: MatchLogRecord[];
  screenshots: BlockScreenshotRecord[];
  latestAnalysis: TacticalAnalysisReport | null;
  previousComparison: BlockComparisonDeltas | null;
  createdAt: string;
  completedAt: string | null;
}
