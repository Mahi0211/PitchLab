import type {
  AiPromptProfile,
  CompareBlocksResponse,
  MatchBlockDetail,
  PlayerTelemetryResponse,
  TacticalMemoryQueryResult,
} from '../types/formation';
import { API_BASE, requestJson } from './http';

export interface AutofilledMatchStats {
  opponent: string | null;
  opponentFormation: string | null;
  goalsFor: number | null;
  goalsAgainst: number | null;
  possessionPct: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  fouls: number | null;
  offsides: number | null;
  corners: number | null;
  freeKicks: number | null;
  totalPasses: number | null;
  successfulPasses: number | null;
  crosses: number | null;
  interceptions: number | null;
  tackles: number | null;
  saves: number | null;
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
  modelUsed: string;
}

export interface OpponentScoutBrief {
  opponentFormation: string;
  opponentPlaystyle: string;
  matchedMatchesCount: number;
  matchScope: 'exact_both' | 'formation_only' | 'playstyle_only' | 'all_history' | 'none';
  record: {
    wins: number;
    draws: number;
    losses: number;
    winRatePct: number;
    avgGoalsFor: number | null;
    avgGoalsAgainst: number | null;
  };
  bestFormation: { name: string; playstyle: string; record: string; winRatePct: number } | null;
  zonesToAttack: number[];
  zonesToProtect: number[];
  topConcedeCauses: string[];
  topBuildUpPatterns: string[];
  headline: string;
  recommendedInstructions: string[];
  pressTrigger: string;
  subPlan: string;
  keyWarnings: string[];
  provider: 'gemini' | 'data_grounded';
  modelUsed?: string;
}

export async function fetchAllBlocksFull(): Promise<MatchBlockDetail[]> {
  const data = await requestJson<{ blocks: MatchBlockDetail[] }>('/analytics/blocks-full');
  return data.blocks;
}

export async function scoutOpponentApi(payload: {
  opponentFormation?: string;
  opponentPlaystyle?: string;
}): Promise<OpponentScoutBrief> {
  const data = await requestJson<{ brief: OpponentScoutBrief }>('/analytics/scout-opponent', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.brief;
}

export async function autofillMatchFromScreenshot(file: File): Promise<AutofilledMatchStats> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API_BASE}/matches/autofill-from-screenshot`, {
    method: 'POST',
    body: form,
  });
  const payload = (await res.json().catch(() => ({}))) as {
    stats?: AutofilledMatchStats;
    error?: string;
  };
  if (!res.ok || !payload.stats) {
    throw new Error(payload.error || `Autofill failed (${res.status})`);
  }
  return payload.stats;
}

export async function fetchPlayerTelemetry(): Promise<PlayerTelemetryResponse> {
  const data = await requestJson<{ telemetry: PlayerTelemetryResponse }>(
    '/analytics/player-telemetry'
  );
  return data.telemetry;
}

export async function fetchBlockComparison(
  blockA: string,
  blockB: string
): Promise<CompareBlocksResponse> {
  const query = new URLSearchParams({ blockA, blockB }).toString();
  const data = await requestJson<{ comparison: CompareBlocksResponse }>(`/compare?${query}`);
  return data.comparison;
}

export async function queryTacticalMemoryApi(question: string): Promise<TacticalMemoryQueryResult> {
  return requestJson<TacticalMemoryQueryResult>('/memory/query', {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}

export async function fetchAiPrompts(): Promise<AiPromptProfile[]> {
  const data = await requestJson<{ prompts: AiPromptProfile[] }>('/prompts');
  return data.prompts;
}

export async function createAiPrompt(payload: {
  name: string;
  systemPrompt: string;
}): Promise<AiPromptProfile> {
  const data = await requestJson<{ prompt: AiPromptProfile }>('/prompts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.prompt;
}

export async function updateAiPrompt(
  id: string,
  payload: { name: string; systemPrompt: string }
): Promise<AiPromptProfile> {
  const data = await requestJson<{ prompt: AiPromptProfile }>(
    `/prompts/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
  return data.prompt;
}

export async function deleteAiPrompt(id: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/prompts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
