import type {
  MatchBlockDetail,
  MatchBlockListItem,
  PlayerSlot,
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
