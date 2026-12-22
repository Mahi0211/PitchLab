import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { resolvePlayerImageUrl } from '../../api/playersApi';
import type { MatchBlockDetail, PlayerRatingEntry } from '../../types/formation';
import { normalizeTelemetryName } from '../../utils/playerTelemetry';
import { cloneSearchParams } from '../../utils/routing';

const MIN_RATING_MATCHES = 5;
const MIN_RATING_MINUTES = 320;
const LEADERBOARD_PARAM = 'leaderboard';

export interface CatalogImageLookup {
  byId: Record<string, string>;
  byName: Record<string, string>;
}

type LeaderCategory = 'top-scorer' | 'top-assists' | 'highest-rated' | 'lowest-rated';
type LeaderTone = 'gold' | 'sky' | 'emerald' | 'rose';

interface PlayerAggregate {
  playerKey: string;
  playerId?: string;
  displayName: string;
  positionCode: string;
  imageUrl?: string;
  goals: number;
  assists: number;
  ratingSum: number;
  ratingCount: number;
  minutesPlayed: number;
  avgRating: number | null;
}

interface LeaderCard {
  id: LeaderCategory;
  label: string;
  drawerTitle: string;
  tabLabel: string;
  playerName: string;
  positionCode: string;
  imageUrl?: string;
  statText: string;
  tiedCount: number;
  tooltip: string;
  tone: LeaderTone;
}

interface ComputedLeaderboards {
  cards: LeaderCard[];
  scorers: PlayerAggregate[];
  assisters: PlayerAggregate[];
  highestQualified: Array<PlayerAggregate & { avgRating: number }>;
  lowestQualified: Array<PlayerAggregate & { avgRating: number }>;
  unqualifiedHighest: Array<PlayerAggregate & { avgRating: number }>;
  unqualifiedLowest: Array<PlayerAggregate & { avgRating: number }>;
}

const CATEGORY_META: Record<
  LeaderCategory,
  {
    tone: LeaderTone;
    drawerTitle: string;
    tabLabel: string;
    emptyText: string;
  }
> = {
  'top-scorer': {
    tone: 'gold',
    drawerTitle: 'Top Goal Scorers',
    tabLabel: 'Scorers',
    emptyText: 'No individual goal scorers recorded in this experiment yet.',
  },
  'top-assists': {
    tone: 'sky',
    drawerTitle: 'Top Assists',
    tabLabel: 'Assists',
    emptyText: 'No individual assists recorded in this experiment yet.',
  },
  'highest-rated': {
    tone: 'emerald',
    drawerTitle: 'Highest Rated Players',
    tabLabel: 'Highest',
    emptyText: `No players meet the minimum ${MIN_RATING_MATCHES} matches and ${MIN_RATING_MINUTES} minutes threshold yet.`,
  },
  'lowest-rated': {
    tone: 'rose',
    drawerTitle: 'Lowest Rated Players',
    tabLabel: 'Lowest',
    emptyText: `No players meet the minimum ${MIN_RATING_MATCHES} matches and ${MIN_RATING_MINUTES} minutes threshold yet.`,
  },
};

const TONE_STYLES: Record<
  LeaderTone,
  {
    labelClass: string;
    avatarBorderClass: string;
    initialsTextClass: string;
    activeTabClass: string;
    rankTopClass: string;
    barClass: string;
    metricClass: string;
  }
> = {
  gold: {
    labelClass: 'text-amber-300',
    avatarBorderClass: 'border-amber-400/40',
    initialsTextClass: 'text-amber-200',
    activeTabClass: 'border-amber-400 text-amber-200',
    rankTopClass: 'bg-amber-400/15 border-amber-400/45 text-amber-200',
    barClass: 'bg-amber-400/75',
    metricClass: 'text-amber-200',
  },
  sky: {
    labelClass: 'text-sky-300',
    avatarBorderClass: 'border-sky-400/40',
    initialsTextClass: 'text-sky-200',
    activeTabClass: 'border-sky-400 text-sky-200',
    rankTopClass: 'bg-sky-400/15 border-sky-400/45 text-sky-200',
    barClass: 'bg-sky-400/75',
    metricClass: 'text-sky-200',
  },
  emerald: {
    labelClass: 'text-dark-primary',
    avatarBorderClass: 'border-dark-primary/40',
    initialsTextClass: 'text-emerald-200',
    activeTabClass: 'border-dark-primary text-dark-primary',
    rankTopClass: 'bg-dark-primary/15 border-dark-primary/45 text-dark-primary',
    barClass: 'bg-dark-primary/80',
    metricClass: 'text-emerald-200',
  },
  rose: {
    labelClass: 'text-rose-300',
    avatarBorderClass: 'border-rose-400/40',
    initialsTextClass: 'text-rose-200',
    activeTabClass: 'border-rose-400 text-rose-200',
    rankTopClass: 'bg-rose-400/15 border-rose-400/45 text-rose-200',
    barClass: 'bg-rose-400/75',
    metricClass: 'text-rose-200',
  },
};

