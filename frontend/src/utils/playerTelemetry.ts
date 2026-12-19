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

export type HonourTone = 'gold' | 'emerald' | 'sky' | 'violet';

export interface PlayerHonourBadge {
  id: string;
  label: string;
  icon: 'trophy' | 'medal' | 'assist' | 'mom';
  tone: HonourTone;
}

export function getHonourBadgeClasses(tone: HonourTone): string {
  switch (tone) {
    case 'gold':
      return 'bg-amber-400/15 border-amber-400/60 text-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.18)]';
    case 'emerald':
      return 'bg-dark-primary/15 border-dark-primary/55 text-dark-primary shadow-[0_0_14px_rgba(26,232,133,0.16)]';
    case 'sky':
      return 'bg-sky-400/15 border-sky-400/55 text-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.16)]';
    case 'violet':
      return 'bg-violet-400/15 border-violet-400/55 text-violet-300 shadow-[0_0_12px_rgba(167,139,250,0.16)]';
  }
}

export function computePlayerHonourTags(
  record: PlayerTelemetryRecord | null,
  blockStats: PlayerBlockStats | null
): PlayerHonourBadge[] {
  if (!record) return [];
  const badges: PlayerHonourBadge[] = [];

  // 1. Highest Goal Scorer (Gold)
  const isExpScorer = Boolean(blockStats?.isTopGoalScorer && blockStats.goals > 0);
  const isAllScorer = Boolean(record.overall.isTopGoalScorer && record.overall.goals > 0);
  if (isExpScorer && isAllScorer) {
    badges.push({
      id: 'exp-all-top-scorer',
      label:
        blockStats!.goals === record.overall.goals
          ? `Highest Goal Scorer · Cur & All Exp (${record.overall.goals}G)`
          : `Highest Scorer · Cur (${blockStats!.goals}G) & All (${record.overall.goals}G)`,
      icon: 'trophy',
      tone: 'gold',
    });
  } else if (isExpScorer) {
    badges.push({
      id: 'exp-top-scorer',
      label: `Highest Goal Scorer in Current Exp (${blockStats!.goals}G)`,
      icon: 'trophy',
      tone: 'gold',
    });
  } else if (isAllScorer) {
    badges.push({
      id: 'all-top-scorer',
      label: `Highest Goal Scorer in All Exp (${record.overall.goals}G)`,
      icon: 'trophy',
      tone: 'gold',
    });
  }

  // 2. Highest-Rated Player (Emerald)
  const isExpRated = Boolean(blockStats?.isTopAvgRating && blockStats.avgRating !== null);
  const isAllRated = Boolean(record.overall.isTopAvgRating && record.overall.avgRating !== null);
  if (isExpRated && isAllRated) {
    badges.push({
      id: 'exp-all-top-rated',
      label: `Highest Rated · Cur (${blockStats!.avgRating!.toFixed(2)}) & All (${record.overall.avgRating!.toFixed(2)})`,
      icon: 'medal',
      tone: 'emerald',
    });
  } else if (isExpRated) {
    badges.push({
      id: 'exp-top-rated',
      label: `Highest Rated in Current Exp (${blockStats!.avgRating!.toFixed(2)})`,
      icon: 'medal',
      tone: 'emerald',
    });
  } else if (isAllRated) {
    badges.push({
      id: 'all-top-rated',
      label: `Highest Rated in All Exp (${record.overall.avgRating!.toFixed(2)})`,
      icon: 'medal',
      tone: 'emerald',
    });
  }

  // 3. Top Assister (Sky / Cyan)
  const isExpAssist = Boolean(blockStats?.isTopAssister && blockStats.assists > 0);
  const isAllAssist = Boolean(record.overall.isTopAssister && record.overall.assists > 0);
  if (isExpAssist && isAllAssist) {
    badges.push({
      id: 'exp-all-top-assister',
      label: `Top Assister · Cur & All Exp (${record.overall.assists}A)`,
      icon: 'assist',
      tone: 'sky',
    });
  } else if (isExpAssist) {
    badges.push({
      id: 'exp-top-assister',
      label: `Top Assister in Current Exp (${blockStats!.assists}A)`,
      icon: 'assist',
      tone: 'sky',
    });
  } else if (isAllAssist) {
    badges.push({
      id: 'all-top-assister',
      label: `Top Assister in All Exp (${record.overall.assists}A)`,
      icon: 'assist',
      tone: 'sky',
    });
  }

  // 4. Most Man of the Match Awards (Violet)
  const isExpMom = Boolean(blockStats?.isTopMom && blockStats.momCount > 0);
  const isAllMom = Boolean(record.overall.isTopMom && record.overall.momCount > 0);
  if (isExpMom && isAllMom) {
    badges.push({
      id: 'exp-all-top-mom',
      label: `Most MOM · Cur & All Exp (${record.overall.momCount})`,
      icon: 'mom',
      tone: 'violet',
    });
  } else if (isExpMom) {
    badges.push({
      id: 'exp-top-mom',
      label: `Most MOM in Current Exp (${blockStats!.momCount})`,
      icon: 'mom',
      tone: 'violet',
    });
  } else if (isAllMom) {
    badges.push({
      id: 'all-top-mom',
      label: `Most MOM in All Exp (${record.overall.momCount})`,
      icon: 'mom',
      tone: 'violet',
    });
  }

  return badges;
}
