import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import pg from 'pg';
import type { ServerConfig } from '../config.js';

export interface SqlDatabase {
  readonly dialect: 'postgres' | 'sqlite';
  queryAll<T>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<{ changes: number }>;
  close(): Promise<void>;
}

function compileSqliteStatement(
  sql: string,
  params: unknown[]
): { sqliteSql: string; orderedParams: SQLInputValue[] } {
  const orderedParams: SQLInputValue[] = [];
  const sqliteSql = sql.replace(/\$(\d+)/g, (_, idxText: string) => {
    const val = params[Number(idxText) - 1];
    orderedParams.push((val === undefined ? null : val) as SQLInputValue);
    return '?';
  });
  return { sqliteSql, orderedParams };
}

class SqliteSqlDatabase implements SqlDatabase {
  readonly dialect = 'sqlite' as const;
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    if (dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.db.exec('PRAGMA foreign_keys = ON;');
  }

  async queryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const { sqliteSql, orderedParams } = compileSqliteStatement(sql, params);
    return this.db.prepare(sqliteSql).all(...orderedParams) as unknown as T[];
  }

  async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
    const { sqliteSql, orderedParams } = compileSqliteStatement(sql, params);
    const row = this.db.prepare(sqliteSql).get(...orderedParams) as unknown as T | undefined;
    return row ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    if (params.length === 0 && !/\$\d+/.test(sql)) {
      this.db.exec(sql);
      return { changes: 0 };
    }
    const { sqliteSql, orderedParams } = compileSqliteStatement(sql, params);
    const res = this.db.prepare(sqliteSql).run(...orderedParams);
    return { changes: Number(res.changes) };
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

class PostgresSqlDatabase implements SqlDatabase {
  readonly dialect = 'postgres' as const;
  private readonly pool: pg.Pool;

  constructor(connectionString: string) {
    const isLocal =
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
    this.pool = new pg.Pool({
      connectionString,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 10,
    });
  }

  async queryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const res = await this.pool.query(sql, params);
    return res.rows as T[];
  }

  async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
    const res = await this.pool.query(sql, params);
    return (res.rows[0] as T | undefined) ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    const res = await this.pool.query(sql, params);
    return { changes: res.rowCount ?? 0 };
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