function isLeaderCategory(val: string | null): val is LeaderCategory {
  return (
    val === 'top-scorer' ||
    val === 'top-assists' ||
    val === 'highest-rated' ||
    val === 'lowest-rated'
  );
}

function estimateEntryMinutes(entry: PlayerRatingEntry): number {
  const hasMinOn = typeof entry.minuteOn === 'number' && Number.isFinite(entry.minuteOn);
  const hasMinOff = typeof entry.minuteOff === 'number' && Number.isFinite(entry.minuteOff);
  const startMin = hasMinOn
    ? Math.max(0, Math.min(120, entry.minuteOn!))
    : entry.appearanceRole === 'sub_on'
      ? 60
      : 0;
  const endMin = hasMinOff ? Math.max(startMin, Math.min(120, entry.minuteOff!)) : 90;
  return Math.max(0, endMin - startMin);
}

function getInitials(name: string, fallback: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  if (parts.length === 1 && parts[0].length >= 2) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return fallback.slice(0, 3).toUpperCase() || '?';
}

function resolveSnapshotImage(
  playerId: string | undefined,
  normalizedName: string,
  squadById: Map<string, string>,
  squadByName: Map<string, string>,
  catalogImages?: CatalogImageLookup
): string | undefined {
  const raw =
    (playerId && squadById.get(playerId)) ||
    (playerId && catalogImages?.byId[playerId]) ||
    (normalizedName && squadByName.get(normalizedName)) ||
    (normalizedName && catalogImages?.byName[normalizedName]) ||
    undefined;
  return resolvePlayerImageUrl(raw);
}

