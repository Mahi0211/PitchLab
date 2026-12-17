import type { PitchZoneDefinition, ZonePositionOption } from '../types/formation';

export const PITCH_TOUCHLINE_INSET = 2.5;

export const PITCH_VERTICAL_COLS = {
  wideLeftEnd: 24,
  halfLeftEnd: 38,
  centralEnd: 62,
  halfRightEnd: 76,
} as const;

export const PITCH_HORIZONTAL_ROWS = {
  finalThirdEnd: 16.8,
  attackWideSplit: 33.4,
  halfway: 50,
  defendWideSplit: 66.6,
  defensiveBoxStart: 83.2,
} as const;

export const PITCH_ZONES: readonly PitchZoneDefinition[] = [
  // 1. Defensive zones (1–3)
  {
    id: 1,
    name: 'Left Defensive Box Channel',
    shortRole: 'Left Fullback / Cover',
    tacticalMeaning: 'Left-side defensive cover',
    channel: 'Left Wide Channel',
    level: 'Defensive Line',
    position: { code: 'LB', role: 'Left Back', cat: 'DF' },
    rect: { left: 0, top: 83.2, width: 24, height: 16.8 },
  },
  {
    id: 2,
    name: 'Central Defensive Box',
    shortRole: 'Centre-Back / Central Build-Up',
    tacticalMeaning: 'Centre-backs and central build-up',
    channel: 'Central Channel',
    level: 'Defensive Line',
    position: { code: 'CB', role: 'Center Back', cat: 'DF' },
    rect: { left: 24, top: 83.2, width: 52, height: 16.8 },
  },
  {
    id: 3,
    name: 'Right Defensive Box Channel',
    shortRole: 'Right Fullback / Cover',
    tacticalMeaning: 'Right-side defensive cover',
    channel: 'Right Wide Channel',
    level: 'Defensive Line',
    position: { code: 'RB', role: 'Right Back', cat: 'DF' },
    rect: { left: 76, top: 83.2, width: 24, height: 16.8 },
  },

  // 2. Defensive progression zones (4–10)
  {
    id: 4,
    name: 'Left Defensive Wide Channel',
    shortRole: 'Defensive Left Fullback',
    tacticalMeaning: 'Defensive fullback positioning',
    channel: 'Left Wide Channel',
    level: 'Build-Up / Defensive Midfield Line',
    position: { code: 'LB', role: 'Left Back', cat: 'DF' },
    rect: { left: 0, top: 66.6, width: 24, height: 16.6 },
  },
  {
    id: 5,
    name: 'Left Wide Progression Channel',
    shortRole: 'Advancing Left Fullback / LMF',
    tacticalMeaning: 'Shared zone for Advancing Left Back (LB) or Left Midfielder (LMF)',
    channel: 'Left Wide Channel',
    level: 'Build-Up / Defensive Midfield Line',
    position: { code: 'LB', role: 'Left Back', cat: 'DF' },
    allowedPositions: [
      { code: 'LB', role: 'Left Back', cat: 'DF' },
      { code: 'LMF', role: 'Left Midfielder', cat: 'MF' },
    ],
    rect: { left: 0, top: 50, width: 24, height: 16.6 },
  },
  {
    id: 6,
    name: 'Left Defensive Half-Space',
    shortRole: 'Pivot (DMF) / Deep CMF',
    tacticalMeaning: 'Shared zone for Defensive Midfielder (DMF) or Center Midfielder (CMF)',
    channel: 'Left Half-Space',
    level: 'Build-Up / Defensive Midfield Line',
    position: { code: 'DMF', role: 'Defensive Midfielder', cat: 'MF' },
    allowedPositions: [
      { code: 'DMF', role: 'Defensive Midfielder', cat: 'MF' },
      { code: 'CMF', role: 'Center Midfielder', cat: 'MF' },
    ],
    rect: { left: 24, top: 50, width: 14, height: 33.2 },
  },
  {
    id: 7,
    name: 'Central Pivot Zone',
    shortRole: 'Pivot (DMF) / Central CMF',
    tacticalMeaning: 'Shared central build-up zone for Defensive Midfielder (DMF) or Center Midfielder (CMF)',
    channel: 'Central Channel',
    level: 'Build-Up / Defensive Midfield Line',
    position: { code: 'DMF', role: 'Defensive Midfielder', cat: 'MF' },
    allowedPositions: [
      { code: 'DMF', role: 'Defensive Midfielder', cat: 'MF' },
      { code: 'CMF', role: 'Center Midfielder', cat: 'MF' },
    ],
    rect: { left: 38, top: 50, width: 24, height: 33.2 },
  },
  {
    id: 8,
    name: 'Right Defensive Half-Space',
    shortRole: 'Pivot (DMF) / Deep CMF',
    tacticalMeaning: 'Shared zone for Defensive Midfielder (DMF) or Center Midfielder (CMF)',
    channel: 'Right Half-Space',
    level: 'Build-Up / Defensive Midfield Line',
    position: { code: 'DMF', role: 'Defensive Midfielder', cat: 'MF' },
    allowedPositions: [
      { code: 'DMF', role: 'Defensive Midfielder', cat: 'MF' },
      { code: 'CMF', role: 'Center Midfielder', cat: 'MF' },
    ],
    rect: { left: 62, top: 50, width: 14, height: 33.2 },
  },
  {
    id: 9,
    name: 'Right Defensive Wide Channel',
    shortRole: 'Defensive Right Fullback',
    tacticalMeaning: 'Defensive fullback positioning',
    channel: 'Right Wide Channel',
    level: 'Build-Up / Defensive Midfield Line',
    position: { code: 'RB', role: 'Right Back', cat: 'DF' },
    rect: { left: 76, top: 66.6, width: 24, height: 16.6 },
  },
  {
    id: 10,
    name: 'Right Wide Progression Channel',
    shortRole: 'Advancing Right Fullback / RMF',
    tacticalMeaning: 'Shared zone for Advancing Right Back (RB) or Right Midfielder (RMF)',
    channel: 'Right Wide Channel',
    level: 'Build-Up / Defensive Midfield Line',
    position: { code: 'RB', role: 'Right Back', cat: 'DF' },
    allowedPositions: [
      { code: 'RB', role: 'Right Back', cat: 'DF' },
      { code: 'RMF', role: 'Right Midfielder', cat: 'MF' },
    ],
    rect: { left: 76, top: 50, width: 24, height: 16.6 },
  },

  // 3. Midfield and attacking zones (11–17)
  {
    id: 11,
    name: 'Left Wide Midfield Channel',
    shortRole: 'Left Midfielder / Wide Midfielder',
    tacticalMeaning: 'Left midfielder / wide midfielder',
    channel: 'Left Wide Channel',
    level: 'Advanced Midfield / Attacking Line',
    position: { code: 'LMF', role: 'Left Midfielder', cat: 'MF' },
    rect: { left: 0, top: 33.4, width: 24, height: 16.6 },
  },
  {
    id: 12,
    name: 'Left Wing Channel',
    shortRole: 'Left Winger',
    tacticalMeaning: 'Left winger / high and wide positioning',
    channel: 'Left Wide Channel',
    level: 'Advanced Midfield / Attacking Line',
    position: { code: 'LWF', role: 'Left Winger', cat: 'FW' },
    rect: { left: 0, top: 16.8, width: 24, height: 16.6 },
  },
  {
    id: 13,
    name: 'Left Attacking Half-Space',
    shortRole: 'Left No. 8 (CMF) / Left No. 10 (AMF)',
    tacticalMeaning: 'Shared zone for Center Midfielder (CMF) or Attacking Midfielder (AMF)',
    channel: 'Left Half-Space',
    level: 'Advanced Midfield / Attacking Line',
    position: { code: 'CMF', role: 'Center Midfielder', cat: 'MF' },
    allowedPositions: [
      { code: 'CMF', role: 'Center Midfielder', cat: 'MF' },
      { code: 'AMF', role: 'Attacking Midfielder', cat: 'MF' },
    ],
    rect: { left: 24, top: 16.8, width: 14, height: 33.2 },
  },
  {
    id: 14,
    name: 'Central Attacking Zone (Zone 14)',
    shortRole: 'No. 10 (AMF) / Central CMF',
    tacticalMeaning: 'Shared central attacking zone for Attacking Midfielder (AMF) or Center Midfielder (CMF)',
    channel: 'Central Channel',
    level: 'Advanced Midfield / Attacking Line',
    position: { code: 'AMF', role: 'Attacking Midfielder', cat: 'MF' },
    allowedPositions: [
      { code: 'AMF', role: 'Attacking Midfielder', cat: 'MF' },
      { code: 'CMF', role: 'Center Midfielder', cat: 'MF' },
    ],
    rect: { left: 38, top: 16.8, width: 24, height: 33.2 },
  },
  {
    id: 15,
    name: 'Right Attacking Half-Space',
    shortRole: 'Right No. 8 (CMF) / Right No. 10 (AMF)',
    tacticalMeaning: 'Shared zone for Center Midfielder (CMF) or Attacking Midfielder (AMF)',
    channel: 'Right Half-Space',
    level: 'Advanced Midfield / Attacking Line',
    position: { code: 'CMF', role: 'Center Midfielder', cat: 'MF' },
    allowedPositions: [
      { code: 'CMF', role: 'Center Midfielder', cat: 'MF' },
      { code: 'AMF', role: 'Attacking Midfielder', cat: 'MF' },
    ],
    rect: { left: 62, top: 16.8, width: 14, height: 33.2 },
  },
  {
    id: 16,
    name: 'Right Wide Midfield Channel',
    shortRole: 'Right Midfielder / Wide Midfielder',
    tacticalMeaning: 'Right midfielder / wide midfielder',
    channel: 'Right Wide Channel',
    level: 'Advanced Midfield / Attacking Line',
    position: { code: 'RMF', role: 'Right Midfielder', cat: 'MF' },
    rect: { left: 76, top: 33.4, width: 24, height: 16.6 },
  },
  {
    id: 17,
    name: 'Right Wing Channel',
    shortRole: 'Right Winger',
    tacticalMeaning: 'Right winger / high and wide positioning',
    channel: 'Right Wide Channel',
    level: 'Advanced Midfield / Attacking Line',
    position: { code: 'RWF', role: 'Right Winger', cat: 'FW' },
    rect: { left: 76, top: 16.8, width: 24, height: 16.6 },
  },

  // 4. Final-third zones (18–20)
  {
    id: 18,
    name: 'Left Penalty-Box Channel',
    shortRole: 'Left Second Striker / Box Runner',
    tacticalMeaning: 'Left-sided attacking runs and finishing',
    channel: 'Left Wide Channel',
    level: 'Final Third / Penalty Box',
    position: { code: 'SS', role: 'Second Striker', cat: 'FW' },
    rect: { left: 0, top: 0, width: 24, height: 16.8 },
  },
  {
    id: 19,
    name: 'Right Penalty-Box Channel',
    shortRole: 'Right Second Striker / Box Runner',
    tacticalMeaning: 'Right-sided attacking runs and finishing',
    channel: 'Right Wide Channel',
    level: 'Final Third / Penalty Box',
    position: { code: 'SS', role: 'Second Striker', cat: 'FW' },
    rect: { left: 76, top: 0, width: 24, height: 16.8 },
  },
  {
    id: 20,
    name: 'Central Striker Zone',
    shortRole: 'No. 9 / Centre-Forward',
    tacticalMeaning: 'Centre-forward / central finishing area',
    channel: 'Central Channel',
    level: 'Final Third / Penalty Box',
    position: { code: 'CF', role: 'Center Forward', cat: 'FW' },
    rect: { left: 24, top: 0, width: 52, height: 16.8 },
  },
];

