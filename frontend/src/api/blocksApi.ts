import type {
  BenchPlayerSlot,
  BlockScreenshotRecord,
  CoachChatMessage,
  CoachChatResponse,
  ExtractedScreenshotEntry,
  MatchBlockDetail,
  MatchBlockListItem,
  MatchLogInput,
  MatchLogRecord,
  PlayerSlot,
  ScreenshotScope,
  ScreenshotScreenType,
  TacticalAnalysisReport,
  TeamTacticsConfig,
} from '../types/formation';
import { API_BASE, requestJson } from './http';

export function getScreenshotImageUrl(blockId: string, screenshotId: string): string {
  return `${API_BASE}/blocks/${encodeURIComponent(blockId)}/screenshots/${encodeURIComponent(screenshotId)}/image`;
}

export async function fetchBlocks(): Promise<MatchBlockListItem[]> {
  const data = await requestJson<{ blocks: MatchBlockListItem[] }>('/blocks');
  return data.blocks;
}

export async function fetchBlockDetail(id: string): Promise<MatchBlockDetail> {
  const data = await requestJson<{ block: MatchBlockDetail }>(
    `/blocks/${encodeURIComponent(id)}`
  );
  return data.block;
}

export async function createMatchBlock(payload: {
  formationId?: string;
  formationName: string;
  name: string;
  targetMatches?: number;
  notes?: string;
  players: PlayerSlot[];
  bench?: BenchPlayerSlot[];
  fluidFormationEnabled?: boolean;
  teamTactics?: TeamTacticsConfig;
}): Promise<MatchBlockDetail> {
  const data = await requestJson<{ block: MatchBlockDetail }>('/blocks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.block;
}

export async function syncBlockTactics(
  blockId: string,
  payload: {
    formationId?: string;
    formationName?: string;
    players: PlayerSlot[];
    bench?: BenchPlayerSlot[];
    fluidFormationEnabled?: boolean;
    teamTactics?: TeamTacticsConfig;
  }
): Promise<MatchBlockDetail> {
  const data = await requestJson<{ block: MatchBlockDetail }>(
    `/blocks/${encodeURIComponent(blockId)}/tactics`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return data.block;
}

export async function deleteMatchBlock(id: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/blocks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function logMatchInBlock(
  blockId: string,
  payload: MatchLogInput
): Promise<{ match: MatchLogRecord; blockCompleted: boolean; block: MatchBlockDetail }> {
  return requestJson<{ match: MatchLogRecord; blockCompleted: boolean; block: MatchBlockDetail }>(
    `/blocks/${encodeURIComponent(blockId)}/matches`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function updateMatchInBlock(
  blockId: string,
  matchId: string,
  payload: MatchLogInput
): Promise<{ match: MatchLogRecord; block: MatchBlockDetail }> {
  return requestJson<{ match: MatchLogRecord; block: MatchBlockDetail }>(
    `/blocks/${encodeURIComponent(blockId)}/matches/${encodeURIComponent(matchId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteMatchInBlock(
  blockId: string,
  matchId: string
): Promise<{ deleted: boolean; block: MatchBlockDetail }> {
  return requestJson<{ deleted: boolean; block: MatchBlockDetail }>(
    `/blocks/${encodeURIComponent(blockId)}/matches/${encodeURIComponent(matchId)}`,
    {
      method: 'DELETE',
    }
  );
}

export async function uploadBlockScreenshots(
  blockId: string,
  files: Array<{ slotIndex: number; file: File }>,
  options?: { maxSlots?: number; matchNumber?: number | null; autoExtract?: boolean }
): Promise<{ screenshots: BlockScreenshotRecord[]; block: MatchBlockDetail | null }> {
  const formData = new FormData();
  for (const item of files) {
    formData.append(`slot${item.slotIndex}`, item.file, item.file.name);
  }
  const params = new URLSearchParams();
  if (options?.maxSlots) params.set('maxSlots', String(options.maxSlots));
  if (options?.matchNumber) params.set('matchNumber', String(options.matchNumber));
  if (options?.autoExtract === false) params.set('autoExtract', 'false');
  const qs = params.toString();
  return requestJson<{ screenshots: BlockScreenshotRecord[]; block: MatchBlockDetail | null }>(
    `/blocks/${encodeURIComponent(blockId)}/screenshots${qs ? `?${qs}` : ''}`,
    {
      method: 'POST',
      body: formData,
    }
  );
}

export async function extractBlockScreenshots(
  blockId: string,
  screenshotId?: string
): Promise<{ extractedCount: number; screenshots: BlockScreenshotRecord[]; block: MatchBlockDetail | null }> {
  return requestJson<{
    extractedCount: number;
    screenshots: BlockScreenshotRecord[];
    block: MatchBlockDetail | null;
  }>(`/blocks/${encodeURIComponent(blockId)}/screenshots/extract`, {
    method: 'POST',
    body: JSON.stringify(screenshotId ? { screenshotId } : {}),
  });
}

export async function updateBlockScreenshot(
  blockId: string,
  screenshotId: string,
  payload: {
    screenType?: ScreenshotScreenType;
    screenTitle?: string;
    scope?: ScreenshotScope;
    matchNumber?: number | null;
    confidence?: 'high' | 'medium' | 'low';
    entries?: ExtractedScreenshotEntry[];
    divisionBenchmarks?: string[];
    extractedMetrics?: Record<string, unknown>;
    discrepancies?: string[];
    clarificationQuestions?: string[];
    userConfirmed?: boolean;
  }
): Promise<{ screenshot: BlockScreenshotRecord; block: MatchBlockDetail | null }> {
  return requestJson<{ screenshot: BlockScreenshotRecord; block: MatchBlockDetail | null }>(
    `/blocks/${encodeURIComponent(blockId)}/screenshots/${encodeURIComponent(screenshotId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export async function analyzeMatchBlock(
  blockId: string,
  payload: {
    previousBlockId?: string;
    focus?: string;
    preliminary?: boolean;
    customPrompt?: string;
    promptId?: string;
    promptName?: string;
  }
): Promise<TacticalAnalysisReport> {
  const data = await requestJson<{ analysis: TacticalAnalysisReport }>(
    `/blocks/${encodeURIComponent(blockId)}/analyze`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return data.analysis;
}

export async function askBlockAiCoach(
  blockId: string,
  payload: {
    message: string;
    history?: Array<Pick<CoachChatMessage, 'role' | 'content' | 'attachments'>>;
    files?: File[];
  }
): Promise<CoachChatResponse> {
  const cleanHistory = payload.history?.map((msg) => ({
    role: msg.role,
    content: msg.content,
    ...(msg.attachments && msg.attachments.length > 0
      ? {
          attachments: msg.attachments.map((att) => ({
            name: att.name,
            mimeType: att.mimeType,
            sizeBytes: att.sizeBytes,
            isImage: att.isImage,
          })),
        }
      : {}),
  }));

  if (payload.files && payload.files.length > 0) {
    const formData = new FormData();
    formData.append('message', payload.message);
    if (cleanHistory && cleanHistory.length > 0) {
      formData.append('history', JSON.stringify(cleanHistory));
    }
    for (const file of payload.files) {
      formData.append('files', file, file.name);
    }
    return requestJson<CoachChatResponse>(
      `/blocks/${encodeURIComponent(blockId)}/coach`,
      {
        method: 'POST',
        body: formData,
      }
    );
  }

  return requestJson<CoachChatResponse>(
    `/blocks/${encodeURIComponent(blockId)}/coach`,
    {
      method: 'POST',
      body: JSON.stringify({
        message: payload.message,
        history: cleanHistory,
      }),
    }
  );
}
