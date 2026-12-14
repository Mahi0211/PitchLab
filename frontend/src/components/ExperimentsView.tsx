import { useEffect, useState } from 'react';
import {
  deleteMatchBlock,
  deleteMatchInBlock,
  fetchBlockDetail,
  logMatchInBlock,
  updateMatchInBlock,
} from '../api/blocksApi';
import type {
  MatchBlockDetail,
  MatchBlockListItem,
  MatchLogInput,
  MatchLogRecord,
} from '../types/formation';
import { ClubReportPanel } from './experiments/ClubReportPanel';
import { PostMatchModal } from './experiments/PostMatchModal';
import { ScreenshotWorkbench } from './experiments/ScreenshotWorkbench';
import { SquadSummaryStrip } from './SquadSummaryStrip';

type ExperimentSubTab = 'matches' | 'screenshots' | 'report' | 'tactics';

interface ExperimentsViewProps {
  blocks: MatchBlockListItem[];
  onOpenStartModal: () => void;
  onGoToLab: () => void;
  onBlockUpdated: (block: MatchBlockDetail) => void;
  onBlockDeleted: (blockId: string) => void;
  onCloneLinkedFormation: (formationId: string) => void;
  onNotify: (message: string) => void;
}

export function ExperimentsView({
  blocks,
  onOpenStartModal,
  onGoToLab,
  onBlockUpdated,
  onBlockDeleted,
  onCloneLinkedFormation,
  onNotify,
}: ExperimentsViewProps) {
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(blocks[0]?.id ?? null);
  const [detail, setDetail] = useState<MatchBlockDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [subTab, setSubTab] = useState<ExperimentSubTab>('matches');
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [editingMatch, setEditingMatch] = useState<MatchLogRecord | null>(null);
  const [modalInitialTab, setModalInitialTab] = useState<'stats' | 'players' | 'goals' | 'notes'>(
    'stats'
  );
  const [submittingMatch, setSubmittingMatch] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedBlockId && blocks.length > 0) {
      setSelectedBlockId(blocks[0].id);
    } else if (selectedBlockId && !blocks.some((b) => b.id === selectedBlockId)) {
      setSelectedBlockId(blocks[0]?.id ?? null);
    }
  }, [blocks, selectedBlockId]);

  useEffect(() => {
    if (!selectedBlockId) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    fetchBlockDetail(selectedBlockId)
      .then((res) => {
        if (active) setDetail(res);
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

  const syncBlock = (next: MatchBlockDetail) => {
    setDetail(next);
    onBlockUpdated(next);
  };

  const openNewMatchModal = () => {
    setEditingMatch(null);
    setModalInitialTab('stats');
    setMatchError(null);
    setIsLogModalOpen(true);
  };

  const openEditMatchModal = (
    match: MatchLogRecord,
    focusTab: 'stats' | 'players' | 'goals' | 'notes' = 'stats'
  ) => {
    setEditingMatch(match);
    setModalInitialTab(focusTab);
    setMatchError(null);
    setIsLogModalOpen(true);
  };

  const handleSaveMatch = async (payload: MatchLogInput) => {
    if (!detail) return;
    setSubmittingMatch(true);
    setMatchError(null);
    try {
      if (editingMatch) {
        const res = await updateMatchInBlock(detail.id, editingMatch.id, payload);
        syncBlock(res.block);
        setIsLogModalOpen(false);
        setEditingMatch(null);
        onNotify(`Updated Match #${res.match.matchNumber} vs ${res.match.opponent}`);
      } else {
        const res = await logMatchInBlock(detail.id, payload);
        syncBlock(res.block);
        setIsLogModalOpen(false);
        onNotify(
          res.blockCompleted
            ? `10/10 Matches Complete! Club Tactical Report unlocked for "${detail.name}".`
            : `Logged Match #${res.match.matchNumber} vs ${res.match.opponent}`
        );
        if (res.blockCompleted) {
          setSubTab('report');
        }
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
        <div className="bg-dark-surface-container-low border border-dark-outline-variant rounded-xl p-gutter-xl max-w-lg w-full flex flex-col items-center text-center gap-gutter-md">
          <div className="w-12 h-12 rounded-lg bg-dark-primary-container border border-dark-primary/40 flex items-center justify-center text-dark-primary">
            <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
              science
            </span>
          </div>
          <h2 className="font-headline text-headline-md text-dark-on-surface">
            No 10-Match Experiments Yet
          </h2>
          <p className="font-body text-body-md text-dark-on-surface-variant">
            Design your formation, 20-zone positioning, individual instructions, and team tactics in
            Formation Lab, then lock a snapshot to begin a 10-match eFootball experiment.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-gutter-sm pt-gutter-xs">
            <button
              type="button"
              onClick={onOpenStartModal}
              className="px-gutter-lg py-gutter-sm rounded-lg bg-dark-primary text-dark-on-primary font-label text-label-lg font-semibold"
            >
              Start Experiment From Current Setup
            </button>
            <button
              type="button"
              onClick={onGoToLab}
              className="px-gutter-lg py-gutter-sm rounded-lg bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-label-lg"
            >
              Back to Formation Lab
            </button>
          </div>
        </div>
      </main>
    );
  }

  const isCompleted = Boolean(detail && detail.summary.matchesPlayed >= detail.targetMatches);
  const progressPct = detail
    ? Math.round((detail.summary.matchesPlayed / Math.max(1, detail.targetMatches)) * 100)
    : 0;

  return (
    <main className="flex-1 w-full px-page-margin py-gutter-md grid grid-cols-1 lg:grid-cols-[336px_minmax(0,1fr)] gap-gutter-lg items-start">
      {/* Left List of Experiments */}
      <aside className="bg-dark-surface-container-low border border-dark-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-start justify-between gap-gutter-sm">
          <div className="flex flex-col">
            <h2 className="font-headline text-title-md text-dark-on-surface">
              10-Match Experiments
            </h2>
            <span className="font-body text-[12px] text-dark-on-surface-variant">
              Select an active or completed block
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenStartModal}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold hover:opacity-90 shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              add
            </span>
            <span>New</span>
          </button>
        </div>

        <div className="flex flex-col gap-gutter-sm">
          {blocks.map((block) => {
            const isSelected = block.id === selectedBlockId;
            const blockDone = block.status === 'completed';
            const resultsByMatch = block.summary.trendSeries ?? [];
            return (
              <button
                key={block.id}
                type="button"
                onClick={() => setSelectedBlockId(block.id)}
                className={`text-left rounded-lg p-gutter-md border transition-colors duration-state-change flex flex-col gap-2 ${
                  isSelected
                    ? 'bg-[#0D2117] border-dark-primary/80 shadow-[0_0_0_1px_rgba(26,232,133,0.18)]'
                    : 'bg-[#0F1713] hover:bg-dark-surface-container border-dark-outline-variant'
                }`}
              >
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-headline text-title-sm text-dark-on-surface truncate">
                    {block.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold tabular-nums shrink-0 ${
                      blockDone
                        ? 'bg-[#122E20] border border-dark-primary/35 text-dark-primary'
                        : 'bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container'
                    }`}
                  >
                    {block.summary.matchesPlayed}/{block.targetMatches}
                  </span>
                </div>

                <span className="font-mono text-[11px] text-dark-on-surface-variant truncate">
                  {block.formationName} · {block.teamTactics.teamPlaystyle}
                </span>

                {/* 10-Segment Match Outcome Strip */}
                <div
                  className="grid gap-1 pt-0.5"
                  style={{ gridTemplateColumns: `repeat(${block.targetMatches}, minmax(0, 1fr))` }}
                  aria-hidden="true"
                >
                  {Array.from({ length: block.targetMatches }, (_, idx) => {
                    const matchOutcome = resultsByMatch[idx]?.result;
                    const segClass =
                      matchOutcome === 'W'
                        ? 'bg-dark-primary'
                        : matchOutcome === 'D'
                          ? 'bg-dark-secondary'
                          : matchOutcome === 'L'
                            ? 'bg-[#D95367]'
                            : 'bg-[#1C2822]';
                    return <span key={idx} className={`h-1.5 rounded-full ${segClass}`} />;
                  })}
                </div>

                <div className="flex items-center justify-between font-mono text-[11px] pt-0.5">
                  <span className="text-dark-primary">
                    {block.summary.wins}W-{block.summary.draws}D-{block.summary.losses}L
                  </span>
                  <span className="text-dark-on-surface-variant">
                    {block.screenshotCount}/6 screens
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Experiment Detail */}
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-xl p-gutter-xl flex flex-col gap-gutter-lg min-w-0">
        {loadingDetail || !detail ? (
          <div className="py-12 text-center font-body text-body-md text-dark-on-surface-variant">
            Loading experiment details...
          </div>
        ) : (
          <>
            {/* Top Title & Action Header */}
            <header className="flex flex-wrap items-start justify-between gap-gutter-md">
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <h2 className="font-headline text-headline-lg text-dark-on-surface">
                    {detail.name}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold ${
                      isCompleted
                        ? 'bg-[#122E20] border border-dark-primary/35 text-dark-primary'
                        : 'bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container'
                    }`}
                  >
                    {isCompleted ? 'Completed (10/10)' : 'In Progress'}
                  </span>
                </div>
                <span className="font-mono text-mono-sm text-dark-primary/90">
                  Locked Formation: {detail.formationName} · {detail.teamTactics.teamPlaystyle}
                </span>
                {detail.notes && (
                  <p className="font-body text-body-sm text-dark-on-surface-variant pt-0.5">
                    {detail.notes}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!isCompleted && (
                  <button
                    type="button"
                    onClick={openNewMatchModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold hover:opacity-90"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      add_circle
                    </span>
                    <span>Log Match {detail.summary.matchesPlayed + 1}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDeleteExperiment}
                  title="Delete experiment"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#0F1713] border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-error"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    delete
                  </span>
                </button>
              </div>
            </header>

            {/* 5-Card KPI Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-gutter-sm">
              <div className="bg-[#0F1713] border border-dark-outline-variant rounded-lg p-3.5 flex flex-col justify-between gap-2">
                <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                  Progress
                </span>
                <span className="font-headline text-headline-md text-dark-on-surface font-bold tabular-nums">
                  {detail.summary.matchesPlayed}/{detail.targetMatches}
                </span>
                <div className="w-full h-1 rounded-full bg-[#1C2822] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-dark-primary transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <div className="bg-[#0F1713] border border-dark-outline-variant rounded-lg p-3.5 flex flex-col justify-between gap-1">
                <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                  Points
                </span>
                <span className="font-headline text-headline-md text-dark-primary font-bold tabular-nums">
                  {detail.summary.wins * 3 + detail.summary.draws} pts
                </span>
                <span className="font-mono text-[11px] text-dark-on-surface-variant">
                  of {detail.targetMatches * 3} max
                </span>
              </div>

              <div className="bg-[#0F1713] border border-dark-outline-variant rounded-lg p-3.5 flex flex-col justify-between gap-1">
                <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                  GF / GA
                </span>
                <span className="font-headline text-headline-md text-dark-on-surface font-bold tabular-nums">
                  {detail.summary.goalsFor} / {detail.summary.goalsAgainst}
                </span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    detail.summary.goalDifference >= 0 ? 'text-dark-primary' : 'text-[#F26B7A]'
                  }`}
                >
                  {detail.summary.goalDifference >= 0 ? '+' : ''}
                  {detail.summary.goalDifference} GD
                </span>
              </div>

              <div className="bg-[#0F1713] border border-dark-outline-variant rounded-lg p-3.5 flex flex-col justify-between gap-1">
                <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                  Record
                </span>
                <span className="font-headline text-headline-md text-dark-on-surface font-bold tabular-nums">
                  {detail.summary.wins}W-{detail.summary.draws}D-{detail.summary.losses}L
                </span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    detail.summary.winRatePct >= 50 ? 'text-dark-primary' : 'text-dark-secondary'
                  }`}
                >
                  {detail.summary.winRatePct}% WR
                </span>
              </div>

              <div className="bg-[#0F1713] border border-dark-outline-variant rounded-lg p-3.5 flex flex-col justify-between gap-1">
                <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                  Completion
                </span>
                <span
                  className={`font-headline text-headline-md font-bold tabular-nums ${
                    progressPct >= 100 ? 'text-dark-primary' : 'text-dark-secondary'
                  }`}
                >
                  {progressPct}%
                </span>
                <span className="font-mono text-[11px] text-dark-on-surface-variant tabular-nums">
                  {detail.screenshots.length}/6 screens
                </span>
              </div>
            </div>

            {/* Match Progression Timeline */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                <span className="uppercase tracking-wider text-dark-on-surface-variant">
                  Match Progression Timeline
                </span>
                <span className="text-dark-on-surface-variant">Click any slot to inspect</span>
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                {Array.from({ length: detail.targetMatches }, (_, idx) => {
                  const matchNum = idx + 1;
                  const match = detail.matches[idx];
                  const isNextEmpty = !match && idx === detail.matches.length;
                  return (
                    <button
                      key={matchNum}
                      type="button"
                      disabled={!match && !isNextEmpty}
                      onClick={() => {
                        if (match) {
                          openEditMatchModal(match);
                        } else if (isNextEmpty) {
                          openNewMatchModal();
                        }
                      }}
                      title={
                        match
                          ? `Click to inspect or edit Match #${matchNum}`
                          : isNextEmpty
                            ? `Click to log Match #${matchNum}`
                            : `Match #${matchNum}`
                      }
                      className={`rounded-lg border py-2.5 px-2 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                        match
                          ? match.result === 'W'
                            ? 'bg-[#0E2419] border-dark-primary text-dark-primary hover:bg-[#133223] cursor-pointer'
                            : match.result === 'D'
                              ? 'bg-dark-secondary-container/70 border-[#855A18] text-dark-on-secondary-container hover:opacity-90 cursor-pointer'
                              : 'bg-[#281318] border-[#78313D] text-[#F27988] hover:opacity-90 cursor-pointer'
                          : isNextEmpty
                            ? 'bg-[#0F1713] border-dark-outline hover:border-dark-primary/70 text-dark-on-surface-variant cursor-pointer'
                            : 'bg-[#0C120F] border-dark-outline-variant/80 text-dark-on-surface-variant/60 cursor-default'
                      }`}
                    >
                      <span className="font-mono text-[10px]">M{matchNum}</span>
                      <span className="font-headline text-title-sm font-bold tabular-nums">
                        {match ? `${match.goalsFor}-${match.goalsAgainst}` : '—'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Segmented Pill Sub-Tab Bar */}
            <nav
              aria-label="Experiment workbench sections"
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-dark-surface-dim border border-dark-outline-variant self-start"
            >
              {(
                [
                  { id: 'matches', label: `Matches (${detail.matches.length}/${detail.targetMatches})` },
                  { id: 'screenshots', label: `6-Screenshot Review (${detail.screenshots.length}/6)` },
                  { id: 'report', label: isCompleted ? '10/10 Tactical Report' : 'Report & Preview' },
                  { id: 'tactics', label: 'Locked Tactics' },
                ] as const
              ).map((tabItem) => {
                const active = subTab === tabItem.id;
                return (
                  <button
                    key={tabItem.id}
                    type="button"
                    onClick={() => setSubTab(tabItem.id)}
                    className={`px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors ${
                      active
                        ? 'bg-dark-primary text-dark-on-primary font-semibold'
                        : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                    }`}
                  >
                    {tabItem.label}
                  </button>
                );
              })}
            </nav>

            {subTab === 'matches' && (
              <div className="flex flex-col gap-gutter-sm">
                {detail.matches.length === 0 ? (
                  <div className="bg-[#0F1713] border border-dark-outline-variant rounded-lg p-gutter-xl text-center flex flex-col items-center gap-2">
                    <span className="font-headline text-title-sm text-dark-on-surface">
                      No Matches Logged Yet
                    </span>
                    <span className="font-body text-body-sm text-dark-on-surface-variant">
                      Log your eFootball matches one by one with scorelines, optional stats, 20-zone
                      goals, and written observations.
                    </span>
                    <button
                      type="button"
                      onClick={openNewMatchModal}
                      className="mt-1 px-4 py-1.5 rounded-lg bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold"
                    >
                      Log Match 1/{detail.targetMatches}
                    </button>
                  </div>
                ) : (
                  detail.matches.map((m) => {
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
                    if (typeof m.saves === 'number') {
                      statCells.push({
                        label: 'Saves',
                        value: `${m.saves}`,
                        tone: 'neutral',
                      });
                    }
                    if (typeof m.crosses === 'number') {
                      statCells.push({
                        label: 'Crosses',
                        value: `${m.crosses}`,
                        tone: 'neutral',
                      });
                    }
                    if (typeof m.offsides === 'number') {
                      statCells.push({
                        label: 'Offsides',
                        value: `${m.offsides}`,
                        tone: 'neutral',
                      });
                    }
                    if (typeof m.avgRating === 'number') {
                      statCells.push({
                        label: 'Rating',
                        value: `${m.avgRating}`,
                        tone: 'amber',
                      });
                    }
                    if (m.scoredGoals.length > 0) {
                      statCells.push({
                        label: 'Scored Zones',
                        value: m.scoredGoals.map((g) => `Z${g.zoneId}`).join(', '),
                        tone: 'emerald',
                      });
                    }
                    if (m.concededGoals.length > 0) {
                      statCells.push({
                        label: 'Conceded Zones',
                        value: m.concededGoals.map((g) => `Z${g.zoneId}`).join(', '),
                        tone: 'danger',
                      });
                    }

                    return (
                      <article
                        key={m.id}
                        className="bg-[#0F1713] border border-dark-outline-variant rounded-lg p-gutter-md flex flex-col gap-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                                m.result === 'W'
                                  ? 'bg-[#122E20] border border-dark-primary/35 text-dark-primary'
                                  : m.result === 'D'
                                    ? 'bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container'
                                    : 'bg-[#281318] border border-[#78313D] text-[#F27988]'
                              }`}
                            >
                              M{m.matchNumber} · {m.result} {m.goalsFor}-{m.goalsAgainst}
                            </span>
                            <span className="font-headline text-title-sm text-dark-on-surface">
                              vs {m.opponent}
                            </span>
                            {m.opponentFormation && (
                              <span className="font-mono text-[11px] text-dark-on-surface-variant">
                                ({m.opponentFormation})
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 font-mono text-[11px] text-dark-on-surface-variant">
                            <span className="text-dark-primary font-semibold">
                              {m.completenessScore}% data
                            </span>
                            {!m.notes && (
                              <button
                                type="button"
                                onClick={() => openEditMatchModal(m, 'notes')}
                                className="text-dark-secondary hover:underline"
                              >
                                + Note
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditMatchModal(m, 'stats')}
                              aria-label={`Edit match ${m.matchNumber}`}
                              className="text-dark-on-surface hover:text-dark-primary"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMatch(m.id, m.matchNumber)}
                              aria-label={`Delete match ${m.matchNumber}`}
                              className="text-dark-on-surface-variant hover:text-dark-error"
                            >
                              Delete
                            </button>
                          </div>
                        </div>

                        {statCells.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                            {statCells.map((cell) => {
                              const valueClass =
                                cell.tone === 'emerald'
                                  ? 'text-dark-primary'
                                  : cell.tone === 'amber'
                                    ? 'text-dark-secondary'
                                    : cell.tone === 'danger'
                                      ? 'text-[#F27988]'
                                      : 'text-dark-on-surface';
                              return (
                                <div
                                  key={cell.label}
                                  className="bg-dark-surface-dim/80 border border-dark-outline-variant/80 rounded-md px-3 py-2 flex flex-col gap-0.5"
                                >
                                  <span className="font-body text-[11px] text-dark-on-surface-variant">
                                    {cell.label}
                                  </span>
                                  <span className={`font-mono text-[13px] font-bold tabular-nums ${valueClass}`}>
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
                          const switches = m.playerRatings.filter(
                            (r) => r.switchedPositions && r.switchedPositions.length > 1
                          );
                          return (
                            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                              <span className="px-2 py-0.5 rounded bg-dark-surface-dim border border-dark-outline-variant text-dark-on-surface-variant">
                                {m.playerRatings.length} players logged
                                {subCount > 0 ? ` · ${subCount} sub${subCount > 1 ? 's' : ''}` : ''}
                              </span>
                              {switches.map((sw) => (
                                <span
                                  key={sw.slotId}
                                  className="px-2 py-0.5 rounded bg-dark-secondary-container/40 border border-[#6E4B14] text-dark-on-secondary-container"
                                >
                                  Switch: {sw.playerName || `#${sw.slotId}`} (
                                  {sw.switchedPositions!
                                    .map((p) => `${p.position}${typeof p.fromMinute === 'number' ? ` ${p.fromMinute}'` : ''}`)
                                    .join(' → ')}
                                  )
                                </span>
                              ))}
                            </div>
                          );
                        })()}

                        {m.notes && (
                          <blockquote className="border-l-2 border-dark-outline pl-3 py-0.5 font-body text-body-sm text-dark-on-surface-variant">
                            &ldquo;{m.notes}&rdquo;
                          </blockquote>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            )}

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
                <div className="bg-[#0F1713] border border-dark-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
                  <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                    Locked Team Tactics Snapshot
                  </span>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-4 font-body text-body-sm">
                    <div>
                      <span className="text-dark-on-surface-variant">Playstyle: </span>
                      <span className="text-dark-on-surface font-semibold">
                        {detail.teamTactics.teamPlaystyle}
                      </span>
                    </div>
                    <div>
                      <span className="text-dark-on-surface-variant">Build-Up: </span>
                      <span className="text-dark-on-surface">{detail.teamTactics.buildUpApproach}</span>
                    </div>
                    <div>
                      <span className="text-dark-on-surface-variant">Attacking: </span>
                      <span className="text-dark-on-surface">
                        {detail.teamTactics.attackingApproach}
                      </span>
                    </div>
                    <div>
                      <span className="text-dark-on-surface-variant">Defensive: </span>
                      <span className="text-dark-on-surface">
                        {detail.teamTactics.defensiveApproach}
                      </span>
                    </div>
                    <div>
                      <span className="text-dark-on-surface-variant">Passing / Tempo: </span>
                      <span className="text-dark-on-surface">
                        {detail.teamTactics.passingStyle} · {detail.teamTactics.tempo}
                      </span>
                    </div>
                    <div>
                      <span className="text-dark-on-surface-variant">Sliders: </span>
                      <span className="font-mono text-dark-on-primary-container">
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

                <div className="bg-[#0F1713] border border-dark-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
                  <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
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
                          className="px-2 py-0.5 rounded bg-dark-surface-dim border border-dark-outline-variant font-mono text-[10px] text-dark-on-surface"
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
                        Substitutes Bench ({detail.bench.filter((b) => Boolean(b.assignedPlayer)).length}/12)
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
                                className="px-2 py-0.5 rounded bg-[#0F2117] border border-dark-primary/35 font-mono text-[10px] text-dark-on-surface"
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

            <PostMatchModal
              isOpen={isLogModalOpen}
              block={detail}
              initialMatch={editingMatch}
              initialTab={modalInitialTab}
              submitting={submittingMatch}
              errorMessage={matchError}
              onClose={() => {
                setIsLogModalOpen(false);
                setEditingMatch(null);
                setMatchError(null);
              }}
              onSubmitMatch={handleSaveMatch}
            />
          </>
        )}
      </section>
    </main>
  );
}
