import { describe, expect, it } from 'vitest';
import {
  calculateCategoryPointCost,
  validateProgressionBuild,
} from '../../backend/src/domain/efootballProgression';

describe('efootballProgression', () => {
  it('computes exact 4-level band cumulative costs', () => {
    expect(calculateCategoryPointCost(0)).toBe(0);
    expect(calculateCategoryPointCost(4)).toBe(4);
    expect(calculateCategoryPointCost(8)).toBe(12);
    expect(calculateCategoryPointCost(12)).toBe(24);
    expect(calculateCategoryPointCost(16)).toBe(40);
  });

  it('flags over-budget progression distributions accurately', () => {
    const result = validateProgressionBuild({ shooting: 16, dexterity: 12 }, 56);
    expect(result.pointsUsed).toBe(64);
    expect(result.valid).toBe(false);
    expect(result.overflowPoints).toBe(8);
  });

  it('accepts valid builds within budget', () => {
    const result = validateProgressionBuild({ shooting: 8, dexterity: 8, lowerBody: 8 }, 40);
    expect(result.pointsUsed).toBe(36);
    expect(result.valid).toBe(true);
    expect(result.overflowPoints).toBe(0);
  });
});
