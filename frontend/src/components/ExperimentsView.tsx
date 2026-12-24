import { Suspense, lazy, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  deleteMatchBlock,
  deleteMatchInBlock,
  fetchBlockDetail,
  logMatchInBlock,
  updateMatchInBlock,
} from '../api/blocksApi';
import { usePlayerCatalog } from '../context/PlayerCatalogContext';
import type {
  MatchBlockDetail,
  MatchBlockListItem,
  MatchLogInput,
  MatchLogRecord,
} from '../types/formation';
import {
  buildExperimentsUrl,
  cloneSearchParams,
  type ExperimentSubTab,
} from '../utils/routing';
import { ClubReportPanel } from './experiments/ClubReportPanel';
import { ExperimentLeadersStrip } from './experiments/ExperimentLeadersStrip';
import { GoalFlowPlayback } from './experiments/GoalFlowPlayback';
import { MatchInspectorDrawer } from './experiments/MatchInspectorDrawer';
import { ScreenshotWorkbench } from './experiments/ScreenshotWorkbench';

const PostMatchModal = lazy(() =>
  import('./experiments/PostMatchModal').then((m) => ({ default: m.PostMatchModal }))
);
const ShareExportModal = lazy(() => import('./experiments/ShareExportModal'));
import { SquadSummaryStrip } from './SquadSummaryStrip';

interface ExperimentsViewProps {
  blocks: MatchBlockListItem[];
  routeBlockId?: string | null;
  routeSubTab?: ExperimentSubTab;
  onOpenStartModal: () => void;
  onGoToLab: () => void;
  onBlockUpdated: (block: MatchBlockDetail) => void;
  onBlockDeleted: (blockId: string) => void;
  onCloneLinkedFormation: (formationId: string) => void;
  onNotify: (message: string) => void;
}

function groupZoneCounts(zoneIds: number[]): string {
  const counts = new Map<number, number>();
  for (const id of zoneIds) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([z, count]) => (count > 1 ? `Z${z} ×${count}` : `Z${z}`))
    .join(', ');
}

