import { describe, expect, it } from 'vitest';
import {
  MIN_RATING_MATCHES,
  MIN_RATING_MINUTES,
  computeExperimentLeaderboards,
  estimateEntryMinutes,
} from '../src/utils/experimentLeaders';
import type { MatchBlockDetail, MatchLogRecord, PlayerRatingEntry } from '../src/types/formation';

function makeBlock(matches: MatchLogRecord[]): MatchBlockDetail {
  return {
    id: 'block-1',
    formationId: 'f-1',
    formationName: '4-2-1-2-1',
    name: 'Test Block',
    status: 'active',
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
      matchesPlayed: matches.length,
      wins: matches.filter((m) => m.result === 'W').length,
      draws: matches.filter((m) => m.result === 'D').length,
      losses: matches.filter((m) => m.result === 'L').length,
      winRatePct: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      goalsForPerGame: 0,
      goalsAgainstPerGame: 0,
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
      avgCompletenessPct: 0,
      trendSeries: [],
      topScoredZones: [],
      topConcededZones: [],
    },
    notes: '',
    players: [],
    bench: [],
    fluidFormationEnabled: false,
    tacticalBreakdown: {} as MatchBlockDetail['tacticalBreakdown'],
    matches,
    screenshots: [],
    latestAnalysis: null,
    previousComparison: null,
  };
}

function makeMatch(num: number, ratings: PlayerRatingEntry[]): MatchLogRecord {
  return {
    id: `m-${num}`,
    blockId: 'block-1',
    matchNumber: num,
    opponent: `Opp ${num}`,
    opponentFormation: '',
    opponentApproach: '',
    result: 'W',
    goalsFor: 2,
    goalsAgainst: 0,
    playerRatings: ratings,
    scoredGoals: [],
    concededGoals: [],
    notes: '',
    completenessScore: 50,
    missingFields: [],
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('experimentLeaders', () => {
  it('estimates minutes accurately for starters, early exits, and subs', () => {
    expect(estimateEntryMinutes({ slotId: 1, code: 'CF', rating: 7 })).toBe(90);
    expect(
      estimateEntryMinutes({ slotId: 1, code: 'CF', appearanceRole: 'starter', minuteOff: 60, rating: 7 })
    ).toBe(60);
    expect(
      estimateEntryMinutes({ slotId: 12, code: 'CF', appearanceRole: 'sub_on', rating: 7 })
    ).toBe(30);
    expect(
      estimateEntryMinutes({ slotId: 12, code: 'CF', appearanceRole: 'sub_on', minuteOn: 72, rating: 7 })
    ).toBe(18);
  });

  it('returns empty cards when an experiment has no player ratings', () => {
    const result = computeExperimentLeaderboards(makeBlock([makeMatch(1, [])]));
    expect(result.cards).toEqual([]);
  });

  it('enforces 5+ matches AND 320+ minutes for highest and lowest rated', () => {
    expect(MIN_RATING_MATCHES).toBe(5);
    expect(MIN_RATING_MINUTES).toBe(320);

    const matches: MatchLogRecord[] = [];
    for (let i = 1; i <= 5; i += 1) {
      matches.push(
        makeMatch(i, [
          // Qualifies: 5M * 90' = 450'
          { slotId: 10, playerId: 'p1', playerName: 'Aguero', code: 'CF', rating: 7.5, goals: 2 },
          // Qualifies: 5M * 70' = 350'
          {
            slotId: 3,
            playerId: 'p2',
            playerName: 'Wan-Bissaka',
            code: 'RB',
            minuteOff: 70,
            rating: 5.5,
            assists: 1,
          },
          // Fails minutes: 5M * 60' = 300' (< 320')
          {
            slotId: 12,
            playerId: 'p3',
            playerName: 'Short Sub',
            code: 'AMF',
            appearanceRole: 'sub_on',
            minuteOn: 30,
            rating: 8.5,
          },
        ])
      );
    }
    // Fails matches: 1M * 90' with 9.5 rating
    matches[0].playerRatings.push({
      slotId: 13,
      playerId: 'p4',
      playerName: 'One Match Wonder',
      code: 'SS',
      rating: 9.5,
    });

    const board = computeExperimentLeaderboards(makeBlock(matches));
    expect(board.cards.map((c) => c.id)).toEqual([
      'top-scorer',
      'top-assists',
      'highest-rated',
      'lowest-rated',
    ]);
    expect(board.highestQualified[0].displayName).toBe('Aguero');
    expect(board.lowestQualified[0].displayName).toBe('Wan-Bissaka');
    expect(board.unqualifiedHighest.map((p) => p.displayName)).toEqual([
      'One Match Wonder',
      'Short Sub',
    ]);
  });

  it('omits lowest-rated card when only one player qualifies', () => {
    const matches = Array.from({ length: 5 }, (_, idx) =>
      makeMatch(idx + 1, [
        { slotId: 10, playerId: 'solo', playerName: 'Solo Star', code: 'CF', rating: 7.0 },
      ])
    );
    const board = computeExperimentLeaderboards(makeBlock(matches));
    expect(board.cards.map((c) => c.id)).toEqual(['highest-rated']);
  });

  it('shows locked placeholder cards when ratings exist below the 5M & 320 min threshold', () => {
    const matches = [1, 2].map((num) =>
      makeMatch(num, [
        { slotId: 10, playerId: 'p1', playerName: 'Aguero', code: 'CF', rating: 7.4, goals: 1 },
        { slotId: 3, playerId: 'p2', playerName: 'Gavi', code: 'CMF', rating: 6.2, assists: 1 },
      ])
    );
    const board = computeExperimentLeaderboards(makeBlock(matches));
    const highCard = board.cards.find((c) => c.id === 'highest-rated');
    const lowCard = board.cards.find((c) => c.id === 'lowest-rated');

    expect(board.cards.map((c) => c.id)).toEqual([
      'top-scorer',
      'top-assists',
      'highest-rated',
      'lowest-rated',
    ]);
    expect(highCard?.locked).toBe(true);
    expect(highCard?.playerName).toBe("Unlocks at 5M & 320'");
    expect(highCard?.statText).toBe("Best so far: 2/5M · 180/320'");
    expect(lowCard?.locked).toBe(true);
  });
});
