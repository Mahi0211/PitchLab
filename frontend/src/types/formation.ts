export type PositionCategory = 'GK' | 'DF' | 'MF' | 'FW';

export type SkillFilter = 'ALL' | PositionCategory;

export type WorkspaceTab = 'lab' | 'experiments' | 'analytics' | 'memory';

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
  tacticalBreakdown: TacticalBreakdown;
}
