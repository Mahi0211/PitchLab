import type {
  BlockScreenshotRecord,
  MatchBlockDetail,
  MatchBlockListItem,
  MatchLogInput,
  MatchLogRecord,
  PlayerSlot,
  ScreenshotScreenType,
  TacticalAnalysisReport,
  TeamTacticsConfig,
} from '../types/formation';
import { requestJson } from './http';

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
  teamTactics?: TeamTacticsConfig;
}): Promise<MatchBlockDetail> {
  const data = await requestJson<{ block: MatchBlockDetail }>('/blocks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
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
  files: Array<{ slotIndex: number; file: File }>
): Promise<{ screenshots: BlockScreenshotRecord[]; block: MatchBlockDetail | null }> {
  const formData = new FormData();
  for (const item of files) {
    formData.append(`slot${item.slotIndex}`, item.file, item.file.name);
  }
  return requestJson<{ screenshots: BlockScreenshotRecord[]; block: MatchBlockDetail | null }>(
    `/blocks/${encodeURIComponent(blockId)}/screenshots`,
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
    confidence?: 'high' | 'medium' | 'low';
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
  payload: { previousBlockId?: string; focus?: string; preliminary?: boolean }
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
