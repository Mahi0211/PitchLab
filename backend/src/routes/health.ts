import type { DatabaseSync } from 'node:sqlite';
import type { FastifyInstance } from 'fastify';
import type { ServerConfig } from '../config.js';

export function registerHealthRoutes(
  app: FastifyInstance,
  db: DatabaseSync,
  config: ServerConfig
): void {
  app.get('/api/health', async () => {
    const row = db.prepare('SELECT 1 AS ok').get() as { ok: number };
    return {
      status: row?.ok === 1 ? 'ok' : 'error',
      service: 'pitchlab-api',
      aiProvider: config.geminiApiKey ? 'gemini' : 'heuristic',
      timestamp: new Date().toISOString(),
    };
  });
}
