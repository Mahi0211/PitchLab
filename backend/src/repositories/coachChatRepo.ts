import crypto from 'node:crypto';
import type { SqlDatabase } from '../db/database.js';
import type {
  CoachAttachmentMeta,
  CoachChatMessageInput,
  CoachChatSessionRecord,
  CoachChatSessionSummary,
  CoachPersistedMessage,
} from '../domain/types.js';

interface CoachSessionRow {
  id: string;
  block_id: string;
  title: string;
  messages_json: string;
  message_count: number;
  last_message_preview: string;
  created_at: string;
  updated_at: string;
}

function parseMessages(jsonStr: string): CoachPersistedMessage[] {
  try {
    const parsed = JSON.parse(jsonStr) as unknown;
    return Array.isArray(parsed) ? (parsed as CoachPersistedMessage[]) : [];
  } catch {
    return [];
  }
}

export function deriveChatTitle(userText: string, attachments?: CoachAttachmentMeta[]): string {
  const clean = userText.replace(/\s+/g, ' ').trim();
  if (clean.length > 0) {
    return clean.length > 54 ? `${clean.slice(0, 53).trimEnd()}…` : clean;
  }
  if (attachments && attachments.length > 0) {
    const first = attachments[0].name;
    return first.length > 48 ? `${first.slice(0, 47).trimEnd()}…` : `Analysis: ${first}`;
  }
  return 'Tactical Coaching Chat';
}

function buildLastPreview(assistantReply: string, userText: string): string {
  const source = (assistantReply || userText)
    .replace(/[#*`>_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return source.length > 110 ? `${source.slice(0, 109).trimEnd()}…` : source;
}

function mapSummary(row: CoachSessionRow): CoachChatSessionSummary {
  return {
    id: row.id,
    blockId: row.block_id,
    title: row.title,
    messageCount: Number(row.message_count ?? 0),
    lastMessagePreview: row.last_message_preview ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRecord(row: CoachSessionRow): CoachChatSessionRecord {
  return {
    ...mapSummary(row),
    messages: parseMessages(row.messages_json),
  };
}

export class CoachChatRepository {
  constructor(private readonly db: SqlDatabase) {}

  async listByBlock(blockId: string): Promise<{
    sessions: CoachChatSessionSummary[];
    latestSession: CoachChatSessionRecord | null;
  }> {
    const rows = await this.db.queryAll<CoachSessionRow>(
      `SELECT id, block_id, title, messages_json, message_count, last_message_preview, created_at, updated_at
       FROM coach_chat_sessions
       WHERE block_id = $1
       ORDER BY updated_at DESC`,
      [blockId]
    );
    const sessions = rows.map(mapSummary);
    const latestSession = rows[0] ? mapRecord(rows[0]) : null;
    return { sessions, latestSession };
  }

  async getSession(blockId: string, sessionId: string): Promise<CoachChatSessionRecord | null> {
    const row = await this.db.queryOne<CoachSessionRow>(
      `SELECT id, block_id, title, messages_json, message_count, last_message_preview, created_at, updated_at
       FROM coach_chat_sessions
       WHERE block_id = $1 AND id = $2`,
      [blockId, sessionId]
    );
    return row ? mapRecord(row) : null;
  }

  async appendTurn(params: {
    blockId: string;
    sessionId?: string;
    sessionTitle?: string;
    fallbackHistory?: CoachChatMessageInput[];
    userMessage: CoachPersistedMessage;
    assistantMessage: CoachPersistedMessage;
  }): Promise<CoachChatSessionRecord> {
    const now = new Date().toISOString();
    const existing = params.sessionId
      ? await this.getSession(params.blockId, params.sessionId)
      : null;

    if (existing) {
      const nextMessages = [...existing.messages, params.userMessage, params.assistantMessage];
      const preview = buildLastPreview(params.assistantMessage.content, params.userMessage.content);
      await this.db.execute(
        `UPDATE coach_chat_sessions
         SET messages_json = $1,
             message_count = $2,
             last_message_preview = $3,
             updated_at = $4
         WHERE block_id = $5 AND id = $6`,
        [
          JSON.stringify(nextMessages),
          nextMessages.length,
          preview,
          now,
          params.blockId,
          existing.id,
        ]
      );
      return (await this.getSession(params.blockId, existing.id))!;
    }

    const seededHistory: CoachPersistedMessage[] = (params.fallbackHistory ?? []).map((h, i) => ({
      id: `hist-${i}-${Date.now()}`,
      role: h.role,
      content: h.content,
      attachments: h.attachments,
      createdAt: now,
    }));

    const nextMessages = [...seededHistory, params.userMessage, params.assistantMessage];
    const id = params.sessionId && /^coach-sess-[a-zA-Z0-9_-]{4,60}$/.test(params.sessionId)
      ? params.sessionId
      : `coach-sess-${crypto.randomUUID().slice(0, 12)}`;
    const firstUserText =
      seededHistory.find((m) => m.role === 'user')?.content || params.userMessage.content;
    const firstAttachments =
      seededHistory.find((m) => m.role === 'user')?.attachments || params.userMessage.attachments;
    const title =
      params.sessionTitle?.trim() || deriveChatTitle(firstUserText, firstAttachments);
    const preview = buildLastPreview(params.assistantMessage.content, params.userMessage.content);

    await this.db.execute(
      `INSERT INTO coach_chat_sessions
        (id, block_id, title, messages_json, message_count, last_message_preview, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        params.blockId,
        title,
        JSON.stringify(nextMessages),
        nextMessages.length,
        preview,
        now,
        now,
      ]
    );
    return (await this.getSession(params.blockId, id))!;
  }

  async renameSession(
    blockId: string,
    sessionId: string,
    title: string
  ): Promise<CoachChatSessionSummary | null> {
    const existing = await this.getSession(blockId, sessionId);
    if (!existing) return null;
    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE coach_chat_sessions SET title = $1, updated_at = $2 WHERE block_id = $3 AND id = $4`,
      [title.trim(), now, blockId, sessionId]
    );
    const updated = await this.getSession(blockId, sessionId);
    if (!updated) return null;
    const { messages: _msgs, ...summary } = updated;
    return summary;
  }

  async deleteSession(blockId: string, sessionId: string): Promise<boolean> {
    const res = await this.db.execute(
      'DELETE FROM coach_chat_sessions WHERE block_id = $1 AND id = $2',
      [blockId, sessionId]
    );
    return res.changes > 0;
  }
}
