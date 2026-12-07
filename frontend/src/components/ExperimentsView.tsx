import { useEffect, useState } from 'react';
import { fetchBlockDetail } from '../api/blocksApi';
import type { MatchBlockDetail, MatchBlockListItem } from '../types/formation';
import { SquadSummaryStrip } from './SquadSummaryStrip';

interface ExperimentsViewProps {
  blocks: MatchBlockListItem[];
  onOpenStartModal: () => void;
  onGoToLab: () => void;
}

export function ExperimentsView({
  blocks,
  onOpenStartModal,
  onGoToLab,
}: ExperimentsViewProps) {
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(blocks[0]?.id ?? null);
  const [detail, setDetail] = useState<MatchBlockDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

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

  return (
    <main className="flex-1 w-full px-page-margin py-gutter-md grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-gutter-md items-start">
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
            const isComplete = block.status === 'completed';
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
                      isComplete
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
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg">
        {loadingDetail || !detail ? (
          <div className="py-12 text-center font-body text-body-md text-dark-on-surface-variant">
            Loading experiment details...
          </div>
        ) : (
          <>
            <header className="flex flex-wrap items-start justify-between gap-gutter-md border-b border-dark-outline-variant pb-gutter-md">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-gutter-sm">
                  <h2 className="font-headline text-headline-md text-dark-on-surface">
                    {detail.name}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                      detail.status === 'completed'
                        ? 'bg-dark-primary text-dark-on-primary font-semibold'
                        : 'bg-dark-secondary-container text-dark-on-secondary-container'
                    }`}
                  >
                    {detail.status === 'completed' ? 'Completed (10/10)' : 'In Progress'}
                  </span>
                </div>
                <span className="font-mono text-mono-sm text-dark-on-primary-container">
                  Locked Formation: {detail.formationName} · {detail.teamTactics.teamPlaystyle}
                </span>
                {detail.notes && (
                  <p className="font-body text-body-sm text-dark-on-surface-variant pt-1">
                    {detail.notes}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-gutter-sm font-mono text-mono-sm">
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded px-3 py-2">
                  <div className="text-[10px] text-dark-on-surface-variant uppercase">Progress</div>
                  <div className="text-title-sm text-dark-on-surface tabular-nums">
                    {detail.summary.matchesPlayed}/{detail.targetMatches}
                  </div>
                </div>
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded px-3 py-2">
                  <div className="text-[10px] text-dark-on-surface-variant uppercase">Points</div>
                  <div className="text-title-sm text-dark-primary tabular-nums">
                    {detail.summary.wins * 3 + detail.summary.draws} pts
                  </div>
                </div>
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded px-3 py-2">
                  <div className="text-[10px] text-dark-on-surface-variant uppercase">GF / GA</div>
                  <div className="text-title-sm text-dark-on-surface tabular-nums">
                    {detail.summary.goalsFor} / {detail.summary.goalsAgainst}
                  </div>
                </div>
              </div>
            </header>

            {/* 10-Match Progress Slots */}
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                10-Match Evaluation Tracker
              </span>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                {Array.from({ length: detail.targetMatches }, (_, idx) => {
                  const matchNum = idx + 1;
                  const match = detail.summary.trendSeries[idx];
                  return (
                    <div
                      key={matchNum}
                      className={`rounded border p-2 flex flex-col items-center justify-center gap-0.5 ${
                        match
                          ? match.result === 'W'
                            ? 'bg-[#12291E] border-dark-primary text-dark-primary'
                            : match.result === 'D'
                              ? 'bg-dark-secondary-container border-[#6E4B14] text-dark-on-secondary-container'
                              : 'bg-dark-tertiary-container/40 border-dark-tertiary-container text-dark-tertiary'
                          : 'bg-dark-surface-dim border-dark-outline-variant text-dark-outline'
                      }`}
                    >
                      <span className="font-mono text-[10px]">M{matchNum}</span>
                      <span className="font-headline text-title-sm font-bold tabular-nums">
                        {match ? match.result : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Locked Tactical Snapshot */}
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
                  Locked Squad Shape
                </span>
                <SquadSummaryStrip breakdown={detail.tacticalBreakdown} />
              </div>
            </div>

            <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-gutter-md flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-0.5">
                <span className="font-headline text-title-sm text-dark-on-surface">
                  Next: Phase 2 Post-Match Logger &amp; Phase 3 Screenshot OCR
                </span>
                <span className="font-body text-body-sm text-dark-on-surface-variant">
                  This experiment is locked in PostgreSQL/SQLite. Next we&apos;ll add the match-by-match
                  stats, goal-zone logger, and 6-screenshot OCR verification workbench right here.
                </span>
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
