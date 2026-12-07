import type { FastifyInstance } from 'fastify';
import type { ServerConfig } from '../config.js';
import type { SqlDatabase } from '../db/database.js';
import type { ScreenshotStorageService } from '../services/screenshotStorageService.js';

export function registerHealthRoutes(
  app: FastifyInstance,
  db: SqlDatabase,
  storage: ScreenshotStorageService,
  config: ServerConfig
): void {
  app.get('/', async () => {
    return {
      service: 'pitchlab-api',
      status: 'ok',
      docs: '/api/health',
    };
  });

  app.get('/api/health', async () => {
    const row = await db.queryOne<{ ok: number }>('SELECT 1 AS ok');
    return {
      status: Number(row?.ok) === 1 ? 'ok' : 'error',
      service: 'pitchlab-api',
      dbDriver: db.dialect,
      storageDriver: storage.driver,
      aiProvider: config.geminiApiKey ? 'gemini' : 'heuristic',
      timestamp: new Date().toISOString(),
    };
  });
}