async function ensureColumn(
  db: SqlDatabase,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  if (db.dialect === 'postgres') {
    await db.execute(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${definition}`);
    return;
  }

  const cols = await db.queryAll<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!cols.some((c) => c.name === column)) {
    await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function initSchema(db: SqlDatabase): Promise<void> {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS formations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      parent_formation_id TEXT,
      notes TEXT NOT NULL DEFAULT '',
      players_json TEXT NOT NULL,
      team_tactics_json TEXT NOT NULL DEFAULT '{}',
      tactical_summary_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS match_blocks (
      id TEXT PRIMARY KEY,
      formation_id TEXT REFERENCES formations(id) ON DELETE SET NULL,
      formation_name TEXT NOT NULL,
      name TEXT NOT NULL,
      target_matches INTEGER NOT NULL DEFAULT 10,
      status TEXT NOT NULL DEFAULT 'active',
      notes TEXT NOT NULL DEFAULT '',
      players_json TEXT NOT NULL,
      team_tactics_json TEXT NOT NULL DEFAULT '{}',
      tactical_summary_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      completed_at TEXT
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      block_id TEXT NOT NULL REFERENCES match_blocks(id) ON DELETE CASCADE,
      match_number INTEGER NOT NULL,
      opponent TEXT NOT NULL,
      opponent_formation TEXT NOT NULL DEFAULT '',
      opponent_approach TEXT NOT NULL DEFAULT '',
      result TEXT NOT NULL,
      goals_for INTEGER NOT NULL,
      goals_against INTEGER NOT NULL,
      possession_pct DOUBLE PRECISION,
      shots INTEGER,
      shots_on_target INTEGER,
      xg_for DOUBLE PRECISION,
      xg_against DOUBLE PRECISION,
      total_passes INTEGER,
      successful_passes INTEGER,
      pass_accuracy_pct DOUBLE PRECISION,
      tackles INTEGER,
      interceptions INTEGER,
      clearances INTEGER,
      crosses INTEGER,
      corners INTEGER,
      fouls INTEGER,
      offsides INTEGER,
      free_kicks INTEGER,
      saves INTEGER,
      avg_rating DOUBLE PRECISION,
      player_ratings_json TEXT NOT NULL DEFAULT '[]',
      scored_goals_json TEXT NOT NULL DEFAULT '[]',
      conceded_goals_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      completeness_score INTEGER NOT NULL DEFAULT 0,
      missing_fields_json TEXT NOT NULL DEFAULT '[]',
      match_end_type TEXT NOT NULL DEFAULT 'full_time',
      ended_at_minute INTEGER,
      created_at TEXT NOT NULL,
      UNIQUE (block_id, match_number)
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS block_screenshots (
      id TEXT PRIMARY KEY,
      block_id TEXT NOT NULL REFERENCES match_blocks(id) ON DELETE CASCADE,
      slot_index INTEGER NOT NULL,
      original_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      screen_type TEXT NOT NULL DEFAULT 'unknown',
      screen_title TEXT NOT NULL DEFAULT '',
      scope TEXT NOT NULL DEFAULT 'last_10_matches',
      match_number INTEGER,
      confidence TEXT,
      entries_json TEXT NOT NULL DEFAULT '[]',
      division_benchmarks_json TEXT NOT NULL DEFAULT '[]',
      extracted_metrics_json TEXT,
      discrepancies_json TEXT NOT NULL DEFAULT '[]',
      clarification_questions_json TEXT NOT NULL DEFAULT '[]',
      user_confirmed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (block_id, slot_index)
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS tactical_analyses (
      id TEXT PRIMARY KEY,
      block_id TEXT NOT NULL REFERENCES match_blocks(id) ON DELETE CASCADE,
      previous_block_id TEXT REFERENCES match_blocks(id) ON DELETE SET NULL,
      provider TEXT NOT NULL,
      model_used TEXT NOT NULL DEFAULT '',
      provider_reason TEXT NOT NULL DEFAULT '',
      is_preliminary INTEGER NOT NULL DEFAULT 0,
      summary TEXT NOT NULL,
      strengths_json TEXT NOT NULL,
      weaknesses_json TEXT NOT NULL,
      zone_recommendations_json TEXT NOT NULL,
      structured_report_json TEXT,
      comparison_metrics_json TEXT,
      created_at TEXT NOT NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS ai_prompts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      system_prompt TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS player_catalog (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      search_name TEXT NOT NULL,
      natural_position TEXT NOT NULL,
      playable_positions_json TEXT NOT NULL DEFAULT '[]',
      player_playstyle TEXT NOT NULL DEFAULT '',
      attacking_playstyle TEXT NOT NULL DEFAULT '',
      defending_playstyle TEXT NOT NULL DEFAULT '',
      overall_rating INTEGER NOT NULL DEFAULT 85,
      card_type TEXT NOT NULL DEFAULT 'Standard',
      club TEXT NOT NULL DEFAULT '',
      nationality TEXT NOT NULL DEFAULT '',
      weak_foot TEXT NOT NULL DEFAULT '',
      skills_json TEXT NOT NULL DEFAULT '[]',
      image_path TEXT NOT NULL DEFAULT '',
      image_mime_type TEXT NOT NULL DEFAULT '',
      pesdb_id TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'custom',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS coach_chat_sessions (
      id TEXT PRIMARY KEY,
      block_id TEXT NOT NULL REFERENCES match_blocks(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      messages_json TEXT NOT NULL DEFAULT '[]',
      message_count INTEGER NOT NULL DEFAULT 0,
      last_message_preview TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS formation_coach_sessions (
      id TEXT PRIMARY KEY,
      formation_key TEXT NOT NULL DEFAULT '',
      formation_name TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'general',
      messages_json TEXT NOT NULL DEFAULT '[]',
      message_count INTEGER NOT NULL DEFAULT 0,
      last_message_preview TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await db.execute('CREATE INDEX IF NOT EXISTS idx_matches_block_id ON matches(block_id)');
  await db.execute(
    'CREATE INDEX IF NOT EXISTS idx_screenshots_block_id ON block_screenshots(block_id)'
  );
  await db.execute(
    'CREATE INDEX IF NOT EXISTS idx_analyses_block_id ON tactical_analyses(block_id)'
  );
  await db.execute(
    'CREATE INDEX IF NOT EXISTS idx_player_catalog_search ON player_catalog(search_name)'
  );
  await db.execute(
    'CREATE INDEX IF NOT EXISTS idx_coach_sessions_block_id ON coach_chat_sessions(block_id, updated_at DESC)'
  );
  await db.execute(
    'CREATE INDEX IF NOT EXISTS idx_formation_coach_sessions_updated ON formation_coach_sessions(updated_at DESC)'
  );

  // Additive migrations for pre-existing tables
  await ensureColumn(db, 'formations', 'version', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn(db, 'formations', 'parent_formation_id', 'TEXT');
  await ensureColumn(db, 'formations', 'notes', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'formations', 'team_tactics_json', "TEXT NOT NULL DEFAULT '{}'");
  await ensureColumn(db, 'formations', 'bench_json', "TEXT NOT NULL DEFAULT '[]'");
  await ensureColumn(db, 'formations', 'fluid_enabled', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn(db, 'match_blocks', 'team_tactics_json', "TEXT NOT NULL DEFAULT '{}'");
  await ensureColumn(db, 'match_blocks', 'bench_json', "TEXT NOT NULL DEFAULT '[]'");
  await ensureColumn(db, 'match_blocks', 'fluid_enabled', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn(db, 'player_catalog', 'attacking_playstyle', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'player_catalog', 'defending_playstyle', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'player_catalog', 'image_path', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'player_catalog', 'image_mime_type', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'player_catalog', 'height_cm', 'INTEGER');
  await ensureColumn(db, 'player_catalog', 'booster', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'player_catalog', 'attributes_json', "TEXT NOT NULL DEFAULT '{}'");
  await ensureColumn(db, 'player_catalog', 'progression_json', "TEXT NOT NULL DEFAULT '{}'");
  await ensureColumn(db, 'player_catalog', 'efhub_url', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'player_catalog', 'pack_name', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'matches', 'opponent_formation', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'matches', 'opponent_approach', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'matches', 'total_passes', 'INTEGER');
  await ensureColumn(db, 'matches', 'successful_passes', 'INTEGER');
  await ensureColumn(db, 'matches', 'tackles', 'INTEGER');
  await ensureColumn(db, 'matches', 'interceptions', 'INTEGER');
  await ensureColumn(db, 'matches', 'clearances', 'INTEGER');
  await ensureColumn(db, 'matches', 'crosses', 'INTEGER');
  await ensureColumn(db, 'matches', 'corners', 'INTEGER');
  await ensureColumn(db, 'matches', 'fouls', 'INTEGER');
  await ensureColumn(db, 'matches', 'offsides', 'INTEGER');
  await ensureColumn(db, 'matches', 'free_kicks', 'INTEGER');
  await ensureColumn(db, 'matches', 'saves', 'INTEGER');
  await ensureColumn(db, 'matches', 'completeness_score', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn(db, 'matches', 'missing_fields_json', "TEXT NOT NULL DEFAULT '[]'");
  await ensureColumn(db, 'matches', 'match_end_type', "TEXT NOT NULL DEFAULT 'full_time'");
  await ensureColumn(db, 'matches', 'ended_at_minute', 'INTEGER');
  await ensureColumn(db, 'block_screenshots', 'screen_type', "TEXT NOT NULL DEFAULT 'unknown'");
  await ensureColumn(db, 'block_screenshots', 'screen_title', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'block_screenshots', 'scope', "TEXT NOT NULL DEFAULT 'last_10_matches'");
  await ensureColumn(db, 'block_screenshots', 'match_number', 'INTEGER');
  await ensureColumn(db, 'block_screenshots', 'confidence', 'TEXT');
  await ensureColumn(db, 'block_screenshots', 'entries_json', "TEXT NOT NULL DEFAULT '[]'");
  await ensureColumn(
    db,
    'block_screenshots',
    'division_benchmarks_json',
    "TEXT NOT NULL DEFAULT '[]'"
  );
  await ensureColumn(db, 'block_screenshots', 'discrepancies_json', "TEXT NOT NULL DEFAULT '[]'");
  await ensureColumn(
    db,
    'block_screenshots',
    'clarification_questions_json',
    "TEXT NOT NULL DEFAULT '[]'"
  );
  await ensureColumn(db, 'block_screenshots', 'user_confirmed', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn(db, 'block_screenshots', 'updated_at', 'TEXT');
  await ensureColumn(db, 'tactical_analyses', 'is_preliminary', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn(db, 'tactical_analyses', 'structured_report_json', 'TEXT');
  await ensureColumn(db, 'tactical_analyses', 'model_used', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'tactical_analyses', 'provider_reason', "TEXT NOT NULL DEFAULT ''");
}

export async function createDatabase(config: ServerConfig): Promise<SqlDatabase> {
  const db: SqlDatabase = config.databaseUrl
    ? new PostgresSqlDatabase(config.databaseUrl)
    : new SqliteSqlDatabase(config.dbPath);

  await initSchema(db);
  return db;
}
