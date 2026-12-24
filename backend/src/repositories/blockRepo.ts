import crypto from 'node:crypto';
import type { SqlDatabase } from '../db/database.js';
import {
  computeTacticalBreakdown,
  normalizePlayers,
  normalizeTeamTactics,
} from '../domain/tactics.js';
import { normalizePlayerSearchText } from './playerRepo.js';
import type {
  BenchPlayerSlot,
  BlockComparisonDeltas,
  BlockScreenshotRecord,
  ClubTacticalReport,
  ExtractedScreenshotEntry,
  GoalEvent,
  MatchBlockDetail,
  MatchBlockSummary,
  MatchEndType,
  MatchLogInput,
  MatchLogRecord,
  MatchResult,
  MatchTrendPoint,
  PlayerBlockLeaderboardMeta,
  PlayerBlockStats,
  PlayerRatingEntry,
  PlayerSlot,
  PlayerStatSlice,
  PlayerTelemetryRecord,
  PlayerTelemetryResponse,
  ScreenshotScope,
  ScreenshotScreenType,
  TacticalAnalysisReport,
  TacticalBreakdown,
  TeamTacticsConfig,
  ZoneFrequency,
  ZoneRecommendation,
} from '../domain/types.js';
import { getZoneById } from '../domain/zones.js';

interface BlockRow {
  id: string;
  formation_id: string | null;
  formation_name: string;
  name: string;
  target_matches: number;
  status: 'active' | 'completed';
  notes: string;
  players_json: string;
  bench_json?: string;
  fluid_enabled?: number;
  team_tactics_json: string;
  tactical_summary_json: string;
  created_at: string;
  completed_at: string | null;
}

interface MatchRow {
  id: string;
  block_id: string;
  match_number: number;
  opponent: string;
  opponent_formation: string;
  opponent_approach: string;
  result: MatchResult;
  goals_for: number;
  goals_against: number;
  possession_pct: number | null;
  shots: number | null;
  shots_on_target: number | null;
  xg_for: number | null;
  xg_against: number | null;
  total_passes: number | null;
  successful_passes: number | null;
  pass_accuracy_pct: number | null;
  tackles: number | null;
  interceptions: number | null;
  clearances: number | null;
  crosses: number | null;
  corners: number | null;
  fouls: number | null;
  offsides: number | null;
  free_kicks: number | null;
  saves: number | null;
  avg_rating: number | null;
  player_ratings_json: string;
  scored_goals_json: string;
  conceded_goals_json: string;
  notes: string;
  completeness_score: number;
  missing_fields_json: string;
  match_end_type?: MatchEndType | null;
  ended_at_minute?: number | null;
  created_at: string;
}

interface ScreenshotRow {
  id: string;
  block_id: string;
  slot_index: number;
  original_filename: string;
  mime_type: string;
  storage_path: string;
  size_bytes: number;
  screen_type: ScreenshotScreenType;
  screen_title: string;
  scope: ScreenshotScope;
  match_number: number | null;
  confidence: 'high' | 'medium' | 'low' | null;
  entries_json: string;
  division_benchmarks_json: string;
  extracted_metrics_json: string | null;
  discrepancies_json: string;
  clarification_questions_json: string;
  user_confirmed: number;
  updated_at: string | null;
  created_at: string;
}

interface AnalysisRow {
  id: string;
  block_id: string;
  previous_block_id: string | null;
  provider: 'gemini' | 'heuristic';
  model_used: string;
  provider_reason: string;
  is_preliminary: number;
  summary: string;
  strengths_json: string;
  weaknesses_json: string;
  zone_recommendations_json: string;
  structured_report_json: string | null;
  comparison_metrics_json: string | null;
  created_at: string;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function averageOrNull(values: Array<number | null | undefined>, decimals = 1): number | null {
  let sum = 0;
  let count = 0;
  for (const val of values) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      sum += val;
      count += 1;
    }
  }
  return count > 0 ? roundTo(sum / count, decimals) : null;
}

export function computeMatchCompleteness(input: MatchLogInput): {
  completenessScore: number;
  missingFields: string[];
} {
  const missingFields: string[] = [];
  let points = 3; // Core opponent + result + scoreline always present

  if (input.matchEndType === 'rage_quit_disconnect') {
    const dcChecks: Array<[boolean, string]> = [
      [Boolean(input.opponentFormation?.trim()), 'opponentFormation'],
      [Boolean(input.opponentApproach?.trim()), 'opponentApproach'],
    ];
    const totalChecks = 3 + dcChecks.length;
    for (const [present, label] of dcChecks) {
      if (present) {
        points += 1;
      } else {
        missingFields.push(label);
      }
    }
    return {
      completenessScore: Math.round((points / totalChecks) * 100),
      missingFields,
    };
  }

  const checks: Array<[boolean, string]> = [
    [Boolean(input.opponentFormation?.trim()), 'opponentFormation'],
    [typeof input.possessionPct === 'number', 'possessionPct'],
    [typeof input.shots === 'number', 'shots'],
    [typeof input.shotsOnTarget === 'number', 'shotsOnTarget'],
    [
      typeof input.passAccuracyPct === 'number' ||
        typeof input.totalPasses === 'number' ||
        typeof input.successfulPasses === 'number',
      'passingStats',
    ],
    [
      typeof input.tackles === 'number' ||
        typeof input.interceptions === 'number' ||
        typeof input.saves === 'number' ||
        typeof input.clearances === 'number',
      'defensiveActions',
    ],
    [
      typeof input.avgRating === 'number' || (input.playerRatings?.length ?? 0) > 0,
      'playerRatings',
    ],
    [
      input.goalsFor === 0 || (input.scoredGoals?.length ?? 0) > 0,
      'scoredGoalZones',
    ],
    [
      input.goalsAgainst === 0 || (input.concededGoals?.length ?? 0) > 0,
      'concededGoalZones',
    ],
  ];

  const totalChecks = 3 + checks.length;
  for (const [present, label] of checks) {
    if (present) {
      points += 1;
    } else {
      missingFields.push(label);
    }
  }

  return {
    completenessScore: Math.round((points / totalChecks) * 100),
    missingFields,
  };
}

