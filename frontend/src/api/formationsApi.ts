import type {
  BenchPlayerSlot,
  FormationDiffSummary,
  FormationMap,
  PlayerSlot,
  SavedFormationRecord,
  TeamTacticsConfig,
} from '../types/formation';
import { requestJson } from './http';

export { ApiError } from './http';

export function recordsToFormationMap(records: readonly SavedFormationRecord[]): FormationMap {
  const map: FormationMap = {};
  for (const record of records) {
    map[record.id] = {
      name: record.name,
      players: record.players,
      bench: record.bench ?? [],
      fluidFormationEnabled: Boolean(record.fluidFormationEnabled),
      teamTactics: record.teamTactics,
      version: record.version,
      parentFormationId: record.parentFormationId,
      notes: record.notes,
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
  bench?: BenchPlayerSlot[];
  fluidFormationEnabled?: boolean;
  teamTactics?: TeamTacticsConfig;
  parentFormationId?: string;
  notes?: string;
}): Promise<SavedFormationRecord> {
  const data = await requestJson<{ formation: SavedFormationRecord }>('/formations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.formation;
}

export async function updateCustomFormation(
  id: string,
  payload: {
    name?: string;
    players: PlayerSlot[];
    bench?: BenchPlayerSlot[];
    fluidFormationEnabled?: boolean;
    teamTactics?: TeamTacticsConfig;
    notes?: string;
  }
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

export async function cloneCustomFormation(
  id: string,
  payload?: { name?: string; notes?: string }
): Promise<SavedFormationRecord> {
  const data = await requestJson<{ formation: SavedFormationRecord }>(
    `/formations/${encodeURIComponent(id)}/clone`,
    {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }
  );
  return data.formation;
}

export async function fetchFormationDiff(
  fromId: string,
  toId: string
): Promise<FormationDiffSummary> {
  const data = await requestJson<{ diff: FormationDiffSummary }>(
    `/formations/${encodeURIComponent(fromId)}/diff/${encodeURIComponent(toId)}`
  );
  return data.diff;
}

export async function deleteCustomFormationById(id: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/formations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
