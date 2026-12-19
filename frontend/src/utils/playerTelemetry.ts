import type {
  AssignedPlayerRef,
  PlayerBlockLeaderboardMeta,
  PlayerBlockStats,
  PlayerTelemetryRecord,
  PlayerTelemetryResponse,
} from '../types/formation';

export function normalizeTelemetryName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ø/gi, 'o')
    .toLowerCase()
    .trim();
}

export function findPlayerTelemetryRecord(
  telemetry: PlayerTelemetryResponse | null,
  assigned?: AssignedPlayerRef
): PlayerTelemetryRecord | null {
  if (!telemetry || !assigned) return null;

  if (assigned.playerId) {
    const byId = telemetry.players.find((p) => p.playerId === assigned.playerId);
    if (byId) return byId;
  }

  const norm = assigned.name ? normalizeTelemetryName(assigned.name) : '';
  if (!norm) return null;
  return telemetry.players.find((p) => p.normalizedName === norm) ?? null;
}

export function resolveCurrentExperimentMeta(
  telemetry: PlayerTelemetryResponse | null,
  currentFormationKey: string,
  activeFormationName: string
): PlayerBlockLeaderboardMeta | null {
  if (!telemetry || telemetry.blocksMeta.length === 0) return null;

  const activeNameNorm = normalizeTelemetryName(activeFormationName);

  return (
    telemetry.blocksMeta.find(
      (b) => b.status === 'active' && b.formationId === currentFormationKey
    ) ??
    telemetry.blocksMeta.find(
      (b) => b.status === 'active' && normalizeTelemetryName(b.formationName) === activeNameNorm
    ) ??
    telemetry.blocksMeta.find(
      (b) =>
        b.formationId === currentFormationKey ||
        normalizeTelemetryName(b.formationName) === activeNameNorm
    ) ??
    telemetry.blocksMeta.find((b) => b.status === 'active') ??
    telemetry.blocksMeta[0]
  );
}

export interface PlayerHonourBadge {
  id: string;
  label: string;
  icon: 'trophy' | 'star' | 'assist' | 'mom';
  tone: 'emerald' | 'gold' | 'amber';
}

export function computePlayerHonourTags(
  record: PlayerTelemetryRecord | null,
  blockStats: PlayerBlockStats | null
): PlayerHonourBadge[] {
  if (!record) return [];
  const badges: PlayerHonourBadge[] = [];

  if (blockStats?.isTopGoalScorer && blockStats.goals > 0) {
    badges.push({
      id: 'exp-top-scorer',
      label: `Highest Goal Scorer in Current Exp (${blockStats.goals}G)`,
      icon: 'trophy',
      tone: 'emerald',
    });
    if (record.overall.isTopGoalScorer && record.overall.goals > 0) {
      badges.push({
        id: 'all-top-scorer-also',
        label: `All-Time Top Scorer (${record.overall.goals}G)`,
        icon: 'star',
        tone: 'gold',
      });
    }
  } else if (record.overall.isTopGoalScorer && record.overall.goals > 0) {
    badges.push({
      id: 'all-top-scorer',
      label: `Highest Goal Scorer in All Exp (${record.overall.goals}G)`,
      icon: 'star',
      tone: 'gold',
    });
  }

  if (blockStats?.isTopAssister && blockStats.assists > 0) {
    badges.push({
      id: 'exp-top-assister',
      label: `Top Assister · Current Exp (${blockStats.assists}A)`,
      icon: 'assist',
      tone: 'emerald',
    });
  } else if (record.overall.isTopAssister && record.overall.assists > 0) {
    badges.push({
      id: 'all-top-assister',
      label: `Top Assister in All Exp (${record.overall.assists}A)`,
      icon: 'assist',
      tone: 'amber',
    });
  }

  if (blockStats?.isTopMom && blockStats.momCount > 0) {
    badges.push({
      id: 'exp-top-mom',
      label: `Most MOM · Current Exp (${blockStats.momCount}★)`,
      icon: 'mom',
      tone: 'amber',
    });
  } else if (record.overall.isTopMom && record.overall.momCount > 0) {
    badges.push({
      id: 'all-top-mom',
      label: `Most MOM in All Exp (${record.overall.momCount}★)`,
      icon: 'mom',
      tone: 'gold',
    });
  }

  return badges;
}
