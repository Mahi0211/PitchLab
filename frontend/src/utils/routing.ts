import type { WorkspaceTab } from '../types/formation';

export type ExperimentSubTab = 'matches' | 'flow' | 'screenshots' | 'report' | 'tactics';
export type CompareRouteMode = 'experiments' | 'formations';

export function buildLabUrl(formationKey?: string, search?: URLSearchParams): string {
  const base = formationKey ? `/lab/${encodeURIComponent(formationKey)}` : '/lab';
  const qs = search?.toString();
  return qs ? `${base}?${qs}` : base;
}

export function buildExperimentsUrl(
  blockId?: string | null,
  subTab: ExperimentSubTab = 'matches',
  search?: URLSearchParams
): string {
  const base = blockId
    ? `/experiments/${encodeURIComponent(blockId)}/${subTab}`
    : '/experiments';
  const qs = search?.toString();
  return qs ? `${base}?${qs}` : base;
}

export function buildCompareUrl(
  mode: CompareRouteMode = 'experiments',
  search?: URLSearchParams
): string {
  const base = `/compare/${mode}`;
  const qs = search?.toString();
  return qs ? `${base}?${qs}` : base;
}

export function getWorkspaceTabFromPath(pathname: string): WorkspaceTab {
  if (pathname.startsWith('/experiments')) return 'experiments';
  if (pathname.startsWith('/compare')) return 'analytics';
  if (pathname.startsWith('/intel')) return 'intel';
  if (pathname.startsWith('/memory')) return 'memory';
  return 'lab';
}

export function cloneSearchParams(
  current: URLSearchParams,
  updates: Record<string, string | null | undefined>
): URLSearchParams {
  const next = new URLSearchParams(current);
  for (const [k, v] of Object.entries(updates)) {
    if (v === null || v === undefined || v === '') {
      next.delete(k);
    } else {
      next.set(k, v);
    }
  }
  return next;
}

export function clearOverlayKeys(current: URLSearchParams): URLSearchParams {
  return cloneSearchParams(current, {
    search: null,
    drawer: null,
    modal: null,
    pickerKind: null,
    pickerSlot: null,
    pickerMode: null,
    matchId: null,
    matchTab: null,
    coach: null,
    coachView: null,
    coachSession: null,
    labCoach: null,
    labCoachView: null,
    labCoachSession: null,
    leaderboard: null,
    zone: null,
  });
}
