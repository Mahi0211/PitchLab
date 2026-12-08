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
        <div className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-xl max-w-lg w-full flex flex-col items-center text-center gap-gutter-md">
          <div className="w-12 h-12 rounded-md bg-dark-primary-container border border-dark-primary/40 flex items-center justify-center text-dark-primary">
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
              className="px-gutter-lg py-gutter-sm rounded bg-dark-primary text-dark-on-primary font-label text-label-lg font-semibold"
            >
              Start Experiment From Current Setup
            </button>
            <button
              type="button"
              onClick={onGoToLab}
              className="px-gutter-lg py-gutter-sm rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-label-lg"
            >
              Back to Formation Lab
            </button>
          </div>
        </div>
      </main>
    );
  }

  const isCompleted = Boolean(detail && detail.summary.matchesPlayed >= detail.targetMatches);

  return (
    <main className="flex-1 w-full px-page-margin py-gutter-md grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] gap-gutter-md items-start">
      {/* Left List of Experiments */}
      <aside className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-title-sm text-dark-on-surface">
            10-Match Experiments
          </h2>
          <button
            type="button"
            onClick={onOpenStartModal}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              add
            </span>
            <span>New</span>
          </button>
        </div>

        <div className="flex flex-col gap-gutter-sm">
          {blocks.map((block) => {
            const isSelected = block.id === selectedBlockId;
            const blockDone = block.status === 'completed';
            return (
              <button
                key={block.id}
                type="button"
                onClick={() => setSelectedBlockId(block.id)}
                className={`text-left rounded p-gutter-md border transition-colors duration-state-change flex flex-col gap-gutter-xs ${
                  isSelected
                    ? 'bg-[#12291E] border-dark-primary'
                    : 'bg-dark-surface-container hover:bg-dark-surface-bright border-dark-outline-variant'
                }`}
              >
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-headline text-title-sm text-dark-on-surface truncate">
                    {block.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-[10px] tabular-nums shrink-0 ${
                      blockDone
                        ? 'bg-dark-primary text-dark-on-primary font-semibold'
                        : 'bg-dark-secondary-container text-dark-on-secondary-container'
                    }`}
                  >
                    {block.summary.matchesPlayed}/{block.targetMatches}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-dark-on-surface-variant truncate">
                  {block.formationName} · {block.teamTactics.teamPlaystyle}
                </span>
                <div className="flex items-center justify-between font-mono text-[11px] pt-1">
                  <span className="text-dark-on-primary-container">
                    {block.summary.wins}W-{block.summary.draws}D-{block.summary.losses}L
                  </span>
                  <span className="text-dark-secondary">
                    {block.screenshotCount}/6 screens
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Experiment Detail */}
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md min-w-0">
        {loadingDetail || !detail ? (
          <div className="py-12 text-center font-body text-body-md text-dark-on-surface-variant">
            Loading experiment details...
          </div>
        ) : (
          <>
            <header className="flex flex-wrap items-start justify-between gap-gutter-md border-b border-dark-outline-variant pb-gutter-md">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <h2 className="font-headline text-headline-md text-dark-on-surface">
                    {detail.name}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                      isCompleted
                        ? 'bg-dark-primary text-dark-on-primary font-semibold'
                        : 'bg-dark-secondary-container text-dark-on-secondary-container'
                    }`}
                  >
                    {isCompleted ? 'Completed (10/10)' : 'In Progress'}
                  </span>
                </div>
                <span className="font-mono text-mono-sm text-dark-on-primary-container">
                  Locked Formation: {detail.formationName} · {detail.teamTactics.teamPlaystyle}
                </span>
                {detail.notes && (
                  <p className="font-body text-body-sm text-dark-on-surface-variant pt-0.5">
                    {detail.notes}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm font-mono text-mono-sm">
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded px-3 py-1.5">
                  <div className="text-[10px] text-dark-on-surface-variant uppercase">Progress</div>
                  <div className="text-title-sm text-dark-on-surface tabular-nums">
                    {detail.summary.matchesPlayed}/{detail.targetMatches}
                  </div>
                </div>
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded px-3 py-1.5">
                  <div className="text-[10px] text-dark-on-surface-variant uppercase">Points</div>
                  <div className="text-title-sm text-dark-primary tabular-nums">
                    {detail.summary.wins * 3 + detail.summary.draws} pts
                  </div>
                </div>
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded px-3 py-1.5">
                  <div className="text-[10px] text-dark-on-surface-variant uppercase">GF / GA</div>
                  <div className="text-title-sm text-dark-on-surface tabular-nums">
                    {detail.summary.goalsFor} / {detail.summary.goalsAgainst}
                  </div>
                </div>
                {!isCompleted && (
                  <button
                    type="button"
                    onClick={openNewMatchModal}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold"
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
                  className="inline-flex items-center justify-center w-9 h-9 rounded bg-dark-surface-container border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-error"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    delete
                  </span>
                </button>
              </div>
            </header>

            {/* 10-Match Progress Slots */}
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
                        ? `Click to edit Match #${matchNum}`
                        : isNextEmpty
                          ? `Click to log Match #${matchNum}`
                          : `Match #${matchNum}`
                    }
                    className={`rounded border p-2 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                      match
                        ? match.result === 'W'
                          ? 'bg-[#12291E] border-dark-primary text-dark-primary hover:bg-[#173627] cursor-pointer'
                          : match.result === 'D'
                            ? 'bg-dark-secondary-container border-[#6E4B14] text-dark-on-secondary-container hover:opacity-90 cursor-pointer'
                            : 'bg-dark-tertiary-container/40 border-dark-tertiary-container text-dark-tertiary hover:opacity-90 cursor-pointer'
                        : isNextEmpty
                          ? 'bg-dark-surface-dim border-dark-primary/45 text-dark-on-surface-variant hover:border-dark-primary cursor-pointer'
                          : 'bg-dark-surface-dim border-dark-outline-variant text-dark-outline cursor-default'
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

            {/* Experiment Workspace Sub-Tabs */}
            <nav
              aria-label="Experiment workbench sections"
              className="flex flex-wrap gap-1.5 border-b border-dark-outline-variant pb-gutter-sm"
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
                    className={`px-3 py-1.5 rounded-full font-label text-label-sm transition-colors ${
                      active
                        ? 'bg-dark-primary text-dark-on-primary font-semibold'
                        : 'bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-on-surface'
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
                  <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-gutter-lg text-center flex flex-col items-center gap-2">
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
                      className="mt-1 px-4 py-1.5 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold"
                    >
                      Log Match 1/{detail.targetMatches}
                    </button>
                  </div>
                ) : (
                  detail.matches.map((m) => (
                    <article
                      key={m.id}
                      className="bg-dark-surface-container border border-dark-outline-variant rounded p-gutter-md flex flex-col gap-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                              m.result === 'W'
                                ? 'bg-[#12291E] text-dark-primary'
                                : m.result === 'D'
                                  ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                                  : 'bg-dark-tertiary-container/40 text-dark-tertiary'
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
                          <span>{m.completenessScore}% data</span>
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
                            className="text-dark-primary hover:underline"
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

                      <div className="flex flex-wrap gap-3 font-mono text-[11px] text-dark-on-primary-container">
                        {typeof m.possessionPct === 'number' && <span>Poss: {m.possessionPct}%</span>}
                        {typeof m.shots === 'number' && (
                          <span>
                            Shots: {m.shots} ({m.shotsOnTarget ?? '?'} SOT)
                          </span>
                        )}
                        {typeof m.passAccuracyPct === 'number' && (
                          <span>Pass Acc: {m.passAccuracyPct}%</span>
                        )}
                        {typeof m.tackles === 'number' && <span>Tackles: {m.tackles}</span>}
                        {typeof m.avgRating === 'number' && <span>Rating: {m.avgRating}</span>}
                        {m.scoredGoals.length > 0 && (
                          <span>
                            Scored Zones: {m.scoredGoals.map((g) => `Z${g.zoneId}`).join(', ')}
                          </span>
                        )}
                        {m.concededGoals.length > 0 && (
                          <span className="text-dark-tertiary">
                            Conceded Zones: {m.concededGoals.map((g) => `Z${g.zoneId}`).join(', ')}
                          </span>
                        )}
                      </div>

                      {m.notes && (
                        <p className="font-body text-body-sm text-dark-on-surface-variant">
                          “{m.notes}”
                        </p>
                      )}
                    </article>
                  ))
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
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-gutter-md flex flex-col gap-gutter-sm">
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
                  </div>
                </div>

                <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-gutter-md flex flex-col gap-gutter-sm">
                  <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                    Locked Squad Shape &amp; Player Instructions
                  </span>
                  <SquadSummaryStrip breakdown={detail.tacticalBreakdown} />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {detail.players.map((p) => (
                      <span
                        key={p.id}
                        className="px-2 py-0.5 rounded bg-dark-surface-dim border border-dark-outline-variant font-mono text-[10px] text-dark-on-surface"
                      >
                        {p.code}@Z{p.zoneId ?? '?'}
                        {(p.instructions ?? []).length > 0
                          ? ` [${(p.instructions ?? []).join(', ')}]`
                          : ''}
                      </span>
                    ))}
                  </div>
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
