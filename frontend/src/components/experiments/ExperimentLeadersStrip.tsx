import { useMemo } from 'react';
import { resolvePlayerImageUrl } from '../../api/playersApi';
import type { MatchBlockDetail, PlayerRatingEntry } from '../../types/formation';
import { normalizeTelemetryName } from '../../utils/playerTelemetry';

const MIN_RATING_MATCHES = 6;
const MIN_RATING_MINUTES = 320;

export interface CatalogImageLookup {
  byId: Record<string, string>;
  byName: Record<string, string>;
}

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

type LeaderTone = 'gold' | 'sky' | 'emerald' | 'rose';

interface LeaderCard {
  id: 'top-scorer' | 'top-assists' | 'highest-rated' | 'lowest-rated';
  label: string;
  playerName: string;
  positionCode: string;
  imageUrl?: string;
  statText: string;
  tiedCount: number;
  tooltip: string;
  tone: LeaderTone;
}

const TONE_STYLES: Record<
  LeaderTone,
  {
    labelClass: string;
    avatarBorderClass: string;
    initialsTextClass: string;
  }
> = {
  gold: {
    labelClass: 'text-amber-300',
    avatarBorderClass: 'border-amber-400/40',
    initialsTextClass: 'text-amber-200',
  },
  sky: {
    labelClass: 'text-sky-300',
    avatarBorderClass: 'border-sky-400/40',
    initialsTextClass: 'text-sky-200',
  },
  emerald: {
    labelClass: 'text-dark-primary',
    avatarBorderClass: 'border-dark-primary/40',
    initialsTextClass: 'text-emerald-200',
  },
  rose: {
    labelClass: 'text-rose-300',
    avatarBorderClass: 'border-rose-400/40',
    initialsTextClass: 'text-rose-200',
  },
};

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

