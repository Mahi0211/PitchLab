import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ServerConfig } from '../config.js';
import { importPlayersSchema, upsertPlayerSchema } from '../domain/schemas.js';
import type { PlayerRepository } from '../repositories/playerRepo.js';
import { callGeminiGenerateContent, extractGeminiJson } from '../services/geminiClient.js';

const extractedCardSchema = z.object({
  name: z.string().trim().min(1).max(80),
  naturalPosition: z.string().trim().min(1).max(16),
  playablePositions: z.array(z.string().trim().min(1).max(16)).optional(),
  playerPlaystyle: z.string().trim().max(48).optional(),
  overallRating: z.union([z.number(), z.string()]).optional(),
  cardType: z.string().trim().max(40).optional(),
  club: z.string().trim().max(64).optional(),
  nationality: z.string().trim().max(48).optional(),
  weakFoot: z.string().trim().max(24).optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
});

export function registerPlayerRoutes(
  app: FastifyInstance,
  playerRepo: PlayerRepository,
  config: ServerConfig
): void {
  app.get<{
    Querystring: { q?: string; position?: string; playstyle?: string; limit?: string };
  }>('/api/players', async (request) => {
    const parsedLimit = Number(request.query.limit);
    const players = await playerRepo.search({
      q: request.query.q,
      position: request.query.position,
      playstyle: request.query.playstyle,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : 60,
    });
    return { players };
  });

  app.post('/api/players', async (request, reply) => {
    const parsed = upsertPlayerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid player card payload',
        details: parsed.error.flatten(),
      });
    }
    const player = await playerRepo.create(parsed.data);
    return reply.code(201).send({ player });
  });

  app.post('/api/players/import', async (request, reply) => {
    const parsed = importPlayersSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid player bulk import payload',
        details: parsed.error.flatten(),
      });
    }
    const imported = await playerRepo.bulkImport(parsed.data.players);
    return reply.code(201).send({ importedCount: imported.length, players: imported });
  });

  app.post('/api/players/extract', async (request, reply) => {
    if (!request.isMultipart()) {
      return reply.code(400).send({ error: 'Expected multipart image upload of player card' });
    }
    if (!config.geminiApiKey) {
      return reply.code(400).send({
        error: 'GEMINI_API_KEY is not configured — enter player details manually instead.',
      });
    }

    const file = await request.file();
    if (!file) {
      return reply.code(400).send({ error: 'No player card screenshot uploaded' });
    }
    const bytes = await file.toBuffer();

    const prompt = [
      'You are an expert eFootball / PESDB / eFHUB player card OCR parser.',
      'Extract exact player metadata visible in this player card screenshot.',
      'Valid positions: GK, CB, LB, RB, DMF, CMF, AMF, LMF, RMF, LWF, RWF, SS, CF.',
      'Respond ONLY with JSON:',
      '{',
      '  "name": "Player Name",',
      '  "naturalPosition": "RB",',
      '  "playablePositions": ["RB", "LB", "RMF", "CMF"],',
      '  "playerPlaystyle": "Full-back Finisher",',
      '  "overallRating": 99,',
      '  "cardType": "Standard|Highlight|Trending|Featured|Show Time|Epic|Big Time",',
      '  "club": "Club or empty string",',
      '  "nationality": "Country or empty string",',
      '  "skills": ["Through Passing", "One-touch Pass"]',
      '}',
    ].join('\n');

    const callResult = await callGeminiGenerateContent({
      apiKey: config.geminiApiKey,
      preferredModel: config.geminiModel,
      parts: [
        { text: prompt },
        {
          inlineData: {
            mimeType: file.mimetype || 'image/jpeg',
            data: bytes.toString('base64'),
          },
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    });

    if (!callResult.ok) {
      return reply.code(502).send({ error: callResult.reason });
    }

    try {
      const parsed = extractedCardSchema.parse(extractGeminiJson(callResult.text));
      const ovr = Number(parsed.overallRating);
      return {
        extracted: {
          name: parsed.name,
          naturalPosition: parsed.naturalPosition.toUpperCase(),
          playablePositions: parsed.playablePositions ?? [parsed.naturalPosition.toUpperCase()],
          playerPlaystyle: parsed.playerPlaystyle ?? '',
          overallRating: Number.isFinite(ovr) ? Math.max(40, Math.min(120, Math.round(ovr))) : 88,
          cardType: parsed.cardType ?? 'Standard',
          club: parsed.club ?? '',
          nationality: parsed.nationality ?? '',
          skills: parsed.skills ?? [],
        },
        modelUsed: callResult.modelUsed,
      };
    } catch (err) {
      return reply.code(422).send({
        error: err instanceof Error ? `Unable to parse extracted player card (${err.message})` : 'Invalid card extraction result',
      });
    }
  });

  app.delete<{ Params: { id: string } }>('/api/players/:id', async (request, reply) => {
    const deleted = await playerRepo.delete(request.params.id);
    if (!deleted) {
      return reply.code(404).send({ error: 'Custom player not found or built-in seed card' });
    }
    return { deleted: true, id: request.params.id };
  });
}
