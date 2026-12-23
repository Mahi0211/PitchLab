import { describe, expect, it } from 'vitest';
import {
  formatGoalMinute,
  getGoalHalfBadge,
  getGoalHalfLabel,
  parseGoalMinuteInput,
} from '../src/components/experiments/post-match/postMatchHelpers';

describe('postMatch goal minute helpers', () => {
  it('parses regular minutes and stoppage-time notation', () => {
    expect(parseGoalMinuteInput('26')).toEqual({ minute: 26 });
    expect(parseGoalMinuteInput("45+2'")).toEqual({ minute: 45, stoppageMinute: 2 });
    expect(parseGoalMinuteInput('45 + 2')).toEqual({ minute: 45, stoppageMinute: 2 });
    expect(parseGoalMinuteInput('90+3')).toEqual({ minute: 90, stoppageMinute: 3 });
    expect(parseGoalMinuteInput('105+1')).toEqual({ minute: 105, stoppageMinute: 1 });
    expect(parseGoalMinuteInput('120+2')).toEqual({ minute: 120, stoppageMinute: 2 });
    expect(parseGoalMinuteInput('45+0')).toEqual({ minute: 45 });
  });

  it('rejects empty or invalid minute strings', () => {
    expect(parseGoalMinuteInput('')).toBeNull();
    expect(parseGoalMinuteInput('   ')).toBeNull();
    expect(parseGoalMinuteInput('45+')).toBeNull();
    expect(parseGoalMinuteInput('abc')).toBeNull();
    expect(parseGoalMinuteInput('45+25')).toBeNull();
    expect(parseGoalMinuteInput('150')).toBeNull();
  });

  it('formats stoppage time and distinguishes 45+2 from 47', () => {
    expect(formatGoalMinute(45, 2)).toBe("45+2'");
    expect(formatGoalMinute(47)).toBe("47'");

    expect(getGoalHalfBadge(45, 2)).toBe('1H+');
    expect(getGoalHalfLabel(45, 2)).toBe('1st Half Stoppage');

    expect(getGoalHalfBadge(47)).toBe('2H');
    expect(getGoalHalfLabel(47)).toBe('2nd Half');

    expect(getGoalHalfBadge(90, 3)).toBe('2H+');
    expect(getGoalHalfLabel(90, 3)).toBe('2nd Half Stoppage');

    expect(getGoalHalfBadge(105, 1)).toBe('ET1+');
    expect(getGoalHalfBadge(120, 2)).toBe('ET2+');
  });
});