function computeExperimentLeaderboards(
  detail: MatchBlockDetail,
  catalogImages?: CatalogImageLookup
): ComputedLeaderboards {
  const slotAssignedMap = new Map<
    number,
    { playerId?: string; name: string; imageUrl?: string; code: string }
  >();
  const squadImgById = new Map<string, string>();
  const squadImgByName = new Map<string, string>();
  const nameToUniqueId = new Map<string, string>();
  const nameCounts = new Map<string, number>();

  const registerNameId = (name?: string, id?: string, imageUrl?: string) => {
    const cleanName = name?.trim();
    const norm = cleanName ? normalizeTelemetryName(cleanName) : '';
    if (id && imageUrl) squadImgById.set(id, imageUrl);
    if (norm && imageUrl) squadImgByName.set(norm, imageUrl);
    if (norm && id) {
      nameCounts.set(norm, (nameCounts.get(norm) ?? 0) + 1);
      nameToUniqueId.set(norm, id);
    }
  };

  for (const slot of detail.players) {
    const a = slot.assignedPlayer;
    if (!a) continue;
    slotAssignedMap.set(slot.id, {
      playerId: a.playerId,
      name: a.name,
      imageUrl: a.imageUrl,
      code: slot.code,
    });
    registerNameId(a.name, a.playerId, a.imageUrl);
  }

  for (const benchSlot of detail.bench) {
    const a = benchSlot.assignedPlayer;
    if (!a) continue;
    registerNameId(a.name, a.playerId, a.imageUrl);
  }

  const buckets = new Map<string, PlayerAggregate>();

  for (const match of detail.matches) {
    for (const entry of match.playerRatings ?? []) {
      const slotFallback = slotAssignedMap.get(entry.slotId);
      const rawName = entry.playerName?.trim() || slotFallback?.name?.trim() || '';
      const normName = rawName ? normalizeTelemetryName(rawName) : '';
      const uniqueCatalogId =
        normName && nameCounts.get(normName) === 1 ? nameToUniqueId.get(normName) : undefined;
      const resolvedId = entry.playerId?.trim() || uniqueCatalogId || slotFallback?.playerId;

      const displayName = rawName || entry.code?.trim() || '';
      if (!resolvedId && !displayName) continue;

      const playerKey = resolvedId
        ? `id:${resolvedId}`
        : `name:${normalizeTelemetryName(displayName)}`;
      let agg = buckets.get(playerKey);
      if (!agg) {
        agg = {
          playerKey,
          playerId: resolvedId,
          displayName: displayName || resolvedId || 'Player',
          positionCode: entry.code?.trim() || slotFallback?.code || '',
          imageUrl: resolveSnapshotImage(
            resolvedId,
            normName,
            squadImgById,
            squadImgByName,
            catalogImages
          ),
          goals: 0,
          assists: 0,
          ratingSum: 0,
          ratingCount: 0,
          minutesPlayed: 0,
          avgRating: null,
        };
        buckets.set(playerKey, agg);
      } else {
        if (!agg.imageUrl) {
          agg.imageUrl = resolveSnapshotImage(
            resolvedId ?? agg.playerId,
            normName,
            squadImgById,
            squadImgByName,
            catalogImages
          );
        }
        if (rawName && agg.displayName === agg.playerId) {
          agg.displayName = rawName;
        }
      }

      agg.goals +=
        typeof entry.goals === 'number' && Number.isFinite(entry.goals) ? entry.goals : 0;
      agg.assists +=
        typeof entry.assists === 'number' && Number.isFinite(entry.assists) ? entry.assists : 0;

      if (typeof entry.rating === 'number' && Number.isFinite(entry.rating)) {
        agg.ratingSum += entry.rating;
        agg.ratingCount += 1;
        agg.minutesPlayed += estimateEntryMinutes(entry);
      }
    }
  }

  const players = Array.from(buckets.values()).map((p) => ({
    ...p,
    avgRating: p.ratingCount > 0 ? Math.round((p.ratingSum / p.ratingCount) * 100) / 100 : null,
  }));

  const scorers = players
    .filter((p) => p.goals > 0)
    .sort(
      (a, b) =>
        b.goals - a.goals ||
        b.assists - a.assists ||
        (b.avgRating ?? 0) - (a.avgRating ?? 0) ||
        a.displayName.localeCompare(b.displayName)
    );

  const assisters = players
    .filter((p) => p.assists > 0)
    .sort(
      (a, b) =>
        b.assists - a.assists ||
        b.goals - a.goals ||
        (b.avgRating ?? 0) - (a.avgRating ?? 0) ||
        a.displayName.localeCompare(b.displayName)
    );

  const allRated = players.filter(
    (p): p is PlayerAggregate & { avgRating: number } => p.avgRating !== null
  );
  const qualified = allRated.filter(
    (p) => p.ratingCount >= MIN_RATING_MATCHES && p.minutesPlayed >= MIN_RATING_MINUTES
  );
  const unqualified = allRated.filter(
    (p) => p.ratingCount < MIN_RATING_MATCHES || p.minutesPlayed < MIN_RATING_MINUTES
  );

  const highestQualified = [...qualified].sort(
    (a, b) =>
      b.avgRating - a.avgRating ||
      b.ratingCount - a.ratingCount ||
      b.minutesPlayed - a.minutesPlayed ||
      b.goals + b.assists - (a.goals + a.assists) ||
      a.displayName.localeCompare(b.displayName)
  );

  const lowestQualified = [...qualified].sort(
    (a, b) =>
      a.avgRating - b.avgRating ||
      b.ratingCount - a.ratingCount ||
      b.minutesPlayed - a.minutesPlayed ||
      a.displayName.localeCompare(b.displayName)
  );

  const unqualifiedHighest = [...unqualified].sort(
    (a, b) =>
      b.avgRating - a.avgRating ||
      b.ratingCount - a.ratingCount ||
      b.minutesPlayed - a.minutesPlayed ||
      a.displayName.localeCompare(b.displayName)
  );

  const unqualifiedLowest = [...unqualified].sort(
    (a, b) =>
      a.avgRating - b.avgRating ||
      b.ratingCount - a.ratingCount ||
      b.minutesPlayed - a.minutesPlayed ||
      a.displayName.localeCompare(b.displayName)
  );

  const cards: LeaderCard[] = [];

  // 1. TOP SCORER
  if (scorers.length > 0) {
    const maxGoals = scorers[0].goals;
    const tied = scorers.filter((p) => p.goals === maxGoals);
    const leader = scorers[0];
    const statLabel = `${leader.goals} ${leader.goals === 1 ? 'Goal' : 'Goals'}`;
    cards.push({
      id: 'top-scorer',
      label: 'Top Scorer',
      drawerTitle: CATEGORY_META['top-scorer'].drawerTitle,
      tabLabel: CATEGORY_META['top-scorer'].tabLabel,
      playerName: leader.displayName,
      positionCode: leader.positionCode,
      imageUrl: leader.imageUrl,
      statText: statLabel,
      tiedCount: tied.length - 1,
      tooltip:
        tied.length > 1
          ? `Tied (${statLabel}): ${tied.map((s) => s.displayName).join(', ')} — click for full list`
          : `${leader.displayName} — ${statLabel} — click for full list`,
      tone: 'gold',
    });
  }

  // 2. TOP ASSISTS
  if (assisters.length > 0) {
    const maxAssists = assisters[0].assists;
    const tied = assisters.filter((p) => p.assists === maxAssists);
    const leader = assisters[0];
    const statLabel = `${leader.assists} ${leader.assists === 1 ? 'Assist' : 'Assists'}`;
    cards.push({
      id: 'top-assists',
      label: 'Top Assists',
      drawerTitle: CATEGORY_META['top-assists'].drawerTitle,
      tabLabel: CATEGORY_META['top-assists'].tabLabel,
      playerName: leader.displayName,
      positionCode: leader.positionCode,
      imageUrl: leader.imageUrl,
      statText: statLabel,
      tiedCount: tied.length - 1,
      tooltip:
        tied.length > 1
          ? `Tied (${statLabel}): ${tied.map((s) => s.displayName).join(', ')} — click for full list`
          : `${leader.displayName} — ${statLabel} — click for full list`,
      tone: 'sky',
    });
  }

  // 3. HIGHEST RATED & 4. LOWEST RATED (must meet 5+ matches AND 320+ minutes)
  if (highestQualified.length > 0) {
    const maxRating = highestQualified[0].avgRating;
    const tiedHigh = highestQualified.filter((p) => p.avgRating === maxRating);
    const highest = highestQualified[0];
    const highStat = `${highest.avgRating.toFixed(2)} Avg`;
    cards.push({
      id: 'highest-rated',
      label: 'Highest Rated',
      drawerTitle: CATEGORY_META['highest-rated'].drawerTitle,
      tabLabel: CATEGORY_META['highest-rated'].tabLabel,
      playerName: highest.displayName,
      positionCode: highest.positionCode,
      imageUrl: highest.imageUrl,
      statText: highStat,
      tiedCount: tiedHigh.length - 1,
      tooltip:
        tiedHigh.length > 1
          ? `Tied (${highStat}, min ${MIN_RATING_MATCHES}M & ${MIN_RATING_MINUTES}'): ${tiedHigh.map((s) => s.displayName).join(', ')} — click for full list`
          : `${highest.displayName} — ${highStat} (${highest.ratingCount}M · ${highest.minutesPlayed}') — click for full list`,
      tone: 'emerald',
    });

    if (lowestQualified.length >= 2) {
      const minRating = lowestQualified[0].avgRating;
      if (minRating < maxRating) {
        const tiedLow = lowestQualified.filter(
          (p) => p.avgRating === minRating && p.playerKey !== highest.playerKey
        );
        if (tiedLow.length > 0) {
          const lowest = tiedLow[0];
          const lowStat = `${lowest.avgRating.toFixed(2)} Avg`;
          cards.push({
            id: 'lowest-rated',
            label: 'Lowest Rated',
            drawerTitle: CATEGORY_META['lowest-rated'].drawerTitle,
            tabLabel: CATEGORY_META['lowest-rated'].tabLabel,
            playerName: lowest.displayName,
            positionCode: lowest.positionCode,
            imageUrl: lowest.imageUrl,
            statText: lowStat,
            tiedCount: tiedLow.length - 1,
            tooltip:
              tiedLow.length > 1
                ? `Tied (${lowStat}, min ${MIN_RATING_MATCHES}M & ${MIN_RATING_MINUTES}'): ${tiedLow.map((s) => s.displayName).join(', ')} — click for full list`
                : `${lowest.displayName} — ${lowStat} (${lowest.ratingCount}M · ${lowest.minutesPlayed}') — click for full list`,
            tone: 'rose',
          });
        }
      }
    }
  }

  return {
    cards,
    scorers,
    assisters,
    highestQualified,
    lowestQualified,
    unqualifiedHighest,
    unqualifiedLowest,
  };
}

