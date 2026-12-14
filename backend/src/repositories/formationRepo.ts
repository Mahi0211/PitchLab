import crypto from 'node:crypto';
import type { SqlDatabase } from '../db/database.js';
import {
  computeFormationDiff,
  computeTacticalBreakdown,
  normalizePlayers,
  normalizeTeamTactics,
} from '../domain/tactics.js';
import type {
  BenchPlayerSlot,
  FormationDiffSummary,
  PlayerSlot,
  SavedFormationRecord,
  TacticalBreakdown,
  TeamTacticsConfig,
} from '../domain/types.js';

interface FormationRow {
  id: string;
  name: string;
  version: number;
  parent_formation_id: string | null;
  notes: string;
  players_json: string;
  bench_json?: string;
  fluid_enabled?: number;
  team_tactics_json: string;
  tactical_summary_json: string;
  created_at: string;
  updated_at: string;
}

function mapRow(row: FormationRow): SavedFormationRecord {
  const players = normalizePlayers(JSON.parse(row.players_json) as PlayerSlot[]);
  const bench = row.bench_json ? (JSON.parse(row.bench_json) as BenchPlayerSlot[]) : [];
  const rawTactics = row.team_tactics_json
    ? (JSON.parse(row.team_tactics_json) as Partial<TeamTacticsConfig>)
    : {};

  return {
    id: row.id,
    name: row.name,
    version: Number(row.version) || 1,
    parentFormationId: row.parent_formation_id ?? null,
    notes: row.notes ?? '',
    players,
    bench,
    fluidFormationEnabled: Boolean(row.fluid_enabled),
    teamTactics: normalizeTeamTactics(rawTactics),
    tacticalBreakdown: JSON.parse(row.tactical_summary_json) as TacticalBreakdown,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class FormationRepository {
  constructor(private readonly db: SqlDatabase) {}

  async list(): Promise<SavedFormationRecord[]> {
    const rows = await this.db.queryAll<FormationRow>(
      `SELECT id, name, version, parent_formation_id, notes, players_json, bench_json, fluid_enabled,
              team_tactics_json, tactical_summary_json, created_at, updated_at
       FROM formations
       ORDER BY updated_at DESC`
    );
    return rows.map(mapRow);
  }

  async getById(id: string): Promise<SavedFormationRecord | null> {
    const row = await this.db.queryOne<FormationRow>(
      `SELECT id, name, version, parent_formation_id, notes, players_json, bench_json, fluid_enabled,
              team_tactics_json, tactical_summary_json, created_at, updated_at
       FROM formations
       WHERE id = $1`,
      [id]
    );
    return row ? mapRow(row) : null;
  }

  async create(input: {
    name: string;
    players: PlayerSlot[];
    bench?: BenchPlayerSlot[];
    fluidFormationEnabled?: boolean;
    teamTactics?: Partial<TeamTacticsConfig>;
    parentFormationId?: string;
    notes?: string;
  }): Promise<SavedFormationRecord> {
    const now = new Date().toISOString();
    const id = `custom-${crypto.randomUUID().slice(0, 8)}`;
    const normalizedPlayers = normalizePlayers(input.players);
    const bench = input.bench ?? [];
    const fluidFormationEnabled = Boolean(input.fluidFormationEnabled);
    const teamTactics = normalizeTeamTactics(input.teamTactics);
    const tacticalBreakdown = computeTacticalBreakdown(normalizedPlayers);

    let version = 1;
    let parentId: string | null = null;
    if (input.parentFormationId) {
      const parent = await this.getById(input.parentFormationId);
      if (parent) {
        version = parent.version + 1;
        parentId = parent.id;
      }
    }

    await this.db.execute(
      `INSERT INTO formations (
        id, name, version, parent_formation_id, notes,
        players_json, bench_json, fluid_enabled, team_tactics_json, tactical_summary_json, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        id,
        input.name,
        version,
        parentId,
        input.notes ?? '',
        JSON.stringify(normalizedPlayers),
        JSON.stringify(bench),
        fluidFormationEnabled ? 1 : 0,
        JSON.stringify(teamTactics),
        JSON.stringify(tacticalBreakdown),
        now,
        now,
      ]
    );

    return {
      id,
      name: input.name,
      version,
      parentFormationId: parentId,
      notes: input.notes ?? '',
      players: normalizedPlayers,
      bench,
      fluidFormationEnabled,
      teamTactics,
      tacticalBreakdown,
      createdAt: now,
      updatedAt: now,
    };
  }

  async update(
    id: string,
    input: {
      name?: string;
      players: PlayerSlot[];
      bench?: BenchPlayerSlot[];
      fluidFormationEnabled?: boolean;
      teamTactics?: Partial<TeamTacticsConfig>;
      notes?: string;
    }
  ): Promise<SavedFormationRecord | null> {
    const existing = await this.getById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const nextName = input.name ?? existing.name;
    const nextNotes = input.notes ?? existing.notes;
    const normalizedPlayers = normalizePlayers(input.players);
    const nextBench = input.bench !== undefined ? input.bench : existing.bench;
    const nextFluid =
      input.fluidFormationEnabled !== undefined
        ? Boolean(input.fluidFormationEnabled)
        : existing.fluidFormationEnabled;
    const nextTactics = input.teamTactics
      ? normalizeTeamTactics({ ...existing.teamTactics, ...input.teamTactics })
      : existing.teamTactics;
    const tacticalBreakdown = computeTacticalBreakdown(normalizedPlayers);

    await this.db.execute(
      `UPDATE formations
       SET name = $1, notes = $2, players_json = $3, bench_json = $4, fluid_enabled = $5,
           team_tactics_json = $6, tactical_summary_json = $7, updated_at = $8
       WHERE id = $9`,
      [
        nextName,
        nextNotes,
        JSON.stringify(normalizedPlayers),
        JSON.stringify(nextBench),
        nextFluid ? 1 : 0,
        JSON.stringify(nextTactics),
        JSON.stringify(tacticalBreakdown),
        now,
        id,
      ]
    );

    return {
      id,
      name: nextName,
      version: existing.version,
      parentFormationId: existing.parentFormationId,
      notes: nextNotes,
      players: normalizedPlayers,
      bench: nextBench,
      fluidFormationEnabled: nextFluid,
      teamTactics: nextTactics,
      tacticalBreakdown,
      createdAt: existing.createdAt,
      updatedAt: now,
    };
  }

  async clone(
    sourceId: string,
    input: { name?: string; notes?: string }
  ): Promise<SavedFormationRecord | null> {
    const source = await this.getById(sourceId);
    if (!source) return null;

    const nextVersion = source.version + 1;
    const baseName = source.name.replace(/\s+v\d+$/i, '').trim();
    const clonedName = (input.name?.trim() || `${baseName} v${nextVersion}`).slice(0, 48);

    return this.create({
      name: clonedName,
      players: source.players,
      bench: source.bench,
      fluidFormationEnabled: source.fluidFormationEnabled,
      teamTactics: source.teamTactics,
      parentFormationId: source.id,
      notes: input.notes ?? source.notes,
    });
  }

  async diff(fromId: string, toId: string): Promise<FormationDiffSummary | null> {
    const [from, to] = await Promise.all([this.getById(fromId), this.getById(toId)]);
    if (!from || !to) return null;
    return computeFormationDiff({ from, to });
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.db.execute('DELETE FROM formations WHERE id = $1', [id]);
    return result.changes > 0;
  }
}
