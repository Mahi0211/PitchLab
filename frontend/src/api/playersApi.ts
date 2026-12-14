import type { PlayerCatalogRecord } from '../types/formation';
import { API_BASE, requestJson } from './http';

export async function fetchPlayers(params?: {
  q?: string;
  position?: string;
  playstyle?: string;
  limit?: number;
}): Promise<PlayerCatalogRecord[]> {
  const query = new URLSearchParams();
  if (params?.q?.trim()) query.set('q', params.q.trim());
  if (params?.position && params.position !== 'ALL') query.set('position', params.position);
  if (params?.playstyle?.trim()) query.set('playstyle', params.playstyle.trim());
  if (params?.limit) query.set('limit', String(params.limit));
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const data = await requestJson<{ players: PlayerCatalogRecord[] }>(`/players${suffix}`);
  return data.players;
}

export async function createCustomPlayer(payload: {
  name: string;
  naturalPosition: string;
  playablePositions?: string[];
  playerPlaystyle?: string;
  overallRating?: number;
  cardType?: string;
  club?: string;
  nationality?: string;
  skills?: string[];
}): Promise<PlayerCatalogRecord> {
  const data = await requestJson<{ player: PlayerCatalogRecord }>('/players', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.player;
}

export async function extractPlayerCardFromImage(file: File): Promise<{
  extracted: {
    name: string;
    naturalPosition: string;
    playablePositions: string[];
    playerPlaystyle: string;
    overallRating: number;
    cardType: string;
    club: string;
    nationality: string;
    skills: string[];
  };
  modelUsed: string;
}> {
  const formData = new FormData();
  formData.append('card', file, file.name);

  const response = await fetch(`${API_BASE}/players/extract`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({ error: 'Unable to scan card' }));
    throw new Error(errBody.error || `API ${response.status}`);
  }
  return response.json();
}

export async function importPlayersBulk(
  players: Array<{
    name: string;
    naturalPosition: string;
    playablePositions?: string[];
    playerPlaystyle?: string;
    overallRating?: number;
    cardType?: string;
    club?: string;
    skills?: string[];
  }>
): Promise<{ importedCount: number; players: PlayerCatalogRecord[] }> {
  return requestJson<{ importedCount: number; players: PlayerCatalogRecord[] }>('/players/import', {
    method: 'POST',
    body: JSON.stringify({ players }),
  });
}

export async function deleteCustomPlayer(id: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/players/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
