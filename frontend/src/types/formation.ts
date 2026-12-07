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
