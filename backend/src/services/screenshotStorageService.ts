import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ServerConfig } from '../config.js';

export interface ScreenshotStorageService {
  readonly driver: 'supabase' | 'local';
  saveScreenshot(params: {
    blockId: string;
    slotIndex: number;
    ext: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<string>;
  readScreenshot(storagePath: string): Promise<Buffer>;
  deleteScreenshot(storagePath: string): Promise<void>;
}

const SUPABASE_PATH_PREFIX = 'supabase://';

export function createScreenshotStorage(config: ServerConfig): ScreenshotStorageService {
  if (config.supabaseUrl && config.supabaseServiceRoleKey) {
    const client: SupabaseClient = createClient(
      config.supabaseUrl,
      config.supabaseServiceRoleKey,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    const defaultBucket = config.supabaseStorageBucket;

    return {
      driver: 'supabase',

      async saveScreenshot({ blockId, slotIndex, ext, mimeType, buffer }) {
        const objectPath = `${blockId}/slot-${slotIndex}-${crypto.randomUUID().slice(0, 6)}.${ext}`;
        const { error } = await client.storage.from(defaultBucket).upload(objectPath, buffer, {
          contentType: mimeType,
          upsert: true,
        });
        if (error) {
          throw new Error(`Supabase Storage upload failed: ${error.message}`);
        }
        return `${SUPABASE_PATH_PREFIX}${defaultBucket}/${objectPath}`;
      },

      async readScreenshot(storagePath) {
        if (!storagePath.startsWith(SUPABASE_PATH_PREFIX)) {
          return fs.readFile(storagePath);
        }
        const withoutPrefix = storagePath.slice(SUPABASE_PATH_PREFIX.length);
        const slashIdx = withoutPrefix.indexOf('/');
        const bucket = withoutPrefix.slice(0, slashIdx);
        const objectPath = withoutPrefix.slice(slashIdx + 1);
        const { data, error } = await client.storage.from(bucket).download(objectPath);
        if (error || !data) {
          throw new Error(`Supabase Storage download failed: ${error?.message || 'empty body'}`);
        }
        return Buffer.from(await data.arrayBuffer());
      },

      async deleteScreenshot(storagePath) {
        if (!storagePath.startsWith(SUPABASE_PATH_PREFIX)) {
          await fs.rm(storagePath, { force: true });
          return;
        }
        const withoutPrefix = storagePath.slice(SUPABASE_PATH_PREFIX.length);
        const slashIdx = withoutPrefix.indexOf('/');
        const bucket = withoutPrefix.slice(0, slashIdx);
        const objectPath = withoutPrefix.slice(slashIdx + 1);
        await client.storage.from(bucket).remove([objectPath]);
      },
    };
  }

  return {
    driver: 'local',

    async saveScreenshot({ blockId, slotIndex, ext, buffer }) {
      const blockDir = path.resolve(config.uploadDir, blockId);
      await fs.mkdir(blockDir, { recursive: true });
      const fileName = `slot-${slotIndex}-${crypto.randomUUID().slice(0, 6)}.${ext}`;
      const fullPath = path.join(blockDir, fileName);
      await fs.writeFile(fullPath, buffer);
      return fullPath;
    },

    async readScreenshot(storagePath) {
      return fs.readFile(storagePath);
    },

    async deleteScreenshot(storagePath) {
      await fs.rm(storagePath, { force: true });
    },
  };
}
