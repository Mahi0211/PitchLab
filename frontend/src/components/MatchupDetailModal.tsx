import { useMemo, useRef } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { usePresence } from '../hooks/usePresence';
import type { MatchBlockDetail } from '../types/formation';
import { getMatchupDetail, type MatchupRow } from '../utils/tacticalInsights';

interface MatchupDetailModalProps {
  row: MatchupRow | null;
  blocks: readonly MatchBlockDetail[];
  onClose: () => void;
  onOpenExperiment: (blockId: string) => void;
  onScoutOpponent: (row: MatchupRow) => void;
}

export function MatchupDetailModal({
  row,
  blocks,
  onClose,
  onOpenExperiment,
  onScoutOpponent,
}: MatchupDetailModalProps) {
  const lastRowRef = useRef<MatchupRow | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  if (row) lastRowRef.current = row;
  const displayRow = row ?? lastRowRef.current;
  const { mounted, closing } = usePresence(Boolean(row), 180);

  useDialogA11y({
    isOpen: Boolean(row),
    containerRef: dialogRef,
    onClose,
  });

  const detail = useMemo(
    () => (displayRow ? getMatchupDetail(blocks, displayRow) : null),
    [blocks, displayRow]
  );

  if (!mounted || !displayRow || !detail) return null;

  const badgeClass =
    displayRow.status === 'best'
      ? 'bg-dark-primary/15 border-dark-primary/45 text-dark-primary'
      : displayRow.status === 'struggle'
        ? 'bg-rose-500/15 border-rose-400/45 text-rose-300'
        : 'bg-white/[0.06] border-white/15 text-dark-on-surface-variant';
  const badgeText =
    displayRow.status === 'best'
      ? 'BEST VS'
      : displayRow.status === 'struggle'
        ? 'STRUGGLES'
        : 'EVEN';

  return (
    <div
      className={`${
        closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
      } fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4`}
      role="dialog"
      aria-modal="true"
      aria-label={`Matchup details vs ${displayRow.label}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`${
          closing ? 'modal-exit' : 'modal-enter'
        } w-full max-w-3xl max-h-[88vh] liquid-glass border rounded-lg overflow-hidden flex flex-col focus:outline-none`}
      >
        <header className="px-5 py-4 border-b border-white/10 flex items-start justify-between gap-3 shrink-0">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                {displayRow.kind === 'formation' ? 'Opponent Formation' : 'Opponent Playstyle'}
              </span>
              <span className={`px-2 py-0.5 rounded-full border font-mono text-[9.5px] font-bold ${badgeClass}`}>
                {badgeText}
              </span>
            </div>
            <h2 className="font-headline text-[20px] font-bold text-white truncate">
              vs {displayRow.label}
            </h2>
            <p className="font-mono text-[11px] text-dark-primary">
              {displayRow.wins}W-{displayRow.draws}D-{displayRow.losses}L · {displayRow.winRatePct}% win rate across {displayRow.matches} logged match{displayRow.matches === 1 ? '' : 'es'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close matchup details"
            className="w-8 h-8 rounded-lg bg-[#141C18] border border-dark-outline-variant text-dark-on-surface-variant hover:text-white inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-5 overflow-y-auto skills-scrollbar flex flex-col gap-4">
          {/* 4-Card KPI Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="liquid-glass-well rounded-lg border border-white/10 p-3">
              <span className="block font-mono text-[9.5px] uppercase text-dark-on-surface-variant">
                Goals / Match
              </span>
              <span className="font-mono text-[17px] font-bold text-white tabular-nums">
                {detail.avgGoalsFor.toFixed(1)} : {detail.avgGoalsAgainst.toFixed(1)}
              </span>
            </div>
            <div className="liquid-glass-well rounded-lg border border-white/10 p-3">
              <span className="block font-mono text-[9.5px] uppercase text-dark-on-surface-variant">
                Possession Avg
              </span>
              <span className="font-mono text-[17px] font-bold text-dark-primary tabular-nums">
                {detail.avgPossessionPct !== null ? `${detail.avgPossessionPct}%` : '—'}
              </span>
            </div>
            <div className="liquid-glass-well rounded-lg border border-white/10 p-3">
              <span className="block font-mono text-[9.5px] uppercase text-dark-on-surface-variant">
                Shots Avg
              </span>
              <span className="font-mono text-[17px] font-bold text-white tabular-nums">
                {detail.avgShots !== null ? detail.avgShots : '—'}
              </span>
            </div>
            <div className="liquid-glass-well rounded-lg border border-white/10 p-3">
              <span className="block font-mono text-[9.5px] uppercase text-dark-on-surface-variant">
                Pass Acc Avg
              </span>
              <span className="font-mono text-[17px] font-bold text-sky-300 tabular-nums">
                {detail.avgPassAccuracyPct !== null ? `${detail.avgPassAccuracyPct}%` : '—'}
              </span>
            </div>
          </div>

          {/* Your Formations vs This Opponent */}
          {detail.byUserFormation.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                Your Formations vs {displayRow.label}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {detail.byUserFormation.map((f) => (
                  <div
                    key={f.key}
                    className="liquid-glass-well rounded-lg border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="block font-headline text-[13px] font-bold text-white truncate">
                        {f.formationName}
                      </span>
                      <span className="block font-mono text-[10px] text-dark-on-surface-variant truncate">
                        {f.playstyle} · {f.goalsFor} GF / {f.goalsAgainst} GA
                      </span>
                    </div>
                    <div className="text-right shrink-0 font-mono">
                      <span className="block text-[12px] font-bold text-dark-primary tabular-nums">
                        {f.winRatePct}%
                      </span>
                      <span className="block text-[10px] text-slate-300 tabular-nums">
                        {f.wins}W-{f.draws}D-{f.losses}L
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Zones & Patterns */}
          {(detail.scoredZones.length > 0 ||
            detail.concededZones.length > 0 ||
            detail.buildUpPatterns.length > 0 ||
            detail.concedeCauses.length > 0) && (
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="liquid-glass-well rounded-lg border border-white/10 p-3 flex flex-col gap-2">
                <span className="font-mono text-[10px] uppercase text-dark-primary font-bold">
                  Attack Signals
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {detail.scoredZones.map((z) => (
                    <span
                      key={`sz-${z.zoneId}`}
                      className="px-2 py-0.5 rounded bg-emerald-500/15 border border-dark-primary/35 font-mono text-[10.5px] text-emerald-200"
                    >
                      Z{z.zoneId} ×{z.count}
                    </span>
                  ))}
                  {detail.buildUpPatterns.map((p) => (
                    <span
                      key={`bp-${p.label}`}
                      className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 font-mono text-[10px] text-slate-200 capitalize"
                    >
                      {p.label} ({p.count})
                    </span>
                  ))}
                  {detail.scoredZones.length === 0 && detail.buildUpPatterns.length === 0 && (
                    <span className="font-body text-[11.5px] text-dark-on-surface-variant">
                      No goal zones logged yet.
                    </span>
                  )}
                </div>
              </div>

              <div className="liquid-glass-well rounded-lg border border-white/10 p-3 flex flex-col gap-2">
                <span className="font-mono text-[10px] uppercase text-rose-300 font-bold">
                  Defensive Signals
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {detail.concededZones.map((z) => (
                    <span
                      key={`cz-${z.zoneId}`}
                      className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-400/35 font-mono text-[10.5px] text-rose-200"
                    >
                      Z{z.zoneId} ×{z.count}
                    </span>
                  ))}
                  {detail.concedeCauses.map((c) => (
                    <span
                      key={`cc-${c.label}`}
                      className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 font-mono text-[10px] text-slate-200 capitalize"
                    >
                      {c.label} ({c.count})
                    </span>
                  ))}
                  {detail.concededZones.length === 0 && detail.concedeCauses.length === 0 && (
                    <span className="font-body text-[11.5px] text-dark-on-surface-variant">
                      No concede causes logged yet.
                    </span>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Individual Match Breakdown */}
          <section className="flex flex-col gap-2">
            <h3 className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
              Matching Games ({detail.matches.length})
            </h3>
            <div className="flex flex-col gap-2">
              {detail.matches.map((m) => (
                <article
                  key={`${m.blockId}-${m.matchId}`}
                  className="liquid-glass-well rounded-lg border border-white/10 p-3 flex flex-col gap-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-full font-mono text-[10.5px] font-bold ${
                          m.result === 'W'
                            ? 'bg-[#0F2A1C] text-dark-primary'
                            : m.result === 'D'
                              ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                              : 'bg-[#281318] text-[#F27988]'
                        }`}
                      >
                        M{m.matchNumber} · {m.result} {m.goalsFor}-{m.goalsAgainst}
                      </span>
                      <span className="font-headline text-[13px] font-bold text-white truncate">
                        vs {m.opponent}
                      </span>
                      <span className="font-mono text-[10px] text-dark-on-surface-variant truncate">
                        {[m.opponentFormation, m.opponentApproach].filter(Boolean).join(' · ')}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenExperiment(m.blockId);
                      }}
                      className="font-mono text-[10px] text-dark-primary hover:underline shrink-0"
                    >
                      {m.blockName} →
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 font-mono text-[10.5px] text-dark-on-surface-variant tabular-nums">
                    <span>
                      Your XI: <strong className="text-slate-200">{m.formationName}</strong> ({m.teamPlaystyle})
                    </span>
                    {typeof m.possessionPct === 'number' && <span>Poss {m.possessionPct}%</span>}
                    {typeof m.shots === 'number' && (
                      <span>
                        Shots {m.shots}
                        {typeof m.shotsOnTarget === 'number' ? ` (${m.shotsOnTarget} SOT)` : ''}
                      </span>
                    )}
                    {typeof m.passAccuracyPct === 'number' && (
                      <span>Pass {m.passAccuracyPct}%</span>
                    )}
                  </div>

                  {m.notes && (
                    <p className="font-body text-[11.5px] text-slate-300 border-l-2 border-dark-primary/60 pl-2.5 mt-0.5 line-clamp-2">
                      &ldquo;{m.notes}&rdquo;
                    </p>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>

        <footer className="px-5 py-3 border-t border-white/10 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onScoutOpponent(displayRow);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full liquid-pill-active font-label text-[12px] font-bold"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              radar
            </span>
            <span>Scout This Opponent</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-full liquid-glass-well border border-white/15 text-white font-label text-[12px] hover:border-white/30"
          >
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
