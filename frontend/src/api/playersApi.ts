import type { PlayerCatalogRecord, PlayerProgressionData } from '../types/formation';
import { API_BASE, requestJson } from './http';

export function resolvePlayerImageUrl(imageUrl?: string): string | undefined {
  if (!imageUrl) return undefined;
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://') || imageUrl.startsWith('data:')) {
    return imageUrl;
  }
  if (imageUrl.startsWith('/api/')) {
    return `${API_BASE}${imageUrl.slice(4)}`;
  }
  return `${API_BASE}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
}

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
  attackingPlaystyle?: string;
  defendingPlaystyle?: string;
  overallRating?: number;
  cardType?: string;
  club?: string;
  nationality?: string;
  weakFoot?: string;
  heightCm?: number;
  booster?: string;
  attributes?: Record<string, number>;
  progression?: PlayerProgressionData;
  efhubUrl?: string;
  packName?: string;
  skills?: string[];
}): Promise<PlayerCatalogRecord> {
  const data = await requestJson<{ player: PlayerCatalogRecord }>('/players', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.player;
}

export async function updateCustomPlayer(
  id: string,
  payload: {
    name?: string;
    naturalPosition?: string;
    playablePositions?: string[];
    playerPlaystyle?: string;
    attackingPlaystyle?: string;
    defendingPlaystyle?: string;
    overallRating?: number;
    cardType?: string;
    club?: string;
    weakFoot?: string;
    heightCm?: number;
    booster?: string;
    attributes?: Record<string, number>;
    progression?: PlayerProgressionData;
    efhubUrl?: string;
    packName?: string;
    skills?: string[];
  }
): Promise<PlayerCatalogRecord> {
  const data = await requestJson<{ player: PlayerCatalogRecord }>(
    `/players/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return data.player;
}

export async function uploadPlayerCardImage(
  playerId: string,
  file: File
): Promise<PlayerCatalogRecord> {
  const formData = new FormData();
  formData.append('image', file, file.name);
  const response = await fetch(`${API_BASE}/players/${encodeURIComponent(playerId)}/image`, {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    const errBody = await response.json().catch(() => ({ error: 'Unable to upload player image' }));
    throw new Error(errBody.error || `API ${response.status}`);
  }
  const data = (await response.json()) as { player: PlayerCatalogRecord };
  return data.player;
}

export async function deleteCustomPlayer(id: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/players/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
