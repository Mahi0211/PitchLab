import crypto from 'node:crypto';
import { SEED_EFOOTBALL_PLAYERS } from '../data/seedPlayers.js';
import type { SqlDatabase } from '../db/database.js';
import type { PlayerCatalogRecord } from '../domain/types.js';

interface PlayerCatalogRow {
  id: string;
  name: string;
  search_name: string;
  natural_position: string;
  playable_positions_json: string;
  player_playstyle: string;
  overall_rating: number;
  card_type: string;
  club: string;
  nationality: string;
  weak_foot: string;
  skills_json: string;
  pesdb_id: string;
  source: string;
  created_at: string;
  updated_at: string;
}

export function normalizePlayerSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ø/gi, 'o')
    .toLowerCase()
    .trim();
}

function mapPlayerRow(row: PlayerCatalogRow): PlayerCatalogRecord {
  return {
    id: row.id,
    name: row.name,
    naturalPosition: row.natural_position,
    playablePositions: JSON.parse(row.playable_positions_json || '[]') as string[],
    playerPlaystyle: row.player_playstyle ?? '',
    overallRating: Number(row.overall_rating) || 85,
    cardType: row.card_type || 'Standard',
    club: row.club || '',
    nationality: row.nationality || '',
    weakFoot: row.weak_foot || '',
    skills: JSON.parse(row.skills_json || '[]') as string[],
    pesdbId: row.pesdb_id || undefined,
    source: (row.source as PlayerCatalogRecord['source']) || 'custom',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface UpsertPlayerInput {
  id?: string;
  name: string;
  naturalPosition: string;
  playablePositions?: string[];
  playerPlaystyle?: string;
  overallRating?: number;
  cardType?: string;
  club?: string;
  nationality?: string;
  weakFoot?: string;
  skills?: string[];
  pesdbId?: string;
  source?: PlayerCatalogRecord['source'];
}

export class PlayerRepository {
  private seeded = false;

  constructor(private readonly db: SqlDatabase) {}

  async ensureSeeded(): Promise<void> {
    if (this.seeded) return;
    const existingRows = await this.db.queryAll<{ id: string }>(
      "SELECT id FROM player_catalog WHERE source = 'seed'"
    );
    const existingIds = new Set(existingRows.map((r) => r.id));
    const now = new Date().toISOString();

    for (const p of SEED_EFOOTBALL_PLAYERS) {
      if (existingIds.has(p.id)) continue;
      const searchName = normalizePlayerSearchText(
        `${p.name} ${p.club} ${p.playerPlaystyle} ${p.nationality}`
      );
      await this.db.execute(
        `INSERT INTO player_catalog (
          id, name, search_name, natural_position, playable_positions_json,
          player_playstyle, overall_rating, card_type, club, nationality,
          weak_foot, skills_json, pesdb_id, source, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, '', 'seed', $13, $14)`,
        [
          p.id,
          p.name,
          searchName,
          p.naturalPosition,
          JSON.stringify(p.playablePositions),
          p.playerPlaystyle,
          p.overallRating,
          p.cardType,
          p.club,
          p.nationality,
          p.weakFoot,
          JSON.stringify(p.skills),
          now,
          now,
        ]
      );
    }
    this.seeded = true;
  }

  async search(params: {
    q?: string;
    position?: string;
    playstyle?: string;
    limit?: number;
  }): Promise<PlayerCatalogRecord[]> {
    await this.ensureSeeded();

    const rows = await this.db.queryAll<PlayerCatalogRow>(
      'SELECT * FROM player_catalog ORDER BY overall_rating DESC, name ASC'
    );

    const qNorm = params.q ? normalizePlayerSearchText(params.q) : '';
    const posFilter = params.position ? params.position.trim().toUpperCase() : '';
    const styleNorm = params.playstyle ? normalizePlayerSearchText(params.playstyle) : '';
    const limit = Math.max(1, Math.min(200, params.limit ?? 60));

    const mapped = rows.map(mapPlayerRow);
    const filtered = mapped.filter((player) => {
      if (qNorm) {
        const haystack = normalizePlayerSearchText(
          `${player.name} ${player.club} ${player.playerPlaystyle} ${player.cardType} ${player.nationality ?? ''}`
        );
        if (!haystack.includes(qNorm)) {
          return false;
        }
      }
      if (posFilter && posFilter !== 'ALL') {
        const allPos = new Set([
          player.naturalPosition.toUpperCase(),
          ...player.playablePositions.map((p) => p.toUpperCase()),
        ]);
        if (!allPos.has(posFilter)) {
          return false;
        }
      }
      if (styleNorm && !normalizePlayerSearchText(player.playerPlaystyle).includes(styleNorm)) {
        return false;
      }
      return true;
    });

    // Rank natural position matches & exact name prefixes ahead of general matches
    filtered.sort((a, b) => {
      if (posFilter && posFilter !== 'ALL') {
        const aNat = a.naturalPosition.toUpperCase() === posFilter ? 1 : 0;
        const bNat = b.naturalPosition.toUpperCase() === posFilter ? 1 : 0;
        if (aNat !== bNat) return bNat - aNat;
      }
      if (qNorm) {
        const aPrefix = normalizePlayerSearchText(a.name).startsWith(qNorm) ? 1 : 0;
        const bPrefix = normalizePlayerSearchText(b.name).startsWith(qNorm) ? 1 : 0;
        if (aPrefix !== bPrefix) return bPrefix - aPrefix;
      }
      return b.overallRating - a.overallRating;
    });

    return filtered.slice(0, limit);
  }

  async getById(id: string): Promise<PlayerCatalogRecord | null> {
    await this.ensureSeeded();
    const row = await this.db.queryOne<PlayerCatalogRow>(
      'SELECT * FROM player_catalog WHERE id = $1',
      [id]
    );
    return row ? mapPlayerRow(row) : null;
  }

  async create(input: UpsertPlayerInput): Promise<PlayerCatalogRecord> {
    await this.ensureSeeded();
    const now = new Date().toISOString();
    const id = input.id || `plr-${crypto.randomUUID().slice(0, 8)}`;
    const naturalPos = input.naturalPosition.trim().toUpperCase();
    const playable = Array.from(
      new Set([naturalPos, ...(input.playablePositions ?? []).map((p) => p.trim().toUpperCase())])
    );
    const searchName = normalizePlayerSearchText(
      `${input.name} ${input.club ?? ''} ${input.playerPlaystyle ?? ''} ${input.nationality ?? ''}`
    );

    await this.db.execute(
      `INSERT INTO player_catalog (
        id, name, search_name, natural_position, playable_positions_json,
        player_playstyle, overall_rating, card_type, club, nationality,
        weak_foot, skills_json, pesdb_id, source, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
      [
        id,
        input.name.trim(),
        searchName,
        naturalPos,
        JSON.stringify(playable),
        input.playerPlaystyle?.trim() ?? '',
        input.overallRating ?? 85,
        input.cardType?.trim() || 'Standard',
        input.club?.trim() ?? '',
        input.nationality?.trim() ?? '',
        input.weakFoot?.trim() ?? '',
        JSON.stringify(input.skills ?? []),
        input.pesdbId?.trim() ?? '',
        input.source ?? 'custom',
        now,
        now,
      ]
    );

    return (await this.getById(id))!;
  }

  async bulkImport(players: readonly UpsertPlayerInput[]): Promise<PlayerCatalogRecord[]> {
    const created: PlayerCatalogRecord[] = [];
    for (const item of players) {
      created.push(await this.create({ ...item, source: item.source ?? 'imported' }));
    }
    return created;
  }

  async delete(id: string): Promise<boolean> {
    await this.ensureSeeded();
    const res = await this.db.execute(
      "DELETE FROM player_catalog WHERE id = $1 AND source != 'seed'",
      [id]
    );
    return res.changes > 0;
  }
}
