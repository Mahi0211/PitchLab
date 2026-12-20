import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ServerConfig } from '../config.js';
import type { ProgressionAllocation } from '../domain/efootballProgression.js';
import { playerProgressionSchema, updateCoachSessionSchema } from '../domain/schemas.js';
import type {
  CandidatePlayerProfile,
  FormationCoachMessage,
  FormationCoachMode,
} from '../domain/types.js';
import type { BlockRepository } from '../repositories/blockRepo.js';
import type { FormationCoachRepository } from '../repositories/formationCoachRepo.js';
import type { PlayerRepository } from '../repositories/playerRepo.js';
import { analyzeAndOptimizeBuild } from '../services/buildOptimizationEngine.js';
import {
  extractEfhubPlayersFromAttachments,
  type EfhubAttachmentFile,
} from '../services/efhubPlayerDataService.js';
import {
  buildPersistentGameplayKnowledge,
  loadDetailedExperiments,
} from '../services/experimentIntelligenceService.js';
import {
  buildFormationContext,
  type RawFormationContextInput,
} from '../services/formationContextService.js';
import {
  isSupportedCoachMimeType,
  runFormationCoachTurn,
} from '../services/formationCoachOrchestrator.js';

const validateBuildBodySchema = z.object({
  playerName: z.string().trim().max(80).optional(),
  position: z.string().trim().min(1).max(16),
  playstyle: z.string().trim().max(48).optional(),
  budget: z.number().int().min(0).max(200).optional(),
  allocation: playerProgressionSchema.shape.allocation,
  baseAttributes: z.record(z.number().min(1).max(120)).optional(),
  formationContext: z.record(z.unknown()).optional(),
});

function parseJsonField<T>(raw: unknown): T | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

