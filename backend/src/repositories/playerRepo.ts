import crypto from 'node:crypto';
import type { SqlDatabase } from '../db/database.js';
import type { PlayerCatalogRecord } from '../domain/types.js';

interface PlayerCatalogRow {
  id: string;
  name: string;
  search_name: string;
  natural_position: string;
  playable_positions_json: string;
  player_playstyle: string;
  attacking_playstyle: string;
  defending_playstyle: string;
  overall_rating: number;
  card_type: string;
  club: string;
  nationality: string;
  weak_foot: string;
  skills_json: string;
  image_path: string;
  image_mime_type: string;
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
  const attackingPlaystyle = row.attacking_playstyle || row.player_playstyle || '';
  const defendingPlaystyle = row.defending_playstyle || '';
  return {
    id: row.id,
    name: row.name,
    naturalPosition: row.natural_position,
    playablePositions: JSON.parse(row.playable_positions_json || '[]') as string[],
    playerPlaystyle: attackingPlaystyle || defendingPlaystyle,
    attackingPlaystyle,
    defendingPlaystyle,
    overallRating: Number(row.overall_rating) || 85,
    cardType: row.card_type || 'Standard',
    club: row.club || '',
    nationality: row.nationality || '',
    weakFoot: row.weak_foot || '',
    skills: JSON.parse(row.skills_json || '[]') as string[],
    imageUrl: row.image_path
      ? `/api/players/${row.id}/image?v=${encodeURIComponent(row.updated_at)}`
      : undefined,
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
  attackingPlaystyle?: string;
  defendingPlaystyle?: string;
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
  private purgedLegacySeeds = false;

  constructor(private readonly db: SqlDatabase) {}

  private async purgeLegacySeededCatalog(): Promise<void> {
    if (this.purgedLegacySeeds) return;
    await this.db.execute("DELETE FROM player_catalog WHERE source = 'seed'");
    this.purgedLegacySeeds = true;
  }

  async search(params: {
    q?: string;
    position?: string;
    playstyle?: string;
    limit?: number;
  }): Promise<PlayerCatalogRecord[]> {
    await this.purgeLegacySeededCatalog();

    const rows = await this.db.queryAll<PlayerCatalogRow>(
      'SELECT * FROM player_catalog ORDER BY updated_at DESC, overall_rating DESC, name ASC'
    );

    const qNorm = params.q ? normalizePlayerSearchText(params.q) : '';
    const posFilter = params.position ? params.position.trim().toUpperCase() : '';
    const styleNorm = params.playstyle ? normalizePlayerSearchText(params.playstyle) : '';
    const limit = Math.max(1, Math.min(200, params.limit ?? 80));

    const mapped = rows.map(mapPlayerRow);
    const filtered = mapped.filter((player) => {
      if (qNorm) {
        const haystack = normalizePlayerSearchText(
          `${player.name} ${player.club} ${player.attackingPlaystyle} ${player.defendingPlaystyle} ${player.cardType} ${player.nationality ?? ''}`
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
      if (styleNorm) {
        const combinedStyle = normalizePlayerSearchText(
          `${player.attackingPlaystyle} ${player.defendingPlaystyle}`
        );
        if (!combinedStyle.includes(styleNorm)) return false;
      }
      return true;
    });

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
    await this.purgeLegacySeededCatalog();
    const row = await this.db.queryOne<PlayerCatalogRow>(
      'SELECT * FROM player_catalog WHERE id = $1',
      [id]
    );
    return row ? mapPlayerRow(row) : null;
  }

  async create(input: UpsertPlayerInput): Promise<PlayerCatalogRecord> {
    await this.purgeLegacySeededCatalog();
    const now = new Date().toISOString();
    const id = input.id || `plr-${crypto.randomUUID().slice(0, 8)}`;
    const naturalPos = input.naturalPosition.trim().toUpperCase();
    const playable = Array.from(
      new Set([naturalPos, ...(input.playablePositions ?? []).map((p) => p.trim().toUpperCase())])
    );
    const attackingPlaystyle = (input.attackingPlaystyle ?? input.playerPlaystyle ?? '').trim();
    const defendingPlaystyle = (input.defendingPlaystyle ?? '').trim();
    const combinedPlaystyle = attackingPlaystyle || defendingPlaystyle;
    const searchName = normalizePlayerSearchText(
      `${input.name} ${input.club ?? ''} ${attackingPlaystyle} ${defendingPlaystyle} ${input.nationality ?? ''}`
    );

    await this.db.execute(
      `INSERT INTO player_catalog (
        id, name, search_name, natural_position, playable_positions_json,
        player_playstyle, attacking_playstyle, defending_playstyle,
        overall_rating, card_type, club, nationality,
        weak_foot, skills_json, image_path, image_mime_type, pesdb_id, source, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, '', '', $15, $16, $17, $18)`,
      [
        id,
        input.name.trim(),
        searchName,
        naturalPos,
        JSON.stringify(playable),
        combinedPlaystyle,
        attackingPlaystyle,
        defendingPlaystyle,
        input.overallRating ?? 88,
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

  async update(
    id: string,
    patch: Partial<UpsertPlayerInput>
  ): Promise<PlayerCatalogRecord | null> {
    await this.purgeLegacySeededCatalog();
    const row = await this.db.queryOne<PlayerCatalogRow>(
      'SELECT * FROM player_catalog WHERE id = $1',
      [id]
    );
    if (!row) return null;

    const now = new Date().toISOString();
    const name = patch.name?.trim() || row.name;
    const naturalPos = patch.naturalPosition?.trim().toUpperCase() || row.natural_position;
    const existingPlayable = JSON.parse(row.playable_positions_json || '[]') as string[];
    const playable = patch.playablePositions
      ? Array.from(
          new Set([naturalPos, ...patch.playablePositions.map((p) => p.trim().toUpperCase())])
        )
      : Array.from(new Set([naturalPos, ...existingPlayable]));

    const attackingPlaystyle =
      patch.attackingPlaystyle !== undefined
        ? patch.attackingPlaystyle.trim()
        : patch.playerPlaystyle !== undefined
          ? patch.playerPlaystyle.trim()
          : row.attacking_playstyle || row.player_playstyle;
    const defendingPlaystyle =
      patch.defendingPlaystyle !== undefined
        ? patch.defendingPlaystyle.trim()
        : row.defending_playstyle;
    const combinedPlaystyle = attackingPlaystyle || defendingPlaystyle;
    const overallRating =
      patch.overallRating !== undefined ? patch.overallRating : Number(row.overall_rating) || 88;
    const cardType = patch.cardType !== undefined ? patch.cardType.trim() : row.card_type;
    const club = patch.club !== undefined ? patch.club.trim() : row.club;
    const nationality =
      patch.nationality !== undefined ? patch.nationality.trim() : row.nationality;
    const skills =
      patch.skills !== undefined ? patch.skills : (JSON.parse(row.skills_json || '[]') as string[]);

    const searchName = normalizePlayerSearchText(
      `${name} ${club} ${attackingPlaystyle} ${defendingPlaystyle} ${nationality}`
    );

    await this.db.execute(
      `UPDATE player_catalog
       SET name = $1,
           search_name = $2,
           natural_position = $3,
           playable_positions_json = $4,
           player_playstyle = $5,
           attacking_playstyle = $6,
           defending_playstyle = $7,
           overall_rating = $8,
           card_type = $9,
           club = $10,
           nationality = $11,
           skills_json = $12,
           updated_at = $13
       WHERE id = $14`,
      [
        name,
        searchName,
        naturalPos,
        JSON.stringify(playable),
        combinedPlaystyle,
        attackingPlaystyle,
        defendingPlaystyle,
        overallRating,
        cardType,
        club,
        nationality,
        JSON.stringify(skills),
        now,
        id,
      ]
    );

    return this.getById(id);
  }

  async setImage(
    id: string,
    imagePath: string,
    imageMimeType: string
  ): Promise<{ player: PlayerCatalogRecord; replacedImagePath: string | null } | null> {
    await this.purgeLegacySeededCatalog();
    const row = await this.db.queryOne<{ id: string; image_path: string }>(
      'SELECT id, image_path FROM player_catalog WHERE id = $1',
      [id]
    );
    if (!row) return null;

    const now = new Date().toISOString();
    await this.db.execute(
      'UPDATE player_catalog SET image_path = $1, image_mime_type = $2, updated_at = $3 WHERE id = $4',
      [imagePath, imageMimeType, now, id]
    );
    const updated = await this.getById(id);
    return {
      player: updated!,
      replacedImagePath: row.image_path && row.image_path !== imagePath ? row.image_path : null,
    };
  }

  async getImage(id: string): Promise<{ imagePath: string; mimeType: string } | null> {
    await this.purgeLegacySeededCatalog();
    const row = await this.db.queryOne<{ image_path: string; image_mime_type: string }>(
      'SELECT image_path, image_mime_type FROM player_catalog WHERE id = $1',
      [id]
    );
    if (!row || !row.image_path) return null;
    return {
      imagePath: row.image_path,
      mimeType: row.image_mime_type || 'image/jpeg',
    };
  }

  async bulkImport(players: readonly UpsertPlayerInput[]): Promise<PlayerCatalogRecord[]> {
    const created: PlayerCatalogRecord[] = [];
    for (const item of players) {
      created.push(await this.create({ ...item, source: item.source ?? 'imported' }));
    }
    return created;
  }

  async delete(id: string): Promise<{ deleted: boolean; imagePath: string | null }> {
    await this.purgeLegacySeededCatalog();
    const row = await this.db.queryOne<{ image_path: string }>(
      'SELECT image_path FROM player_catalog WHERE id = $1',
      [id]
    );
    if (!row) return { deleted: false, imagePath: null };
    const res = await this.db.execute('DELETE FROM player_catalog WHERE id = $1', [id]);
    return {
      deleted: res.changes > 0,
      imagePath: row.image_path || null,
    };
  }
}
