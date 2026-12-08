import type { FastifyInstance } from 'fastify';
import type { ServerConfig } from '../config.js';
import {
  analyzeBlockSchema,
  createBlockSchema,
  createMatchLogSchema,
  updateScreenshotSchema,
} from '../domain/schemas.js';
import type { BlockRepository } from '../repositories/blockRepo.js';
import {
  detectScreenshotDiscrepancies,
  extractScreenshotInsights,
} from '../services/screenshotExtractionService.js';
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

  app.delete<{ Params: { id: string } }>('/api/blocks/:id', async (request, reply) => {
    const files = await blockRepo.getScreenshotStorageFiles(request.params.id);
    const deleted = await blockRepo.deleteBlock(request.params.id);
    if (!deleted) {
      return reply.code(404).send({ error: 'Match block not found' });
    }
    for (const f of files) {
      await storageService.deleteScreenshot(f.storagePath).catch(() => undefined);
    }
    return { deleted: true, id: request.params.id };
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

  app.patch<{ Params: { id: string; matchId: string } }>(
    '/api/blocks/:id/matches/:matchId',
    async (request, reply) => {
      const parsed = createMatchLogSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid match update payload',
          details: parsed.error.flatten(),
        });
      }

      const updated = await blockRepo.updateMatch(
        request.params.id,
        request.params.matchId,
        parsed.data
      );
      if (!updated) {
        return reply.code(404).send({ error: 'Match log not found' });
      }

      const block = await blockRepo.getBlockDetail(request.params.id);
      return { match: updated, block };
    }
  );

  app.delete<{ Params: { id: string; matchId: string } }>(
    '/api/blocks/:id/matches/:matchId',
    async (request, reply) => {
      const deleted = await blockRepo.deleteMatch(request.params.id, request.params.matchId);
      if (!deleted) {
        return reply.code(404).send({ error: 'Match log not found' });
      }
      const block = await blockRepo.getBlockDetail(request.params.id);
      return { deleted: true, block };
    }
  );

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
        block,
      });
    }
  );

  app.post<{ Params: { id: string }; Body: { screenshotId?: string } | undefined }>(
    '/api/blocks/:id/screenshots/extract',
    async (request, reply) => {
      const block = await blockRepo.getBlockDetail(request.params.id);
      if (!block) {
        return reply.code(404).send({ error: 'Match block not found' });
      }

      const files = await blockRepo.getScreenshotStorageFiles(block.id);
      const targetId =
        request.body && typeof request.body === 'object' && 'screenshotId' in request.body
          ? request.body.screenshotId
          : undefined;
      const toProcess = targetId ? files.filter((f) => f.id === targetId) : files;

      if (toProcess.length === 0) {
        return reply.code(400).send({ error: 'No uploaded screenshots available to extract' });
      }

      for (const file of toProcess) {
        const extracted = await extractScreenshotInsights({
          block,
          screenshotFile: file,
          storageService,
          config,
        });
        await blockRepo.updateScreenshot(block.id, file.id, {
          screenType: extracted.screenType,
          confidence: extracted.confidence,
          extractedMetrics: extracted.extractedMetrics,
          discrepancies: extracted.discrepancies,
          clarificationQuestions: extracted.clarificationQuestions,
          userConfirmed: false,
        });
      }

      const updatedBlock = await blockRepo.getBlockDetail(block.id);
      return {
        extractedCount: toProcess.length,
        screenshots: updatedBlock?.screenshots ?? [],
        block: updatedBlock,
      };
    }
  );

  app.patch<{ Params: { id: string; screenshotId: string } }>(
    '/api/blocks/:id/screenshots/:screenshotId',
    async (request, reply) => {
      const parsed = updateScreenshotSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid screenshot update payload',
          details: parsed.error.flatten(),
        });
      }

      const block = await blockRepo.getBlockDetail(request.params.id);
      if (!block) {
        return reply.code(404).send({ error: 'Match block not found' });
      }

      const recomputedDiscrepancies =
        parsed.data.extractedMetrics !== undefined && parsed.data.discrepancies === undefined
          ? detectScreenshotDiscrepancies(block, parsed.data.extractedMetrics)
          : parsed.data.discrepancies;

      const updated = await blockRepo.updateScreenshot(
        request.params.id,
        request.params.screenshotId,
        {
          ...parsed.data,
          discrepancies: recomputedDiscrepancies,
        }
      );

      if (!updated) {
        return reply.code(404).send({ error: 'Screenshot not found' });
      }

      const updatedBlock = await blockRepo.getBlockDetail(request.params.id);
      return { screenshot: updated, block: updatedBlock };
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

    const isPreliminary = Boolean(parsed.data.preliminary);
    if (block.summary.matchesPlayed < block.targetMatches && !isPreliminary) {
      return reply.code(409).send({
        error: `Final Club Tactical Report unlocks at ${block.targetMatches}/${block.targetMatches} matches (currently ${block.summary.matchesPlayed}/${block.targetMatches}). Use preliminary preview or finish logging matches.`,
        matchesPlayed: block.summary.matchesPlayed,
        targetMatches: block.targetMatches,
      });
    }

    const screenshotFiles = await blockRepo.getScreenshotStorageFiles(block.id);
    const analysisResult = await generateTacticalAnalysis({
      block,
      screenshotFiles,
      storageService,
      config,
      focus: parsed.data.focus,
      preliminary: isPreliminary,
    });

    const saved = await blockRepo.saveAnalysis({
      blockId: block.id,
      previousBlockId: block.previousComparison?.previousBlockId ?? null,
      provider: analysisResult.provider,
      isPreliminary: analysisResult.isPreliminary,
      summary: analysisResult.summary,
      strengths: analysisResult.strengths,
      weaknesses: analysisResult.weaknesses,
      zoneRecommendations: analysisResult.zoneRecommendations,
      structuredReport: analysisResult.structuredReport,
      comparison: block.previousComparison,
    });

    return reply.code(201).send({ analysis: saved });
  });
}
