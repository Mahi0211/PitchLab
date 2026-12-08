import path from 'node:path';

export interface ServerConfig {
  port: number;
  host: string;
  corsOrigin: string;
  databaseUrl: string;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  supabaseStorageBucket: string;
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
    databaseUrl: overrides.databaseUrl ?? (process.env.DATABASE_URL?.trim() || ''),
    supabaseUrl:
      overrides.supabaseUrl ??
      (process.env.SUPABASE_URL?.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/$/, '') || ''),
    supabaseServiceRoleKey:
      overrides.supabaseServiceRoleKey ??
      (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || ''),
    supabaseStorageBucket:
      overrides.supabaseStorageBucket ??
      (process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'pitchlab-screenshots'),
    dbPath:
      overrides.dbPath ??
      (process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'pitchlab.db')),
    uploadDir:
      overrides.uploadDir ??
      (process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'data', 'uploads')),
    geminiApiKey: overrides.geminiApiKey ?? (process.env.GEMINI_API_KEY?.trim() || ''),
    geminiModel:
      overrides.geminiModel ?? (process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite'),
  };
}
