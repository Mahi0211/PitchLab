import { useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { usePresence } from '../../hooks/usePresence';
import type { MatchLogRecord } from '../../types/formation';
import { formatGoalMinute, getGoalHalfBadge } from './post-match/postMatchHelpers';

interface MatchInspectorDrawerProps {
  isOpen: boolean;
  blockName: string;
  match: MatchLogRecord | null;
  allMatches: readonly MatchLogRecord[];
  onClose: () => void;
  onSelectMatch: (matchId: string) => void;
  onEditMatch: (match: MatchLogRecord, tab?: 'stats' | 'players' | 'goals' | 'notes') => void;
  onDeleteMatch: (matchId: string, matchNum: number) => void;
}

function groupZoneCounts(zoneIds: number[]): string {
  if (zoneIds.length === 0) return 'None';
  const counts = new Map<number, number>();
  for (const id of zoneIds) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([z, count]) => (count > 1 ? `Z${z} ×${count}` : `Z${z}`))
    .join(', ');
}

export function MatchInspectorDrawer({
  isOpen,
  blockName,
  match,
  allMatches,
  onClose,
  onSelectMatch,
  onEditMatch,
  onDeleteMatch,
}: MatchInspectorDrawerProps) {
  const drawerRef = useRef<HTMLElement>(null);
  const { mounted, closing } = usePresence(isOpen, 180);

  useDialogA11y({
    isOpen,
    containerRef: drawerRef,
    onClose,
  });

  if (!mounted) return null;

  return (
    <div
      className={`${
        closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
      } fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex justify-end`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Match Telemetry Drawer"
    >
      <aside
        ref={drawerRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`${
          closing ? 'drawer-exit' : 'drawer-enter'
        } w-full max-w-lg liquid-glass-chrome border-l border-white/10 h-full flex flex-col focus:outline-none`}
      >
        <header className="px-5 py-4 border-b border-dark-outline-variant flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-headline text-[16px] font-bold text-white truncate">
              Match Telemetry Drawer
            </h2>
            <p className="font-mono text-[11px] text-dark-primary truncate">{blockName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close match drawer"
            className="w-8 h-8 rounded-lg bg-[#141C18] border border-dark-outline-variant text-dark-on-surface-variant hover:text-white inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Quick Match Pill Selector */}
        {allMatches.length > 0 && (
          <div className="px-5 py-2.5 border-b border-dark-outline-variant/80 flex items-center gap-1.5 overflow-x-auto skills-scrollbar shrink-0">
            {allMatches.map((m) => {
              const active = match?.id === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMatch(m.id)}
                  className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold shrink-0 border transition-colors ${
                    active
                      ? 'bg-[#0F261A] border-dark-primary text-dark-primary'
                      : 'bg-[#101714] border-dark-outline-variant text-dark-on-surface-variant hover:text-white'
                  }`}
                >
                  M{m.matchNumber} ({m.goalsFor}-{m.goalsAgainst})
                </button>
              );
            })}
          </div>
        )}

        <div className="flex-1 overflow-y-auto skills-scrollbar p-5 flex flex-col gap-5">
          {!match ? (
            <p className="font-body text-body-sm text-dark-on-surface-variant text-center py-10">
              No logged match selected yet. Log a match first to inspect telemetry.
            </p>
          ) : (
            <>
              {/* Scoreline Summary */}
              <div className="liquid-glass border rounded-lg p-4 flex items-center justify-between gap-3">
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                        match.result === 'W'
                          ? 'bg-[#122E20] text-dark-primary'
                          : match.result === 'D'
                            ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                            : 'bg-[#281318] text-[#F27988]'
                      }`}
                    >
                      M{match.matchNumber} · {match.result} {match.goalsFor}-{match.goalsAgainst}
                    </span>
                    <span className="font-mono text-[11px] text-dark-primary font-semibold">
                      {match.completenessScore}% data
                    </span>
                    {match.matchEndType === 'rage_quit_disconnect' && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/45 font-mono text-[10px] font-bold text-sky-200">
                        Rage Quit / DC{typeof match.endedAtMinute === 'number' ? ` ~${match.endedAtMinute}'` : ''}
                      </span>
                    )}
                    {match.matchEndType === 'in_game_forfeit' && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/45 font-mono text-[10px] font-bold text-amber-200">
                        In-Game Quit{typeof match.endedAtMinute === 'number' ? ` ~${match.endedAtMinute}'` : ''}
                      </span>
                    )}
                  </div>
                  <h3 className="font-headline text-[16px] font-bold text-white truncate">
                    vs {match.opponent}
                  </h3>
                  {(match.opponentFormation || match.opponentApproach) && (
                    <span className="font-mono text-[11px] text-dark-on-surface-variant">
                      {match.opponentFormation || 'Formation n/a'}
                      {match.opponentApproach ? ` · ${match.opponentApproach}` : ''}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onEditMatch(match, 'stats');
                    onClose();
                  }}
                  className="px-3.5 py-2 rounded-lg bg-dark-primary text-dark-on-primary font-label text-[12px] font-bold hover:opacity-90 shrink-0"
                >
                  Edit Match
                </button>
              </div>

              {/* Match Telemetry Grid */}
              <section className="flex flex-col gap-2">
                {match.matchEndType === 'rage_quit_disconnect' && (
                  <div className="rounded-lg border border-sky-400/30 bg-sky-500/[0.08] px-3 py-2 font-body text-[12px] text-slate-200">
                    Opponent closed the app / disconnected
                    {typeof match.endedAtMinute === 'number' ? ` around ~${match.endedAtMinute}'` : ''}.
                    Unavailable stats, ratings, and highlights are excluded from averages automatically.
                  </div>
                )}
                <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                  Match Statistics
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-[#101714] border border-dark-outline-variant rounded-lg p-3">
                    <span className="block font-body text-[11px] text-dark-on-surface-variant">
                      Possession
                    </span>
                    <span className="font-mono text-[15px] font-bold text-dark-primary tabular-nums">
                      {typeof match.possessionPct === 'number' ? `${match.possessionPct}%` : '—'}
                    </span>
                  </div>
                  <div className="bg-[#101714] border border-dark-outline-variant rounded-lg p-3">
                    <span className="block font-body text-[11px] text-dark-on-surface-variant">
                      Shots (SOT)
                    </span>
                    <span className="font-mono text-[15px] font-bold text-white tabular-nums">
                      {typeof match.shots === 'number'
                        ? `${match.shots} (${match.shotsOnTarget ?? '?'})`
                        : '—'}
                    </span>
                  </div>
                  <div className="bg-[#101714] border border-dark-outline-variant rounded-lg p-3">
                    <span className="block font-body text-[11px] text-dark-on-surface-variant">
                      Passes
                    </span>
                    <span className="font-mono text-[13px] font-bold text-dark-primary tabular-nums">
                      {typeof match.totalPasses === 'number' || typeof match.successfulPasses === 'number'
                        ? `${match.successfulPasses ?? '?'}/${match.totalPasses ?? '?'}`
                        : typeof match.passAccuracyPct === 'number'
                          ? `${match.passAccuracyPct}%`
                          : '—'}
                    </span>
                  </div>
                  <div className="bg-[#101714] border border-dark-outline-variant rounded-lg p-3">
                    <span className="block font-body text-[11px] text-dark-on-surface-variant">
                      Int / Tkl
                    </span>
                    <span className="font-mono text-[14px] font-bold text-white tabular-nums">
                      {typeof match.interceptions === 'number' || typeof match.tackles === 'number'
                        ? `${match.interceptions ?? 0} / ${match.tackles ?? 0}`
                        : '—'}
                    </span>
                  </div>
                  <div className="bg-[#101714] border border-dark-outline-variant rounded-lg p-3">
                    <span className="block font-body text-[11px] text-dark-on-surface-variant">
                      Team Avg Rating
                    </span>
                    <span className="font-mono text-[15px] font-bold text-dark-secondary tabular-nums">
                      {typeof match.avgRating === 'number' ? match.avgRating : '—'}
                    </span>
                  </div>
                  <div className="bg-[#101714] border border-dark-outline-variant rounded-lg p-3">
                    <span className="block font-body text-[11px] text-dark-on-surface-variant">
                      Scored / Conceded
                    </span>
                    <span className="font-mono text-[12px] font-bold text-white">
                      <span className="text-dark-primary">
                        {groupZoneCounts(match.scoredGoals.map((g) => g.zoneId))}
                      </span>
                      {' / '}
                      <span className="text-[#F27988]">
                        {groupZoneCounts(match.concededGoals.map((g) => g.zoneId))}
                      </span>
                    </span>
                  </div>
                </div>
              </section>

              {/* Goal Zone Reasons */}
              {(match.scoredGoals.length > 0 || match.concededGoals.length > 0) && (
                <section className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                      Goal Breakdown by Zone
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onEditMatch(match, 'goals');
                        onClose();
                      }}
                      className="font-mono text-[11px] text-dark-primary hover:underline"
                    >
                      Edit Goals
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {match.scoredGoals.map((g, i) => (
                      <div
                        key={`sc-${i}`}
                        className="rounded-lg bg-[#0D2117] border border-dark-primary/30 px-3 py-2 flex items-center justify-between text-[12px]"
                      >
                        <span className="font-mono font-bold text-dark-primary">
                          Scored
                          {g.minute !== undefined
                            ? ` · ${formatGoalMinute(g.minute, g.stoppageMinute)}`
                            : ''}
                          {g.stoppageMinute
                            ? ` (${getGoalHalfBadge(g.minute, g.stoppageMinute)})`
                            : ''}
                          {` · Z${g.zoneId}`}
                        </span>
                        <span className="font-body text-dark-on-surface">
                          {g.buildUpPattern ?? 'Build-up not specified'}
                        </span>
                      </div>
                    ))}
                    {match.concededGoals.map((g, i) => (
                      <div
                        key={`cc-${i}`}
                        className="rounded-lg bg-[#231015] border border-[#78313D] px-3 py-2 flex items-center justify-between text-[12px]"
                      >
                        <span className="font-mono font-bold text-[#F27988]">
                          Conceded
                          {g.minute !== undefined
                            ? ` · ${formatGoalMinute(g.minute, g.stoppageMinute)}`
                            : ''}
                          {g.stoppageMinute
                            ? ` (${getGoalHalfBadge(g.minute, g.stoppageMinute)})`
                            : ''}
                          {` · Z${g.zoneId}`}
                        </span>
                        <span className="font-body text-dark-on-surface">
                          {g.concedeCause ?? 'Cause not specified'}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Player Ratings Logged */}
              {match.playerRatings.length > 0 && (
                <section className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                      Player Ratings ({match.playerRatings.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onEditMatch(match, 'players');
                        onClose();
                      }}
                      className="font-mono text-[11px] text-dark-primary hover:underline"
                    >
                      Edit Ratings
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {match.playerRatings.map((pr, idx) => (
                      <div
                        key={`${pr.slotId}-${pr.playerId ?? idx}`}
                        className="rounded-lg bg-[#101714] border border-dark-outline-variant px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="block font-headline text-[12px] font-semibold text-white truncate">
                              {pr.playerName || `Slot #${pr.slotId}`}
                            </span>
                            {pr.isMom && (
                              <span className="px-1.5 py-0.2 rounded-full bg-violet-400/20 border border-violet-400/70 font-mono text-[9px] font-bold text-violet-300 shrink-0">
                                ★ MOM
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-dark-on-surface-variant">
                            {pr.code}
                            {pr.appearanceRole === 'sub_on' ? ' · Sub' : ''}
                            {pr.goals ? <span className="text-amber-300"> · {pr.goals}G</span> : ''}
                            {pr.assists ? <span className="text-sky-300"> · {pr.assists}A</span> : ''}
                          </span>
                        </div>
                        <span className="font-mono text-[12px] font-bold text-dark-primary tabular-nums shrink-0">
                          {pr.rating.toFixed(1)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Notes */}
              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                    Tactical Observation
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onEditMatch(match, 'notes');
                      onClose();
                    }}
                    className="font-mono text-[11px] text-dark-primary hover:underline"
                  >
                    Edit Note
                  </button>
                </div>
                {match.notes ? (
                  <blockquote className="border-l-2 border-dark-primary pl-3.5 py-1 font-body text-[12.5px] text-dark-on-surface-variant leading-relaxed">
                    &ldquo;{match.notes}&rdquo;
                  </blockquote>
                ) : (
                  <p className="font-body text-[12px] text-dark-on-surface-variant/70">
                    No tactical notes recorded for this match.
                  </p>
                )}
              </section>

              {/* Delete Action */}
              <div className="pt-2 border-t border-dark-outline-variant flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteMatch(match.id, match.matchNumber);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#1F0F13] border border-[#6E2634] text-[#F27988] hover:bg-[#2E141A] font-label text-[12px]"
                >
                  Delete Match #{match.matchNumber}
                </button>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
