import type {
  AiPromptProfile,
  CompareBlocksResponse,
  PlayerTelemetryResponse,
  TacticalMemoryQueryResult,
} from '../types/formation';
import { requestJson } from './http';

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
