import { describe, expect, it } from 'vitest';
import {
  buildEvolutionTree,
  buildMatchupMatrix,
  buildSubImpactReport,
  getMatchupDetail,
} from '../src/utils/tacticalInsights';
import type { MatchBlockDetail } from '../src/types/formation';

function makeBlock(overrides: Partial<MatchBlockDetail>): MatchBlockDetail {
  return {
    id: 'b1',
    formationId: 'f1',
    formationName: '4-2-1-2-1',
    name: 'Exp v1',
    status: 'completed',
    targetMatches: 10,
    screenshotCount: 0,
    teamTactics: {
      teamPlaystyle: 'Quick Counter',
      buildUpApproach: 'Direct',
      passingStyle: 'Short Pass',
      attackingApproach: 'Central',
      defensiveApproach: 'High Press',
      tempo: 'Fast',
      pressingIntensity: 8,
      defensiveLine: 7,
      width: 5,
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    summary: {
      matchesPlayed: 2,
      wins: 1,
      draws: 0,
      losses: 1,
      winRatePct: 50,
      goalsFor: 4,
      goalsAgainst: 3,
      goalDifference: 1,
      goalsForPerGame: 2,
      goalsAgainstPerGame: 1.5,
      avgPossessionPct: null,
      avgShots: null,
      avgShotsOnTarget: null,
      avgXgFor: null,
      avgXgAgainst: null,
      avgPassAccuracyPct: null,
      avgRating: null,
      avgTotalPasses: null,
      avgSuccessfulPasses: null,
      avgCrosses: null,
      avgTackles: null,
      avgInterceptions: null,
      avgClearances: null,
      avgCorners: null,
      avgFouls: null,
      avgOffsides: null,
      avgFreeKicks: null,
      avgSaves: null,
      avgCompletenessPct: 50,
      trendSeries: [],
      topScoredZones: [],
      topConcededZones: [],
    },
    notes: '',
    players: [
      { id: 1, x: 50, y: 92, code: 'GK', role: 'Goalkeeper', cat: 'GK' },
      { id: 6, x: 35, y: 65, code: 'DMF', role: 'DMF', cat: 'MF' },
    ],
    bench: [],
    fluidFormationEnabled: false,
    tacticalBreakdown: {} as MatchBlockDetail['tacticalBreakdown'],
    matches: [],
    screenshots: [],
    latestAnalysis: null,
    previousComparison: null,
    ...overrides,
  };
}

describe('tacticalInsights', () => {
  it('computes matchup matrix with best and struggles flags', () => {
    const b = makeBlock({
      matches: [
        {
          id: 'm1',
          blockId: 'b1',
          matchNumber: 1,
          opponent: 'A',
          opponentFormation: '4-3-3',
          opponentApproach: 'Possession Game',
          result: 'W',
          goalsFor: 3,
          goalsAgainst: 0,
          playerRatings: [],
          scoredGoals: [],
          concededGoals: [],
          notes: '',
          completenessScore: 50,
          missingFields: [],
          createdAt: '2026-01-01T00:00:00Z',
        },
        {
          id: 'm2',
          blockId: 'b1',
          matchNumber: 2,
          opponent: 'B',
          opponentFormation: '4-3-3',
          opponentApproach: 'Possession Game',
          result: 'W',
          goalsFor: 2,
          goalsAgainst: 1,
          playerRatings: [],
          scoredGoals: [],
          concededGoals: [],
          notes: '',
          completenessScore: 50,
          missingFields: [],
          createdAt: '2026-01-01T00:00:00Z',
        },
        {
          id: 'm3',
          blockId: 'b1',
          matchNumber: 3,
          opponent: 'C',
          opponentFormation: '4-2-2-2',
          opponentApproach: 'Long Ball Counter',
          result: 'L',
          goalsFor: 0,
          goalsAgainst: 3,
          playerRatings: [],
          scoredGoals: [],
          concededGoals: [],
          notes: '',
          completenessScore: 50,
          missingFields: [],
          createdAt: '2026-01-01T00:00:00Z',
        },
        {
          id: 'm4',
          blockId: 'b1',
          matchNumber: 4,
          opponent: 'D',
          opponentFormation: '4-2-2-2',
          opponentApproach: 'Long Ball Counter',
          result: 'L',
          goalsFor: 1,
          goalsAgainst: 2,
          playerRatings: [],
          scoredGoals: [],
          concededGoals: [],
          notes: '',
          completenessScore: 50,
          missingFields: [],
          createdAt: '2026-01-01T00:00:00Z',
        },
      ],
    });

    const matrix = buildMatchupMatrix([b]);
    expect(matrix.bestMatchup?.label).toBe('4-3-3');
    expect(matrix.bestMatchup?.status).toBe('best');
    expect(matrix.worstMatchup?.label).toBe('4-2-2-2');
    expect(matrix.worstMatchup?.status).toBe('struggle');

    const detail = getMatchupDetail([b], matrix.bestMatchup!);
    expect(detail.matches.length).toBe(2);
    expect(detail.avgGoalsFor).toBe(2.5);
    expect(detail.avgGoalsAgainst).toBe(0.5);
    expect(detail.byUserFormation[0].formationName).toBe('4-2-1-2-1');
    expect(detail.byUserFormation[0].winRatePct).toBe(100);
  });

  it('scores Super-Sub ROI and tracks mid-match position switches', () => {
    const b = makeBlock({
      matches: [
        {
          id: 'm1',
          blockId: 'b1',
          matchNumber: 1,
          opponent: 'A',
          opponentFormation: '4-3-3',
          opponentApproach: '',
          result: 'W',
          goalsFor: 2,
          goalsAgainst: 1,
          playerRatings: [
            {
              slotId: 12,
              playerId: 'olmo',
              playerName: 'Dani Olmo',
              code: 'AMF',
              appearanceRole: 'sub_on',
              minuteOn: 60,
              minuteOff: 90,
              rating: 8.0,
              goals: 1,
              assists: 1,
            },
            {
              slotId: 3,
              playerId: 'cancelo',
              playerName: 'Cancelo',
              code: 'RB',
              rating: 7.5,
              switchedPositions: [
                { position: 'RB', fromMinute: 1, toMinute: 45 },
                { position: 'CMF', fromMinute: 46, toMinute: 90 },
              ],
            },
          ],
          scoredGoals: [],
          concededGoals: [],
          notes: '',
          completenessScore: 50,
          missingFields: [],
          createdAt: '2026-01-01T00:00:00Z',
        },
      ],
    });

    const sub = buildSubImpactReport([b]);
    expect(sub.players[0].playerName).toBe('Dani Olmo');
    expect(sub.players[0].subGaPer90).toBe(6);
    expect(sub.players[0].badge).toBe('super_sub');
    expect(sub.switches.length).toBe(1);
    expect(sub.switches[0].fromPos).toBe('RB');
    expect(sub.switches[0].toPos).toBe('CMF');
  });

  it('builds chronological evolution tree with role and slider deltas', () => {
    const v1 = makeBlock({ id: 'b1', name: 'Run 1', createdAt: '2026-01-01T00:00:00Z' });
    const v2 = makeBlock({
      id: 'b2',
      name: 'Run 2',
      createdAt: '2026-01-05T00:00:00Z',
      summary: { ...v1.summary, winRatePct: 70, wins: 7, losses: 3, matchesPlayed: 10, goalsFor: 25, goalsAgainst: 10 },
      players: [
        { id: 1, x: 50, y: 92, code: 'GK', role: 'Goalkeeper', cat: 'GK' },
        { id: 6, x: 35, y: 65, code: 'CMF', role: 'CMF', cat: 'MF' },
      ],
    });

    const tree = buildEvolutionTree([v2, v1]);
    expect(tree[0].name).toBe('Run 1');
    expect(tree[1].name).toBe('Run 2');
    expect(tree[1].winRateDelta).toBe(20);
    expect(tree[1].tacticalChanges).toContain('Slot #2: DMF → CMF');
  });
});
