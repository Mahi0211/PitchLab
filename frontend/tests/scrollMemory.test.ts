import { describe, expect, it } from 'vitest';
import {
  NEAR_BOTTOM_THRESHOLD_PX,
  clampScrollOffset,
  getMaxScrollTop,
  isOffsetNearBottom,
  parseSavedScroll,
} from '../src/utils/scrollMemory';

describe('scrollMemory helpers', () => {
  it('computes max scrollTop safely even when content is shorter than viewport', () => {
    expect(getMaxScrollTop(1200, 500)).toBe(700);
    expect(getMaxScrollTop(300, 500)).toBe(0);
    expect(getMaxScrollTop(Number.NaN, 500)).toBe(0);
  });

  it('clamps saved offsets inside valid bounds', () => {
    expect(clampScrollOffset(420, 1200, 500)).toBe(420);
    expect(clampScrollOffset(999, 1200, 500)).toBe(700);
    expect(clampScrollOffset(-50, 1200, 500)).toBe(0);
  });

  it('detects whether the viewport is near the bottom', () => {
    expect(NEAR_BOTTOM_THRESHOLD_PX).toBe(120);
    expect(isOffsetNearBottom(700, 1200, 500)).toBe(true);
    expect(isOffsetNearBottom(620, 1200, 500)).toBe(true);
    expect(isOffsetNearBottom(400, 1200, 500)).toBe(false);
  });

  it('parses persisted localStorage scroll strings safely', () => {
    expect(parseSavedScroll(null)).toBeNull();
    expect(parseSavedScroll('0')).toBe(0);
    expect(parseSavedScroll('415')).toBe(415);
    expect(parseSavedScroll('-10')).toBeNull();
    expect(parseSavedScroll('abc')).toBeNull();
  });
});