function mapMatchRow(row: MatchRow): MatchLogRecord {
  return {
    id: row.id,
    blockId: row.block_id,
    matchNumber: Number(row.match_number),
    opponent: row.opponent,
    opponentFormation: row.opponent_formation ?? '',
    opponentApproach: row.opponent_approach ?? '',
    result: row.result,
    goalsFor: Number(row.goals_for),
    goalsAgainst: Number(row.goals_against),
    matchEndType:
      row.match_end_type === 'in_game_forfeit' || row.match_end_type === 'rage_quit_disconnect'
        ? row.match_end_type
        : 'full_time',
    endedAtMinute: row.ended_at_minute ?? undefined,
    possessionPct: row.possession_pct ?? undefined,
    shots: row.shots ?? undefined,
    shotsOnTarget: row.shots_on_target ?? undefined,
    xgFor: row.xg_for ?? undefined,
    xgAgainst: row.xg_against ?? undefined,
    totalPasses: row.total_passes ?? undefined,
    successfulPasses: row.successful_passes ?? undefined,
    passAccuracyPct: row.pass_accuracy_pct ?? undefined,
    tackles: row.tackles ?? undefined,
    interceptions: row.interceptions ?? undefined,
    clearances: row.clearances ?? undefined,
    crosses: row.crosses ?? undefined,
    corners: row.corners ?? undefined,
    fouls: row.fouls ?? undefined,
    offsides: row.offsides ?? undefined,
    freeKicks: row.free_kicks ?? undefined,
    saves: row.saves ?? undefined,
    avgRating: row.avg_rating ?? undefined,
    playerRatings: JSON.parse(row.player_ratings_json || '[]') as PlayerRatingEntry[],
    scoredGoals: JSON.parse(row.scored_goals_json || '[]') as GoalEvent[],
    concededGoals: JSON.parse(row.conceded_goals_json || '[]') as GoalEvent[],
    notes: row.notes ?? '',
    completenessScore: Number(row.completeness_score ?? 0),
    missingFields: JSON.parse(row.missing_fields_json || '[]') as string[],
    createdAt: row.created_at,
  };
}

function mapScreenshotRow(row: ScreenshotRow): BlockScreenshotRecord {
  return {
    id: row.id,
    blockId: row.block_id,
    slotIndex: Number(row.slot_index),
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    screenType: (row.screen_type || 'unknown') as ScreenshotScreenType,
    screenTitle: row.screen_title ?? '',
    scope: (row.scope || 'last_10_matches') as ScreenshotScope,
    matchNumber: row.match_number ?? null,
    confidence: row.confidence ?? null,
    entries: JSON.parse(row.entries_json || '[]') as ExtractedScreenshotEntry[],
    divisionBenchmarks: JSON.parse(row.division_benchmarks_json || '[]') as string[],
    extractedMetrics: row.extracted_metrics_json
      ? (JSON.parse(row.extracted_metrics_json) as Record<string, unknown>)
      : null,
    discrepancies: JSON.parse(row.discrepancies_json || '[]') as string[],
    clarificationQuestions: JSON.parse(row.clarification_questions_json || '[]') as string[],
    userConfirmed: Boolean(row.user_confirmed),
    updatedAt: row.updated_at ?? null,
    createdAt: row.created_at,
  };
}

function mapAnalysisRow(row: AnalysisRow): TacticalAnalysisReport {
  return {
    id: row.id,
    blockId: row.block_id,
    previousBlockId: row.previous_block_id,
    provider: row.provider,
    modelUsed: row.model_used || undefined,
    providerReason: row.provider_reason || undefined,
    isPreliminary: Boolean(row.is_preliminary),
    summary: row.summary,
    strengths: JSON.parse(row.strengths_json) as string[],
    weaknesses: JSON.parse(row.weaknesses_json) as string[],
    zoneRecommendations: JSON.parse(row.zone_recommendations_json) as ZoneRecommendation[],
    structuredReport: row.structured_report_json
      ? (JSON.parse(row.structured_report_json) as ClubTacticalReport)
      : null,
    comparison: row.comparison_metrics_json
      ? (JSON.parse(row.comparison_metrics_json) as BlockComparisonDeltas)
      : null,
    createdAt: row.created_at,
  };
}

