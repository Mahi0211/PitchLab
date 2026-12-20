import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import { loadConfig, type ServerConfig } from './config.js';
import { createDatabase } from './db/database.js';
import { BlockRepository } from './repositories/blockRepo.js';
import { CoachChatRepository } from './repositories/coachChatRepo.js';
import { FormationCoachRepository } from './repositories/formationCoachRepo.js';
import { FormationRepository } from './repositories/formationRepo.js';
import { PlayerRepository } from './repositories/playerRepo.js';
import { PromptRepository } from './repositories/promptRepo.js';
import { registerAnalyticsRoutes } from './routes/analytics.js';
import { registerBlockRoutes } from './routes/blocks.js';
import { registerFormationCoachRoutes } from './routes/formationCoach.js';
import { registerFormationRoutes } from './routes/formations.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerPlayerRoutes } from './routes/players.js';
import { createScreenshotStorage } from './services/screenshotStorageService.js';

function resolveCorsOrigin(corsOrigin: string): boolean | string[] {
  if (!corsOrigin || corsOrigin === '*') {
    return true;
  }
  const list = corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return list.length > 0 ? list : true;
}

export async function buildApp(configOverrides: Partial<ServerConfig> = {}): Promise<FastifyInstance> {
  const config = loadConfig(configOverrides);
  const db = await createDatabase(config);
  const storageService = createScreenshotStorage(config);

  const formationRepo = new FormationRepository(db);
  const blockRepo = new BlockRepository(db);
  const coachChatRepo = new CoachChatRepository(db);
  const formationCoachRepo = new FormationCoachRepository(db);
  const promptRepo = new PromptRepository(db);
  const playerRepo = new PlayerRepository(db);

  const app = Fastify({
    logger: config.dbPath === ':memory:' && !config.databaseUrl ? false : { level: 'info' },
  });

  await app.register(cors, {
    origin: resolveCorsOrigin(config.corsOrigin),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await app.register(multipart, {
    limits: {
      files: 12,
      fileSize: 10 * 1024 * 1024,
    },
  });

  registerHealthRoutes(app, db, storageService, config);
  registerFormationRoutes(app, formationRepo);
  registerBlockRoutes(app, blockRepo, coachChatRepo, promptRepo, storageService, config);
  registerAnalyticsRoutes(app, blockRepo, formationRepo, promptRepo, config);
  registerFormationCoachRoutes(app, blockRepo, playerRepo, formationCoachRepo, config);
  registerPlayerRoutes(app, playerRepo, storageService);

  app.addHook('onClose', async () => {
    await db.close();
  });

  return app;
}
