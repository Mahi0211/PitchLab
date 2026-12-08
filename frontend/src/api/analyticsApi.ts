import type { CompareBlocksResponse, TacticalMemoryQueryResult } from '../types/formation';
import { requestJson } from './http';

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
