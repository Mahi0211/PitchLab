import { useRef } from 'react';
import { resolvePlayerImageUrl } from '../api/playersApi';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { usePresence } from '../hooks/usePresence';
import { getZoneAtCoords } from '../data/zones';
import type { BenchPlayerSlot, PlayerSlot, PlayerTelemetryResponse } from '../types/formation';
import {
  computePlayerHonourTags,
  findPlayerTelemetryRecord,
  getCardThemeVisuals,
  getHonourBadgeClasses,
  resolveCardTheme,
  resolveCurrentExperimentMeta,
} from '../utils/playerTelemetry';
import { getDisplaySlotState } from './PitchCanvas';

interface SquadDrawerProps {
  isOpen: boolean;
  formationName: string;
  currentFormationKey: string;
  players: readonly PlayerSlot[];
  bench: readonly BenchPlayerSlot[];
  selectedPlayerId: number;
  fluidEnabled: boolean;
  fluidPhase: 'attacking' | 'defending';
  playerTelemetry: PlayerTelemetryResponse | null;
  onClose: () => void;
  onSelectStarter: (slotId: number) => void;
  onEditStarter: (slotId: number) => void;
  onEditBench: (benchSlot: number) => void;
  onSwapWithStarter: (benchSlot: number) => void;
}

