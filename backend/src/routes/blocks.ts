import type { FastifyInstance } from 'fastify';
import type { ServerConfig } from '../config.js';
import {
  analyzeBlockSchema,
  createBlockSchema,
  createMatchLogSchema,
} from '../domain/schemas.js';
import type { BlockRepository } from '../repositories/blockRepo.js';
import type { ScreenshotStorageService } from '../services/screenshotStorageService.js';
import { generateTacticalAnalysis } from '../services/tacticalAnalysisService.js';

const ALLOWED_IMAGE_MIMES = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/webp', 'webp'],
]);

function parseSlotIndex(fieldname: string, fallbackSlot: number): number {
  const match = fieldname.match(/([1-6])/);
  if (match) {
    return Number(match[1]);
  }
  return fallbackSlot;
}

export function registerBlockRoutes(
  app: FastifyInstance,
  blockRepo: BlockRepository,
  storageService: ScreenshotStorageService,
  config: ServerConfig
): void {
  app.get('/api/blocks', async () => {
    const blocks = await blockRepo.listBlocks();
    return { blocks };
  });

  app.post('/api/blocks', async (request, reply) => {
    const parsed = createBlockSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid match block payload',
        details: parsed.error.flatten(),
      });
    }

    const block = await blockRepo.createBlock(parsed.data);
    return reply.code(201).send({ block });
  });

  app.get<{ Params: { id: string } }>('/api/blocks/:id', async (request, reply) => {
    const block = await blockRepo.getBlockDetail(request.params.id);
    if (!block) {
      return reply.code(404).send({ error: 'Match block not found' });
    }
    return { block };
  });

  app.post<{ Params: { id: string } }>('/api/blocks/:id/matches', async (request, reply) => {
    const parsed = createMatchLogSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid match log payload',
        details: parsed.error.flatten(),
      });
    }

    const result = await blockRepo.addMatch(request.params.id, parsed.data);
    if ('error' in result) {
      return reply.code(result.status).send({ error: result.error });
    }

    const block = await blockRepo.getBlockDetail(request.params.id);
    return reply.code(201).send({
      match: result.match,
      blockCompleted: result.blockCompleted,
      block,
    });
  });

  app.post<{ Params: { id: string } }>(
    '/api/blocks/:id/screenshots',
    async (request, reply) => {
      const existing = await blockRepo.getBlockDetail(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'Match block not found' });
      }

      if (!request.isMultipart()) {
        return reply.code(400).send({
          error: 'Expected multipart/form-data with up to 6 eFootball screenshot files',
        });
      }

      const uploaded = [];
      let nextSlot = Math.min(6, existing.screenshots.length + 1);

      for await (const part of request.files()) {
        if (uploaded.length >= 6) {
          await part.toBuffer();
          return reply.code(400).send({ error: 'Maximum 6 screenshots per upload' });
        }

        const ext = ALLOWED_IMAGE_MIMES.get(part.mimetype.toLowerCase());
        if (!ext) {
          await part.toBuffer();
          return reply.code(400).send({
            error: `Unsupported image type "${part.mimetype}". Allowed: PNG, JPEG, WebP.`,
          });
        }

        const buffer = await part.toBuffer();
        const slotIndex = Math.max(1, Math.min(6, parseSlotIndex(part.fieldname, nextSlot)));
        nextSlot = slotIndex < 6 ? slotIndex + 1 : 6;

        const storagePath = await storageService.saveScreenshot({
          blockId: existing.id,
          slotIndex,
          ext,
          mimeType: part.mimetype,
          buffer,
        });

        const stored = await blockRepo.upsertScreenshot(existing.id, {
          slotIndex,
          originalFilename: part.filename || `slot-${slotIndex}.${ext}`,
          mimeType: part.mimetype,
          storagePath,
          sizeBytes: buffer.byteLength,
        });

        if (stored) {
          if (stored.replacedStoragePath) {
            await storageService.deleteScreenshot(stored.replacedStoragePath).catch(() => undefined);
          }
          uploaded.push(stored.record);
        }
      }

      if (uploaded.length === 0) {
        return reply.code(400).send({ error: 'No screenshot files provided' });
      }

      const block = await blockRepo.getBlockDetail(existing.id);
      return reply.code(201).send({
        uploaded,
        screenshots: block?.screenshots ?? uploaded,
      });
    }
  );

  app.post<{ Params: { id: string } }>('/api/blocks/:id/analyze', async (request, reply) => {
    const parsed = analyzeBlockSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid analyze payload',
        details: parsed.error.flatten(),
      });
    }

    const block = await blockRepo.getBlockDetail(request.params.id, parsed.data.previousBlockId);
    if (!block) {
      return reply.code(404).send({ error: 'Match block not found' });
    }

    const screenshotFiles = await blockRepo.getScreenshotStorageFiles(block.id);
    const analysisResult = await generateTacticalAnalysis({
      block,
      screenshotFiles,
      storageService,
      config,
      focus: parsed.data.focus,
    });

    const saved = await blockRepo.saveAnalysis({
      blockId: block.id,
      previousBlockId: block.previousComparison?.previousBlockId ?? null,
      provider: analysisResult.provider,
      summary: analysisResult.summary,
      strengths: analysisResult.strengths,
      weaknesses: analysisResult.weaknesses,
      zoneRecommendations: analysisResult.zoneRecommendations,
      comparison: block.previousComparison,
    });

    return reply.code(201).send({ analysis: saved });
  });
}