function LeaderboardRow({
  rank,
  player,
  category,
  maxMetric,
  dimmed = false,
}: {
  rank?: number;
  player: PlayerAggregate;
  category: LeaderCategory;
  maxMetric: number;
  dimmed?: boolean;
}) {
  const tone = CATEGORY_META[category].tone;
  const style = TONE_STYLES[tone];

  let valueText = '';
  let unitText = '';
  let barPct = 0;

  if (category === 'top-scorer') {
    valueText = String(player.goals);
    unitText = player.goals === 1 ? 'goal' : 'goals';
    barPct = maxMetric > 0 ? Math.min(100, (player.goals / maxMetric) * 100) : 0;
  } else if (category === 'top-assists') {
    valueText = String(player.assists);
    unitText = player.assists === 1 ? 'assist' : 'assists';
    barPct = maxMetric > 0 ? Math.min(100, (player.assists / maxMetric) * 100) : 0;
  } else {
    valueText = player.avgRating !== null ? player.avgRating.toFixed(2) : '—';
    unitText = 'avg';
    barPct =
      player.avgRating !== null ? Math.min(100, Math.max(0, (player.avgRating / 10) * 100)) : 0;
  }

  const isTopRank = !dimmed && rank === 1;

  const avgMinutes =
    player.ratingCount > 0 ? Math.round(player.minutesPlayed / player.ratingCount) : 0;

  return (
    <div
      title={`${player.displayName} — ${player.ratingCount}M · ${player.minutesPlayed}' total (${avgMinutes}'/M avg)`}
      className={`relative shrink-0 overflow-hidden rounded-lg border px-3 py-2.5 flex items-center gap-3 ${
        dimmed
          ? 'bg-white/[0.02] border-white/[0.06] opacity-70'
          : isTopRank
            ? 'liquid-glass border-white/15'
            : 'liquid-glass-well border-white/[0.07]'
      }`}
    >
      {/* Rank Badge */}
      <span
        className={`w-7 h-7 rounded-md border font-mono text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
          dimmed
            ? 'bg-white/[0.03] border-white/10 text-dark-on-surface-variant'
            : isTopRank
              ? style.rankTopClass
              : 'bg-white/[0.04] border-white/10 text-dark-on-surface-variant'
        }`}
      >
        {dimmed || rank === undefined ? '—' : rank}
      </span>

      {/* Avatar */}
      <div
        className={`w-10 h-10 rounded-md overflow-hidden border bg-[#070C0A] shrink-0 flex items-center justify-center ${
          dimmed ? 'border-white/15' : style.avatarBorderClass
        }`}
      >
        {player.imageUrl ? (
          <img
            src={player.imageUrl}
            alt={player.displayName}
            className="w-full h-full object-cover object-top scale-[1.2] origin-[50%_10%]"
          />
        ) : (
          <span
            className={`font-headline text-[11.5px] font-bold tracking-wide ${
              dimmed ? 'text-dark-on-surface-variant' : style.initialsTextClass
            }`}
          >
            {getInitials(player.displayName, player.positionCode)}
          </span>
        )}
      </div>

      {/* Player Meta */}
      <div className="flex flex-col min-w-0 flex-1 gap-0.5">
        <span className="font-headline text-[13.5px] font-bold text-white leading-tight truncate">
          {player.displayName}
        </span>
        <span className="font-mono text-[10px] text-dark-on-surface-variant tabular-nums truncate">
          {[
            player.positionCode || null,
            `${player.ratingCount}M`,
            `${avgMinutes}'/M`,
            category === 'top-scorer' && player.assists > 0 ? `${player.assists}A` : null,
            category === 'top-assists' && player.goals > 0 ? `${player.goals}G` : null,
            (category === 'highest-rated' || category === 'lowest-rated') &&
            (player.goals > 0 || player.assists > 0)
              ? `${player.goals}G ${player.assists}A`
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>

      {/* Metric Value */}
      <div className="flex flex-col items-end shrink-0">
        <span
          className={`font-mono text-[17px] font-bold leading-none tabular-nums ${
            dimmed ? 'text-slate-300' : isTopRank ? style.metricClass : 'text-white'
          }`}
        >
          {valueText}
        </span>
        <span className="font-mono text-[9.5px] uppercase tracking-wider text-dark-on-surface-variant mt-0.5">
          {unitText}
        </span>
      </div>

      {/* Subtle Bottom Progress Bar */}
      {!dimmed && barPct > 0 && (
        <div
          aria-hidden="true"
          className="absolute left-0 right-0 bottom-0 h-[2px] bg-white/[0.04]"
        >
          <div className={`h-full ${style.barClass}`} style={{ width: `${barPct}%` }} />
        </div>
      )}
    </div>
  );
}

export function ExperimentLeadersStrip({
  detail,
  catalogImages,
}: {
  detail: MatchBlockDetail;
  catalogImages?: CatalogImageLookup;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const data = useMemo(
    () => computeExperimentLeaderboards(detail, catalogImages),
    [detail, catalogImages]
  );

  const rawLeaderboard = searchParams.get(LEADERBOARD_PARAM);
  const activeCategory = isLeaderCategory(rawLeaderboard) ? rawLeaderboard : null;

  const closeDrawer = () => {
    setSearchParams(cloneSearchParams(searchParams, { [LEADERBOARD_PARAM]: null }));
  };

  const openCategory = (cat: LeaderCategory) => {
    setSearchParams(
      cloneSearchParams(searchParams, {
        [LEADERBOARD_PARAM]: cat,
        drawer: null,
      })
    );
  };

  useEffect(() => {
    if (!activeCategory) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (data.cards.length === 0) return null;

  const gridColsClass =
    data.cards.length === 1
      ? 'grid-cols-1 sm:max-w-[300px]'
      : data.cards.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : data.cards.length === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';

  const activeMeta = activeCategory ? CATEGORY_META[activeCategory] : null;
  const activeList =
    activeCategory === 'top-scorer'
      ? data.scorers
      : activeCategory === 'top-assists'
        ? data.assisters
        : activeCategory === 'highest-rated'
          ? data.highestQualified
          : activeCategory === 'lowest-rated'
            ? data.lowestQualified
            : [];
  const belowThresholdList =
    activeCategory === 'highest-rated'
      ? data.unqualifiedHighest
      : activeCategory === 'lowest-rated'
        ? data.unqualifiedLowest
        : [];
  const maxMetric =
    activeCategory === 'top-scorer'
      ? data.scorers[0]?.goals ?? 0
      : activeCategory === 'top-assists'
        ? data.assisters[0]?.assists ?? 0
        : 10;

  return (
    <>
      <div
        className={`grid gap-3 ${gridColsClass}`}
        aria-label="Experiment player highlights"
      >
        {data.cards.map((card) => {
          const style = TONE_STYLES[card.tone];
          return (
            <button
              key={card.id}
              type="button"
              title={card.tooltip}
              onClick={() => openCategory(card.id)}
              className="group liquid-glass rounded-lg px-3.5 py-2.5 flex items-center gap-3 min-w-0 w-full text-left hover:brightness-110 transition-all cursor-pointer"
            >
              <div
                className={`w-12 h-12 rounded-md overflow-hidden border bg-[#070C0A] shrink-0 flex items-center justify-center ${style.avatarBorderClass}`}
              >
                {card.imageUrl ? (
                  <img
                    src={card.imageUrl}
                    alt={card.playerName}
                    className="w-full h-full object-cover object-top scale-[1.2] origin-[50%_10%]"
                  />
                ) : (
                  <span
                    className={`font-headline text-[13px] font-bold tracking-wide ${style.initialsTextClass}`}
                  >
                    {getInitials(card.playerName, card.positionCode)}
                  </span>
                )}
              </div>

              <div className="flex flex-col min-w-0 flex-1 gap-0.5">
                <span
                  className={`font-mono text-[10px] font-bold tracking-wider uppercase truncate ${style.labelClass}`}
                >
                  {card.label}
                </span>
                <div className="flex items-baseline gap-1 min-w-0">
                  <span className="font-headline text-[14.5px] font-bold text-white leading-tight truncate">
                    {card.playerName}
                  </span>
                  {card.tiedCount > 0 && (
                    <span className="font-mono text-[10px] text-dark-on-surface-variant shrink-0">
                      +{card.tiedCount}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[11.5px] text-dark-on-surface-variant tabular-nums truncate">
                  {card.statText}
                </span>
              </div>

              <span
                className="material-symbols-outlined text-[16px] text-dark-on-surface-variant/60 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0"
                aria-hidden="true"
              >
                chevron_right
              </span>
            </button>
          );
        })}
      </div>

      {/* Right Slide-Over Leaderboard Drawer */}
      {activeCategory && activeMeta && (
        <div
          className="backdrop-enter fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex justify-end"
          onClick={closeDrawer}
          role="dialog"
          aria-modal="true"
          aria-label={activeMeta.drawerTitle}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="drawer-enter w-full max-w-md liquid-glass-chrome border-l border-white/10 h-full flex flex-col"
          >
            <header className="px-5 py-4 border-b border-dark-outline-variant flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="font-headline text-[16px] font-bold text-white truncate">
                  {activeMeta.drawerTitle}
                </h2>
                <p className="font-mono text-[11px] text-dark-primary truncate">
                  {detail.name} · {detail.summary.matchesPlayed}/{detail.targetMatches} matches
                </p>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close leaderboard drawer"
                className="w-8 h-8 rounded-lg bg-[#141C18] border border-dark-outline-variant text-dark-on-surface-variant hover:text-white inline-flex items-center justify-center shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            {/* Category Switcher Tabs */}
            <nav
              aria-label="Leaderboard categories"
              className={`grid border-b border-dark-outline-variant px-3 shrink-0 ${
                data.cards.length === 1
                  ? 'grid-cols-1'
                  : data.cards.length === 2
                    ? 'grid-cols-2'
                    : data.cards.length === 3
                      ? 'grid-cols-3'
                      : 'grid-cols-4'
              }`}
            >
              {data.cards.map((card) => {
                const isActive = card.id === activeCategory;
                const style = TONE_STYLES[card.tone];
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => openCategory(card.id)}
                    className={`py-2.5 font-label text-[11.5px] font-semibold border-b-2 transition-colors truncate px-1 ${
                      isActive
                        ? style.activeTabClass
                        : 'border-transparent text-dark-on-surface-variant hover:text-white'
                    }`}
                  >
                    {card.tabLabel}
                  </button>
                );
              })}
            </nav>

            {/* Rule Banner for Ratings */}
            {(activeCategory === 'highest-rated' || activeCategory === 'lowest-rated') && (
              <div className="px-5 py-2 border-b border-white/[0.06] bg-white/[0.02] flex items-center gap-2 font-mono text-[10px] text-dark-on-surface-variant shrink-0">
                <span
                  className="material-symbols-outlined text-[14px] text-dark-primary shrink-0"
                  aria-hidden="true"
                >
                  verified
                </span>
                <span>
                  Qualified ranking requires {MIN_RATING_MATCHES}+ matches and{' '}
                  {MIN_RATING_MINUTES}+ minutes played.
                </span>
              </div>
            )}

            {/* Ranked List Body */}
            <div className="flex-1 min-h-0 overflow-y-auto skills-scrollbar p-4 flex flex-col gap-2">
              {activeList.length === 0 ? (
                <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4 font-body text-[12.5px] text-dark-on-surface-variant text-center">
                  {activeMeta.emptyText}
                </div>
              ) : (
                activeList.map((player, idx) => (
                  <LeaderboardRow
                    key={player.playerKey}
                    rank={idx + 1}
                    player={player}
                    category={activeCategory}
                    maxMetric={maxMetric}
                  />
                ))
              )}

              {belowThresholdList.length > 0 && (
                <div className="shrink-0 flex flex-col gap-2 pt-3 mt-1 border-t border-white/[0.08]">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant px-0.5">
                    Below Threshold (&lt; {MIN_RATING_MATCHES}M or &lt; {MIN_RATING_MINUTES}&apos;)
                  </span>
                  {belowThresholdList.map((player) => (
                    <LeaderboardRow
                      key={`unq-${player.playerKey}`}
                      player={player}
                      category={activeCategory}
                      maxMetric={maxMetric}
                      dimmed
                    />
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
