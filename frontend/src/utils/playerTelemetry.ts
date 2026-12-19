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
  statText: string;
  icon: 'trophy' | 'medal' | 'assist' | 'mom';
  tone: HonourTone;
}

export function resolveCardTheme(
  stats: {
    goals?: number;
    assists?: number;
    momCount?: number;
    avgRating?: number | null;
    isTopGoalScorer?: boolean;
    isTopAvgRating?: boolean;
    isTopAssister?: boolean;
    isTopMom?: boolean;
  } | null
): HonourTone | null {
  if (!stats) return null;
  if (stats.isTopGoalScorer && (stats.goals ?? 0) > 0) return 'gold';
  if (stats.isTopAvgRating && stats.avgRating !== null && stats.avgRating !== undefined) {
    return 'emerald';
  }
  if (stats.isTopAssister && (stats.assists ?? 0) > 0) return 'sky';
  if (stats.isTopMom && (stats.momCount ?? 0) > 0) return 'violet';
  return null;
}

export function getCardThemeVisuals(tone: HonourTone | null): {
  cardClass: string;
  headerTextClass: string;
  metaTextClass: string;
  numberTextClass: string;
  statSubLabelClass: string;
  dividerClass: string;
  starTextClass: string;
} {
  switch (tone) {
    case 'gold':
      return {
        cardClass:
          'border-amber-400/70 bg-gradient-to-br from-amber-400/18 via-[#191303]/90 to-amber-950/20 shadow-[0_0_24px_rgba(251,191,36,0.22)]',
        headerTextClass: 'text-amber-300 font-bold',
        metaTextClass: 'text-amber-200/80',
        numberTextClass: 'text-amber-300',
        statSubLabelClass: 'text-amber-300/75',
        dividerClass: 'border-amber-400/25',
        starTextClass: 'text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]',
      };
    case 'emerald':
      return {
        cardClass:
          'border-dark-primary/65 bg-gradient-to-br from-emerald-500/16 via-[#071A10]/90 to-emerald-950/20 shadow-[0_0_22px_rgba(26,232,133,0.20)]',
        headerTextClass: 'text-dark-primary font-bold',
        metaTextClass: 'text-emerald-200/80',
        numberTextClass: 'text-dark-primary',
        statSubLabelClass: 'text-dark-primary/75',
        dividerClass: 'border-dark-primary/25',
        starTextClass: 'text-dark-primary drop-shadow-[0_0_8px_rgba(26,232,133,0.7)]',
      };
    case 'sky':
      return {
        cardClass:
          'border-sky-400/65 bg-gradient-to-br from-sky-400/16 via-[#05141E]/90 to-sky-950/20 shadow-[0_0_22px_rgba(56,189,248,0.20)]',
        headerTextClass: 'text-sky-300 font-bold',
        metaTextClass: 'text-sky-200/80',
        numberTextClass: 'text-sky-300',
        statSubLabelClass: 'text-sky-300/75',
        dividerClass: 'border-sky-400/25',
        starTextClass: 'text-sky-400 drop-shadow-[0_0_8px_rgba(56,189,248,0.7)]',
      };
    case 'violet':
      return {
        cardClass:
          'border-violet-400/65 bg-gradient-to-br from-violet-400/16 via-[#12091E]/90 to-violet-950/20 shadow-[0_0_22px_rgba(167,139,250,0.20)]',
        headerTextClass: 'text-violet-300 font-bold',
        metaTextClass: 'text-violet-200/80',
        numberTextClass: 'text-violet-300',
        statSubLabelClass: 'text-violet-300/75',
        dividerClass: 'border-violet-400/25',
        starTextClass: 'text-violet-400 drop-shadow-[0_0_8px_rgba(167,139,250,0.7)]',
      };
    default:
      return {
        cardClass: 'liquid-glass-well border-white/10',
        headerTextClass: 'text-dark-on-surface-variant',
        metaTextClass: 'text-dark-on-surface-variant',
        numberTextClass: '',
        statSubLabelClass: 'text-dark-on-surface-variant',
        dividerClass: 'border-white/10',
        starTextClass: '',
      };
  }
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
      label: 'Highest Goal Scorer · Cur & All Exp',
      statText:
        blockStats!.goals === record.overall.goals
          ? `${record.overall.goals}G`
          : `${blockStats!.goals} / ${record.overall.goals}G`,
      icon: 'trophy',
      tone: 'gold',
    });
  } else if (isExpScorer) {
    badges.push({
      id: 'exp-top-scorer',
      label: 'Highest Goal Scorer in Current Exp',
      statText: `${blockStats!.goals}G`,
      icon: 'trophy',
      tone: 'gold',
    });
  } else if (isAllScorer) {
    badges.push({
      id: 'all-top-scorer',
      label: 'Highest Goal Scorer in All Exp',
      statText: `${record.overall.goals}G`,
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
      label: 'Highest Rated · Cur & All Exp',
      statText:
        blockStats!.avgRating === record.overall.avgRating
          ? record.overall.avgRating!.toFixed(2)
          : `${blockStats!.avgRating!.toFixed(2)} / ${record.overall.avgRating!.toFixed(2)}`,
      icon: 'medal',
      tone: 'emerald',
    });
  } else if (isExpRated) {
    badges.push({
      id: 'exp-top-rated',
      label: 'Highest Rated in Current Exp',
      statText: blockStats!.avgRating!.toFixed(2),
      icon: 'medal',
      tone: 'emerald',
    });
  } else if (isAllRated) {
    badges.push({
      id: 'all-top-rated',
      label: 'Highest Rated in All Exp',
      statText: record.overall.avgRating!.toFixed(2),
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
      label: 'Top Assister · Cur & All Exp',
      statText:
        blockStats!.assists === record.overall.assists
          ? `${record.overall.assists}A`
          : `${blockStats!.assists} / ${record.overall.assists}A`,
      icon: 'assist',
      tone: 'sky',
    });
  } else if (isExpAssist) {
    badges.push({
      id: 'exp-top-assister',
      label: 'Top Assister in Current Exp',
      statText: `${blockStats!.assists}A`,
      icon: 'assist',
      tone: 'sky',
    });
  } else if (isAllAssist) {
    badges.push({
      id: 'all-top-assister',
      label: 'Top Assister in All Exp',
      statText: `${record.overall.assists}A`,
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
      label: 'Most MOM · Cur & All Exp',
      statText: `${record.overall.momCount} MOM`,
      icon: 'mom',
      tone: 'violet',
    });
  } else if (isExpMom) {
    badges.push({
      id: 'exp-top-mom',
      label: 'Most MOM in Current Exp',
      statText: `${blockStats!.momCount} MOM`,
      icon: 'mom',
      tone: 'violet',
    });
  } else if (isAllMom) {
    badges.push({
      id: 'all-top-mom',
      label: 'Most MOM in All Exp',
      statText: `${record.overall.momCount} MOM`,
      icon: 'mom',
      tone: 'violet',
    });
  }

  return badges;
}
