import type { FormationMap, PlayerSlot, SavedFormationRecord } from '../types/formation';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };

  const response = await fetch(`${API_BASE}${url}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let errorMessage = `API ${response.status}: ${response.statusText}`;
    try {
      const payload = (await response.json()) as { error?: string; message?: string };
      errorMessage = payload.message || payload.error || errorMessage;
    } catch {
      // Ignore JSON parse errors on non-JSON error responses.
    }
    throw new ApiError(response.status, errorMessage);
  }

  return (await response.json()) as T;
}

export function recordsToFormationMap(records: readonly SavedFormationRecord[]): FormationMap {
  const map: FormationMap = {};
  for (const record of records) {
    map[record.id] = {
      name: record.name,
      players: record.players,
    };
  }
  return map;
}

export async function fetchCustomFormations(): Promise<FormationMap> {
  const data = await requestJson<{ formations: SavedFormationRecord[] }>('/formations');
  return recordsToFormationMap(data.formations);
}

export async function createCustomFormation(payload: {
  name: string;
  players: PlayerSlot[];
}): Promise<SavedFormationRecord> {
  const data = await requestJson<{ formation: SavedFormationRecord }>('/formations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.formation;
}

export async function updateCustomFormation(
  id: string,
  payload: { name?: string; players: PlayerSlot[] }
): Promise<SavedFormationRecord> {
  const data = await requestJson<{ formation: SavedFormationRecord }>(
    `/formations/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
  return data.formation;
}

export async function deleteCustomFormationById(id: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/formations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
