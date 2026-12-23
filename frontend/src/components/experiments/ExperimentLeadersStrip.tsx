import { useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { CatalogImageLookup } from '../../context/PlayerCatalogContext';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { usePresence } from '../../hooks/usePresence';
import type { MatchBlockDetail } from '../../types/formation';
import {
  CATEGORY_META,
  MIN_RATING_MATCHES,
  MIN_RATING_MINUTES,
  computeExperimentLeaderboards,
  type LeaderCategory,
  type LeaderTone,
  type PlayerAggregate,
} from '../../utils/experimentLeaders';
import { cloneSearchParams } from '../../utils/routing';

export type { CatalogImageLookup };

const LEADERBOARD_PARAM = 'leaderboard';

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
  const drawerRef = useRef<HTMLElement>(null);
  const lastCategoryRef = useRef<LeaderCategory | null>(null);

  const data = useMemo(
    () => computeExperimentLeaderboards(detail, catalogImages),
    [detail, catalogImages]
  );

  const rawLeaderboard = searchParams.get(LEADERBOARD_PARAM);
  const activeCategory = isLeaderCategory(rawLeaderboard) ? rawLeaderboard : null;
  if (activeCategory) {
    lastCategoryRef.current = activeCategory;
  }

  const displayCategory = activeCategory ?? lastCategoryRef.current;
  const { mounted, closing } = usePresence(Boolean(activeCategory), 180);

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

  useDialogA11y({
    isOpen: Boolean(activeCategory),
    containerRef: drawerRef,
    onClose: closeDrawer,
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

  const activeMeta = displayCategory ? CATEGORY_META[displayCategory] : null;
  const activeList =
    displayCategory === 'top-scorer'
      ? data.scorers
      : displayCategory === 'top-assists'
        ? data.assisters
        : displayCategory === 'highest-rated'
          ? data.highestQualified
          : displayCategory === 'lowest-rated'
            ? data.lowestQualified
            : [];
  const belowThresholdList =
    displayCategory === 'highest-rated'
      ? data.unqualifiedHighest
      : displayCategory === 'lowest-rated'
        ? data.unqualifiedLowest
        : [];
  const maxMetric =
    displayCategory === 'top-scorer'
      ? data.scorers[0]?.goals ?? 0
      : displayCategory === 'top-assists'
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
          if (card.locked) {
            return (
              <button
                key={card.id}
                type="button"
                title={card.tooltip}
                onClick={() => openCategory(card.id)}
                className="group liquid-glass-well border border-dashed border-white/15 rounded-lg px-3.5 py-2.5 flex items-center gap-3 min-w-0 w-full text-left opacity-80 hover:opacity-100 hover:border-white/25 transition-all cursor-pointer"
              >
                <div
                  className={`w-12 h-12 rounded-md border border-dashed bg-white/[0.02] shrink-0 flex items-center justify-center ${style.avatarBorderClass}`}
                >
                  <span
                    className={`material-symbols-outlined text-[20px] opacity-80 ${style.labelClass}`}
                    aria-hidden="true"
                  >
                    lock
                  </span>
                </div>

                <div className="flex flex-col min-w-0 flex-1 gap-0.5">
                  <span
                    className={`font-mono text-[10px] font-bold tracking-wider uppercase truncate opacity-85 ${style.labelClass}`}
                  >
                    {card.label}
                  </span>
                  <span className="font-headline text-[13px] font-semibold text-slate-200 leading-tight truncate">
                    {card.playerName}
                  </span>
                  <span className="font-mono text-[11px] text-dark-on-surface-variant tabular-nums truncate">
                    {card.statText}
                  </span>
                </div>

                <span
                  className="material-symbols-outlined text-[16px] text-dark-on-surface-variant/50 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              </button>
            );
          }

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

      {mounted && displayCategory && activeMeta && (
        <div
          className={`${
            closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
          } fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex justify-end`}
          onClick={closeDrawer}
          role="dialog"
          aria-modal="true"
          aria-label={activeMeta.drawerTitle}
        >
          <aside
            ref={drawerRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className={`${
              closing ? 'drawer-exit' : 'drawer-enter'
            } w-full max-w-md liquid-glass-chrome border-l border-white/10 h-full flex flex-col focus:outline-none`}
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
                const isActive = card.id === displayCategory;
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

            {(displayCategory === 'highest-rated' || displayCategory === 'lowest-rated') && (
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
                    category={displayCategory}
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
                      category={displayCategory}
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