function countZoneFrequencies(events: GoalEvent[]): ZoneFrequency[] {
  const counts = new Map<number, number>();
  for (const event of events) {
    counts.set(event.zoneId, (counts.get(event.zoneId) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([zoneId, count]) => ({
      zoneId,
      zoneName: getZoneById(zoneId)?.name ?? `Zone ${zoneId}`,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.zoneId - b.zoneId);
}

export function computeBlockSummary(matches: readonly MatchLogRecord[]): MatchBlockSummary {
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  let fullTimeMatches = 0;
  let inGameForfeitMatches = 0;
  let rageQuitMatches = 0;
  let totalShotsWithData = 0;
  let totalGoalsInShotMatches = 0;
  const allScored: GoalEvent[] = [];
  const allConceded: GoalEvent[] = [];

  const trendSeries: MatchTrendPoint[] = matches.map((match) => {
    if (match.result === 'W') wins += 1;
    else if (match.result === 'D') draws += 1;
    else losses += 1;

    if (match.matchEndType === 'rage_quit_disconnect') rageQuitMatches += 1;
    else if (match.matchEndType === 'in_game_forfeit') inGameForfeitMatches += 1;
    else fullTimeMatches += 1;

    goalsFor += match.goalsFor;
    goalsAgainst += match.goalsAgainst;

    if (typeof match.shots === 'number' && match.shots > 0) {
      totalShotsWithData += match.shots;
      totalGoalsInShotMatches += match.goalsFor;
    }

    const derivedRating =
      typeof match.avgRating === 'number'
        ? match.avgRating
        : match.playerRatings.length > 0
          ? match.playerRatings.reduce((acc, r) => acc + r.rating, 0) /
            match.playerRatings.length
          : null;

    allScored.push(...match.scoredGoals);
    allConceded.push(...match.concededGoals);

    const points = match.result === 'W' ? 3 : match.result === 'D' ? 1 : 0;

    return {
      matchNumber: match.matchNumber,
      result: match.result,
      points,
      goalsFor: match.goalsFor,
      goalsAgainst: match.goalsAgainst,
      possessionPct: match.possessionPct ?? null,
      avgRating: derivedRating !== null ? roundTo(derivedRating, 2) : null,
      shots: match.shots ?? null,
      shotsOnTarget: match.shotsOnTarget ?? null,
      passAccuracyPct: match.passAccuracyPct ?? null,
      totalPasses: match.totalPasses ?? null,
      successfulPasses: match.successfulPasses ?? null,
      tackles: match.tackles ?? null,
      interceptions: match.interceptions ?? null,
      clearances: match.clearances ?? null,
      crosses: match.crosses ?? null,
      offsides: match.offsides ?? null,
      freeKicks: match.freeKicks ?? null,
      saves: match.saves ?? null,
      xgFor: match.xgFor ?? null,
      xgAgainst: match.xgAgainst ?? null,
    };
  });

  const matchesPlayed = matches.length;
  return {
    matchesPlayed,
    wins,
    draws,
    losses,
    winRatePct: matchesPlayed > 0 ? roundTo((wins / matchesPlayed) * 100, 1) : 0,
    goalsFor,
    goalsAgainst,
    goalDifference: goalsFor - goalsAgainst,
    avgPossessionPct: averageOrNull(matches.map((m) => m.possessionPct), 1),
    avgRating: averageOrNull(trendSeries.map((t) => t.avgRating), 2),
    avgShots: averageOrNull(matches.map((m) => m.shots), 1),
    avgShotsOnTarget: averageOrNull(matches.map((m) => m.shotsOnTarget), 1),
    shotConversionPct:
      totalShotsWithData > 0
        ? roundTo((totalGoalsInShotMatches / totalShotsWithData) * 100, 1)
        : null,
    avgPassAccuracyPct: averageOrNull(matches.map((m) => m.passAccuracyPct), 1),
    avgTotalPasses: averageOrNull(matches.map((m) => m.totalPasses), 0),
    avgSuccessfulPasses: averageOrNull(matches.map((m) => m.successfulPasses), 0),
    avgCrosses: averageOrNull(matches.map((m) => m.crosses), 1),
    avgTackles: averageOrNull(matches.map((m) => m.tackles), 1),
    avgInterceptions: averageOrNull(matches.map((m) => m.interceptions), 1),
    avgClearances: averageOrNull(matches.map((m) => m.clearances), 1),
    avgCorners: averageOrNull(matches.map((m) => m.corners), 1),
    avgFouls: averageOrNull(matches.map((m) => m.fouls), 1),
    avgOffsides: averageOrNull(matches.map((m) => m.offsides), 1),
    avgFreeKicks: averageOrNull(matches.map((m) => m.freeKicks), 1),
    avgSaves: averageOrNull(matches.map((m) => m.saves), 1),
    avgCompletenessPct:
      matchesPlayed > 0
        ? Math.round(
            matches.reduce((sum, m) => sum + (m.completenessScore || 0), 0) / matchesPlayed
          )
        : 0,
    fullTimeMatches,
    inGameForfeitMatches,
    rageQuitMatches,
    trendSeries,
    topScoredZones: countZoneFrequencies(allScored),
    topConcededZones: countZoneFrequencies(allConceded),
  };
}

export function computeComparisonDeltas(
  currentSummary: MatchBlockSummary,
  previousBlock: { id: string; name: string; formationName: string; summary: MatchBlockSummary }
): BlockComparisonDeltas | null {
  if (currentSummary.matchesPlayed === 0 || previousBlock.summary.matchesPlayed === 0) {
    return null;
  }

  const curGF = currentSummary.goalsFor / currentSummary.matchesPlayed;
  const prevGF = previousBlock.summary.goalsFor / previousBlock.summary.matchesPlayed;
  const curGA = currentSummary.goalsAgainst / currentSummary.matchesPlayed;
  const prevGA = previousBlock.summary.goalsAgainst / previousBlock.summary.matchesPlayed;

  return {
    previousBlockId: previousBlock.id,
    previousBlockName: previousBlock.name,
    previousFormationName: previousBlock.formationName,
    winRateDelta: roundTo(currentSummary.winRatePct - previousBlock.summary.winRatePct, 1),
    goalsForPerGameDelta: roundTo(curGF - prevGF, 2),
    goalsAgainstPerGameDelta: roundTo(curGA - prevGA, 2),
    possessionDelta:
      currentSummary.avgPossessionPct !== null &&
      previousBlock.summary.avgPossessionPct !== null
        ? roundTo(
            currentSummary.avgPossessionPct - previousBlock.summary.avgPossessionPct,
            1
          )
        : null,
    avgRatingDelta:
      currentSummary.avgRating !== null && previousBlock.summary.avgRating !== null
        ? roundTo(currentSummary.avgRating - previousBlock.summary.avgRating, 2)
        : null,
  };
}

export class BlockRepository {
  constructor(private readonly db: SqlDatabase) {}

  async listBlocks(): Promise<
    Array<{
      id: string;
      formationId: string | null;
      formationName: string;
      name: string;
      targetMatches: number;
      status: 'active' | 'completed';
      teamTactics: TeamTacticsConfig;
      summary: MatchBlockSummary;
      screenshotCount: number;
      createdAt: string;
      completedAt: string | null;
    }>
  > {
    const blocks = await this.db.queryAll<BlockRow>(
      'SELECT * FROM match_blocks ORDER BY created_at DESC'
    );

    return Promise.all(
      blocks.map(async (row) => {
        const matches = await this.getMatchesForBlock(row.id);
        const screenshotCountRow = await this.db.queryOne<{ count: number | string }>(
          'SELECT COUNT(*) AS count FROM block_screenshots WHERE block_id = $1',
          [row.id]
        );
        const rawTactics = row.team_tactics_json
          ? (JSON.parse(row.team_tactics_json) as Partial<TeamTacticsConfig>)
          : {};

        return {
          id: row.id,
          formationId: row.formation_id,
          formationName: row.formation_name,
          name: row.name,
          targetMatches: Number(row.target_matches),
          status: row.status,
          teamTactics: normalizeTeamTactics(rawTactics),
          summary: computeBlockSummary(matches),
          screenshotCount: Number(screenshotCountRow?.count ?? 0),
          createdAt: row.created_at,
          completedAt: row.completed_at,
        };
      })
    );
  }

  async createBlock(input: {
    formationId?: string;
    formationName: string;
    name: string;
    targetMatches?: number;
    notes?: string;
    players: PlayerSlot[];
    bench?: BenchPlayerSlot[];
    fluidFormationEnabled?: boolean;
    teamTactics?: Partial<TeamTacticsConfig>;
  }): Promise<MatchBlockDetail> {
    const id = `block-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const targetMatches = input.targetMatches ?? 10;
    const normalizedPlayers = normalizePlayers(input.players);
    const bench = input.bench ?? [];
    const fluidEnabled = Boolean(input.fluidFormationEnabled);
    const teamTactics = normalizeTeamTactics(input.teamTactics);
    const tacticalBreakdown = computeTacticalBreakdown(normalizedPlayers);

    let linkedFormationId: string | null = null;
    if (input.formationId) {
      const found = await this.db.queryOne<{ id: string }>(
        'SELECT id FROM formations WHERE id = $1',
        [input.formationId]
      );
      linkedFormationId = found ? found.id : null;
    }

    await this.db.execute(
      `INSERT INTO match_blocks (
        id, formation_id, formation_name, name, target_matches, status, notes,
        players_json, bench_json, fluid_enabled, team_tactics_json, tactical_summary_json, created_at, completed_at
      ) VALUES ($1, $2, $3, $4, $5, 'active', $6, $7, $8, $9, $10, $11, $12, NULL)`,
      [
        id,
        linkedFormationId,
        input.formationName,
        input.name,
        targetMatches,
        input.notes ?? '',
        JSON.stringify(normalizedPlayers),
        JSON.stringify(bench),
        fluidEnabled ? 1 : 0,
        JSON.stringify(teamTactics),
        JSON.stringify(tacticalBreakdown),
        now,
      ]
    );

    const detail = await this.getBlockDetail(id);
    return detail!;
  }

  async getBlockDetail(
    id: string,
    previousBlockIdOverride?: string
  ): Promise<MatchBlockDetail | null> {
    const row = await this.db.queryOne<BlockRow>(
      'SELECT * FROM match_blocks WHERE id = $1',
      [id]
    );
    if (!row) return null;

    const [matches, screenshotRows, latestAnalysisRow, previousRow] = await Promise.all([
      this.getMatchesForBlock(id),
      this.db.queryAll<ScreenshotRow>(
        'SELECT * FROM block_screenshots WHERE block_id = $1 ORDER BY slot_index ASC',
        [id]
      ),
      this.db.queryOne<AnalysisRow>(
        'SELECT * FROM tactical_analyses WHERE block_id = $1 ORDER BY created_at DESC LIMIT 1',
        [id]
      ),
      previousBlockIdOverride
        ? this.db.queryOne<BlockRow>(
            'SELECT * FROM match_blocks WHERE id = $1 AND id != $2',
            [previousBlockIdOverride, id]
          )
        : this.db.queryOne<BlockRow>(
            `SELECT * FROM match_blocks
             WHERE id != $1 AND created_at <= $2
             ORDER BY created_at DESC
             LIMIT 1`,
            [id, row.created_at]
          ),
    ]);

    const summary = computeBlockSummary(matches);
    const screenshots = screenshotRows.map(mapScreenshotRow);

    let previousComparison: BlockComparisonDeltas | null = null;
    if (previousRow) {
      const prevMatches = await this.getMatchesForBlock(previousRow.id);
      previousComparison = computeComparisonDeltas(summary, {
        id: previousRow.id,
        name: previousRow.name,
        formationName: previousRow.formation_name,
        summary: computeBlockSummary(prevMatches),
      });
    }

    const rawTactics = row.team_tactics_json
      ? (JSON.parse(row.team_tactics_json) as Partial<TeamTacticsConfig>)
      : {};

    return {
      id: row.id,
      formationId: row.formation_id,
      formationName: row.formation_name,
      name: row.name,
      targetMatches: Number(row.target_matches),
      status: row.status,
      notes: row.notes,
      players: normalizePlayers(JSON.parse(row.players_json) as PlayerSlot[]),
      bench: row.bench_json ? (JSON.parse(row.bench_json) as BenchPlayerSlot[]) : [],
      fluidFormationEnabled: Boolean(row.fluid_enabled),
      teamTactics: normalizeTeamTactics(rawTactics),
      tacticalBreakdown: JSON.parse(row.tactical_summary_json) as TacticalBreakdown,
      summary,
      matches,
      screenshots,
      screenshotCount: screenshots.length,
      latestAnalysis: latestAnalysisRow ? mapAnalysisRow(latestAnalysisRow) : null,
      previousComparison,
      createdAt: row.created_at,
      completedAt: row.completed_at,
    };
  }

  private prepareMatchFields(input: MatchLogInput) {
    const playerRatings = input.playerRatings ?? [];
    const avgRating =
      typeof input.avgRating === 'number'
        ? input.avgRating
        : playerRatings.length > 0
          ? roundTo(
              playerRatings.reduce((sum, entry) => sum + entry.rating, 0) /
                playerRatings.length,
              2
            )
          : null;
    const passAccuracyPct =
      typeof input.passAccuracyPct === 'number'
        ? input.passAccuracyPct
        : typeof input.totalPasses === 'number' &&
            input.totalPasses > 0 &&
            typeof input.successfulPasses === 'number'
          ? roundTo(
              Math.min(100, (input.successfulPasses / input.totalPasses) * 100),
              1
            )
          : null;
    const matchEndType: MatchEndType =
      input.matchEndType === 'in_game_forfeit' || input.matchEndType === 'rage_quit_disconnect'
        ? input.matchEndType
        : 'full_time';
    const endedAtMinute =
      matchEndType === 'full_time' ? null : (input.endedAtMinute ?? null);
    const { completenessScore, missingFields } = computeMatchCompleteness({
      ...input,
      matchEndType,
      endedAtMinute: endedAtMinute ?? undefined,
      passAccuracyPct: passAccuracyPct ?? undefined,
    });
    return {
      opponent: input.opponent,
      opponentFormation: input.opponentFormation ?? '',
      opponentApproach: input.opponentApproach ?? '',
      result: input.result,
      goalsFor: input.goalsFor,
      goalsAgainst: input.goalsAgainst,
      matchEndType,
      endedAtMinute,
      possessionPct: input.possessionPct ?? null,
      shots: input.shots ?? null,
      shotsOnTarget: input.shotsOnTarget ?? null,
      xgFor: input.xgFor ?? null,
      xgAgainst: input.xgAgainst ?? null,
      totalPasses: input.totalPasses ?? null,
      successfulPasses: input.successfulPasses ?? null,
      passAccuracyPct,
      tackles: input.tackles ?? null,
      interceptions: input.interceptions ?? null,
      clearances: input.clearances ?? null,
      crosses: input.crosses ?? null,
      corners: input.corners ?? null,
      fouls: input.fouls ?? null,
      offsides: input.offsides ?? null,
      freeKicks: input.freeKicks ?? null,
      saves: input.saves ?? null,
      avgRating,
      playerRatingsJson: JSON.stringify(playerRatings),
      scoredGoalsJson: JSON.stringify(input.scoredGoals ?? []),
      concededGoalsJson: JSON.stringify(input.concededGoals ?? []),
      notes: input.notes ?? '',
      completenessScore,
      missingFieldsJson: JSON.stringify(missingFields),
    };
  }

  async addMatch(
    blockId: string,
    input: MatchLogInput
  ): Promise<{ match: MatchLogRecord; blockCompleted: boolean } | { error: string; status: number }> {
    const block = await this.db.queryOne<{ id: string; target_matches: number }>(
      'SELECT id, target_matches FROM match_blocks WHERE id = $1',
      [blockId]
    );

    if (!block) {
      return { error: 'Match block not found', status: 404 };
    }

    const existingCountRow = await this.db.queryOne<{ count: number | string }>(
      'SELECT COUNT(*) AS count FROM matches WHERE block_id = $1',
      [blockId]
    );
    const existingCount = Number(existingCountRow?.count ?? 0);
    const targetMatches = Number(block.target_matches);

    if (existingCount >= targetMatches) {
      return {
        error: `Block already reached its ${targetMatches}-match limit`,
        status: 409,
      };
    }

    const matchNumber = existingCount + 1;
    const matchId = `match-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const fields = this.prepareMatchFields(input);

    await this.db.execute(
      `INSERT INTO matches (
        id, block_id, match_number, opponent, opponent_formation, opponent_approach,
        result, goals_for, goals_against,
        possession_pct, shots, shots_on_target, xg_for, xg_against,
        total_passes, pass_accuracy_pct, tackles, interceptions, clearances, corners, fouls,
        avg_rating, player_ratings_json, scored_goals_json, conceded_goals_json,
        notes, completeness_score, missing_fields_json, created_at,
        successful_passes, crosses, offsides, free_kicks, saves,
        match_end_type, ended_at_minute
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9,
        $10, $11, $12, $13, $14,
        $15, $16, $17, $18, $19, $20, $21,
        $22, $23, $24, $25,
        $26, $27, $28, $29,
        $30, $31, $32, $33, $34,
        $35, $36
      )`,
      [
        matchId,
        blockId,
        matchNumber,
        fields.opponent,
        fields.opponentFormation,
        fields.opponentApproach,
        fields.result,
        fields.goalsFor,
        fields.goalsAgainst,
        fields.possessionPct,
        fields.shots,
        fields.shotsOnTarget,
        fields.xgFor,
        fields.xgAgainst,
        fields.totalPasses,
        fields.passAccuracyPct,
        fields.tackles,
        fields.interceptions,
        fields.clearances,
        fields.corners,
        fields.fouls,
        fields.avgRating,
        fields.playerRatingsJson,
        fields.scoredGoalsJson,
        fields.concededGoalsJson,
        fields.notes,
        fields.completenessScore,
        fields.missingFieldsJson,
        now,
        fields.successfulPasses,
        fields.crosses,
        fields.offsides,
        fields.freeKicks,
        fields.saves,
        fields.matchEndType,
        fields.endedAtMinute,
      ]
    );

    const blockCompleted = matchNumber >= targetMatches;
    if (blockCompleted) {
      await this.db.execute(
        "UPDATE match_blocks SET status = 'completed', completed_at = $1 WHERE id = $2",
        [now, blockId]
      );
    }

    const inserted = await this.db.queryOne<MatchRow>(
      'SELECT * FROM matches WHERE id = $1',
      [matchId]
    );

    return {
      match: mapMatchRow(inserted!),
      blockCompleted,
    };
  }

  async updateMatch(
    blockId: string,
    matchId: string,
    input: MatchLogInput
  ): Promise<MatchLogRecord | null> {
    const existing = await this.db.queryOne<{ id: string }>(
      'SELECT id FROM matches WHERE id = $1 AND block_id = $2',
      [matchId, blockId]
    );
    if (!existing) return null;

    const fields = this.prepareMatchFields(input);
    await this.db.execute(
      `UPDATE matches
       SET opponent = $1,
           opponent_formation = $2,
           opponent_approach = $3,
           result = $4,
           goals_for = $5,
           goals_against = $6,
           possession_pct = $7,
           shots = $8,
           shots_on_target = $9,
           xg_for = $10,
           xg_against = $11,
           total_passes = $12,
           pass_accuracy_pct = $13,
           tackles = $14,
           interceptions = $15,
           clearances = $16,
           corners = $17,
           fouls = $18,
           avg_rating = $19,
           player_ratings_json = $20,
           scored_goals_json = $21,
           conceded_goals_json = $22,
           notes = $23,
           completeness_score = $24,
           missing_fields_json = $25,
           successful_passes = $26,
           crosses = $27,
           offsides = $28,
           free_kicks = $29,
           saves = $30,
           match_end_type = $31,
           ended_at_minute = $32
       WHERE id = $33 AND block_id = $34`,
      [
        fields.opponent,
        fields.opponentFormation,
        fields.opponentApproach,
        fields.result,
        fields.goalsFor,
        fields.goalsAgainst,
        fields.possessionPct,
        fields.shots,
        fields.shotsOnTarget,
        fields.xgFor,
        fields.xgAgainst,
        fields.totalPasses,
        fields.passAccuracyPct,
        fields.tackles,
        fields.interceptions,
        fields.clearances,
        fields.corners,
        fields.fouls,
        fields.avgRating,
        fields.playerRatingsJson,
        fields.scoredGoalsJson,
        fields.concededGoalsJson,
        fields.notes,
        fields.completenessScore,
        fields.missingFieldsJson,
        fields.successfulPasses,
        fields.crosses,
        fields.offsides,
        fields.freeKicks,
        fields.saves,
        fields.matchEndType,
        fields.endedAtMinute,
        matchId,
        blockId,
      ]
    );

    const updated = await this.db.queryOne<MatchRow>(
      'SELECT * FROM matches WHERE id = $1',
      [matchId]
    );
    return updated ? mapMatchRow(updated) : null;
  }

  async deleteMatch(blockId: string, matchId: string): Promise<boolean> {
    const res = await this.db.execute(
      'DELETE FROM matches WHERE id = $1 AND block_id = $2',
      [matchId, blockId]
    );
    if (res.changes === 0) return false;

    const remaining = await this.getMatchesForBlock(blockId);
    for (let i = 0; i < remaining.length; i += 1) {
      if (remaining[i].matchNumber !== i + 1) {
        await this.db.execute('UPDATE matches SET match_number = $1 WHERE id = $2', [
          i + 1,
          remaining[i].id,
        ]);
      }
    }

    const block = await this.db.queryOne<{ target_matches: number }>(
      'SELECT target_matches FROM match_blocks WHERE id = $1',
      [blockId]
    );
    if (block && remaining.length < Number(block.target_matches)) {
      await this.db.execute(
        "UPDATE match_blocks SET status = 'active', completed_at = NULL WHERE id = $1",
        [blockId]
      );
    }
    return true;
  }

  async deleteBlock(blockId: string): Promise<boolean> {
    const res = await this.db.execute('DELETE FROM match_blocks WHERE id = $1', [blockId]);
    return res.changes > 0;
  }

  async syncBlockTactics(
    blockId: string,
    input: {
      formationId?: string;
      formationName?: string;
      players: PlayerSlot[];
      bench?: BenchPlayerSlot[];
      fluidFormationEnabled?: boolean;
      teamTactics?: Partial<TeamTacticsConfig>;
    }
  ): Promise<MatchBlockDetail | null> {
    const existing = await this.db.queryOne<BlockRow>(
      'SELECT * FROM match_blocks WHERE id = $1',
      [blockId]
    );
    if (!existing) return null;

    let nextFormationId = existing.formation_id;
    if (input.formationId) {
      const found = await this.db.queryOne<{ id: string }>(
        'SELECT id FROM formations WHERE id = $1',
        [input.formationId]
      );
      if (found) {
        nextFormationId = found.id;
      }
    }

    const existingTactics = existing.team_tactics_json
      ? (JSON.parse(existing.team_tactics_json) as Partial<TeamTacticsConfig>)
      : {};
    const existingBench = existing.bench_json
      ? (JSON.parse(existing.bench_json) as BenchPlayerSlot[])
      : [];
    const normalizedPlayers = normalizePlayers(input.players);
    const nextBench = input.bench !== undefined ? input.bench : existingBench;
    const nextFluid =
      input.fluidFormationEnabled !== undefined
        ? Boolean(input.fluidFormationEnabled)
        : Boolean(existing.fluid_enabled);
    const nextTactics = normalizeTeamTactics(input.teamTactics ?? existingTactics);
    const nextBreakdown = computeTacticalBreakdown(normalizedPlayers);
    const nextFormationName = input.formationName?.trim() || existing.formation_name;

    await this.db.execute(
      `UPDATE match_blocks
       SET formation_id = $1,
           formation_name = $2,
           players_json = $3,
           bench_json = $4,
           fluid_enabled = $5,
           team_tactics_json = $6,
           tactical_summary_json = $7
       WHERE id = $8`,
      [
        nextFormationId,
        nextFormationName,
        JSON.stringify(normalizedPlayers),
        JSON.stringify(nextBench),
        nextFluid ? 1 : 0,
        JSON.stringify(nextTactics),
        JSON.stringify(nextBreakdown),
        blockId,
      ]
    );

    return this.getBlockDetail(blockId);
  }

  async upsertScreenshot(
    blockId: string,
    input: {
      slotIndex: number;
      originalFilename: string;
      mimeType: string;
      storagePath: string;
      sizeBytes: number;
      matchNumber?: number | null;
    }
  ): Promise<{ record: BlockScreenshotRecord; replacedStoragePath: string | null } | null> {
    const exists = await this.db.queryOne<{ id: string }>(
      'SELECT id FROM match_blocks WHERE id = $1',
      [blockId]
    );
    if (!exists) return null;

    const prev = await this.db.queryOne<{ id: string; storage_path: string }>(
      'SELECT id, storage_path FROM block_screenshots WHERE block_id = $1 AND slot_index = $2',
      [blockId, input.slotIndex]
    );

    let replacedStoragePath: string | null = null;
    if (prev) {
      if (prev.storage_path !== input.storagePath) {
        replacedStoragePath = prev.storage_path;
      }
      await this.db.execute('DELETE FROM block_screenshots WHERE id = $1', [prev.id]);
    }

    const id = `shot-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const scope: ScreenshotScope = input.matchNumber ? 'single_match' : 'last_10_matches';

    await this.db.execute(
      `INSERT INTO block_screenshots (
        id, block_id, slot_index, original_filename, mime_type,
        storage_path, size_bytes, screen_type, screen_title, scope, match_number,
        confidence, entries_json, division_benchmarks_json, extracted_metrics_json,
        discrepancies_json, clarification_questions_json, user_confirmed, updated_at, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'unknown', '', $8, $9, NULL, '[]', '[]', NULL, '[]', '[]', 0, $10, $11)`,
      [
        id,
        blockId,
        input.slotIndex,
        input.originalFilename,
        input.mimeType,
        input.storagePath,
        input.sizeBytes,
        scope,
        input.matchNumber ?? null,
        now,
        now,
      ]
    );

    const row = await this.db.queryOne<ScreenshotRow>(
      'SELECT * FROM block_screenshots WHERE id = $1',
      [id]
    );
    return {
      record: mapScreenshotRow(row!),
      replacedStoragePath,
    };
  }

  async getScreenshotById(
    blockId: string,
    screenshotId: string
  ): Promise<{ id: string; storagePath: string; mimeType: string; originalFilename: string } | null> {
    const row = await this.db.queryOne<{
      id: string;
      storage_path: string;
      mime_type: string;
      original_filename: string;
    }>(
      'SELECT id, storage_path, mime_type, original_filename FROM block_screenshots WHERE id = $1 AND block_id = $2',
      [screenshotId, blockId]
    );
    if (!row) return null;
    return {
      id: row.id,
      storagePath: row.storage_path,
      mimeType: row.mime_type,
      originalFilename: row.original_filename,
    };
  }

  async updateScreenshot(
    blockId: string,
    screenshotId: string,
    patch: {
      screenType?: ScreenshotScreenType;
      screenTitle?: string;
      scope?: ScreenshotScope;
      matchNumber?: number | null;
      confidence?: 'high' | 'medium' | 'low';
      entries?: ExtractedScreenshotEntry[];
      divisionBenchmarks?: string[];
      extractedMetrics?: Record<string, unknown>;
      discrepancies?: string[];
      clarificationQuestions?: string[];
      userConfirmed?: boolean;
    }
  ): Promise<BlockScreenshotRecord | null> {
    const existing = await this.db.queryOne<ScreenshotRow>(
      'SELECT * FROM block_screenshots WHERE id = $1 AND block_id = $2',
      [screenshotId, blockId]
    );
    if (!existing) return null;

    const now = new Date().toISOString();
    const screenType = patch.screenType ?? existing.screen_type ?? 'unknown';
    const screenTitle = patch.screenTitle ?? existing.screen_title ?? '';
    const scope = patch.scope ?? existing.scope ?? 'last_10_matches';
    const matchNumber =
      patch.matchNumber !== undefined ? patch.matchNumber : existing.match_number;
    const confidence = patch.confidence ?? existing.confidence ?? null;
    const entriesJson =
      patch.entries !== undefined ? JSON.stringify(patch.entries) : existing.entries_json || '[]';
    const divisionBenchmarksJson =
      patch.divisionBenchmarks !== undefined
        ? JSON.stringify(patch.divisionBenchmarks)
        : existing.division_benchmarks_json || '[]';
    const derivedMetrics =
      patch.extractedMetrics !== undefined
        ? patch.extractedMetrics
        : patch.entries !== undefined
          ? Object.fromEntries(patch.entries.map((e) => [e.key, e.value]))
          : undefined;
    const extractedMetricsJson =
      derivedMetrics !== undefined
        ? JSON.stringify(derivedMetrics)
        : existing.extracted_metrics_json;
    const discrepanciesJson =
      patch.discrepancies !== undefined
        ? JSON.stringify(patch.discrepancies)
        : existing.discrepancies_json || '[]';
    const clarificationQuestionsJson =
      patch.clarificationQuestions !== undefined
        ? JSON.stringify(patch.clarificationQuestions)
        : existing.clarification_questions_json || '[]';
    const userConfirmed =
      patch.userConfirmed !== undefined ? (patch.userConfirmed ? 1 : 0) : existing.user_confirmed;

    await this.db.execute(
      `UPDATE block_screenshots
       SET screen_type = $1,
           screen_title = $2,
           scope = $3,
           match_number = $4,
           confidence = $5,
           entries_json = $6,
           division_benchmarks_json = $7,
           extracted_metrics_json = $8,
           discrepancies_json = $9,
           clarification_questions_json = $10,
           user_confirmed = $11,
           updated_at = $12
       WHERE id = $13 AND block_id = $14`,
      [
        screenType,
        screenTitle,
        scope,
        matchNumber,
        confidence,
        entriesJson,
        divisionBenchmarksJson,
        extractedMetricsJson,
        discrepanciesJson,
        clarificationQuestionsJson,
        userConfirmed,
        now,
        screenshotId,
        blockId,
      ]
    );

    const updated = await this.db.queryOne<ScreenshotRow>(
      'SELECT * FROM block_screenshots WHERE id = $1',
      [screenshotId]
    );
    return updated ? mapScreenshotRow(updated) : null;
  }

  async getScreenshotStorageFiles(
    blockId: string
  ): Promise<
    Array<{
      id: string;
      slotIndex: number;
      storagePath: string;
      mimeType: string;
      originalFilename: string;
      userConfirmed: boolean;
    }>
  > {
    const rows = await this.db.queryAll<{
      id: string;
      slot_index: number;
      storage_path: string;
      mime_type: string;
      original_filename: string;
      user_confirmed: number;
    }>(
      'SELECT id, slot_index, storage_path, mime_type, original_filename, user_confirmed FROM block_screenshots WHERE block_id = $1 ORDER BY slot_index ASC',
      [blockId]
    );

    return rows.map((row) => ({
      id: row.id,
      slotIndex: Number(row.slot_index),
      storagePath: row.storage_path,
      mimeType: row.mime_type,
      originalFilename: row.original_filename,
      userConfirmed: Boolean(row.user_confirmed),
    }));
  }

  async saveAnalysis(input: {
    blockId: string;
    previousBlockId: string | null;
    provider: 'gemini' | 'heuristic';
    modelUsed?: string;
    providerReason?: string;
    isPreliminary: boolean;
    summary: string;
    strengths: string[];
    weaknesses: string[];
    zoneRecommendations: ZoneRecommendation[];
    structuredReport: ClubTacticalReport | null;
    comparison: BlockComparisonDeltas | null;
  }): Promise<TacticalAnalysisReport> {
    const id = `analysis-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    await this.db.execute(
      `INSERT INTO tactical_analyses (
        id, block_id, previous_block_id, provider, model_used, provider_reason,
        is_preliminary, summary, strengths_json, weaknesses_json, zone_recommendations_json,
        structured_report_json, comparison_metrics_json, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        id,
        input.blockId,
        input.previousBlockId,
        input.provider,
        input.modelUsed ?? '',
        input.providerReason ?? '',
        input.isPreliminary ? 1 : 0,
        input.summary,
        JSON.stringify(input.strengths),
        JSON.stringify(input.weaknesses),
        JSON.stringify(input.zoneRecommendations),
        input.structuredReport ? JSON.stringify(input.structuredReport) : null,
        input.comparison ? JSON.stringify(input.comparison) : null,
        now,
      ]
    );

    const row = await this.db.queryOne<AnalysisRow>(
      'SELECT * FROM tactical_analyses WHERE id = $1',
      [id]
    );
    return mapAnalysisRow(row!);
  }

  private async getMatchesForBlock(blockId: string): Promise<MatchLogRecord[]> {
    const rows = await this.db.queryAll<MatchRow>(
      'SELECT * FROM matches WHERE block_id = $1 ORDER BY match_number ASC',
      [blockId]
    );
    return rows.map(mapMatchRow);
  }

  async getPlayerTelemetrySummary(): Promise<PlayerTelemetryResponse> {
    const MIN_RATING_MATCHES = 5;
    const MIN_RATING_MINUTES = 320;

    const estimateEntryMinutes = (entry: PlayerRatingEntry): number => {
      const hasMinOn = typeof entry.minuteOn === 'number' && Number.isFinite(entry.minuteOn);
      const hasMinOff = typeof entry.minuteOff === 'number' && Number.isFinite(entry.minuteOff);
      const startMin = hasMinOn
        ? Math.max(0, Math.min(120, entry.minuteOn!))
        : entry.appearanceRole === 'sub_on'
          ? 60
          : 0;
      const endMin = hasMinOff ? Math.max(startMin, Math.min(120, entry.minuteOff!)) : 90;
      return Math.max(0, endMin - startMin);
    };

    interface Accumulator {
      appearances: number;
      starts: number;
      subOns: number;
      goals: number;
      assists: number;
      momCount: number;
      ratingSum: number;
      ratingCount: number;
      minutesPlayed: number;
      bestRating: number | null;
    }

    const createAcc = (): Accumulator => ({
      appearances: 0,
      starts: 0,
      subOns: 0,
      goals: 0,
      assists: 0,
      momCount: 0,
      ratingSum: 0,
      ratingCount: 0,
      minutesPlayed: 0,
      bestRating: null,
    });

    const isRatingQualified = (acc: Accumulator): boolean =>
      acc.ratingCount >= MIN_RATING_MATCHES && acc.minutesPlayed >= MIN_RATING_MINUTES;

    const finalizeSlice = (acc: Accumulator): PlayerStatSlice => ({
      appearances: acc.appearances,
      starts: acc.starts,
      subOns: acc.subOns,
      goals: acc.goals,
      assists: acc.assists,
      momCount: acc.momCount,
      avgRating: acc.ratingCount > 0 ? roundTo(acc.ratingSum / acc.ratingCount, 2) : null,
      bestRating: acc.bestRating !== null ? roundTo(acc.bestRating, 1) : null,
    });

    const [blockRows, matchRows, catalogRows] = await Promise.all([
      this.db.queryAll<{
        id: string;
        formation_id: string | null;
        formation_name: string;
        name: string;
        status: 'active' | 'completed';
        created_at: string;
      }>(
        'SELECT id, formation_id, formation_name, name, status, created_at FROM match_blocks ORDER BY created_at DESC'
      ),
      this.db.queryAll<{ block_id: string; player_ratings_json: string }>(
        'SELECT block_id, player_ratings_json FROM matches ORDER BY created_at ASC'
      ),
      this.db.queryAll<{ id: string; name: string }>(
        "SELECT id, name FROM player_catalog WHERE source != 'seed'"
      ),
    ]);

    const nameCount = new Map<string, number>();
    const uniqueNameToId = new Map<string, string>();
    for (const c of catalogRows) {
      const norm = normalizePlayerSearchText(c.name);
      if (!norm) continue;
      nameCount.set(norm, (nameCount.get(norm) ?? 0) + 1);
      uniqueNameToId.set(norm, c.id);
    }

    const blockMap = new Map(blockRows.map((b) => [b.id, b]));
    const blockMatchCounts = new Map<string, number>();

    const playerBuckets = new Map<
      string,
      {
        playerKey: string;
        playerId?: string;
        playerName: string;
        normalizedName: string;
        overallAcc: Accumulator;
        byBlockAcc: Map<string, Accumulator>;
      }
    >();

    for (const m of matchRows) {
      if (!blockMap.has(m.block_id)) continue;
      blockMatchCounts.set(m.block_id, (blockMatchCounts.get(m.block_id) ?? 0) + 1);

      let ratings: PlayerRatingEntry[] = [];
      try {
        ratings = JSON.parse(m.player_ratings_json || '[]') as PlayerRatingEntry[];
      } catch {
        ratings = [];
      }

      for (const entry of ratings) {
        const cleanName = entry.playerName?.trim() ?? '';
        const normName = cleanName ? normalizePlayerSearchText(cleanName) : '';
        const mappedUniqueCatalogId =
          normName && nameCount.get(normName) === 1 ? uniqueNameToId.get(normName) : undefined;
        const resolvedId = entry.playerId?.trim() || mappedUniqueCatalogId;

        if (!resolvedId && !normName) continue;

        const playerKey = resolvedId ? `id:${resolvedId}` : `name:${normName}`;
        let bucket = playerBuckets.get(playerKey);
        if (!bucket) {
          bucket = {
            playerKey,
            playerId: resolvedId,
            playerName: cleanName || resolvedId || 'Player',
            normalizedName: normName,
            overallAcc: createAcc(),
            byBlockAcc: new Map<string, Accumulator>(),
          };
          playerBuckets.set(playerKey, bucket);
        } else {
          if (resolvedId && !bucket.playerId) bucket.playerId = resolvedId;
          if (cleanName && (!bucket.playerName || bucket.playerName === bucket.playerId)) {
            bucket.playerName = cleanName;
          }
          if (normName && !bucket.normalizedName) bucket.normalizedName = normName;
        }

        const blockAcc = bucket.byBlockAcc.get(m.block_id) ?? createAcc();
        bucket.byBlockAcc.set(m.block_id, blockAcc);

        for (const acc of [bucket.overallAcc, blockAcc]) {
          acc.appearances += 1;
          if (entry.appearanceRole === 'sub_on') {
            acc.subOns += 1;
          } else {
            acc.starts += 1;
          }
          acc.goals += entry.goals ?? 0;
          acc.assists += entry.assists ?? 0;
          acc.momCount += entry.isMom ? 1 : 0;
          if (typeof entry.rating === 'number' && Number.isFinite(entry.rating)) {
            acc.ratingSum += entry.rating;
            acc.ratingCount += 1;
            acc.minutesPlayed += estimateEntryMinutes(entry);
            acc.bestRating =
              acc.bestRating === null ? entry.rating : Math.max(acc.bestRating, entry.rating);
          }
        }
      }
    }

    // Compute per-block leader maxima
    const blockLeaders = new Map<
      string,
      { maxGoals: number; maxAssists: number; maxMom: number; maxAvgRating: number | null }
    >();
    for (const b of blockRows) {
      let maxGoals = 0;
      let maxAssists = 0;
      let maxMom = 0;
      let maxAvgRating: number | null = null;
      for (const bucket of playerBuckets.values()) {
        const acc = bucket.byBlockAcc.get(b.id);
        if (!acc) continue;
        const slice = finalizeSlice(acc);
        maxGoals = Math.max(maxGoals, slice.goals);
        maxAssists = Math.max(maxAssists, slice.assists);
        maxMom = Math.max(maxMom, slice.momCount);
        if (slice.avgRating !== null && isRatingQualified(acc)) {
          maxAvgRating =
            maxAvgRating === null ? slice.avgRating : Math.max(maxAvgRating, slice.avgRating);
        }
      }
      blockLeaders.set(b.id, { maxGoals, maxAssists, maxMom, maxAvgRating });
    }

    // Compute all-time leader maxima across all experiments
    let maxGoalsAll = 0;
    let maxAssistsAll = 0;
    let maxMomAll = 0;
    let maxAvgRatingAll: number | null = null;
    for (const bucket of playerBuckets.values()) {
      const slice = finalizeSlice(bucket.overallAcc);
      maxGoalsAll = Math.max(maxGoalsAll, slice.goals);
      maxAssistsAll = Math.max(maxAssistsAll, slice.assists);
      maxMomAll = Math.max(maxMomAll, slice.momCount);
      if (slice.avgRating !== null && isRatingQualified(bucket.overallAcc)) {
        maxAvgRatingAll =
          maxAvgRatingAll === null ? slice.avgRating : Math.max(maxAvgRatingAll, slice.avgRating);
      }
    }

    const blocksMeta: PlayerBlockLeaderboardMeta[] = blockRows.map((b) => {
      const leaders = blockLeaders.get(b.id)!;
      return {
        blockId: b.id,
        blockName: b.name,
        formationId: b.formation_id,
        formationName: b.formation_name,
        status: b.status,
        matchesPlayed: blockMatchCounts.get(b.id) ?? 0,
        createdAt: b.created_at,
        maxGoals: leaders.maxGoals,
        maxAssists: leaders.maxAssists,
        maxMom: leaders.maxMom,
        maxAvgRating: leaders.maxAvgRating,
      };
    });

    const players: PlayerTelemetryRecord[] = Array.from(playerBuckets.values()).map((bucket) => {
      const overallSlice = finalizeSlice(bucket.overallAcc);
      const byBlock: Record<string, PlayerBlockStats> = {};

      for (const [bId, acc] of bucket.byBlockAcc.entries()) {
        const bRow = blockMap.get(bId);
        const leaders = blockLeaders.get(bId);
        if (!bRow || !leaders) continue;
        const slice = finalizeSlice(acc);
        byBlock[bId] = {
          ...slice,
          blockId: bId,
          blockName: bRow.name,
          formationName: bRow.formation_name,
          status: bRow.status,
          isTopGoalScorer: leaders.maxGoals > 0 && slice.goals === leaders.maxGoals,
          isTopAssister: leaders.maxAssists > 0 && slice.assists === leaders.maxAssists,
          isTopMom: leaders.maxMom > 0 && slice.momCount === leaders.maxMom,
          isTopAvgRating:
            leaders.maxAvgRating !== null &&
            slice.avgRating !== null &&
            isRatingQualified(acc) &&
            slice.avgRating === leaders.maxAvgRating,
        };
      }

      return {
        playerKey: bucket.playerKey,
        playerId: bucket.playerId,
        playerName: bucket.playerName,
        normalizedName: bucket.normalizedName,
        overall: {
          ...overallSlice,
          isTopGoalScorer: maxGoalsAll > 0 && overallSlice.goals === maxGoalsAll,
          isTopAssister: maxAssistsAll > 0 && overallSlice.assists === maxAssistsAll,
          isTopMom: maxMomAll > 0 && overallSlice.momCount === maxMomAll,
          isTopAvgRating:
            maxAvgRatingAll !== null &&
            overallSlice.avgRating !== null &&
            isRatingQualified(bucket.overallAcc) &&
            overallSlice.avgRating === maxAvgRatingAll,
        },
        byBlock,
      };
    });

    players.sort(
      (a, b) =>
        b.overall.goals - a.overall.goals ||
        (b.overall.avgRating ?? 0) - (a.overall.avgRating ?? 0) ||
        b.overall.appearances - a.overall.appearances
    );

    return {
      experimentCount: blockRows.length,
      totalMatchesAnalyzed: matchRows.length,
      overallLeaders: {
        maxGoals: maxGoalsAll,
        maxAssists: maxAssistsAll,
        maxMom: maxMomAll,
        maxAvgRating: maxAvgRatingAll,
      },
      blocksMeta,
      players,
    };
  }
}
