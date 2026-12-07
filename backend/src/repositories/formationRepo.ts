import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { computeTacticalBreakdown } from '../domain/tactics.js';
import type { PlayerSlot, SavedFormationRecord, TacticalBreakdown } from '../domain/types.js';

interface FormationRow {
  id: string;
  name: string;
  players_json: string;
  tactical_summary_json: string;
  created_at: string;
  updated_at: string;
}

function mapRow(row: FormationRow): SavedFormationRecord {
  return {
    id: row.id,
    name: row.name,
    players: JSON.parse(row.players_json) as PlayerSlot[],
    tacticalBreakdown: JSON.parse(row.tactical_summary_json) as TacticalBreakdown,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class FormationRepository {
  constructor(private readonly db: DatabaseSync) {}

  list(): SavedFormationRecord[] {
    const stmt = this.db.prepare(
      'SELECT id, name, players_json, tactical_summary_json, created_at, updated_at FROM formations ORDER BY updated_at DESC'
    );
    const rows = stmt.all() as unknown as FormationRow[];
    return rows.map(mapRow);
  }

  getById(id: string): SavedFormationRecord | null {
    const stmt = this.db.prepare(
      'SELECT id, name, players_json, tactical_summary_json, created_at, updated_at FROM formations WHERE id = ?'
    );
    const row = stmt.get(id) as unknown as FormationRow | undefined;
    return row ? mapRow(row) : null;
  }

  create(input: { name: string; players: PlayerSlot[] }): SavedFormationRecord {
    const now = new Date().toISOString();
    const id = `custom-${crypto.randomUUID().slice(0, 8)}`;
    const tacticalBreakdown = computeTacticalBreakdown(input.players);

    const stmt = this.db.prepare(`
      INSERT INTO formations (id, name, players_json, tactical_summary_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      input.name,
      JSON.stringify(input.players),
      JSON.stringify(tacticalBreakdown),
      now,
      now
    );

    return {
      id,
      name: input.name,
      players: input.players,
      tacticalBreakdown,
      createdAt: now,
      updatedAt: now,
    };
  }

  update(id: string, input: { name?: string; players: PlayerSlot[] }): SavedFormationRecord | null {
    const existing = this.getById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const nextName = input.name ?? existing.name;
    const tacticalBreakdown = computeTacticalBreakdown(input.players);

    const stmt = this.db.prepare(`
      UPDATE formations
      SET name = ?, players_json = ?, tactical_summary_json = ?, updated_at = ?
      WHERE id = ?
    `);
    stmt.run(
      nextName,
      JSON.stringify(input.players),
      JSON.stringify(tacticalBreakdown),
      now,
      id
    );

    return {
      id,
      name: nextName,
      players: input.players,
      tacticalBreakdown,
      createdAt: existing.createdAt,
      updatedAt: now,
    };
  }

  delete(id: string): boolean {
    const stmt = this.db.prepare('DELETE FROM formations WHERE id = ?');
    const result = stmt.run(id);
    return Number(result.changes) > 0;
  }
}