const ZONE_BY_ID = new Map<number, PitchZoneDefinition>(
  PITCH_ZONES.map((zone) => [zone.id, zone])
);

export function getZoneById(zoneId: number): PitchZoneDefinition | undefined {
  return ZONE_BY_ID.get(zoneId);
}

const ROLE_CODE_ALIASES: Record<string, string> = {
  CM: 'CMF',
  CDM: 'DMF',
  CAM: 'AMF',
  LM: 'LMF',
  RM: 'RMF',
  LW: 'LWF',
  RW: 'RWF',
  ST: 'CF',
};

export function normalizeRoleCode(code?: string): string {
  if (!code) return '';
  const upper = code.trim().toUpperCase();
  return ROLE_CODE_ALIASES[upper] ?? upper;
}

export function getZoneAllowedPositions(zone: PitchZoneDefinition): readonly ZonePositionOption[] {
  return zone.allowedPositions && zone.allowedPositions.length > 0
    ? zone.allowedPositions
    : [zone.position];
}

export function resolveZonePosition(
  zone: PitchZoneDefinition,
  currentCode?: string
): ZonePositionOption {
  const options = getZoneAllowedPositions(zone);
  const canonical = normalizeRoleCode(currentCode);
  if (canonical) {
    const match = options.find((opt) => opt.code.toUpperCase() === canonical);
    if (match) {
      return match;
    }
  }
  return zone.position;
}

