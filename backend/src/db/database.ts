import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function createDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);

  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS formations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      players_json TEXT NOT NULL,
      tactical_summary_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS match_blocks (
      id TEXT PRIMARY KEY,
      formation_id TEXT REFERENCES formations(id) ON DELETE SET NULL,
      formation_name TEXT NOT NULL,
      name TEXT NOT NULL,
      target_matches INTEGER NOT NULL DEFAULT 10,
      status TEXT NOT NULL DEFAULT 'active',
      notes TEXT NOT NULL DEFAULT '',
      players_json TEXT NOT NULL,
      tactical_summary_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      block_id TEXT NOT NULL REFERENCES match_blocks(id) ON DELETE CASCADE,
      match_number INTEGER NOT NULL,
      opponent TEXT NOT NULL,
      result TEXT NOT NULL,
      goals_for INTEGER NOT NULL,
      goals_against INTEGER NOT NULL,
      possession_pct REAL,
      shots INTEGER,
      shots_on_target INTEGER,
      xg_for REAL,
      xg_against REAL,
      pass_accuracy_pct REAL,
      avg_rating REAL,
      player_ratings_json TEXT NOT NULL DEFAULT '[]',
      scored_goals_json TEXT NOT NULL DEFAULT '[]',
      conceded_goals_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE (block_id, match_number)
    );

    CREATE TABLE IF NOT EXISTS block_screenshots (
      id TEXT PRIMARY KEY,
      block_id TEXT NOT NULL REFERENCES match_blocks(id) ON DELETE CASCADE,
      slot_index INTEGER NOT NULL,
      original_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      extracted_metrics_json TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (block_id, slot_index)
    );

    CREATE TABLE IF NOT EXISTS tactical_analyses (
      id TEXT PRIMARY KEY,
      block_id TEXT NOT NULL REFERENCES match_blocks(id) ON DELETE CASCADE,
      previous_block_id TEXT REFERENCES match_blocks(id) ON DELETE SET NULL,
      provider TEXT NOT NULL,
      summary TEXT NOT NULL,
      strengths_json TEXT NOT NULL,
      weaknesses_json TEXT NOT NULL,
      zone_recommendations_json TEXT NOT NULL,
      comparison_metrics_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_matches_block_id ON matches(block_id);
    CREATE INDEX IF NOT EXISTS idx_screenshots_block_id ON block_screenshots(block_id);
    CREATE INDEX IF NOT EXISTS idx_analyses_block_id ON tactical_analyses(block_id);
  `);

  return db;
}
