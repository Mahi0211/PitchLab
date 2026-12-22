import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { ServerConfig } from '../config.js';
import {
  analyzeBlockSchema,
  coachChatSchema,
  createBlockSchema,
  createMatchLogSchema,
  syncBlockTacticsSchema,
  updateCoachSessionSchema,
  updateScreenshotSchema,
} from '../domain/schemas.js';
import {
  askAiCoach,
  isSupportedCoachMimeType,
  type CoachAttachmentUpload,
} from '../services/coachService.js';
import type { BlockRepository } from '../repositories/blockRepo.js';
import type { CoachChatRepository } from '../repositories/coachChatRepo.js';
import type { PromptRepository } from '../repositories/promptRepo.js';
import {
  detectScreenshotDiscrepancies,
  entriesToMetricsMap,
  extractScreenshotInsights,
} from '../services/screenshotExtractionService.js';
import type { ScreenshotStorageService } from '../services/screenshotStorageService.js';
import { generateTacticalAnalysis } from '../services/tacticalAnalysisService.js';
import { extractMatchStatsFromScreenshot } from '../services/matchAutofillService.js';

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
  coachChatRepo: CoachChatRepository,
  promptRepo: PromptRepository,
  storageService: ScreenshotStorageService,
  config: ServerConfig
): void {
  app.get('/api/blocks', async () => {
    const blocks = await blockRepo.listBlocks();
    return { blocks };
  });

  app.post('/api/matches/autofill-from-screenshot', async (request, reply) => {
    if (!request.isMultipart()) {
      return reply.code(400).send({ error: 'Upload a match stats screenshot using multipart/form-data.' });
    }
    const file = await request.file();
    if (!file) {
      return reply.code(400).send({ error: 'No screenshot image received.' });
    }
    const mime = file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype;
    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      return reply.code(400).send({ error: 'Unsupported image type. Upload a PNG, JPEG, or WebP screenshot.' });
    }
    const buffer = await file.toBuffer();
    if (buffer.length === 0) {
      return reply.code(400).send({ error: 'Uploaded image file is empty.' });
    }
    const result = await extractMatchStatsFromScreenshot({
      buffer,
      mimeType: mime,
      config,
    });
    if (!result.ok) {
      return reply.code(result.statusCode).send({ error: result.error });
    }
    return { stats: result.stats };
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

  app.get<{ Params: { id: string } }>(
    '/api/blocks/:id/coach/sessions',
    async (request, reply) => {
      const block = await blockRepo.getBlockDetail(request.params.id);
      if (!block) {
        return reply.code(404).send({ error: 'Match block not found' });
      }
      const data = await coachChatRepo.listByBlock(request.params.id);
      return reply.code(200).send(data);
    }
  );

  app.get<{ Params: { id: string; sessionId: string } }>(
    '/api/blocks/:id/coach/sessions/:sessionId',
    async (request, reply) => {
      const session = await coachChatRepo.getSession(
        request.params.id,
        request.params.sessionId
      );
      if (!session) {
        return reply.code(404).send({ error: 'AI Coach chat session not found' });
      }
      return reply.code(200).send({ session });
    }
  );

  app.patch<{ Params: { id: string; sessionId: string } }>(
    '/api/blocks/:id/coach/sessions/:sessionId',
    async (request, reply) => {
      const parsed = updateCoachSessionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'Invalid session title' });
      }
      const session = await coachChatRepo.renameSession(
        request.params.id,
        request.params.sessionId,
        parsed.data.title
      );
      if (!session) {
        return reply.code(404).send({ error: 'AI Coach chat session not found' });
      }
      return reply.code(200).send({ session });
    }
  );

  app.delete<{ Params: { id: string; sessionId: string } }>(
    '/api/blocks/:id/coach/sessions/:sessionId',
    async (request, reply) => {
      const deleted = await coachChatRepo.deleteSession(
        request.params.id,
        request.params.sessionId
      );
      if (!deleted) {
        return reply.code(404).send({ error: 'AI Coach chat session not found' });
      }
      return reply.code(200).send({ deleted: true });
    }
  );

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
    let rawSessionId: unknown = undefined;
    let rawSessionTitle: unknown = undefined;
    let attachmentPreviews: Record<string, string> = {};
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
        } else if (part.fieldname === 'sessionId') {
          rawSessionId = typeof part.value === 'string' ? part.value : undefined;
        } else if (part.fieldname === 'sessionTitle') {
          rawSessionTitle = typeof part.value === 'string' ? part.value : undefined;
        } else if (part.fieldname === 'attachmentPreviews') {
          const str = typeof part.value === 'string' ? part.value : '';
          if (str.trim()) {
            try {
              const parsedPreviews = JSON.parse(str) as Record<string, string>;
              if (parsedPreviews && typeof parsedPreviews === 'object') {
                attachmentPreviews = parsedPreviews;
              }
            } catch {
              // Ignore malformed optional thumbnail preview map
            }
          }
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
      rawSessionId = typeof body.sessionId === 'string' ? body.sessionId : undefined;
      rawSessionTitle = typeof body.sessionTitle === 'string' ? body.sessionTitle : undefined;
    }

    const parsed = coachChatSchema.safeParse({
      message: rawMessage,
      history: rawHistory,
      sessionId: rawSessionId,
      sessionTitle: rawSessionTitle,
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

    const existingSession = parsed.data.sessionId
      ? await coachChatRepo.getSession(block.id, parsed.data.sessionId)
      : null;
    const effectiveHistory =
      parsed.data.history && parsed.data.history.length > 0
        ? parsed.data.history
        : existingSession?.messages.map((m) => ({
            role: m.role,
            content: m.content,
            attachments: m.attachments,
          }));

    const result = await askAiCoach({
      block,
      message: parsed.data.message,
      history: effectiveHistory,
      attachments,
      config,
    });

    const userAtts = (result.attachments ?? []).map((att) => {
      const preview = attachmentPreviews[att.name];
      return typeof preview === 'string' && preview.length <= 45000
        ? { ...att, previewDataUrl: preview }
        : att;
    });
    const now = new Date().toISOString();
    const displayUserText =
      parsed.data.message.trim() ||
      `Analyze ${userAtts.length === 1 ? userAtts[0].name : `these ${userAtts.length} attached files`} against my tactical report.`;

    const persistedSession = await coachChatRepo.appendTurn({
      blockId: block.id,
      sessionId: parsed.data.sessionId,
      sessionTitle: parsed.data.sessionTitle,
      fallbackHistory: parsed.data.history,
      userMessage: {
        id: `user-${crypto.randomUUID().slice(0, 8)}`,
        role: 'user',
        content: displayUserText,
        attachments: userAtts.length > 0 ? userAtts : undefined,
        createdAt: now,
      },
      assistantMessage: {
        id: `coach-${crypto.randomUUID().slice(0, 8)}`,
        role: 'assistant',
        content: result.reply,
        createdAt: new Date().toISOString(),
        provider: result.provider,
        modelUsed: result.modelUsed,
        providerReason: result.providerReason,
      },
    });

    return reply.code(200).send({
      ...result,
      sessionId: persistedSession.id,
      session: persistedSession,
    });
  });
}