/** Converts pitch-canvas coordinates (0..100) into touchline-box coordinates (0..100). */
function toTouchlinePercent(value: number): number {
  const span = 100 - PITCH_TOUCHLINE_INSET * 2;
  const normalized = ((value - PITCH_TOUCHLINE_INSET) / span) * 100;
  return Math.max(0, Math.min(99.999, normalized));
}

/** Resolves which of the 20 positional-play zones contains `(x, y)` on the pitch. */
export function getZoneAtCoords(x: number, y: number): PitchZoneDefinition {
  const tx = toTouchlinePercent(x);
  const ty = toTouchlinePercent(y);

  const isLeftWide = tx < PITCH_VERTICAL_COLS.wideLeftEnd;
  const isLeftHalf = tx >= PITCH_VERTICAL_COLS.wideLeftEnd && tx < PITCH_VERTICAL_COLS.halfLeftEnd;
  const isCentral = tx >= PITCH_VERTICAL_COLS.halfLeftEnd && tx < PITCH_VERTICAL_COLS.centralEnd;
  const isRightHalf = tx >= PITCH_VERTICAL_COLS.centralEnd && tx < PITCH_VERTICAL_COLS.halfRightEnd;

  let zoneId: number;

  if (ty < PITCH_HORIZONTAL_ROWS.finalThirdEnd) {
    if (isLeftWide) zoneId = 18;
    else if (tx >= PITCH_VERTICAL_COLS.halfRightEnd) zoneId = 19;
    else zoneId = 20;
  } else if (ty < PITCH_HORIZONTAL_ROWS.halfway) {
    if (isLeftWide) {
      zoneId = ty < PITCH_HORIZONTAL_ROWS.attackWideSplit ? 12 : 11;
    } else if (isLeftHalf) {
      zoneId = 13;
    } else if (isCentral) {
      zoneId = 14;
    } else if (isRightHalf) {
      zoneId = 15;
    } else {
      zoneId = ty < PITCH_HORIZONTAL_ROWS.attackWideSplit ? 17 : 16;
    }
  } else if (ty < PITCH_HORIZONTAL_ROWS.defensiveBoxStart) {
    if (isLeftWide) {
      zoneId = ty < PITCH_HORIZONTAL_ROWS.defendWideSplit ? 5 : 4;
    } else if (isLeftHalf) {
      zoneId = 6;
    } else if (isCentral) {
      zoneId = 7;
    } else if (isRightHalf) {
      zoneId = 8;
    } else {
      zoneId = ty < PITCH_HORIZONTAL_ROWS.defendWideSplit ? 10 : 9;
    }
  } else {
    if (isLeftWide) zoneId = 1;
    else if (tx >= PITCH_VERTICAL_COLS.halfRightEnd) zoneId = 3;
    else zoneId = 2;
  }

  return ZONE_BY_ID.get(zoneId) ?? PITCH_ZONES[13];
}
