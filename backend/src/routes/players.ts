import type { FastifyInstance } from 'fastify';
import { importPlayersSchema, patchPlayerSchema, upsertPlayerSchema } from '../domain/schemas.js';
import type { PlayerRepository } from '../repositories/playerRepo.js';
import type { ScreenshotStorageService } from '../services/screenshotStorageService.js';

const ALLOWED_IMAGE_MIMES = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/webp', 'webp'],
]);

export function registerPlayerRoutes(
  app: FastifyInstance,
  playerRepo: PlayerRepository,
  storageService: ScreenshotStorageService
): void {
  app.get<{
    Querystring: { q?: string; position?: string; playstyle?: string; limit?: string };
  }>('/api/players', async (request) => {
    const parsedLimit = Number(request.query.limit);
    const players = await playerRepo.search({
      q: request.query.q,
      position: request.query.position,
      playstyle: request.query.playstyle,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : 80,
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

  app.patch<{ Params: { id: string } }>('/api/players/:id', async (request, reply) => {
    const parsed = patchPlayerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid player update payload',
        details: parsed.error.flatten(),
      });
    }
    const updated = await playerRepo.update(request.params.id, parsed.data);
    if (!updated) {
      return reply.code(404).send({ error: 'Player card not found' });
    }
    return { player: updated };
  });

  app.post<{ Params: { id: string } }>('/api/players/:id/image', async (request, reply) => {
    const existing = await playerRepo.getById(request.params.id);
    if (!existing) {
      return reply.code(404).send({ error: 'Player card not found' });
    }
    if (!request.isMultipart()) {
      return reply.code(400).send({ error: 'Expected multipart image upload' });
    }

    const file = await request.file();
    if (!file) {
      return reply.code(400).send({ error: 'No player card image uploaded' });
    }
    const ext = ALLOWED_IMAGE_MIMES.get(file.mimetype);
    if (!ext) {
      return reply.code(400).send({ error: 'Unsupported image format. Use PNG, JPG, or WEBP.' });
    }

    const buffer = await file.toBuffer();
    const storagePath = await storageService.saveScreenshot({
      blockId: `player-cards/${existing.id}`,
      slotIndex: 1,
      ext,
      mimeType: file.mimetype,
      buffer,
    });

    const saved = await playerRepo.setImage(existing.id, storagePath, file.mimetype);
    if (saved?.replacedImagePath) {
      await storageService.deleteScreenshot(saved.replacedImagePath).catch(() => undefined);
    }

    return { player: saved?.player ?? existing };
  });

  app.get<{ Params: { id: string } }>('/api/players/:id/image', async (request, reply) => {
    const info = await playerRepo.getImage(request.params.id);
    if (!info) {
      return reply.code(404).send({ error: 'Player card image not found' });
    }
    try {
      const buffer = await storageService.readScreenshot(info.imagePath);
      reply.header('Content-Type', info.mimeType);
      reply.header('Cache-Control', 'private, max-age=300');
      return reply.send(buffer);
    } catch {
      return reply.code(404).send({ error: 'Player image file missing' });
    }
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

  app.delete<{ Params: { id: string } }>('/api/players/:id', async (request, reply) => {
    const res = await playerRepo.delete(request.params.id);
    if (!res.deleted) {
      return reply.code(404).send({ error: 'Player card not found' });
    }
    if (res.imagePath) {
      await storageService.deleteScreenshot(res.imagePath).catch(() => undefined);
    }
    return { deleted: true, id: request.params.id };
  });
}
