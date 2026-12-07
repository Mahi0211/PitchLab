import path from 'node:path';

export interface ServerConfig {
  port: number;
  host: string;
  corsOrigin: string;
  dbPath: string;
  uploadDir: string;
  geminiApiKey: string;
  geminiModel: string;
}

export function loadConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  return {
    port: overrides.port ?? (Number(process.env.PORT) || 4000),
    host: overrides.host ?? (process.env.HOST || '0.0.0.0'),
    corsOrigin: overrides.corsOrigin ?? (process.env.CORS_ORIGIN?.trim() || '*'),
    dbPath:
      overrides.dbPath ??
      (process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'pitchlab.db')),
    uploadDir:
      overrides.uploadDir ??
      (process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'data', 'uploads')),
    geminiApiKey: overrides.geminiApiKey ?? (process.env.GEMINI_API_KEY?.trim() || ''),
    geminiModel:
      overrides.geminiModel ?? (process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash'),
  };
}