export function SquadDrawer({
  isOpen,
  formationName,
  currentFormationKey,
  players,
  bench,
  selectedPlayerId,
  fluidEnabled,
  fluidPhase,
  playerTelemetry,
  onClose,
  onSelectStarter,
  onEditStarter,
  onEditBench,
  onSwapWithStarter,
}: SquadDrawerProps) {
  const drawerRef = useRef<HTMLElement>(null);
  const { mounted, closing } = usePresence(isOpen, 180);

  useDialogA11y({
    isOpen,
    containerRef: drawerRef,
    onClose,
  });

  if (!mounted) return null;

  const selected = players.find((p) => p.id === selectedPlayerId) ?? players[0];
  const selectedEff = getDisplaySlotState(selected, fluidEnabled, fluidPhase);
  const selectedZone = getZoneAtCoords(selectedEff.x, selectedEff.y);
  const selectedAssigned = selected.assignedPlayer;
  const selectedImg = resolvePlayerImageUrl(selectedAssigned?.imageUrl);
  const filledBench = bench.filter((b) => Boolean(b.assignedPlayer));
  const currentExpMeta = resolveCurrentExperimentMeta(
    playerTelemetry,
    currentFormationKey,
    formationName
  );
  const selectedTelemetry = findPlayerTelemetryRecord(playerTelemetry, selectedAssigned);
  const selectedBlockStats =
    currentExpMeta && selectedTelemetry
      ? selectedTelemetry.byBlock[currentExpMeta.blockId] ?? null
      : null;
  const selectedHonours = computePlayerHonourTags(selectedTelemetry, selectedBlockStats);

  return (
    <div
      className={`${
        closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
      } fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex justify-end`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Player and Squad Drawer"
    >
      <aside
        ref={drawerRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`${
          closing ? 'drawer-exit' : 'drawer-enter'
        } w-full max-w-md liquid-glass-chrome border-l border-white/10 h-full flex flex-col focus:outline-none`}
      >
        <header className="px-5 py-4 border-b border-dark-outline-variant flex items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-[16px] font-bold text-white">
              Player &amp; 23-Man Squad Drawer
            </h2>
            <p className="font-mono text-[11px] text-dark-primary">
              {formationName} · {players.filter((p) => p.assignedPlayer).length}/11 Starters ·{' '}
              {filledBench.length}/12 Bench
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="w-8 h-8 rounded-lg bg-[#141C18] border border-dark-outline-variant text-dark-on-surface-variant hover:text-white inline-flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto skills-scrollbar p-5 flex flex-col gap-5">
          {/* Selected Starter Focus Card (preserves full portrait preview) */}
          <section className="bg-[#111915] border border-dark-primary/35 rounded-lg p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-dark-primary">
                Focused Starter · Slot #{selected.id} ({selectedEff.code})
              </span>
              <span className="font-mono text-[11px] text-dark-on-surface-variant">
                Z{selectedZone.id} ({selectedEff.x.toFixed(1)}%, {selectedEff.y.toFixed(1)}%)
              </span>
            </div>

            <div className="flex items-center gap-3.5">
              {selectedImg ? (
                <div className="w-16 h-20 rounded-lg overflow-hidden border border-dark-primary/60 bg-[#080E0B] shrink-0">
                  <img
                    src={selectedImg}
                    alt={selectedAssigned?.name ?? selectedEff.code}
                    className="w-full h-full object-cover object-top scale-[1.2] origin-[50%_10%]"
                  />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-full border-2 border-dark-primary bg-[#0B1F15] flex flex-col items-center justify-center shrink-0">
                  <span className="font-headline text-[18px] font-bold text-white">
                    {selectedAssigned?.overallRating ?? selectedEff.code}
                  </span>
                  <span className="font-mono text-[9px] text-dark-primary">{selectedEff.code}</span>
                </div>
              )}

              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <h3 className="font-headline text-[16px] font-bold text-white truncate">
                  {selectedAssigned ? selectedAssigned.name : `Empty ${selectedEff.role}`}
                </h3>
                {selectedAssigned ? (
                  <>
                    <span className="font-mono text-[11px] text-dark-on-surface-variant">
                      Natural {selectedAssigned.naturalPosition} · OVR{' '}
                      <strong className="text-dark-primary">
                        {selectedAssigned.overallRating ?? '—'}
                      </strong>
                    </span>
                    <span className="font-body text-[11.5px] text-dark-on-surface-variant">
                      ATK: {selectedAssigned.attackingPlaystyle || selectedAssigned.playerPlaystyle || '—'} · DEF:{' '}
                      {selectedAssigned.defendingPlaystyle || '—'}
                    </span>
                    {selectedTelemetry && selectedTelemetry.overall.appearances > 0 && (() => {
                      const drawerOverallTheme = resolveCardTheme(selectedTelemetry.overall);
                      const drawerExpTheme = resolveCardTheme(selectedBlockStats);
                      const overallVisuals = getCardThemeVisuals(drawerOverallTheme);
                      const expVisuals = getCardThemeVisuals(drawerExpTheme);
                      return (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 font-mono text-[10px]">
                          <span
                            className={`px-2 py-0.5 rounded border ${
                              drawerExpTheme
                                ? `${expVisuals.cardClass} ${expVisuals.numberTextClass} font-bold`
                                : 'bg-[#0A130E] border-white/10 text-dark-primary'
                            }`}
                          >
                            {drawerExpTheme ? '★ ' : ''}Exp Avg{' '}
                            {selectedBlockStats?.avgRating !== null &&
                            selectedBlockStats?.avgRating !== undefined
                              ? selectedBlockStats.avgRating.toFixed(2)
                              : '—'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                              drawerOverallTheme
                                ? `${overallVisuals.cardClass} ${overallVisuals.numberTextClass} font-bold`
                                : 'bg-[#0A130E] border-white/10 text-white'
                            }`}
                          >
                            {drawerOverallTheme && <span aria-hidden="true">★</span>}
                            <span>
                              {selectedTelemetry.overall.avgRating !== null
                                ? selectedTelemetry.overall.avgRating.toFixed(2)
                                : '—'}
                            </span>
                            <span className="opacity-60">·</span>
                            <span className={drawerOverallTheme ? '' : 'text-amber-300'}>
                              {selectedTelemetry.overall.goals}G
                            </span>
                            <span className="opacity-60">/</span>
                            <span className={drawerOverallTheme ? '' : 'text-sky-300'}>
                              {selectedTelemetry.overall.assists}A
                            </span>
                            <span className="opacity-60">/</span>
                            <span className={drawerOverallTheme ? '' : 'text-violet-300'}>
                              {selectedTelemetry.overall.momCount} MOM
                            </span>
                          </span>
                        </div>
                      );
                    })()}
                    {selectedHonours.length > 0 && (
                      <div className="flex flex-col gap-1 pt-0.5 w-full">
                        {selectedHonours.map((h) => (
                          <div
                            key={h.id}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-0.5 rounded font-label text-[9.5px] font-semibold border ${getHonourBadgeClasses(
                              h.tone
                            )}`}
                          >
                            <span className="truncate">{h.label}</span>
                            <span className="font-mono font-bold shrink-0">{h.statText}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <span className="font-body text-[12px] text-dark-on-surface-variant">
                    Click Edit / Assign Card below to pick from your saved eFootball Player DB.
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onEditStarter(selected.id);
                onClose();
              }}
              className="w-full py-2 rounded-lg bg-dark-primary text-dark-on-primary font-label text-[12px] font-bold hover:opacity-90"
            >
              {selectedAssigned ? 'Edit Card Details or Swap Starter' : 'Assign Player to Slot'}
            </button>
          </section>

          {/* Starting XI List */}
          <section className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
              Starting XI ({players.length})
            </span>
            <div className="flex flex-col gap-1.5">
              {players.map((p) => {
                const eff = getDisplaySlotState(p, fluidEnabled, fluidPhase);
                const isActive = p.id === selected.id;
                const img = resolvePlayerImageUrl(p.assignedPlayer?.imageUrl);
                const rowTelemetry = findPlayerTelemetryRecord(playerTelemetry, p.assignedPlayer);
                return (
                  <div
                    key={p.id}
                    className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                      isActive
                        ? 'bg-[#0F2319] border-dark-primary/65'
                        : 'bg-[#101613] border-dark-outline-variant hover:border-dark-outline'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectStarter(p.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <span className="font-mono text-[11px] font-bold text-dark-primary w-8 shrink-0">
                        {eff.code}
                      </span>
                      {img && (
                        <img
                          src={img}
                          alt={p.assignedPlayer?.name ?? eff.code}
                          className="w-7 h-7 rounded-md object-cover object-top shrink-0 border border-dark-outline-variant"
                        />
                      )}
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-headline text-[12.5px] font-semibold text-white truncate">
                            {p.assignedPlayer ? p.assignedPlayer.name : eff.role}
                          </span>
                          {(() => {
                            const rowTheme = resolveCardTheme(rowTelemetry?.overall ?? null);
                            if (!rowTheme || !rowTelemetry) return null;
                            const badgeStat =
                              rowTheme === 'gold'
                                ? `★ ${rowTelemetry.overall.goals}G`
                                : rowTheme === 'emerald'
                                  ? `★ ${rowTelemetry.overall.avgRating?.toFixed(2) ?? ''}`
                                  : rowTheme === 'sky'
                                    ? `★ ${rowTelemetry.overall.assists}A`
                                    : `★ ${rowTelemetry.overall.momCount} MOM`;
                            return (
                              <span
                                className={`px-1.5 py-0.2 rounded-full border font-mono text-[9px] font-bold shrink-0 ${getHonourBadgeClasses(
                                  rowTheme
                                )}`}
                              >
                                {badgeStat}
                              </span>
                            );
                          })()}
                        </div>
                        <span className="font-mono text-[10px] text-dark-on-surface-variant truncate">
                          #{p.id}
                          {p.assignedPlayer?.overallRating
                            ? ` · OVR ${p.assignedPlayer.overallRating}`
                            : ''}
                          {(p.instructions ?? []).length > 0
                            ? ` · [${p.instructions!.join(', ')}]`
                            : ''}
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onEditStarter(p.id);
                        onClose();
                      }}
                      className="px-2.5 py-1 rounded bg-[#161F1A] border border-dark-outline-variant text-[11px] font-label text-dark-on-surface hover:border-dark-primary/55 shrink-0"
                    >
                      {p.assignedPlayer ? 'Swap' : 'Add'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Bench Summary */}
          <section className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
              Matchday Bench ({filledBench.length}/12)
            </span>
            <div className="flex flex-col gap-1.5">
              {bench.map((b) => {
                const a = b.assignedPlayer;
                return (
                  <div
                    key={b.benchSlot}
                    className="rounded-lg border border-dark-outline-variant bg-[#101613] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onEditBench(b.benchSlot);
                        onClose();
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <span className="font-mono text-[10px] text-dark-on-surface-variant w-6 shrink-0">
                        B{b.benchSlot}
                      </span>
                      <span className="font-headline text-[12px] font-semibold text-white truncate">
                        {a ? `${a.name} (${a.naturalPosition})` : 'Empty Bench Slot'}
                      </span>
                      {a?.overallRating && (
                        <span className="font-mono text-[11px] font-bold text-dark-primary">
                          {a.overallRating}
                        </span>
                      )}
                    </button>
                    {a && (
                      <button
                        type="button"
                        onClick={() => onSwapWithStarter(b.benchSlot)}
                        title={`Swap B${b.benchSlot} with starter #${selected.id}`}
                        className="px-2 py-1 rounded bg-[#0D261A] border border-dark-primary/40 font-mono text-[10px] text-dark-primary hover:bg-dark-primary hover:text-dark-on-primary shrink-0"
                      >
                        Swap → #{selected.id}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