export function ExperimentsView({
  blocks,
  routeBlockId,
  routeSubTab = 'matches',
  onOpenStartModal,
  onGoToLab,
  onBlockUpdated,
  onBlockDeleted,
  onCloneLinkedFormation,
  onNotify,
}: ExperimentsViewProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedBlockId = routeBlockId ?? blocks[0]?.id ?? null;
  const subTab: ExperimentSubTab = routeSubTab;

  const [detail, setDetail] = useState<MatchBlockDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [expandedMatchIds, setExpandedMatchIds] = useState<Set<string>>(new Set());
  const [submittingMatch, setSubmittingMatch] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const { catalogImages } = usePlayerCatalog();

  // Sync /experiments -> /experiments/:firstId/:subTab cleanly when blocks load
  useEffect(() => {
    if (!routeBlockId && blocks.length > 0) {
      navigate(buildExperimentsUrl(blocks[0].id, subTab, searchParams), { replace: true });
    } else if (routeBlockId && blocks.length > 0 && !blocks.some((b) => b.id === routeBlockId)) {
      navigate(buildExperimentsUrl(blocks[0].id, subTab, searchParams), { replace: true });
    }
  }, [blocks, navigate, routeBlockId, searchParams, subTab]);

  useEffect(() => {
    if (!selectedBlockId) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    fetchBlockDetail(selectedBlockId)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        const firstId = res.matches[0]?.id;
        setExpandedMatchIds(firstId ? new Set([firstId]) : new Set());
      })
      .catch(() => {
        if (active) setDetail(null);
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedBlockId]);

  const modalParam = searchParams.get('modal');
  const urlMatchId = searchParams.get('matchId');
  const rawMatchTab = searchParams.get('matchTab');
  const modalInitialTab: 'stats' | 'players' | 'goals' | 'notes' =
    rawMatchTab === 'players' || rawMatchTab === 'goals' || rawMatchTab === 'notes'
      ? rawMatchTab
      : 'stats';
  const isLogModalOpen = modalParam === 'log-match' || modalParam === 'edit-match';
  const editingMatch =
    modalParam === 'edit-match' && detail
      ? detail.matches.find((m) => m.id === urlMatchId) ?? null
      : null;

  const isDrawerOpen = searchParams.get('drawer') === 'match';
  const drawerMatchId = urlMatchId ?? detail?.matches[0]?.id ?? null;

  const syncBlock = (next: MatchBlockDetail) => {
    setDetail(next);
    onBlockUpdated(next);
  };

  const setSubTab = (nextSubTab: ExperimentSubTab) => {
    const clean = cloneSearchParams(searchParams, {
      drawer: null,
      modal: null,
      matchId: null,
      matchTab: null,
    });
    navigate(buildExperimentsUrl(selectedBlockId, nextSubTab, clean));
  };

  const openMatchDrawer = (matchId?: string | null) => {
    const targetId = matchId ?? detail?.matches[0]?.id ?? null;
    const next = cloneSearchParams(searchParams, {
      drawer: 'match',
      matchId: targetId,
    });
    navigate(
      { pathname: location.pathname, search: next.toString() },
      { state: { isOverlay: 'drawer:match' } }
    );
  };

  const closeMatchDrawer = () => {
    const usr = location.state as { isOverlay?: string } | null;
    if (usr?.isOverlay === 'drawer:match' && location.key !== 'default') {
      navigate(-1);
      return;
    }
    setSearchParams(
      cloneSearchParams(searchParams, { drawer: null, matchId: null }),
      { replace: true }
    );
  };

  const openNewMatchModal = () => {
    setMatchError(null);
    const next = cloneSearchParams(searchParams, {
      drawer: null,
      modal: 'log-match',
      matchId: null,
      matchTab: 'stats',
    });
    navigate(
      { pathname: location.pathname, search: next.toString() },
      { state: { isOverlay: 'modal:match' } }
    );
  };

  const openEditMatchModal = (
    match: MatchLogRecord,
    focusTab: 'stats' | 'players' | 'goals' | 'notes' = 'stats'
  ) => {
    setMatchError(null);
    const next = cloneSearchParams(searchParams, {
      drawer: null,
      modal: 'edit-match',
      matchId: match.id,
      matchTab: focusTab,
    });
    navigate(
      { pathname: location.pathname, search: next.toString() },
      { state: { isOverlay: 'modal:match' } }
    );
  };

  const closeMatchModal = () => {
    setMatchError(null);
    const usr = location.state as { isOverlay?: string } | null;
    if (usr?.isOverlay === 'modal:match' && location.key !== 'default') {
      navigate(-1);
      return;
    }
    setSearchParams(
      cloneSearchParams(searchParams, { modal: null, matchId: null, matchTab: null }),
      { replace: true }
    );
  };

  const toggleMatchExpand = (matchId: string) => {
    setExpandedMatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(matchId)) next.delete(matchId);
      else next.add(matchId);
      return next;
    });
  };

  const handleSaveMatch = async (payload: MatchLogInput) => {
    if (!detail) return;
    setSubmittingMatch(true);
    setMatchError(null);
    try {
      if (editingMatch) {
        const res = await updateMatchInBlock(detail.id, editingMatch.id, payload);
        syncBlock(res.block);
        closeMatchModal();
        onNotify(`Updated Match #${res.match.matchNumber} vs ${res.match.opponent}`);
      } else {
        const res = await logMatchInBlock(detail.id, payload);
        syncBlock(res.block);
        setExpandedMatchIds((prev) => new Set(prev).add(res.match.id));
        if (res.blockCompleted) {
          navigate(buildExperimentsUrl(detail.id, 'report'), { replace: true });
        } else {
          closeMatchModal();
        }
        onNotify(
          res.blockCompleted
            ? `10/10 Matches Complete! Club Tactical Report unlocked for "${detail.name}".`
            : `Logged Match #${res.match.matchNumber} vs ${res.match.opponent}`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save match log';
      setMatchError(msg);
      onNotify(msg);
    } finally {
      setSubmittingMatch(false);
    }
  };

  const handleDeleteMatch = async (matchId: string, matchNum: number) => {
    if (!detail) return;
    try {
      const res = await deleteMatchInBlock(detail.id, matchId);
      syncBlock(res.block);
      onNotify(`Removed Match #${matchNum}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove match');
    }
  };

  const handleDeleteExperiment = async () => {
    if (!detail) return;
    const deletedName = detail.name;
    const idToRemove = detail.id;
    try {
      await deleteMatchBlock(idToRemove);
      onBlockDeleted(idToRemove);
      onNotify(`Deleted experiment "${deletedName}"`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete experiment');
    }
  };

  if (blocks.length === 0) {
    return (
      <main className="flex-1 w-full px-page-margin py-gutter-xl flex items-center justify-center">
        <div className="liquid-glass rounded-lg p-8 max-w-lg w-full flex flex-col items-center text-center gap-4">
          <div className="w-12 h-12 rounded-lg liquid-glass-emerald border flex items-center justify-center text-dark-primary">
            <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
              science
            </span>
          </div>
          <h2 className="font-headline text-headline-md text-white">
            No 10-Match Experiments Yet
          </h2>
          <p className="font-body text-body-md text-dark-on-surface-variant">
            Design your formation, 20-zone positioning, individual instructions, and team tactics in
            Formation Lab, then lock a snapshot to begin a 10-match eFootball experiment.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onOpenStartModal}
              className="px-4 py-2 rounded-lg bg-dark-primary text-dark-on-primary font-label text-[12px] font-bold"
            >
              Start Experiment From Current Setup
            </button>
            <button
              type="button"
              onClick={onGoToLab}
              className="px-4 py-2 rounded-lg bg-[#151E19] border border-dark-outline-variant text-white font-label text-[12px]"
            >
              Back to Formation Lab
            </button>
          </div>
        </div>
      </main>
    );
  }

  const isCompleted = Boolean(detail && detail.summary.matchesPlayed >= detail.targetMatches);
  const evidencePct = detail ? Math.round((detail.screenshots.length / 6) * 100) : 0;
  const activeDrawerMatch =
    detail?.matches.find((m) => m.id === drawerMatchId) ?? detail?.matches[0] ?? null;

  return (
    <main className="flex-1 w-full px-3 sm:px-page-margin py-3 sm:py-gutter-md grid grid-cols-1 lg:grid-cols-[276px_minmax(0,1fr)] gap-3.5 sm:gap-5 items-start max-w-[1600px] mx-auto">
      {/* Experiment Selector Panel (horizontal snap-scroll strip on mobile for instant above-the-fold stats) */}
      <aside className="flex flex-col gap-2 sm:gap-3 min-w-0">
        <div className="flex items-center justify-between px-0.5 sm:px-1">
          <h2 className="font-headline text-[14px] sm:text-[15px] font-bold text-white">
            10-Match Experiments
          </h2>
          <span className="font-mono text-[11px] text-dark-on-surface-variant">
            {blocks.length} block{blocks.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex flex-row lg:flex-col gap-2 sm:gap-2.5 overflow-x-auto lg:overflow-visible snap-x snap-mandatory no-scrollbar pb-0.5 -mx-1 px-1 lg:mx-0 lg:px-0">
          {blocks.map((block) => {
            const isSelected = block.id === selectedBlockId;
            const blockDone = block.status === 'completed';
            const resultsByMatch = block.summary.trendSeries ?? [];
            const hasStarted = block.summary.matchesPlayed > 0;
            return (
              <button
                key={block.id}
                type="button"
                onClick={() => navigate(buildExperimentsUrl(block.id, subTab))}
                className={`snap-start shrink-0 w-[210px] sm:w-[230px] lg:w-full text-left rounded-lg p-3 sm:p-3.5 border transition-all duration-150 flex flex-col gap-1.5 ${isSelected
                    ? 'liquid-glass-emerald'
                    : 'liquid-glass hover:border-white/20'
                  }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-headline text-[13.5px] font-bold text-white truncate">
                    {block.formationName}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-bold tabular-nums shrink-0 ${blockDone ? 'text-dark-primary' : 'text-dark-on-secondary-container'
                      }`}
                  >
                    {block.summary.matchesPlayed}/{block.targetMatches}
                  </span>
                </div>

                <span className="font-body text-[11.5px] text-dark-on-surface-variant truncate">
                  {block.teamTactics.teamPlaystyle} · {block.summary.wins}W-{block.summary.draws}D-
                  {block.summary.losses}L
                </span>

                {hasStarted && (
                  <div
                    className="grid gap-1 pt-1.5"
                    style={{ gridTemplateColumns: `repeat(${block.targetMatches}, minmax(0, 1fr))` }}
                    aria-hidden="true"
                  >
                    {Array.from({ length: block.targetMatches }, (_, idx) => {
                      const matchOutcome = resultsByMatch[idx]?.result;
                      const segClass =
                        matchOutcome === 'W'
                          ? 'bg-dark-primary'
                          : matchOutcome === 'D'
                            ? 'bg-dark-on-secondary-container'
                            : matchOutcome === 'L'
                              ? 'bg-[#E05368]'
                              : 'bg-[#1D2823]';
                      return <span key={idx} className={`h-1 rounded-full ${segClass}`} />;
                    })}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Experiment Workbench */}
      <section className="flex flex-col gap-5 min-w-0">
        {loadingDetail || !detail ? (
          <div className="liquid-glass rounded-lg py-16 text-center font-body text-body-md text-dark-on-surface-variant">
            Loading experiment details...
          </div>
        ) : (
          <>
            {/* Experiment Header Row */}
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-headline text-[22px] font-bold text-white tracking-tight">
                    {detail.name}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold ${isCompleted
                        ? 'bg-[#0F2A1C] border border-dark-primary/45 text-dark-primary'
                        : 'bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container'
                      }`}
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      {isCompleted ? 'check_circle' : 'schedule'}
                    </span>
                    <span>{isCompleted ? 'Completed' : 'In Progress'}</span>
                  </span>
                </div>
                <span className="font-body text-[12.5px] text-dark-on-surface-variant">
                  Locked Formation:{' '}
                  <strong className="text-white font-semibold">{detail.formationName}</strong> ·{' '}
                  {detail.teamTactics.teamPlaystyle}
                </span>
                {detail.notes && (
                  <p className="font-body text-[12px] text-dark-on-surface-variant/85 pt-0.5">
                    {detail.notes}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
                {!isCompleted && (
                  <button
                    type="button"
                    onClick={openNewMatchModal}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-full liquid-pill-active font-label text-[13px] sm:text-[12px] font-bold hover:brightness-105"
                  >
                    <span className="material-symbols-outlined text-[16px] sm:text-[15px]" aria-hidden="true">
                      add_circle
                    </span>
                    <span>Log Match {detail.summary.matchesPlayed + 1}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  title="Share PNG tactical card, PDF print view, or JSON backup"
                  aria-label="Share card"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[42px] sm:min-h-0 rounded-full liquid-glass-well border border-white/10 hover:border-dark-primary/60 text-white font-label text-[12px] font-medium transition-colors"
                >
                  <span
                    className="material-symbols-outlined text-[16px] sm:text-[15px] text-dark-primary"
                    aria-hidden="true"
                  >
                    ios_share
                  </span>
                  <span className="hidden sm:inline">Share Card</span>
                </button>

                <button
                  type="button"
                  onClick={() => openMatchDrawer(drawerMatchId)}
                  aria-label="Open match drawer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[42px] sm:min-h-0 rounded-full liquid-glass-well border border-white/10 hover:border-dark-primary/60 text-white font-label text-[12px] font-medium transition-colors"
                >
                  <span
                    className="material-symbols-outlined text-[16px] sm:text-[15px] text-dark-primary"
                    aria-hidden="true"
                  >
                    view_sidebar
                  </span>
                  <span className="hidden sm:inline">Match Drawer</span>
                </button>

                <button
                  type="button"
                  onClick={handleDeleteExperiment}
                  title="Delete experiment"
                  aria-label="Delete experiment"
                  className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-full liquid-glass-well border border-white/10 text-dark-on-surface-variant hover:text-[#F27988] hover:border-[#6E2634] transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    delete
                  </span>
                </button>
              </div>
            </header>

            <ExperimentLeadersStrip detail={detail} catalogImages={catalogImages} />

            {/* Single Unified 5-Column Liquid Glass KPI Strip */}
            <div className="liquid-glass rounded-lg grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] overflow-hidden">
              <div className="p-4 flex flex-col justify-between gap-1">
                <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                  Points Earned
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-headline text-[24px] font-bold text-dark-primary tabular-nums leading-none">
                    {detail.summary.wins * 3 + detail.summary.draws}
                  </span>
                  <span className="font-mono text-[12px] text-dark-on-surface-variant">
                    / {detail.targetMatches * 3}
                  </span>
                </div>
              </div>

              <div className="p-4 flex flex-col justify-between gap-1">
                <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                  Win Rate
                </span>
                <span className="font-headline text-[24px] font-bold text-white tabular-nums leading-none">
                  {detail.summary.winRatePct}%
                </span>
                <span className="font-mono text-[11px] font-semibold text-dark-primary">
                  {detail.summary.wins}W-{detail.summary.draws}D-{detail.summary.losses}L
                </span>
              </div>

              <div className="p-4 flex flex-col justify-between gap-1">
                <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                  Goal Diff
                </span>
                <span
                  className={`font-headline text-[24px] font-bold tabular-nums leading-none ${detail.summary.goalDifference >= 0 ? 'text-dark-primary' : 'text-[#F26B7A]'
                    }`}
                >
                  {detail.summary.goalDifference >= 0 ? '+' : ''}
                  {detail.summary.goalDifference}
                </span>
                <span className="font-mono text-[11px] text-dark-on-surface-variant tabular-nums">
                  {detail.summary.goalsFor} GF / {detail.summary.goalsAgainst} GA
                </span>
              </div>

              <div className="p-4 flex flex-col justify-between gap-1">
                <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                  Matches
                </span>
                <span className="font-headline text-[24px] font-bold text-white tabular-nums leading-none">
                  {detail.summary.matchesPlayed}/{detail.targetMatches}
                </span>
                {((detail.summary.inGameForfeitMatches ?? 0) > 0 ||
                  (detail.summary.rageQuitMatches ?? 0) > 0) && (
                  <span className="font-mono text-[10.5px] text-dark-on-surface-variant tabular-nums">
                    {[
                      `${detail.summary.fullTimeMatches ?? 0} FT`,
                      (detail.summary.inGameForfeitMatches ?? 0) > 0
                        ? `${detail.summary.inGameForfeitMatches} FF`
                        : '',
                      (detail.summary.rageQuitMatches ?? 0) > 0
                        ? `${detail.summary.rageQuitMatches} DC`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
              </div>

              <div className="p-4 flex flex-col justify-between gap-1">
                <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                  Evidence
                </span>
                <span className="font-headline text-[24px] font-bold text-white tabular-nums leading-none">
                  {evidencePct}%
                </span>
                <span className="font-mono text-[11px] text-dark-on-surface-variant tabular-nums">
                  {detail.screenshots.length}/6 screens
                </span>
              </div>
            </div>

            {/* Match Progression Pills */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                  Match Progression
                </span>
                <span className="font-body text-[11.5px] text-dark-on-surface-variant">
                  Click any match to inspect in drawer
                </span>
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 sm:gap-2">
                {Array.from({ length: detail.targetMatches }, (_, idx) => {
                  const matchNum = idx + 1;
                  const match = detail.matches[idx];
                  const isNextEmpty = !match && idx === detail.matches.length;
                  const isDrawerFocus = Boolean(match && match.id === drawerMatchId && isDrawerOpen);
                  return (
                    <button
                      key={matchNum}
                      type="button"
                      disabled={!match && !isNextEmpty}
                      onClick={() => {
                        if (match) {
                          setExpandedMatchIds((prev) => new Set(prev).add(match.id));
                          openMatchDrawer(match.id);
                        } else if (isNextEmpty) {
                          openNewMatchModal();
                        }
                      }}
                      title={
                        match
                          ? `Inspect Match #${matchNum} in drawer`
                          : isNextEmpty
                            ? `Log Match #${matchNum}`
                            : `Match #${matchNum}`
                      }
                      className={`rounded-lg border py-2 px-1.5 flex flex-col items-center justify-center gap-0.5 transition-all ${match
                          ? match.result === 'W'
                            ? `liquid-glass-result-win hover:brightness-110 ${isDrawerFocus ? 'ring-2 ring-white/85 ring-offset-1 ring-offset-[#080C0A] brightness-110' : ''}`
                            : match.result === 'D'
                              ? `liquid-glass-result-draw hover:brightness-110 ${isDrawerFocus ? 'ring-2 ring-white/85 ring-offset-1 ring-offset-[#080C0A] brightness-110' : ''}`
                              : `liquid-glass-result-loss hover:brightness-110 ${isDrawerFocus ? 'ring-2 ring-white/85 ring-offset-1 ring-offset-[#080C0A] brightness-110' : ''}`
                          : isNextEmpty
                            ? 'liquid-glass border-dashed border-dark-primary/50 cursor-pointer'
                            : 'liquid-glass-well border-white/[0.06] opacity-45 cursor-default'
                        }`}
                    >
                      <span
                        className={`relative z-10 font-mono text-[10px] font-bold tracking-wide ${match
                            ? match.result === 'W'
                              ? 'text-emerald-50/95'
                              : match.result === 'D'
                                ? 'text-amber-50/95'
                                : 'text-rose-50/95'
                            : 'text-dark-on-surface-variant'
                          }`}
                      >
                        {match ? `M${matchNum} · ${match.result}` : `M${matchNum}`}
                      </span>
                      <span
                        className={`relative z-10 font-headline text-[14px] font-bold tabular-nums text-white ${match ? 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]' : ''}`}
                      >
                        {match ? `${match.goalsFor}-${match.goalsAgainst}` : isNextEmpty ? '+ Log' : '—'}
                      </span>
                      {match && match.matchEndType !== 'full_time' && (
                        <span
                          className={`relative z-10 font-mono text-[8.5px] font-bold uppercase tracking-wider px-1 rounded leading-tight ${
                            match.matchEndType === 'rage_quit_disconnect'
                              ? 'bg-sky-950/70 text-sky-200 border border-sky-300/40'
                              : 'bg-amber-950/70 text-amber-200 border border-amber-300/40'
                          }`}
                        >
                          {match.matchEndType === 'rage_quit_disconnect' ? 'DC' : 'FF'}
                          {typeof match.endedAtMinute === 'number' ? ` ~${match.endedAtMinute}'` : ''}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Minimal Underline Sub-Tabs (horizontal swipe on mobile) */}
            <nav
              aria-label="Experiment workbench sections"
              className="flex flex-nowrap items-center gap-5 sm:gap-6 border-b border-dark-outline-variant overflow-x-auto no-scrollbar -mx-1 px-1"
            >
              {(
                [
                  { id: 'matches', label: `Matches (${detail.matches.length}/${detail.targetMatches})` },
                  { id: 'flow', label: 'Goal Flow & Map' },
                  {
                    id: 'screenshots',
                    label:
                      detail.screenshots.length === 6
                        ? '6-Screenshot Review'
                        : `6-Screenshot Review (${detail.screenshots.length}/6)`,
                  },
                  { id: 'report', label: 'Tactical Report' },
                  { id: 'tactics', label: 'Locked Tactics' },
                ] as const
              ).map((tabItem) => {
                const active = subTab === tabItem.id;
                return (
                  <button
                    key={tabItem.id}
                    type="button"
                    onClick={() => setSubTab(tabItem.id)}
                    className={`pb-2.5 shrink-0 whitespace-nowrap font-headline text-[13px] font-semibold border-b-2 transition-colors ${active
                        ? 'border-dark-primary text-white'
                        : 'border-transparent text-dark-on-surface-variant hover:text-white'
                      }`}
                  >
                    {tabItem.label}
                  </button>
                );
              })}
            </nav>

            <div key={subTab} className="panel-fade-enter flex flex-col gap-3">
            {subTab === 'matches' && (
              <div className="flex flex-col gap-3">
                {detail.matches.length === 0 ? (
                  <div className="liquid-glass rounded-lg p-10 text-center flex flex-col items-center gap-2.5">
                    <span className="font-headline text-[15px] font-bold text-white">
                      No Matches Logged Yet
                    </span>
                    <span className="font-body text-[13px] text-dark-on-surface-variant max-w-md">
                      Log your eFootball matches one by one with scorelines, optional stats, 20-zone
                      goals, player ratings, and written observations.
                    </span>
                    <button
                      type="button"
                      onClick={openNewMatchModal}
                      className="mt-1 px-4 py-2 rounded-lg bg-dark-primary text-dark-on-primary font-label text-[12px] font-bold"
                    >
                      Log Match 1/{detail.targetMatches}
                    </button>
                  </div>
                ) : (
                  detail.matches.map((m) => {
                    const isExpanded = expandedMatchIds.has(m.id);

                    const statCells: Array<{
                      label: string;
                      value: string;
                      tone: 'emerald' | 'neutral' | 'amber' | 'danger';
                    }> = [];

                    if (typeof m.possessionPct === 'number') {
                      statCells.push({
                        label: 'Possession',
                        value: `${m.possessionPct}%`,
                        tone: 'emerald',
                      });
                    }
                    if (typeof m.shots === 'number') {
                      statCells.push({
                        label: 'Shots',
                        value: `${m.shots} (${m.shotsOnTarget ?? '?'} SOT)`,
                        tone: 'neutral',
                      });
                    }
                    if (typeof m.totalPasses === 'number' || typeof m.successfulPasses === 'number') {
                      statCells.push({
                        label: 'Passes',
                        value: `${m.successfulPasses ?? '?'}/${m.totalPasses ?? '?'}${typeof m.passAccuracyPct === 'number' ? ` (${m.passAccuracyPct}%)` : ''}`,
                        tone: 'emerald',
                      });
                    } else if (typeof m.passAccuracyPct === 'number') {
                      statCells.push({
                        label: 'Pass Acc',
                        value: `${m.passAccuracyPct}%`,
                        tone: 'emerald',
                      });
                    }
                    if (typeof m.tackles === 'number' || typeof m.interceptions === 'number') {
                      statCells.push({
                        label: 'Def (Int/Tkl)',
                        value: `${m.interceptions ?? 0} / ${m.tackles ?? 0}`,
                        tone: 'neutral',
                      });
                    }
                    if (typeof m.avgRating === 'number') {
                      statCells.push({
                        label: 'Rating',
                        value: `${m.avgRating}`,
                        tone: 'neutral',
                      });
                    }
                    if (m.scoredGoals.length > 0) {
                      statCells.push({
                        label: 'Scored',
                        value: groupZoneCounts(m.scoredGoals.map((g) => g.zoneId)),
                        tone: 'emerald',
                      });
                    }
                    if (m.concededGoals.length > 0) {
                      statCells.push({
                        label: 'Conceded',
                        value: groupZoneCounts(m.concededGoals.map((g) => g.zoneId)),
                        tone: 'danger',
                      });
                    }

                    return (
                      <article
                        key={m.id}
                        onClick={() => {
                          if (window.getSelection()?.toString()) return;
                          toggleMatchExpand(m.id);
                        }}
                        className="liquid-glass rounded-lg px-4 py-3.5 flex flex-col cursor-pointer hover:brightness-[1.04] transition-all"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold ${m.result === 'W'
                                  ? 'bg-[#0F2A1C] text-dark-primary'
                                  : m.result === 'D'
                                    ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                                    : 'bg-[#281318] text-[#F27988]'
                                }`}
                            >
                              M{m.matchNumber} · {m.result} {m.goalsFor}-{m.goalsAgainst}
                            </span>
                            <span className="font-headline text-[14px] font-bold text-white">
                              vs {m.opponent}
                            </span>
                            {m.opponentFormation && (
                              <span className="font-mono text-[11.5px] text-dark-on-surface-variant">
                                ({m.opponentFormation})
                              </span>
                            )}
                            {m.matchEndType === 'rage_quit_disconnect' && (
                              <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/45 font-mono text-[10px] font-bold text-sky-200">
                                DC{typeof m.endedAtMinute === 'number' ? ` ~${m.endedAtMinute}'` : ''} · No Stats
                              </span>
                            )}
                            {m.matchEndType === 'in_game_forfeit' && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/45 font-mono text-[10px] font-bold text-amber-200">
                                FF{typeof m.endedAtMinute === 'number' ? ` ~${m.endedAtMinute}'` : ''}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 font-mono text-[11px] text-dark-on-surface-variant">
                            <span className="text-dark-primary font-semibold">
                              {m.completenessScore}% data
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditMatchModal(m, 'stats');
                              }}
                              className="text-dark-on-surface-variant hover:text-white transition-colors"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleMatchExpand(m.id);
                              }}
                              className="inline-flex items-center gap-0.5 text-white hover:text-dark-primary font-semibold transition-colors"
                            >
                              <span>{isExpanded ? 'Collapse' : 'Expand'}</span>
                              <span
                                className={`material-symbols-outlined text-[15px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                  isExpanded ? 'rotate-180' : 'rotate-0'
                                }`}
                                aria-hidden="true"
                              >
                                expand_more
                              </span>
                            </button>
                          </div>
                        </div>

                        <div
                          aria-hidden={!isExpanded}
                          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            isExpanded
                              ? 'grid-rows-[1fr] opacity-100'
                              : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                          }`}
                        >
                          <div className="overflow-hidden">
                            <div className="pt-3 flex flex-col gap-3">
                            {m.matchEndType === 'rage_quit_disconnect' && statCells.length === 0 && (
                              <div className="rounded-lg border border-sky-400/25 bg-sky-500/[0.06] px-3 py-2 font-body text-[12px] text-slate-200">
                                Opponent disconnected / closed the app
                                {typeof m.endedAtMinute === 'number' ? ` around ~${m.endedAtMinute}'` : ''}.
                                Post-match stats, ratings, and highlights are unavailable and excluded from averages.
                              </div>
                            )}
                            {statCells.length > 0 && (
                              <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:flex-row lg:items-start gap-4 pt-2.5 border-t border-dark-outline-variant/60">
                                {statCells.map((cell) => {
                                  const valueClass =
                                    cell.tone === 'emerald'
                                      ? 'text-dark-primary'
                                      : cell.tone === 'danger'
                                        ? 'text-[#F27988]'
                                        : 'text-white';
                                  return (
                                    <div
                                      key={cell.label}
                                      className="lg:flex-1 min-w-0 flex flex-col gap-0.5"
                                    >
                                      <span className="font-body text-[11px] text-dark-on-surface-variant truncate">
                                        {cell.label}
                                      </span>
                                      <span
                                        title={cell.value}
                                        className={`font-mono text-[12.5px] font-bold tabular-nums leading-snug ${valueClass}`}
                                      >
                                        {cell.value}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {m.playerRatings.length > 0 && (() => {
                              const subCount = m.playerRatings.filter(
                                (r) => r.appearanceRole === 'sub_on'
                              ).length;
                              const momPlayer = m.playerRatings.find((r) => r.isMom);
                              const switches = m.playerRatings.filter(
                                (r) => r.switchedPositions && r.switchedPositions.length > 1
                              );
                              return (
                                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                  <button
                                    type="button"
                                    tabIndex={isExpanded ? undefined : -1}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openMatchDrawer(m.id);
                                    }}
                                    className="px-2 py-0.5 rounded bg-[#0A0E0C] border border-dark-outline-variant hover:border-dark-primary/50 text-dark-on-surface-variant hover:text-white transition-colors"
                                  >
                                    {m.playerRatings.length} players logged
                                    {subCount > 0 ? ` · ${subCount} sub${subCount > 1 ? 's' : ''}` : ''}
                                  </button>
                                  {momPlayer && (
                                    <span className="px-2 py-0.5 rounded-full bg-violet-400/15 border border-violet-400/60 text-violet-300 font-semibold">
                                      ★ MOM: {momPlayer.playerName || momPlayer.code}
                                    </span>
                                  )}
                                  {switches.map((sw) => (
                                    <span
                                      key={sw.slotId}
                                      className="px-2 py-0.5 rounded bg-dark-secondary-container/40 border border-[#6E4B14] text-dark-on-secondary-container"
                                    >
                                      Switch: {sw.playerName || `#${sw.slotId}`} (
                                      {sw.switchedPositions!
                                        .map(
                                          (p) =>
                                            `${p.position}${typeof p.fromMinute === 'number' ? ` ${p.fromMinute}'` : ''}`
                                        )
                                        .join(' → ')}
                                      )
                                    </span>
                                  ))}
                                </div>
                              );
                            })()}

                            {m.notes && (
                              <blockquote className="border-l-2 border-dark-primary pl-3.5 py-0.5 font-body text-[12.5px] text-dark-on-surface-variant leading-relaxed">
                                &ldquo;{m.notes}&rdquo;
                              </blockquote>
                            )}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            )}

            {subTab === 'flow' && <GoalFlowPlayback block={detail} />}

            {subTab === 'screenshots' && (
              <ScreenshotWorkbench
                block={detail}
                onBlockUpdated={syncBlock}
                onNotify={onNotify}
              />
            )}

            {subTab === 'report' && (
              <ClubReportPanel
                block={detail}
                allBlocks={blocks}
                onBlockUpdated={syncBlock}
                onCloneLinkedFormation={onCloneLinkedFormation}
                onNotify={onNotify}
              />
            )}

            {subTab === 'tactics' && (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-md">
                <div className="liquid-glass rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
                  <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                    Locked Team Tactics Snapshot
                  </span>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-4 font-body text-body-sm">
                    <div>
                      <span className="text-dark-on-surface-variant">Playstyle: </span>
                      <span className="text-white font-semibold">
                        {detail.teamTactics.teamPlaystyle}
                      </span>
                    </div>
                    <div>
                      <span className="text-dark-on-surface-variant">Build-Up: </span>
                      <span className="text-white">{detail.teamTactics.buildUpApproach}</span>
                    </div>
                    <div>
                      <span className="text-dark-on-surface-variant">Attacking: </span>
                      <span className="text-white">
                        {detail.teamTactics.attackingApproach}
                      </span>
                    </div>
                    <div>
                      <span className="text-dark-on-surface-variant">Defensive: </span>
                      <span className="text-white">
                        {detail.teamTactics.defensiveApproach}
                      </span>
                    </div>
                    <div>
                      <span className="text-dark-on-surface-variant">Passing / Tempo: </span>
                      <span className="text-white">
                        {detail.teamTactics.passingStyle} · {detail.teamTactics.tempo}
                      </span>
                    </div>
                    <div>
                      <span className="text-dark-on-surface-variant">Sliders: </span>
                      <span className="font-mono text-dark-primary">
                        P{detail.teamTactics.pressingIntensity} · L{detail.teamTactics.defensiveLine} · W
                        {detail.teamTactics.width}
                      </span>
                    </div>
                    {detail.fluidFormationEnabled && (
                      <div>
                        <span className="text-dark-on-surface-variant">Fluid Formation: </span>
                        <span className="font-mono text-dark-primary font-semibold">
                          Enabled (ATK / DEF Shapes)
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="liquid-glass rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
                  <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                    Locked Matchday 23 Squad &amp; Instructions
                  </span>
                  <SquadSummaryStrip breakdown={detail.tacticalBreakdown} />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {detail.players.map((p) => {
                      const atk =
                        p.assignedPlayer?.attackingPlaystyle ||
                        p.assignedPlayer?.playerPlaystyle;
                      const def = p.assignedPlayer?.defendingPlaystyle;
                      const playstyleLabel =
                        atk && def ? `${atk} / ${def}` : atk || def || '';
                      const defShift =
                        detail.fluidFormationEnabled &&
                          p.defensivePosition &&
                          (p.defensivePosition.code !== p.code ||
                            p.defensivePosition.zoneId !== p.zoneId)
                          ? ` → DEF ${p.defensivePosition.code}@Z${p.defensivePosition.zoneId ?? '?'}`
                          : '';
                      return (
                        <span
                          key={p.id}
                          className="px-2 py-0.5 rounded bg-[#090E0C] border border-dark-outline-variant font-mono text-[10px] text-dark-on-surface"
                        >
                          {p.assignedPlayer ? `${p.assignedPlayer.name} · ` : ''}
                          {p.code}@Z{p.zoneId ?? '?'}
                          {defShift}
                          {playstyleLabel ? ` (${playstyleLabel})` : ''}
                          {(p.instructions ?? []).length > 0
                            ? ` [${(p.instructions ?? []).join(', ')}]`
                            : ''}
                        </span>
                      );
                    })}
                  </div>
                  {(detail.bench ?? []).filter((b) => Boolean(b.assignedPlayer)).length > 0 && (
                    <div className="flex flex-col gap-1 pt-2 border-t border-dark-outline-variant/60">
                      <span className="font-label text-[10px] text-dark-secondary uppercase">
                        Substitutes Bench (
                        {detail.bench.filter((b) => Boolean(b.assignedPlayer)).length}/12)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {detail.bench
                          .filter((b) => Boolean(b.assignedPlayer))
                          .map((b) => {
                            const atk =
                              b.assignedPlayer!.attackingPlaystyle ||
                              b.assignedPlayer!.playerPlaystyle;
                            const def = b.assignedPlayer!.defendingPlaystyle;
                            const bStyle =
                              atk && def ? `${atk} / ${def}` : atk || def || '';
                            return (
                              <span
                                key={b.benchSlot}
                                className="px-2 py-0.5 rounded bg-[#0C2117] border border-dark-primary/35 font-mono text-[10px] text-dark-on-surface"
                              >
                                B{b.benchSlot}: {b.assignedPlayer!.name} ({b.code}
                                {bStyle ? ` · ${bStyle}` : ''})
                              </span>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
            </div>

            <MatchInspectorDrawer
              isOpen={isDrawerOpen}
              blockName={detail.name}
              match={activeDrawerMatch}
              allMatches={detail.matches}
              onClose={closeMatchDrawer}
              onSelectMatch={(matchId) =>
                setSearchParams(
                  cloneSearchParams(searchParams, { drawer: 'match', matchId })
                )
              }
              onEditMatch={(m, tab) => openEditMatchModal(m, tab)}
              onDeleteMatch={(matchId, num) => void handleDeleteMatch(matchId, num)}
            />

            <Suspense fallback={null}>
              <PostMatchModal
                isOpen={isLogModalOpen}
                block={detail}
                initialMatch={editingMatch}
                initialTab={modalInitialTab}
                submitting={submittingMatch}
                errorMessage={matchError}
                onClose={closeMatchModal}
                onSubmitMatch={handleSaveMatch}
              />
            </Suspense>

            <Suspense fallback={null}>
              <ShareExportModal
                isOpen={shareOpen}
                block={detail}
                onClose={() => setShareOpen(false)}
                onNotify={onNotify}
              />
            </Suspense>
          </>
        )}
      </section>
    </main>
  );
}

export default ExperimentsView;
