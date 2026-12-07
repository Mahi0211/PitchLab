import type { FormationMap } from '../types/formation';

export const STORAGE_KEY = 'efootball_custom_formations_v1';

export function loadCustomFormations(): FormationMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as FormationMap;
  } catch {
    return {};
  }
}

export function persistCustomFormations(formations: FormationMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(formations));
  } catch {
    // Sandboxed preview fallback: keep custom formations in memory.
  }
}
