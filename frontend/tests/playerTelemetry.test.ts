import { describe, expect, it } from 'vitest';
import {
  computePlayerHonourTags,
  getCardThemeVisuals,
  getHonourBadgeClasses,
  normalizeTelemetryName,
  resolveCardTheme,
} from '../src/utils/playerTelemetry';
import type { PlayerBlockStats, PlayerTelemetryRecord } from '../src/types/formation';

describe('playerTelemetry', () => {
  it('normalizes diacritics, ø, whitespace, and casing', () => {
    expect(normalizeTelemetryName('  Sergio Agüero ')).toBe('sergio aguero');
    expect(normalizeTelemetryName('Martin Ødegaard')).toBe('martin odegaard');
    expect(normalizeTelemetryName('N’Golo Kanté')).toBe('n’golo kante');
  });

  it('applies full-card theme priority: gold > emerald > sky > violet', () => {
    expect(
      resolveCardTheme({
        goals: 5,
        assists: 4,
        momCount: 2,
        avgRating: 7.4,
        isTopGoalScorer: true,
        isTopAvgRating: true,
        isTopAssister: true,
        isTopMom: true,
      })
    ).toBe('gold');

    expect(
      resolveCardTheme({
        goals: 0,
        assists: 4,
        momCount: 2,
        avgRating: 7.4,
        isTopGoalScorer: true,
        isTopAvgRating: true,
        isTopAssister: true,
        isTopMom: true,
      })
    ).toBe('emerald');

    expect(
      resolveCardTheme({
        goals: 0,
        assists: 4,
        momCount: 2,
        avgRating: null,
        isTopGoalScorer: false,
        isTopAvgRating: false,
        isTopAssister: true,
        isTopMom: true,
      })
    ).toBe('sky');

    expect(
      resolveCardTheme({
        goals: 0,
        assists: 0,
        momCount: 2,
        avgRating: null,
        isTopGoalScorer: false,
        isTopAvgRating: false,
        isTopAssister: false,
        isTopMom: true,
      })
    ).toBe('violet');
  });

  it('maps themes to non-glowing iOS Liquid Glass classes', () => {
    expect(getHonourBadgeClasses('gold')).toContain('liquid-glass-tint-gold');
    expect(getHonourBadgeClasses('emerald')).toContain('liquid-glass-tint-emerald');
    expect(getCardThemeVisuals('sky').cardClass).toBe('liquid-glass-tint-sky');
    expect(getCardThemeVisuals('violet').cardClass).toBe('liquid-glass-tint-violet');
    expect(getCardThemeVisuals(null).cardClass).toContain('liquid-glass-well');
  });

  it('computes combined and separate honour badges across current vs all experiments', () => {
    const blockStats: PlayerBlockStats = {
      blockId: 'b1',
      blockName: 'Run 1',
      formationName: '4-3-1-2',
      status: 'completed',
      appearances: 8,
      starts: 8,
      subOns: 0,
      goals: 9,
      assists: 1,
      momCount: 2,
      avgRating: 6.94,
      bestRating: 8.5,
      isTopGoalScorer: true,
      isTopAssister: false,
      isTopMom: true,
      isTopAvgRating: true,
    };

    const record: PlayerTelemetryRecord = {
      playerKey: 'id:aguero',
      playerId: 'aguero',
      playerName: 'Sergio Aguero',
      normalizedName: 'sergio aguero',
      overall: {
        appearances: 12,
        starts: 12,
        subOns: 0,
        goals: 12,
        assists: 2,
        momCount: 2,
        avgRating: 7.02,
        bestRating: 8.5,
        isTopGoalScorer: true,
        isTopAssister: false,
        isTopMom: false,
        isTopAvgRating: true,
      },
      byBlock: { b1: blockStats },
    };

    const tags = computePlayerHonourTags(record, blockStats);
    expect(tags.map((t) => t.id)).toEqual([
      'exp-all-top-scorer',
      'exp-all-top-rated',
      'exp-top-mom',
    ]);
    expect(tags[0].statText).toBe('9 / 12G');
    expect(tags[1].statText).toBe('6.94 / 7.02');
    expect(tags[2].statText).toBe('2 MOM');
  });
});
