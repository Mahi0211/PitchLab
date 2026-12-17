import type { FastifyInstance } from 'fastify';
import type { ServerConfig } from '../config.js';
import {
  analyzeBlockSchema,
  coachChatSchema,
  createBlockSchema,
  createMatchLogSchema,
  syncBlockTacticsSchema,
  updateScreenshotSchema,
} from '../domain/schemas.js';
import {
  askAiCoach,
  isSupportedCoachMimeType,
  type CoachAttachmentUpload,
} from '../services/coachService.js';
import type { BlockRepository } from '../repositories/blockRepo.js';
import type { PromptRepository } from '../repositories/promptRepo.js';
import {
  detectScreenshotDiscrepancies,
  entriesToMetricsMap,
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

function parseSlotIndex(fieldname: string, fallbackSlot: number, maxSlots: number): number {
  const match = fieldname.match(/(\d+)/);
  if (match) {
    return Math.max(1, Math.min(maxSlots, Number(match[1])));
  }
  return Math.max(1, Math.min(maxSlots, fallbackSlot));
}

function formatZodIssues(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>): string {
  return issues
    .slice(0, 4)
    .map((issue) => `${issue.path.map(String).join('.') || 'field'}: ${issue.message}`)
    .join('; ');
}

export function registerBlockRoutes(
  app: FastifyInstance,
  blockRepo: BlockRepository,
  promptRepo: PromptRepository,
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

  app.patch<{ Params: { id: string } }>('/api/blocks/:id/tactics', async (request, reply) => {
    const parsed = syncBlockTacticsSchema.safeParse(request.body);
    if (!parsed.success) {
      const summary = formatZodIssues(parsed.error.issues);
      return reply.code(400).send({
        error: summary ? `Invalid tactics merge payload (${summary})` : 'Invalid tactics merge payload',
        details: parsed.error.flatten(),
      });
    }

    const block = await blockRepo.syncBlockTactics(request.params.id, parsed.data);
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
      const summary = formatZodIssues(parsed.error.issues);
      return reply.code(400).send({
        error: summary ? `Invalid match log payload (${summary})` : 'Invalid match log payload',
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
        const summary = formatZodIssues(parsed.error.issues);
        return reply.code(400).send({
          error: summary ? `Invalid match update payload (${summary})` : 'Invalid match update payload',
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

  app.post<{
    Params: { id: string };
    Querystring: { autoExtract?: string; maxSlots?: string; matchNumber?: string };
  }>('/api/blocks/:id/screenshots', async (request, reply) => {
    const existing = await blockRepo.getBlockDetail(request.params.id);
    if (!existing) {
      return reply.code(404).send({ error: 'Match block not found' });
    }

    if (!request.isMultipart()) {
      return reply.code(400).send({
        error: 'Expected multipart/form-data with eFootball screenshot files',
      });
    }

    const parsedMax = Number(request.query.maxSlots);
    const maxSlots = Number.isFinite(parsedMax)
      ? Math.max(1, Math.min(12, Math.round(parsedMax)))
      : 6;
    const parsedMatchNum = Number(request.query.matchNumber);
    const scopedMatchNum =
      Number.isFinite(parsedMatchNum) && parsedMatchNum >= 1 ? Math.round(parsedMatchNum) : null;
    const shouldAutoExtract = request.query.autoExtract !== 'false';

    const uploaded = [];
    let nextSlot = Math.min(maxSlots, existing.screenshots.length + 1);

    for await (const part of request.files()) {
      if (uploaded.length >= maxSlots) {
        await part.toBuffer();
        return reply.code(400).send({ error: `Maximum ${maxSlots} screenshots per upload` });
      }

      const ext = ALLOWED_IMAGE_MIMES.get(part.mimetype.toLowerCase());
      if (!ext) {
        await part.toBuffer();
        return reply.code(400).send({
          error: `Unsupported image type "${part.mimetype}". Allowed: PNG, JPEG, WebP.`,
        });
      }

      const buffer = await part.toBuffer();
      const slotIndex = parseSlotIndex(part.fieldname, nextSlot, maxSlots);
      nextSlot = slotIndex < maxSlots ? slotIndex + 1 : maxSlots;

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
        matchNumber: scopedMatchNum,
      });

      if (stored) {
        if (stored.replacedStoragePath) {
          await storageService.deleteScreenshot(stored.replacedStoragePath).catch(() => undefined);
        }

        let record = stored.record;
        if (shouldAutoExtract) {
          if (uploaded.length > 0 && config.geminiApiKey) {
            await new Promise((r) => setTimeout(r, 450));
          }
          const extracted = await extractScreenshotInsights({
            block: existing,
            screenshotFile: {
              slotIndex,
              storagePath,
              mimeType: part.mimetype,
              originalFilename: record.originalFilename,
            },
            storageService,
            config,
          });
          const updated = await blockRepo.updateScreenshot(existing.id, record.id, {
            screenType: extracted.screenType,
            screenTitle: extracted.screenTitle,
            scope: scopedMatchNum ? 'single_match' : extracted.scope,
            matchNumber: scopedMatchNum ?? extracted.matchNumber,
            confidence: extracted.confidence,
            entries: extracted.entries,
            divisionBenchmarks: extracted.divisionBenchmarks,
            extractedMetrics: extracted.extractedMetrics,
            discrepancies: extracted.discrepancies,
            clarificationQuestions: extracted.clarificationQuestions,
            userConfirmed: false,
          });
          if (updated) record = updated;
        }
        uploaded.push(record);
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
  });

  app.get<{ Params: { id: string; screenshotId: string } }>(
    '/api/blocks/:id/screenshots/:screenshotId/image',
    async (request, reply) => {
      const file = await blockRepo.getScreenshotById(
        request.params.id,
        request.params.screenshotId
      );
      if (!file) {
        return reply.code(404).send({ error: 'Screenshot not found' });
      }

      try {
        const buffer = await storageService.readScreenshot(file.storagePath);
        reply.header('Content-Type', file.mimeType || 'image/png');
        reply.header('Cache-Control', 'private, max-age=300');
        return reply.send(buffer);
      } catch {
        return reply.code(404).send({ error: 'Screenshot image file missing' });
      }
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

      for (let idx = 0; idx < toProcess.length; idx += 1) {
        const file = toProcess[idx];
        if (idx > 0 && config.geminiApiKey) {
          await new Promise((r) => setTimeout(r, 450));
        }
        const extracted = await extractScreenshotInsights({
          block,
          screenshotFile: file,
          storageService,
          config,
        });
        await blockRepo.updateScreenshot(block.id, file.id, {
          screenType: extracted.screenType,
          screenTitle: extracted.screenTitle,
          scope: extracted.scope,
          matchNumber: extracted.matchNumber,
          confidence: extracted.confidence,
          entries: extracted.entries,
          divisionBenchmarks: extracted.divisionBenchmarks,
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

      const derivedMetrics =
        parsed.data.extractedMetrics ??
        (parsed.data.entries ? entriesToMetricsMap(parsed.data.entries) : undefined);

      const recomputedDiscrepancies =
        derivedMetrics !== undefined && parsed.data.discrepancies === undefined
          ? detectScreenshotDiscrepancies(block, derivedMetrics)
          : parsed.data.discrepancies;

      const updated = await blockRepo.updateScreenshot(
        request.params.id,
        request.params.screenshotId,
        {
          ...parsed.data,
          extractedMetrics: derivedMetrics,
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
    let customPrompt = parsed.data.customPrompt;
    let promptName = parsed.data.promptName;
    if (!customPrompt && parsed.data.promptId) {
      const storedPrompt = await promptRepo.getById(parsed.data.promptId);
      if (storedPrompt) {
        customPrompt = storedPrompt.systemPrompt;
        promptName = promptName ?? storedPrompt.name;
      }
    }

    const analysisResult = await generateTacticalAnalysis({
      block,
      screenshotFiles,
      storageService,
      config,
      focus: parsed.data.focus,
      preliminary: isPreliminary,
      customPrompt,
      promptName,
    });

    const saved = await blockRepo.saveAnalysis({
      blockId: block.id,
      previousBlockId: block.previousComparison?.previousBlockId ?? null,
      provider: analysisResult.provider,
      modelUsed: analysisResult.modelUsed,
      providerReason: analysisResult.providerReason,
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

  app.post<{ Params: { id: string } }>('/api/blocks/:id/coach', async (request, reply) => {
    const block = await blockRepo.getBlockDetail(request.params.id);
    if (!block) {
      return reply.code(404).send({ error: 'Match block not found' });
    }

    if (!block.latestAnalysis) {
      return reply.code(409).send({
        error: 'Generate the Executive AI Tactical Report first to unlock AI Coach.',
      });
    }

    let rawMessage = '';
    let rawHistory: unknown = undefined;
    const attachments: CoachAttachmentUpload[] = [];

    if (request.isMultipart()) {
      for await (const part of request.parts()) {
        if (part.type === 'file') {
          const filename = part.filename || `attachment-${attachments.length + 1}`;
          const mime = part.mimetype || 'application/octet-stream';
          if (!isSupportedCoachMimeType(mime, filename)) {
            await part.toBuffer();
            return reply.code(400).send({
              error: `Unsupported file type for "${filename}". Allowed: PNG, JPEG, WebP, GIF, PDF, TXT, MD, CSV, JSON.`,
            });
          }
          if (attachments.length >= 4) {
            await part.toBuffer();
            return reply.code(400).send({
              error: 'Maximum 4 files/images per AI Coach message.',
            });
          }
          const buffer = await part.toBuffer();
          attachments.push({
            originalFilename: filename,
            mimeType: mime,
            buffer,
          });
        } else if (part.fieldname === 'message') {
          rawMessage = typeof part.value === 'string' ? part.value : String(part.value ?? '');
        } else if (part.fieldname === 'history') {
          const str = typeof part.value === 'string' ? part.value : '';
          if (str.trim()) {
            try {
              rawHistory = JSON.parse(str);
            } catch {
              return reply.code(400).send({ error: 'Invalid conversation history JSON' });
            }
          }
        }
      }
    } else {
      const body = (request.body ?? {}) as Record<string, unknown>;
      rawMessage = typeof body.message === 'string' ? body.message : '';
      rawHistory = body.history;
    }

    const parsed = coachChatSchema.safeParse({
      message: rawMessage,
      history: rawHistory,
    });
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid AI Coach chat payload',
        details: parsed.error.flatten(),
      });
    }

    if (!parsed.data.message.trim() && attachments.length === 0) {
      return reply.code(400).send({
        error: 'Enter a question or attach at least one image/file.',
      });
    }

    const result = await askAiCoach({
      block,
      message: parsed.data.message,
      history: parsed.data.history,
      attachments,
      config,
    });

    return reply.code(200).send(result);
  });
}
