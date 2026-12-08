import crypto from 'node:crypto';
import type { SqlDatabase } from '../db/database.js';
import type { AiPromptProfile } from '../domain/types.js';
import { DEFAULT_ANALYST_PROMPT } from '../services/tacticalAnalysisService.js';

interface PromptRow {
  id: string;
  name: string;
  system_prompt: string;
  created_at: string;
  updated_at: string;
}

export const DEFAULT_PROMPT_ID = 'default-pitchlab-analyst';

function mapPromptRow(row: PromptRow): AiPromptProfile {
  return {
    id: row.id,
    name: row.name,
    systemPrompt: row.system_prompt,
    isDefault: false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PromptRepository {
  constructor(private readonly db: SqlDatabase) {}

  getBuiltinDefault(): AiPromptProfile {
    const now = new Date().toISOString();
    return {
      id: DEFAULT_PROMPT_ID,
      name: 'PitchLab Default eFootball Tactical Analyst',
      systemPrompt: DEFAULT_ANALYST_PROMPT,
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    };
  }

  async list(): Promise<AiPromptProfile[]> {
    const rows = await this.db.queryAll<PromptRow>(
      'SELECT id, name, system_prompt, created_at, updated_at FROM ai_prompts ORDER BY updated_at DESC'
    );
    return [this.getBuiltinDefault(), ...rows.map(mapPromptRow)];
  }

  async getById(id: string): Promise<AiPromptProfile | null> {
    if (id === DEFAULT_PROMPT_ID) {
      return this.getBuiltinDefault();
    }
    const row = await this.db.queryOne<PromptRow>(
      'SELECT id, name, system_prompt, created_at, updated_at FROM ai_prompts WHERE id = $1',
      [id]
    );
    return row ? mapPromptRow(row) : null;
  }

  async create(input: { name: string; systemPrompt: string }): Promise<AiPromptProfile> {
    const id = `prompt-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    await this.db.execute(
      `INSERT INTO ai_prompts (id, name, system_prompt, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, input.name, input.systemPrompt, now, now]
    );
    const created = await this.getById(id);
    return created!;
  }

  async update(
    id: string,
    input: { name: string; systemPrompt: string }
  ): Promise<AiPromptProfile | null> {
    if (id === DEFAULT_PROMPT_ID) {
      return null;
    }
    const existing = await this.getById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE ai_prompts SET name = $1, system_prompt = $2, updated_at = $3 WHERE id = $4`,
      [input.name, input.systemPrompt, now, id]
    );
    return this.getById(id);
  }

  async delete(id: string): Promise<boolean> {
    if (id === DEFAULT_PROMPT_ID) return false;
    const res = await this.db.execute('DELETE FROM ai_prompts WHERE id = $1', [id]);
    return res.changes > 0;
  }
}