export function registerFormationCoachRoutes(
  app: FastifyInstance,
  blockRepo: BlockRepository,
  playerRepo: PlayerRepository,
  formationCoachRepo: FormationCoachRepository,
  config: ServerConfig
): void {
  // 1. Live Persistent Knowledge Summary for Formation Lab Coach UI
  app.get<{ Querystring: { formationKey?: string } }>(
    '/api/formation-coach/knowledge',
    async (_request, reply) => {
      const blocks = await loadDetailedExperiments(blockRepo, 16);
      const knowledge = buildPersistentGameplayKnowledge(blocks);
      return reply.code(200).send({ knowledge });
    }
  );

  // 2. Persistent Multi-Session Chat Management
  app.get('/api/formation-coach/sessions', async (_request, reply) => {
    const data = await formationCoachRepo.listSessions();
    return reply.code(200).send(data);
  });

  app.get<{ Params: { sessionId: string } }>(
    '/api/formation-coach/sessions/:sessionId',
    async (request, reply) => {
      const session = await formationCoachRepo.getSession(request.params.sessionId);
      if (!session) {
        return reply.code(404).send({ error: 'Formation Coach session not found' });
      }
      return reply.code(200).send({ session });
    }
  );

  app.patch<{ Params: { sessionId: string } }>(
    '/api/formation-coach/sessions/:sessionId',
    async (request, reply) => {
      const parsed = updateCoachSessionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'Invalid session title' });
      }
      const session = await formationCoachRepo.renameSession(
        request.params.sessionId,
        parsed.data.title
      );
      if (!session) {
        return reply.code(404).send({ error: 'Formation Coach session not found' });
      }
      return reply.code(200).send({ session });
    }
  );

  app.delete<{ Params: { sessionId: string } }>(
    '/api/formation-coach/sessions/:sessionId',
    async (request, reply) => {
      const deleted = await formationCoachRepo.deleteSession(request.params.sessionId);
      if (!deleted) {
        return reply.code(404).send({ error: 'Formation Coach session not found' });
      }
      return reply.code(200).send({ deleted: true });
    }
  );

  // 3. Deterministic Progression Build Validator & Optimizer
  app.post('/api/formation-coach/validate-build', async (request, reply) => {
    const parsed = validateBuildBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid progression build payload',
        details: parsed.error.flatten(),
      });
    }

    const [formationContext, blocks] = await Promise.all([
      buildFormationContext({
        input: parsed.data.formationContext as RawFormationContextInput | undefined,
        playerRepo,
      }),
      loadDetailedExperiments(blockRepo, 16),
    ]);
    const knowledge = buildPersistentGameplayKnowledge(blocks);
    const buildReport = analyzeAndOptimizeBuild({
      input: {
        playerName: parsed.data.playerName,
        position: parsed.data.position,
        playstyle: parsed.data.playstyle,
        budget: parsed.data.budget,
        allocation: parsed.data.allocation as ProgressionAllocation,
        baseAttributes: parsed.data.baseAttributes,
      },
      formationContext,
      knowledge,
    });

    return reply.code(200).send({ buildReport });
  });

  // 4. Compliant eFHUB Screenshot / File Extractor (never scrapes eFHUB servers)
  app.post('/api/formation-coach/extract-efhub', async (request, reply) => {
    const attachments: EfhubAttachmentFile[] = [];
    if (!request.isMultipart()) {
      return reply.code(400).send({ error: 'Upload eFHUB image(s) or JSON file via multipart form-data.' });
    }
    for await (const part of request.parts()) {
      if (part.type !== 'file') continue;
      const filename = part.filename || `efhub-${attachments.length + 1}`;
      const mime = part.mimetype || 'application/octet-stream';
      if (!isSupportedCoachMimeType(mime, filename)) {
        await part.toBuffer();
        return reply.code(400).send({ error: `Unsupported file type for "${filename}".` });
      }
      if (attachments.length >= 8) {
        await part.toBuffer();
        break;
      }
      attachments.push({
        originalFilename: filename,
        mimeType: mime,
        buffer: await part.toBuffer(),
      });
    }
    const result = await extractEfhubPlayersFromAttachments({ attachments, config });
    return reply.code(200).send(result);
  });

  // 5. Main AI Formation Coach Chat Turn (JSON or Multipart up to 8 files for pack evaluation!)
  app.post('/api/formation-coach/chat', async (request, reply) => {
    let rawMessage = '';
    let explicitMode: FormationCoachMode | undefined;
    let sessionId: string | undefined;
    let sessionTitle: string | undefined;
    let formationInput: RawFormationContextInput | undefined;
    let history: FormationCoachMessage[] | undefined;
    let candidatePlayers: CandidatePlayerProfile[] | undefined;
    let buildInput:
      | {
          playerName?: string;
          position: string;
          playstyle?: string;
          budget?: number;
          allocation: ProgressionAllocation;
          baseAttributes?: Record<string, number>;
        }
      | undefined;
    let attachmentPreviews: Record<string, string> = {};
    const attachments: EfhubAttachmentFile[] = [];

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
          if (attachments.length >= 8) {
            await part.toBuffer();
            return reply.code(400).send({
              error: 'Maximum 8 files/images per message (supports full 7-player pack + reference).',
            });
          }
          attachments.push({
            originalFilename: filename,
            mimeType: mime,
            buffer: await part.toBuffer(),
          });
        } else if (part.fieldname === 'message') {
          rawMessage = typeof part.value === 'string' ? part.value : '';
        } else if (part.fieldname === 'mode' && typeof part.value === 'string') {
          explicitMode = part.value as FormationCoachMode;
        } else if (part.fieldname === 'sessionId' && typeof part.value === 'string') {
          sessionId = part.value || undefined;
        } else if (part.fieldname === 'sessionTitle' && typeof part.value === 'string') {
          sessionTitle = part.value || undefined;
        } else if (part.fieldname === 'formationContext') {
          formationInput = parseJsonField<RawFormationContextInput>(part.value);
        } else if (part.fieldname === 'history') {
          history = parseJsonField<FormationCoachMessage[]>(part.value);
        } else if (part.fieldname === 'candidatePlayers') {
          candidatePlayers = parseJsonField<CandidatePlayerProfile[]>(part.value);
        } else if (part.fieldname === 'buildInput') {
          buildInput = parseJsonField(part.value);
        } else if (part.fieldname === 'attachmentPreviews') {
          attachmentPreviews = parseJsonField<Record<string, string>>(part.value) ?? {};
        }
      }
    } else {
      const body = (request.body ?? {}) as Record<string, unknown>;
      rawMessage = typeof body.message === 'string' ? body.message : '';
      explicitMode =
        typeof body.mode === 'string' ? (body.mode as FormationCoachMode) : undefined;
      sessionId = typeof body.sessionId === 'string' ? body.sessionId : undefined;
      sessionTitle = typeof body.sessionTitle === 'string' ? body.sessionTitle : undefined;
      formationInput = body.formationContext as RawFormationContextInput | undefined;
      history = Array.isArray(body.history) ? (body.history as FormationCoachMessage[]) : undefined;
      candidatePlayers = Array.isArray(body.candidatePlayers)
        ? (body.candidatePlayers as CandidatePlayerProfile[])
        : undefined;
      buildInput = body.buildInput as typeof buildInput;
    }

    if (!rawMessage.trim() && attachments.length === 0 && !buildInput && (!candidatePlayers || candidatePlayers.length === 0)) {
      return reply.code(400).send({
        error: 'Enter a question, attach eFHUB player/pack screenshots, or submit a build.',
      });
    }

    const existingSession = sessionId ? await formationCoachRepo.getSession(sessionId) : null;
    const effectiveHistory =
      history && history.length > 0 ? history : existingSession?.messages ?? [];

    const result = await runFormationCoachTurn({
      formationInput,
      message: rawMessage,
      explicitMode,
      history: effectiveHistory,
      attachments,
      candidatePlayers,
      buildInput,
      attachmentPreviews,
      blockRepo,
      playerRepo,
      config,
    });

    const now = new Date().toISOString();
    const displayUserText =
      rawMessage.trim() ||
      (buildInput
        ? `Optimize ${buildInput.playerName || buildInput.position} build (${buildInput.position}${buildInput.budget ? `, ${buildInput.budget} pts` : ''}).`
        : `Evaluate ${attachments.length} attached eFHUB file(s) against my formation and experiments.`);

    const savedSession = await formationCoachRepo.appendTurn({
      sessionId,
      formationKey: result.formationContext.formationKey,
      formationName: result.formationContext.formationName,
      mode: result.mode,
      sessionTitle,
      userMessage: {
        id: `fuser-${crypto.randomUUID().slice(0, 8)}`,
        role: 'user',
        content: displayUserText,
        mode: result.mode,
        attachments: result.attachments.length > 0 ? result.attachments : undefined,
        createdAt: now,
      },
      assistantMessage: {
        id: `fcoach-${crypto.randomUUID().slice(0, 8)}`,
        role: 'assistant',
        content: result.reply,
        mode: result.mode,
        structuredPayload: result.structuredPayload,
        provider: result.provider,
        modelUsed: result.modelUsed,
        providerReason: result.providerReason,
        createdAt: new Date().toISOString(),
      },
    });

    return reply.code(200).send({
      reply: result.reply,
      provider: result.provider,
      modelUsed: result.modelUsed,
      providerReason: result.providerReason,
      mode: result.mode,
      suggestedQuestions: result.suggestedQuestions,
      attachments: result.attachments.length > 0 ? result.attachments : undefined,
      structuredPayload: result.structuredPayload,
      knowledgeSummary: {
        totalExperiments: result.knowledge.totalExperiments,
        finalizedExperiments: result.knowledge.finalizedExperiments,
        totalMatchesLogged: result.knowledge.totalMatchesLogged,
      },
      sessionId: savedSession.id,
      session: savedSession,
    });
  });
}
