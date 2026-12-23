import { resolvePlayerImageUrl } from '../api/playersApi';
import type { CatalogImageLookup } from '../context/PlayerCatalogContext';
import type { MatchBlockDetail, PlayerRatingEntry } from '../types/formation';
import { normalizeTelemetryName } from './playerTelemetry';

export const MIN_RATING_MATCHES = 5;
export const MIN_RATING_MINUTES = 320;

export type LeaderCategory = 'top-scorer' | 'top-assists' | 'highest-rated' | 'lowest-rated';
export type LeaderTone = 'gold' | 'sky' | 'emerald' | 'rose';

export interface PlayerAggregate {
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

export interface LeaderCard {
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
  locked?: boolean;
}

export interface ComputedLeaderboards {
  cards: LeaderCard[];
  scorers: PlayerAggregate[];
  assisters: PlayerAggregate[];
  highestQualified: Array<PlayerAggregate & { avgRating: number }>;
  lowestQualified: Array<PlayerAggregate & { avgRating: number }>;
  unqualifiedHighest: Array<PlayerAggregate & { avgRating: number }>;
  unqualifiedLowest: Array<PlayerAggregate & { avgRating: number }>;
}

export const CATEGORY_META: Record<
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

export function estimateEntryMinutes(entry: PlayerRatingEntry): number {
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

export function computeExperimentLeaderboards(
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
  } else if (unqualifiedHighest.length > 0) {
    const topProgress = [...unqualified].sort(
      (a, b) =>
        Math.min(b.ratingCount, MIN_RATING_MATCHES) -
          Math.min(a.ratingCount, MIN_RATING_MATCHES) ||
        b.minutesPlayed - a.minutesPlayed ||
        b.ratingCount - a.ratingCount
    )[0];
    const progressText = `Best so far: ${topProgress.ratingCount}/${MIN_RATING_MATCHES}M · ${topProgress.minutesPlayed}/${MIN_RATING_MINUTES}'`;
    const unlockTitle = `Unlocks at ${MIN_RATING_MATCHES}M & ${MIN_RATING_MINUTES}'`;

    cards.push({
      id: 'highest-rated',
      label: 'Highest Rated',
      drawerTitle: CATEGORY_META['highest-rated'].drawerTitle,
      tabLabel: CATEGORY_META['highest-rated'].tabLabel,
      playerName: unlockTitle,
      positionCode: '',
      statText: progressText,
      tiedCount: 0,
      tooltip: `Requires ${MIN_RATING_MATCHES}+ matches and ${MIN_RATING_MINUTES}+ minutes (${progressText}) — click to view provisional ratings`,
      tone: 'emerald',
      locked: true,
    });

    if (unqualifiedHighest.length >= 2) {
      cards.push({
        id: 'lowest-rated',
        label: 'Lowest Rated',
        drawerTitle: CATEGORY_META['lowest-rated'].drawerTitle,
        tabLabel: CATEGORY_META['lowest-rated'].tabLabel,
        playerName: unlockTitle,
        positionCode: '',
        statText: progressText,
        tiedCount: 0,
        tooltip: `Requires ${MIN_RATING_MATCHES}+ matches and ${MIN_RATING_MINUTES}+ minutes (${progressText}) — click to view provisional ratings`,
        tone: 'rose',
        locked: true,
      });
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
