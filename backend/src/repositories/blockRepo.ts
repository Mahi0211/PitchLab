import crypto from 'node:crypto';
import fs from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { computeTacticalBreakdown } from '../domain/tactics.js';
import type {
  BlockComparisonDeltas,
  BlockScreenshotRecord,
  GoalEvent,
  MatchBlockDetail,
  MatchBlockSummary,
  MatchLogInput,
  MatchLogRecord,
  MatchResult,
  MatchTrendPoint,
  PlayerRatingEntry,
  PlayerSlot,
  TacticalAnalysisReport,
  TacticalBreakdown,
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
  tactical_summary_json: string;
  created_at: string;
  completed_at: string | null;
}

interface MatchRow {
  id: string;
  block_id: string;
  match_number: number;
  opponent: string;
  result: MatchResult;
  goals_for: number;
  goals_against: number;
  possession_pct: number | null;
  shots: number | null;
  shots_on_target: number | null;
  xg_for: number | null;
  xg_against: number | null;
  pass_accuracy_pct: number | null;
  avg_rating: number | null;
  player_ratings_json: string;
  scored_goals_json: string;
  conceded_goals_json: string;
  notes: string;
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
  extracted_metrics_json: string | null;
  created_at: string;
}

interface AnalysisRow {
  id: string;
  block_id: string;
  previous_block_id: string | null;
  provider: 'gemini' | 'heuristic';
  summary: string;
  strengths_json: string;
  weaknesses_json: string;
  zone_recommendations_json: string;
  comparison_metrics_json: string | null;
  created_at: string;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function mapMatchRow(row: MatchRow): MatchLogRecord {
  return {
    id: row.id,
    blockId: row.block_id,
    matchNumber: row.match_number,
    opponent: row.opponent,
    result: row.result,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    possessionPct: row.possession_pct ?? undefined,
    shots: row.shots ?? undefined,
    shotsOnTarget: row.shots_on_target ?? undefined,
    xgFor: row.xg_for ?? undefined,
    xgAgainst: row.xg_against ?? undefined,
    passAccuracyPct: row.pass_accuracy_pct ?? undefined,
    avgRating: row.avg_rating ?? undefined,
    playerRatings: JSON.parse(row.player_ratings_json) as PlayerRatingEntry[],
    scoredGoals: JSON.parse(row.scored_goals_json) as GoalEvent[],
    concededGoals: JSON.parse(row.conceded_goals_json) as GoalEvent[],
    notes: row.notes,
    createdAt: row.created_at,
  };
}

function mapScreenshotRow(row: ScreenshotRow): BlockScreenshotRecord {
  return {
    id: row.id,
    blockId: row.block_id,
    slotIndex: row.slot_index,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    extractedMetrics: row.extracted_metrics_json
      ? (JSON.parse(row.extracted_metrics_json) as Record<string, unknown>)
      : null,
    createdAt: row.created_at,
  };
}

function mapAnalysisRow(row: AnalysisRow): TacticalAnalysisReport {
  return {
    id: row.id,
    blockId: row.block_id,
    previousBlockId: row.previous_block_id,
    provider: row.provider,
    summary: row.summary,
    strengths: JSON.parse(row.strengths_json) as string[],
    weaknesses: JSON.parse(row.weaknesses_json) as string[],
    zoneRecommendations: JSON.parse(row.zone_recommendations_json) as ZoneRecommendation[],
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
  let possSum = 0;
  let possCount = 0;
  let ratingSum = 0;
  let ratingCount = 0;
  const allScored: GoalEvent[] = [];
  const allConceded: GoalEvent[] = [];

  const trendSeries: MatchTrendPoint[] = matches.map((match) => {
    if (match.result === 'W') wins += 1;
    else if (match.result === 'D') draws += 1;
    else losses += 1;

    goalsFor += match.goalsFor;
    goalsAgainst += match.goalsAgainst;

    if (typeof match.possessionPct === 'number') {
      possSum += match.possessionPct;
      possCount += 1;
    }

    const derivedRating =
      typeof match.avgRating === 'number'
        ? match.avgRating
        : match.playerRatings.length > 0
          ? match.playerRatings.reduce((acc, r) => acc + r.rating, 0) /
            match.playerRatings.length
          : null;

    if (derivedRating !== null) {
      ratingSum += derivedRating;
      ratingCount += 1;
    }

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
    avgPossessionPct: possCount > 0 ? roundTo(possSum / possCount, 1) : null,
    avgRating: ratingCount > 0 ? roundTo(ratingSum / ratingCount, 2) : null,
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
  constructor(private readonly db: DatabaseSync) {}

  listBlocks(): Array<{
    id: string;
    formationId: string | null;
    formationName: string;
    name: string;
    targetMatches: number;
    status: 'active' | 'completed';
    summary: MatchBlockSummary;
    screenshotCount: number;
    createdAt: string;
    completedAt: string | null;
  }> {
    const blocks = this.db
      .prepare('SELECT * FROM match_blocks ORDER BY created_at DESC')
      .all() as unknown as BlockRow[];

    return blocks.map((row) => {
      const matches = this.getMatchesForBlock(row.id);
      const screenshotCountRow = this.db
        .prepare('SELECT COUNT(*) AS count FROM block_screenshots WHERE block_id = ?')
        .get(row.id) as unknown as { count: number };

      return {
        id: row.id,
        formationId: row.formation_id,
        formationName: row.formation_name,
        name: row.name,
        targetMatches: row.target_matches,
        status: row.status,
        summary: computeBlockSummary(matches),
        screenshotCount: Number(screenshotCountRow.count),
        createdAt: row.created_at,
        completedAt: row.completed_at,
      };
    });
  }

  createBlock(input: {
    formationId?: string;
    formationName: string;
    name: string;
    targetMatches?: number;
    notes?: string;
    players: PlayerSlot[];
  }): MatchBlockDetail {
    const id = `block-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const targetMatches = input.targetMatches ?? 10;
    const tacticalBreakdown = computeTacticalBreakdown(input.players);

    const linkedFormationId =
      input.formationId &&
      Boolean(
        this.db.prepare('SELECT 1 FROM formations WHERE id = ?').get(input.formationId)
      )
        ? input.formationId
        : null;

    this.db
      .prepare(
        `INSERT INTO match_blocks (
          id, formation_id, formation_name, name, target_matches, status, notes,
          players_json, tactical_summary_json, created_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, NULL)`
      )
      .run(
        id,
        linkedFormationId,
        input.formationName,
        input.name,
        targetMatches,
        input.notes ?? '',
        JSON.stringify(input.players),
        JSON.stringify(tacticalBreakdown),
        now
      );

    return this.getBlockDetail(id)!;
  }

  getBlockDetail(id: string, previousBlockIdOverride?: string): MatchBlockDetail | null {
    const row = this.db
      .prepare('SELECT * FROM match_blocks WHERE id = ?')
      .get(id) as unknown as BlockRow | undefined;
    if (!row) return null;

    const matches = this.getMatchesForBlock(id);
    const summary = computeBlockSummary(matches);
    const screenshots = (
      this.db
        .prepare('SELECT * FROM block_screenshots WHERE block_id = ? ORDER BY slot_index ASC')
        .all(id) as unknown as ScreenshotRow[]
    ).map(mapScreenshotRow);

    const latestAnalysisRow = this.db
      .prepare(
        'SELECT * FROM tactical_analyses WHERE block_id = ? ORDER BY created_at DESC LIMIT 1'
      )
      .get(id) as unknown as AnalysisRow | undefined;

    const previousRow = previousBlockIdOverride
      ? (this.db
          .prepare('SELECT * FROM match_blocks WHERE id = ? AND id != ?')
          .get(previousBlockIdOverride, id) as unknown as BlockRow | undefined)
      : (this.db
          .prepare(
            `SELECT * FROM match_blocks
             WHERE id != ? AND created_at <= ?
             ORDER BY created_at DESC
             LIMIT 1`
          )
          .get(id, row.created_at) as unknown as BlockRow | undefined);

    let previousComparison: BlockComparisonDeltas | null = null;
    if (previousRow) {
      const prevMatches = this.getMatchesForBlock(previousRow.id);
      previousComparison = computeComparisonDeltas(summary, {
        id: previousRow.id,
        name: previousRow.name,
        formationName: previousRow.formation_name,
        summary: computeBlockSummary(prevMatches),
      });
    }

    return {
      id: row.id,
      formationId: row.formation_id,
      formationName: row.formation_name,
      name: row.name,
      targetMatches: row.target_matches,
      status: row.status,
      notes: row.notes,
      players: JSON.parse(row.players_json) as PlayerSlot[],
      tacticalBreakdown: JSON.parse(row.tactical_summary_json) as TacticalBreakdown,
      summary,
      matches,
      screenshots,
      latestAnalysis: latestAnalysisRow ? mapAnalysisRow(latestAnalysisRow) : null,
      previousComparison,
      createdAt: row.created_at,
      completedAt: row.completed_at,
    };
  }

  addMatch(
    blockId: string,
    input: MatchLogInput
  ): { match: MatchLogRecord; blockCompleted: boolean } | { error: string; status: number } {
    const block = this.db
      .prepare('SELECT id, target_matches FROM match_blocks WHERE id = ?')
      .get(blockId) as unknown as { id: string; target_matches: number } | undefined;

    if (!block) {
      return { error: 'Match block not found', status: 404 };
    }

    const existingCountRow = this.db
      .prepare('SELECT COUNT(*) AS count FROM matches WHERE block_id = ?')
      .get(blockId) as unknown as { count: number };
    const existingCount = Number(existingCountRow.count);

    if (existingCount >= block.target_matches) {
      return {
        error: `Block already reached its ${block.target_matches}-match limit`,
        status: 409,
      };
    }

    const matchNumber = existingCount + 1;
    const matchId = `match-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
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

    this.db
      .prepare(
        `INSERT INTO matches (
          id, block_id, match_number, opponent, result, goals_for, goals_against,
          possession_pct, shots, shots_on_target, xg_for, xg_against, pass_accuracy_pct,
          avg_rating, player_ratings_json, scored_goals_json, conceded_goals_json,
          notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        matchId,
        blockId,
        matchNumber,
        input.opponent,
        input.result,
        input.goalsFor,
        input.goalsAgainst,
        input.possessionPct ?? null,
        input.shots ?? null,
        input.shotsOnTarget ?? null,
        input.xgFor ?? null,
        input.xgAgainst ?? null,
        input.passAccuracyPct ?? null,
        avgRating,
        JSON.stringify(playerRatings),
        JSON.stringify(input.scoredGoals ?? []),
        JSON.stringify(input.concededGoals ?? []),
        input.notes ?? '',
        now
      );

    const blockCompleted = matchNumber >= block.target_matches;
    if (blockCompleted) {
      this.db
        .prepare("UPDATE match_blocks SET status = 'completed', completed_at = ? WHERE id = ?")
        .run(now, blockId);
    }

    const inserted = this.db
      .prepare('SELECT * FROM matches WHERE id = ?')
      .get(matchId) as unknown as MatchRow;

    return {
      match: mapMatchRow(inserted),
      blockCompleted,
    };
  }

  upsertScreenshot(
    blockId: string,
    input: {
      slotIndex: number;
      originalFilename: string;
      mimeType: string;
      storagePath: string;
      sizeBytes: number;
    }
  ): BlockScreenshotRecord | null {
    const exists = this.db
      .prepare('SELECT 1 FROM match_blocks WHERE id = ?')
      .get(blockId);
    if (!exists) return null;

    const prev = this.db
      .prepare('SELECT id, storage_path FROM block_screenshots WHERE block_id = ? AND slot_index = ?')
      .get(blockId, input.slotIndex) as unknown as
      | { id: string; storage_path: string }
      | undefined;

    if (prev && prev.storage_path !== input.storagePath) {
      try {
        if (fs.existsSync(prev.storage_path)) {
          fs.unlinkSync(prev.storage_path);
        }
      } catch {
        // Ignore cleanup errors for overwritten screenshot files.
      }
      this.db.prepare('DELETE FROM block_screenshots WHERE id = ?').run(prev.id);
    }

    const id = `shot-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO block_screenshots (
          id, block_id, slot_index, original_filename, mime_type,
          storage_path, size_bytes, extracted_metrics_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`
      )
      .run(
        id,
        blockId,
        input.slotIndex,
        input.originalFilename,
        input.mimeType,
        input.storagePath,
        input.sizeBytes,
        now
      );

    const row = this.db
      .prepare('SELECT * FROM block_screenshots WHERE id = ?')
      .get(id) as unknown as ScreenshotRow;
    return mapScreenshotRow(row);
  }

  getScreenshotStorageFiles(
    blockId: string
  ): Array<{ slotIndex: number; storagePath: string; mimeType: string; originalFilename: string }> {
    const rows = this.db
      .prepare(
        'SELECT slot_index, storage_path, mime_type, original_filename FROM block_screenshots WHERE block_id = ? ORDER BY slot_index ASC'
      )
      .all(blockId) as unknown as Array<{
      slot_index: number;
      storage_path: string;
      mime_type: string;
      original_filename: string;
    }>;

    return rows.map((row) => ({
      slotIndex: row.slot_index,
      storagePath: row.storage_path,
      mimeType: row.mime_type,
      originalFilename: row.original_filename,
    }));
  }

  saveAnalysis(input: {
    blockId: string;
    previousBlockId: string | null;
    provider: 'gemini' | 'heuristic';
    summary: string;
    strengths: string[];
    weaknesses: string[];
    zoneRecommendations: ZoneRecommendation[];
    comparison: BlockComparisonDeltas | null;
  }): TacticalAnalysisReport {
    const id = `analysis-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO tactical_analyses (
          id, block_id, previous_block_id, provider, summary,
          strengths_json, weaknesses_json, zone_recommendations_json,
          comparison_metrics_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.blockId,
        input.previousBlockId,
        input.provider,
        input.summary,
        JSON.stringify(input.strengths),
        JSON.stringify(input.weaknesses),
        JSON.stringify(input.zoneRecommendations),
        input.comparison ? JSON.stringify(input.comparison) : null,
        now
      );

    const row = this.db
      .prepare('SELECT * FROM tactical_analyses WHERE id = ?')
      .get(id) as unknown as AnalysisRow;
    return mapAnalysisRow(row);
  }

  private getMatchesForBlock(blockId: string): MatchLogRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM matches WHERE block_id = ? ORDER BY match_number ASC')
      .all(blockId) as unknown as MatchRow[];
    return rows.map(mapMatchRow);
  }
}
