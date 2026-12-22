import type { BuildUpPattern, ConcedeCause } from '../../../types/formation';

export type PostMatchModalTab = 'stats' | 'players' | 'goals' | 'notes';

export const EFOOTBALL_POSITIONS = [
  'GK',
  'CB',
  'LB',
  'RB',
  'DMF',
  'CMF',
  'AMF',
  'LMF',
  'RMF',
  'LWF',
  'RWF',
  'SS',
  'CF',
] as const;

export const BUILD_UP_PATTERNS: Array<{ value: BuildUpPattern; label: string }> = [
  { value: 'unknown', label: 'No Matching Data / Unknown' },
  { value: 'positional', label: 'Positional Build-Up' },
  { value: 'through_ball', label: 'Ground Through Ball' },
  { value: 'lofted_through_ball', label: 'Lofted / Over-the-Top Through Ball' },
  { value: 'combination', label: '1-2 / Quick Combination Play' },
  { value: 'wing_play', label: 'Wing Progression / Overlap' },
  { value: 'crossing', label: 'Crossing / Whipped Ball' },
  { value: 'cutback', label: 'Low Cutback / Square Pass' },
  { value: 'counterattack', label: 'Counterattack' },
  { value: 'quick_counter', label: 'Quick Counter / Direct Break' },
  { value: 'long_ball', label: 'Long Ball / Lofted Target' },
  { value: 'pressing_turnover', label: 'High Press / Turnover Won' },
  { value: 'long_shot', label: 'Long-Range Shot / Curler' },
  { value: 'set_piece', label: 'Set Piece (Corner / Free Kick)' },
  { value: 'penalty', label: 'Penalty Kick' },
  { value: 'rebound', label: 'Rebound / Second Ball' },
  { value: 'own_goal', label: 'Opponent Own Goal' },
  { value: 'individual', label: 'Individual Skill / Dribble' },
];

export const CONCEDE_CAUSES: Array<{ value: ConcedeCause; label: string }> = [
  { value: 'unknown', label: 'No Matching Data / Unknown' },
  { value: 'transition', label: 'Defensive Transition Gap' },
  { value: 'counterattack', label: 'Counterattack' },
  { value: 'through_ball', label: 'Split by Through Ball / Lofted Ball' },
  { value: 'wing_overload', label: 'Wing / Fullback Space Exposed' },
  { value: 'crossing_header', label: 'Cross / Cutback / Back-Post Finish' },
  { value: 'positional_mistake', label: 'Positional Gap / Broken Line' },
  { value: 'marking_failure', label: 'Marking / Tracking Failure' },
  { value: 'defensive_error', label: 'Tackling / Clearance / Cursor Error' },
  { value: 'possession_loss', label: 'Loss in Build-Up' },
  { value: 'pressing_bypassed', label: 'Pressing Bypassed / Broken Press' },
  { value: 'long_shot', label: 'Unblocked Long Shot / Curler' },
  { value: 'set_piece', label: 'Set Piece (Corner / Free Kick)' },
  { value: 'penalty', label: 'Penalty Conceded' },
  { value: 'gk_error', label: 'Goalkeeper Error / Spill' },
  { value: 'rebound', label: 'Rebound / Deflection' },
  { value: 'individual_brilliance', label: 'Opponent Individual Skill / Dribble' },
];

export function optNum(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : undefined;
}

export function optInt(raw: string, min = 0, max = 5000): number | undefined {
  const n = optNum(raw);
  if (n === undefined) return undefined;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function clampFloat(raw: string, min: number, max: number): number | undefined {
  const n = optNum(raw);
  if (n === undefined) return undefined;
  return Math.max(min, Math.min(max, n));
}

export function optStr(val?: number): string {
  return typeof val === 'number' ? String(val) : '';
}
