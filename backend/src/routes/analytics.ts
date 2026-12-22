import type { FastifyInstance } from 'fastify';
import type { ServerConfig } from '../config.js';
import { memoryQuerySchema, upsertPromptSchema } from '../domain/schemas.js';
import { computeFormationDiff, computeZoneOccupancy } from '../domain/tactics.js';
import type {
  CompareBlocksResponse,
  MatchBlockDetail,
  RadarDimensionPoint,
  ZoneDiffMetric,
} from '../domain/types.js';
import { PITCH_ZONES } from '../domain/zones.js';
import type { BlockRepository } from '../repositories/blockRepo.js';
import type { FormationRepository } from '../repositories/formationRepo.js';
import type { PromptRepository } from '../repositories/promptRepo.js';
import { queryTacticalMemory } from '../services/tacticalMemoryService.js';
import { buildOpponentScoutBrief } from '../services/opponentScoutService.js';

function roundTo(val: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

function clamp100(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

function nullableDelta(
  a: number | null,
  b: number | null,
  decimals = 1
): number | null {
  if (a === null || b === null) return null;
  return roundTo(b - a, decimals);
}

function computeRadarScores(block: MatchBlockDetail): Record<string, number> {
  const mp = Math.max(1, block.summary.matchesPlayed);
  const gfPerMatch = block.summary.goalsFor / mp;
  const gaPerMatch = block.summary.goalsAgainst / mp;
  const attackScore = clamp100(gfPerMatch * 32);
  const defenseScore = clamp100(100 - gaPerMatch * 28);
  const possessionScore = clamp100(block.summary.avgPossessionPct ?? 50);
  const passingScore = clamp100(block.summary.avgPassAccuracyPct ?? 72);
  const chanceScore = clamp100(
    block.summary.avgShots !== null ? block.summary.avgShots * 7 : attackScore
  );
  const consistencyScore = clamp100(block.summary.winRatePct);

  return {
    Attack: attackScore,
    Defense: defenseScore,
    Possession: possessionScore,
    Passing: passingScore,
    'Chance Volume': chanceScore,
    Consistency: consistencyScore,
  };
}

export function buildBlockComparison(
  blockA: MatchBlockDetail,
  blockB: MatchBlockDetail
): CompareBlocksResponse {
  const mpA = Math.max(1, blockA.summary.matchesPlayed);
  const mpB = Math.max(1, blockB.summary.matchesPlayed);
  const gfA = blockA.summary.goalsFor / mpA;
  const gfB = blockB.summary.goalsFor / mpB;
  const gaA = blockA.summary.goalsAgainst / mpA;
  const gaB = blockB.summary.goalsAgainst / mpB;
  const ptsA = blockA.summary.wins * 3 + blockA.summary.draws;
  const ptsB = blockB.summary.wins * 3 + blockB.summary.draws;

  const formationDiff = computeFormationDiff({
    from: {
      id: blockA.id,
      name: `${blockA.formationName} (${blockA.name})`,
      players: blockA.players,
      teamTactics: blockA.teamTactics,
    },
    to: {
      id: blockB.id,
      name: `${blockB.formationName} (${blockB.name})`,
      players: blockB.players,
      teamTactics: blockB.teamTactics,
    },
  });

  const occA = computeZoneOccupancy(blockA.players).countsByZone;
  const occB = computeZoneOccupancy(blockB.players).countsByZone;
  const scoredMapA = new Map(blockA.summary.topScoredZones.map((z) => [z.zoneId, z.count]));
  const scoredMapB = new Map(blockB.summary.topScoredZones.map((z) => [z.zoneId, z.count]));
  const concededMapA = new Map(blockA.summary.topConcededZones.map((z) => [z.zoneId, z.count]));
  const concededMapB = new Map(blockB.summary.topConcededZones.map((z) => [z.zoneId, z.count]));

  const zoneHeatmapDiff: ZoneDiffMetric[] = PITCH_ZONES.map((zone) => ({
    zoneId: zone.id,
    zoneName: zone.name,
    occupiedA: occA[zone.id] ?? 0,
    occupiedB: occB[zone.id] ?? 0,
    scoredA: scoredMapA.get(zone.id) ?? 0,
    scoredB: scoredMapB.get(zone.id) ?? 0,
    concededA: concededMapA.get(zone.id) ?? 0,
    concededB: concededMapB.get(zone.id) ?? 0,
  }));

  const radarA = computeRadarScores(blockA);
  const radarB = computeRadarScores(blockB);
  const radarSeries: RadarDimensionPoint[] = Object.keys(radarA).map((dimension) => ({
    dimension,
    valueA: radarA[dimension],
    valueB: radarB[dimension],
  }));

  return {
    blockA,
    blockB,
    deltas: {
      winRateDelta: roundTo(blockB.summary.winRatePct - blockA.summary.winRatePct, 1),
      pointsDelta: ptsB - ptsA,
      goalsForPerGameDelta: roundTo(gfB - gfA, 2),
      goalsAgainstPerGameDelta: roundTo(gaB - gaA, 2),
      possessionDelta: nullableDelta(
        blockA.summary.avgPossessionPct,
        blockB.summary.avgPossessionPct,
        1
      ),
      shotsPerGameDelta: nullableDelta(blockA.summary.avgShots, blockB.summary.avgShots, 1),
      passAccuracyDelta: nullableDelta(
        blockA.summary.avgPassAccuracyPct,
        blockB.summary.avgPassAccuracyPct,
        1
      ),
      avgRatingDelta: nullableDelta(blockA.summary.avgRating, blockB.summary.avgRating, 2),
    },
    formationDiff,
    zoneHeatmapDiff,
    radarSeries,
  };
}

export function registerAnalyticsRoutes(
  app: FastifyInstance,
  blockRepo: BlockRepository,
  formationRepo: FormationRepository,
  promptRepo: PromptRepository,
  config: ServerConfig
): void {
  app.get('/api/prompts', async () => {
    const prompts = await promptRepo.list();
    return { prompts };
  });

  app.post('/api/prompts', async (request, reply) => {
    const parsed = upsertPromptSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid custom prompt payload',
        details: parsed.error.flatten(),
      });
    }
    const prompt = await promptRepo.create(parsed.data);
    return reply.code(201).send({ prompt });
  });

  app.put<{ Params: { id: string } }>('/api/prompts/:id', async (request, reply) => {
    const parsed = upsertPromptSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid custom prompt payload',
        details: parsed.error.flatten(),
      });
    }
    const prompt = await promptRepo.update(request.params.id, parsed.data);
    if (!prompt) {
      return reply.code(404).send({ error: 'Custom prompt not found or read-only default' });
    }
    return { prompt };
  });

  app.delete<{ Params: { id: string } }>('/api/prompts/:id', async (request, reply) => {
    const deleted = await promptRepo.delete(request.params.id);
    if (!deleted) {
      return reply.code(404).send({ error: 'Custom prompt not found or read-only default' });
    }
    return { deleted: true, id: request.params.id };
  });
  app.get<{ Querystring: { blockA?: string; blockB?: string } }>(
    '/api/compare',
    async (request, reply) => {
      const { blockA: idA, blockB: idB } = request.query;
      if (!idA || !idB) {
        return reply.code(400).send({
          error: 'Both blockA and blockB query parameters are required',
        });
      }
      if (idA === idB) {
        return reply.code(400).send({
          error: 'Select two distinct experiments for blockA and blockB',
        });
      }

      const [blockA, blockB] = await Promise.all([
        blockRepo.getBlockDetail(idA),
        blockRepo.getBlockDetail(idB),
      ]);

      if (!blockA || !blockB) {
        return reply.code(404).send({ error: 'One or both selected match blocks were not found' });
      }

      return { comparison: buildBlockComparison(blockA, blockB) };
    }
  );

  app.get('/api/analytics/player-telemetry', async () => {
    const telemetry = await blockRepo.getPlayerTelemetrySummary();
    return { telemetry };
  });

  app.get('/api/analytics/blocks-full', async () => {
    const blockList = await blockRepo.listBlocks();
    const detailed = (
      await Promise.all(blockList.slice(0, 30).map((b) => blockRepo.getBlockDetail(b.id)))
    ).filter((item): item is MatchBlockDetail => item !== null);
    return { blocks: detailed };
  });

  app.post('/api/analytics/scout-opponent', async (request, reply) => {
    const body = (request.body ?? {}) as {
      opponentFormation?: unknown;
      opponentPlaystyle?: unknown;
    };
    const opponentFormation =
      typeof body.opponentFormation === 'string' ? body.opponentFormation.slice(0, 60) : '';
    const opponentPlaystyle =
      typeof body.opponentPlaystyle === 'string' ? body.opponentPlaystyle.slice(0, 60) : '';
    if (!opponentFormation.trim() && !opponentPlaystyle.trim()) {
      return reply.code(400).send({
        error: 'Provide at least an opponent formation or playstyle to scout.',
      });
    }

    const blockList = await blockRepo.listBlocks();
    const detailedBlocks = (
      await Promise.all(blockList.slice(0, 20).map((b) => blockRepo.getBlockDetail(b.id)))
    ).filter((item): item is MatchBlockDetail => item !== null);

    const brief = await buildOpponentScoutBrief({
      opponentFormation,
      opponentPlaystyle,
      blocks: detailedBlocks,
      config,
    });
    return { brief };
  });

  app.post('/api/memory/query', async (request, reply) => {
    const parsed = memoryQuerySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid memory query payload',
        details: parsed.error.flatten(),
      });
    }

    const [blockList, formations] = await Promise.all([
      blockRepo.listBlocks(),
      formationRepo.list(),
    ]);

    const detailedBlocks = (
      await Promise.all(blockList.slice(0, 12).map((b) => blockRepo.getBlockDetail(b.id)))
    ).filter((item): item is MatchBlockDetail => item !== null);

    const result = await queryTacticalMemory({
      question: parsed.data.question,
      blocks: detailedBlocks,
      savedFormationCount: formations.length,
      config,
    });

    return result;
  });
}
