import crypto from 'node:crypto';
import type { SqlDatabase } from '../db/database.js';
import type {
  FormationCoachAttachmentMeta,
  FormationCoachMessage,
  FormationCoachMode,
  FormationCoachSessionRecord,
  FormationCoachSessionSummary,
} from '../domain/types.js';

interface FormationCoachSessionRow {
  id: string;
  formation_key: string;
  formation_name: string;
  title: string;
  mode: string;
  messages_json: string;
  message_count: number;
  last_message_preview: string;
  created_at: string;
  updated_at: string;
}

function parseMessages(raw: string): FormationCoachMessage[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as FormationCoachMessage[]) : [];
  } catch {
    return [];
  }
}

function deriveTitle(userText: string, mode: FormationCoachMode, attachments?: FormationCoachAttachmentMeta[]): string {
  const clean = userText.replace(/\s+/g, ' ').trim();
  if (clean.length > 0) {
    return clean.length > 56 ? `${clean.slice(0, 55).trimEnd()}…` : clean;
  }
  if (attachments && attachments.length > 0) {
    const first = attachments[0].name;
    return `Analysis: ${first.length > 42 ? `${first.slice(0, 41)}…` : first}`;
  }
  if (mode === 'pack_eval') return 'Pack Recruitment Evaluation';
  if (mode === 'build_optimize') return 'Player Build Optimization';
  if (mode === 'formation_audit') return 'Formation Audit';
  return 'AI Formation Coach Chat';
}

function buildPreview(reply: string, userText: string): string {
  const source = (reply || userText)
    .replace(/[#*`>_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return source.length > 120 ? `${source.slice(0, 119).trimEnd()}…` : source;
}

function mapSummary(row: FormationCoachSessionRow): FormationCoachSessionSummary {
  return {
    id: row.id,
    formationKey: row.formation_key ?? '',
    formationName: row.formation_name ?? '',
    title: row.title,
    mode: (row.mode as FormationCoachMode) || 'general',
    messageCount: Number(row.message_count ?? 0),
    lastMessagePreview: row.last_message_preview ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRecord(row: FormationCoachSessionRow): FormationCoachSessionRecord {
  return {
    ...mapSummary(row),
    messages: parseMessages(row.messages_json),
  };
}

export class FormationCoachRepository {
  constructor(private readonly db: SqlDatabase) {}

  async listSessions(): Promise<{
    sessions: FormationCoachSessionSummary[];
    latestSession: FormationCoachSessionRecord | null;
  }> {
    const rows = await this.db.queryAll<FormationCoachSessionRow>(
      `SELECT id, formation_key, formation_name, title, mode, messages_json, message_count, last_message_preview, created_at, updated_at
       FROM formation_coach_sessions
       ORDER BY updated_at DESC`
    );
    return {
      sessions: rows.map(mapSummary),
      latestSession: rows[0] ? mapRecord(rows[0]) : null,
    };
  }

  async getSession(sessionId: string): Promise<FormationCoachSessionRecord | null> {
    const row = await this.db.queryOne<FormationCoachSessionRow>(
      `SELECT id, formation_key, formation_name, title, mode, messages_json, message_count, last_message_preview, created_at, updated_at
       FROM formation_coach_sessions
       WHERE id = $1`,
      [sessionId]
    );
    return row ? mapRecord(row) : null;
  }

  async appendTurn(params: {
    sessionId?: string;
    formationKey: string;
    formationName: string;
    mode: FormationCoachMode;
    sessionTitle?: string;
    userMessage: FormationCoachMessage;
    assistantMessage: FormationCoachMessage;
  }): Promise<FormationCoachSessionRecord> {
    const now = new Date().toISOString();
    const existing = params.sessionId ? await this.getSession(params.sessionId) : null;

    if (existing) {
      const nextMessages = [...existing.messages, params.userMessage, params.assistantMessage];
      const preview = buildPreview(params.assistantMessage.content, params.userMessage.content);
      await this.db.execute(
        `UPDATE formation_coach_sessions
         SET formation_key = $1,
             formation_name = $2,
             messages_json = $3,
             message_count = $4,
             last_message_preview = $5,
             updated_at = $6
         WHERE id = $7`,
        [
          params.formationKey,
          params.formationName,
          JSON.stringify(nextMessages),
          nextMessages.length,
          preview,
          now,
          existing.id,
        ]
      );
      return (await this.getSession(existing.id))!;
    }

    const id = `fcoach-${crypto.randomUUID().slice(0, 12)}`;
    const nextMessages = [params.userMessage, params.assistantMessage];
    const title =
      params.sessionTitle?.trim() ||
      deriveTitle(params.userMessage.content, params.mode, params.userMessage.attachments);
    const preview = buildPreview(params.assistantMessage.content, params.userMessage.content);

    await this.db.execute(
      `INSERT INTO formation_coach_sessions
        (id, formation_key, formation_name, title, mode, messages_json, message_count, last_message_preview, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        id,
        params.formationKey,
        params.formationName,
        title,
        params.mode,
        JSON.stringify(nextMessages),
        nextMessages.length,
        preview,
        now,
        now,
      ]
    );
    return (await this.getSession(id))!;
  }

  async renameSession(sessionId: string, title: string): Promise<FormationCoachSessionSummary | null> {
    const existing = await this.getSession(sessionId);
    if (!existing) return null;
    const now = new Date().toISOString();
    await this.db.execute(
      'UPDATE formation_coach_sessions SET title = $1, updated_at = $2 WHERE id = $3',
      [title.trim(), now, sessionId]
    );
    const updated = await this.getSession(sessionId);
    if (!updated) return null;
    const { messages: _msgs, ...summary } = updated;
    return summary;
  }

  async deleteSession(sessionId: string): Promise<boolean> {
    const res = await this.db.execute('DELETE FROM formation_coach_sessions WHERE id = $1', [
      sessionId,
    ]);
    return res.changes > 0;
  }
}