function computeExperimentLeaders(
  detail: MatchBlockDetail,
  catalogImages?: CatalogImageLookup
): LeaderCard[] {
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

      const playerKey = resolvedId ? `id:${resolvedId}` : `name:${normalizeTelemetryName(displayName)}`;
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

      agg.goals += typeof entry.goals === 'number' && Number.isFinite(entry.goals) ? entry.goals : 0;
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

  if (players.length === 0) return [];

  const cards: LeaderCard[] = [];

  // 1. TOP SCORER
  const maxGoals = players.reduce((max, p) => Math.max(max, p.goals), 0);
  if (maxGoals > 0) {
    const scorers = players
      .filter((p) => p.goals === maxGoals)
      .sort(
        (a, b) =>
          b.assists - a.assists ||
          (b.avgRating ?? 0) - (a.avgRating ?? 0) ||
          a.displayName.localeCompare(b.displayName)
      );
    const leader = scorers[0];
    const statLabel = `${leader.goals} ${leader.goals === 1 ? 'Goal' : 'Goals'}`;
    cards.push({
      id: 'top-scorer',
      label: 'Top Scorer',
      playerName: leader.displayName,
      positionCode: leader.positionCode,
      imageUrl: leader.imageUrl,
      statText: statLabel,
      tiedCount: scorers.length - 1,
      tooltip:
        scorers.length > 1
          ? `Tied (${statLabel}): ${scorers.map((s) => s.displayName).join(', ')}`
          : `${leader.displayName} — ${statLabel}`,
      tone: 'gold',
    });
  }

  // 2. TOP ASSISTS
  const maxAssists = players.reduce((max, p) => Math.max(max, p.assists), 0);
  if (maxAssists > 0) {
    const assisters = players
      .filter((p) => p.assists === maxAssists)
      .sort(
        (a, b) =>
          b.goals - a.goals ||
          (b.avgRating ?? 0) - (a.avgRating ?? 0) ||
          a.displayName.localeCompare(b.displayName)
      );
    const leader = assisters[0];
    const statLabel = `${leader.assists} ${leader.assists === 1 ? 'Assist' : 'Assists'}`;
    cards.push({
      id: 'top-assists',
      label: 'Top Assists',
      playerName: leader.displayName,
      positionCode: leader.positionCode,
      imageUrl: leader.imageUrl,
      statText: statLabel,
      tiedCount: assisters.length - 1,
      tooltip:
        assisters.length > 1
          ? `Tied (${statLabel}): ${assisters.map((s) => s.displayName).join(', ')}`
          : `${leader.displayName} — ${statLabel}`,
      tone: 'sky',
    });
  }

  // 3. HIGHEST RATED & 4. LOWEST RATED (must meet 6+ matches AND 320+ minutes)
  const ratedPlayers = players.filter(
    (p): p is PlayerAggregate & { avgRating: number } =>
      p.avgRating !== null &&
      p.ratingCount >= MIN_RATING_MATCHES &&
      p.minutesPlayed >= MIN_RATING_MINUTES
  );

  if (ratedPlayers.length > 0) {
    const maxRating = ratedPlayers.reduce((max, p) => Math.max(max, p.avgRating), -Infinity);
    const topRated = ratedPlayers
      .filter((p) => p.avgRating === maxRating)
      .sort(
        (a, b) =>
          b.ratingCount - a.ratingCount ||
          b.minutesPlayed - a.minutesPlayed ||
          b.goals + b.assists - (a.goals + a.assists) ||
          a.displayName.localeCompare(b.displayName)
      );
    const highest = topRated[0];
    const highStat = `${highest.avgRating.toFixed(2)} Avg`;
    cards.push({
      id: 'highest-rated',
      label: 'Highest Rated',
      playerName: highest.displayName,
      positionCode: highest.positionCode,
      imageUrl: highest.imageUrl,
      statText: highStat,
      tiedCount: topRated.length - 1,
      tooltip:
        topRated.length > 1
          ? `Tied (${highStat}, min ${MIN_RATING_MATCHES}M & ${MIN_RATING_MINUTES}'): ${topRated.map((s) => s.displayName).join(', ')}`
          : `${highest.displayName} — ${highStat} (${highest.ratingCount}M · ${highest.minutesPlayed}')`,
      tone: 'emerald',
    });

    if (ratedPlayers.length >= 2) {
      const minRating = ratedPlayers.reduce((min, p) => Math.min(min, p.avgRating), Infinity);
      if (minRating < maxRating) {
        const lowRated = ratedPlayers
          .filter((p) => p.avgRating === minRating && p.playerKey !== highest.playerKey)
          .sort(
            (a, b) =>
              b.ratingCount - a.ratingCount ||
              b.minutesPlayed - a.minutesPlayed ||
              a.displayName.localeCompare(b.displayName)
          );
        if (lowRated.length > 0) {
          const lowest = lowRated[0];
          const lowStat = `${lowest.avgRating.toFixed(2)} Avg`;
          cards.push({
            id: 'lowest-rated',
            label: 'Lowest Rated',
            playerName: lowest.displayName,
            positionCode: lowest.positionCode,
            imageUrl: lowest.imageUrl,
            statText: lowStat,
            tiedCount: lowRated.length - 1,
            tooltip:
              lowRated.length > 1
                ? `Tied (${lowStat}, min ${MIN_RATING_MATCHES}M & ${MIN_RATING_MINUTES}'): ${lowRated.map((s) => s.displayName).join(', ')}`
                : `${lowest.displayName} — ${lowStat} (${lowest.ratingCount}M · ${lowest.minutesPlayed}')`,
            tone: 'rose',
          });
        }
      }
    }
  }

  return cards;
}

export function ExperimentLeadersStrip({
  detail,
  catalogImages,
}: {
  detail: MatchBlockDetail;
  catalogImages?: CatalogImageLookup;
}) {
  const cards = useMemo(
    () => computeExperimentLeaders(detail, catalogImages),
    [detail, catalogImages]
  );

  if (cards.length === 0) return null;

  const gridColsClass =
    cards.length === 1
      ? 'grid-cols-1 sm:max-w-[300px]'
      : cards.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : cards.length === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';

  return (
    <div
      className={`grid gap-3 ${gridColsClass}`}
      aria-label="Experiment player highlights"
    >
      {cards.map((card) => {
        const style = TONE_STYLES[card.tone];
        return (
          <article
            key={card.id}
            title={card.tooltip}
            className="liquid-glass rounded-lg px-3.5 py-2.5 flex items-center gap-3 min-w-0"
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

            <div className="flex flex-col min-w-0 gap-0.5">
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
          </article>
        );
      })}
    </div>
  );
}
