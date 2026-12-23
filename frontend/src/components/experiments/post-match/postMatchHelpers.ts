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

export interface ParsedGoalMinute {
  minute: number;
  stoppageMinute?: number;
}

export function parseGoalMinuteInput(raw: string): ParsedGoalMinute | null {
  const cleaned = raw.trim().replace(/'/g, '').replace(/\s+/g, '');
  if (!cleaned) return null;

  const stoppageMatch = /^(\d{1,3})\+(\d{1,2})$/.exec(cleaned);
  if (stoppageMatch) {
    const base = Number(stoppageMatch[1]);
    const added = Number(stoppageMatch[2]);
    if (
      !Number.isFinite(base) ||
      !Number.isFinite(added) ||
      base < 0 ||
      base > 120 ||
      added < 0 ||
      added > 20
    ) {
      return null;
    }
    return added > 0 ? { minute: base, stoppageMinute: added } : { minute: base };
  }

  const plainMatch = /^(\d{1,3})$/.exec(cleaned);
  if (plainMatch) {
    const base = Number(plainMatch[1]);
    if (!Number.isFinite(base) || base < 0 || base > 130) return null;
    return { minute: base };
  }

  return null;
}

export function formatGoalMinute(minute?: number, stoppageMinute?: number): string {
  if (typeof minute !== 'number' || !Number.isFinite(minute)) return '';
  if (typeof stoppageMinute === 'number' && Number.isFinite(stoppageMinute) && stoppageMinute > 0) {
    return `${minute}+${stoppageMinute}'`;
  }
  return `${minute}'`;
}

export function getGoalHalfBadge(minute?: number, stoppageMinute?: number): string {
  if (typeof minute !== 'number' || !Number.isFinite(minute)) return '';
  const hasStoppage = typeof stoppageMinute === 'number' && stoppageMinute > 0;
  if (minute <= 45) return hasStoppage ? '1H+' : '1H';
  if (minute <= 90) return hasStoppage ? '2H+' : '2H';
  if (minute <= 105) return hasStoppage ? 'ET1+' : 'ET1';
  return hasStoppage ? 'ET2+' : 'ET2';
}

export function getGoalHalfLabel(minute?: number, stoppageMinute?: number): string {
  if (typeof minute !== 'number' || !Number.isFinite(minute)) return '';
  const hasStoppage = typeof stoppageMinute === 'number' && stoppageMinute > 0;
  if (minute <= 45) return hasStoppage ? '1st Half Stoppage' : '1st Half';
  if (minute <= 90) return hasStoppage ? '2nd Half Stoppage' : '2nd Half';
  if (minute <= 105) return hasStoppage ? 'ET 1st Half Stoppage' : 'Extra Time 1';
  return hasStoppage ? 'ET 2nd Half Stoppage' : 'Extra Time 2';
}
