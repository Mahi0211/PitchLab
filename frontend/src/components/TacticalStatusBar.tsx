import { useEffect, useRef, useState } from 'react';
import { PITCH_BOUNDS } from '../data/formations';
import { getZoneAtCoords } from '../data/zones';
import type {
  BenchPlayerSlot,
  PlayerSlot,
  TeamTacticsConfig,
} from '../types/formation';
import { getDisplaySlotState } from './PitchCanvas';

const TOTAL_BENCH_SLOTS = 12;

interface TacticalStatusBarProps {
  formationVersion?: number;
  isCustomSelected: boolean;
  isDirty: boolean;
  selectedPlayer: PlayerSlot;
  pendingPositionSave: boolean;
  fluidEnabled: boolean;
  fluidPhase: 'attacking' | 'defending';
  bench: readonly BenchPlayerSlot[];
  experimentCount: number;
  teamTactics: TeamTacticsConfig;
  onSetPlayerCoords: (id: number, x: number, y: number) => void;
  onSavePosition: () => void;
  onCloneVersion: () => void;
  onStartExperiment: () => void;
  onOpenMergeExperiment: () => void;
  onClickBenchSlot: (benchSlot: number) => void;
  onSwapWithStarter: (benchSlot: number) => void;
  onClearBenchSlot: (benchSlot: number) => void;
}

export function TacticalStatusBar({
  formationVersion,
  isCustomSelected,
  isDirty,
  selectedPlayer,
  pendingPositionSave,
  fluidEnabled,
  fluidPhase,
  bench,
  experimentCount,
  teamTactics,
  onSetPlayerCoords,
  onSavePosition,
  onCloneVersion,
  onStartExperiment,
  onOpenMergeExperiment,
  onClickBenchSlot,
  onSwapWithStarter,
  onClearBenchSlot,
}: TacticalStatusBarProps) {
  const displaySlot = getDisplaySlotState(selectedPlayer, fluidEnabled, fluidPhase);
  const currentZone = getZoneAtCoords(displaySlot.x, displaySlot.y);
  const canSave = pendingPositionSave || (isCustomSelected && isDirty);
  const saveLabel = isCustomSelected && isDirty ? 'Save Changes' : 'Apply Coordinates';
  const filledBenchCount = bench.filter((b) => Boolean(b.assignedPlayer)).length;

  const [xInput, setXInput] = useState(displaySlot.x.toFixed(1));
  const [yInput, setYInput] = useState(displaySlot.y.toFixed(1));
  const editingXRef = useRef(false);
  const editingYRef = useRef(false);

  useEffect(() => {
    if (!editingXRef.current) {
      setXInput(displaySlot.x.toFixed(1));
    }
    if (!editingYRef.current) {
      setYInput(displaySlot.y.toFixed(1));
    }
  }, [selectedPlayer.id, displaySlot.x, displaySlot.y, fluidEnabled, fluidPhase]);

  const commitCoordInput = (axis: 'x' | 'y', raw: string) => {
    const num = Number(raw);
    if (!Number.isFinite(num) || raw.trim() === '') {
      setXInput(displaySlot.x.toFixed(1));
      setYInput(displaySlot.y.toFixed(1));
      return;
    }
    if (axis === 'x') {
      const clampedX = Math.max(
        PITCH_BOUNDS.minX,
        Math.min(PITCH_BOUNDS.maxX, Math.round(num * 10) / 10)
      );
      setXInput(clampedX.toFixed(1));
      if (clampedX !== displaySlot.x) {
        onSetPlayerCoords(selectedPlayer.id, clampedX, displaySlot.y);
      }
    } else {
      const clampedY = Math.max(
        PITCH_BOUNDS.minY,
        Math.min(PITCH_BOUNDS.maxY, Math.round(num * 10) / 10)
      );
      setYInput(clampedY.toFixed(1));
      if (clampedY !== displaySlot.y) {
        onSetPlayerCoords(selectedPlayer.id, displaySlot.x, clampedY);
      }
    }
  };

  return (
    <aside
      aria-label="Formation telemetry and matchday bench"
      className="order-2 lg:order-3 w-full flex flex-col gap-3 lg:h-[calc(100dvh-134px)] lg:min-h-[540px]"
    >
      {/* Card 1: Active Tactics & Experiment Controls */}
      <section className="bg-[#0F1512] border border-dark-outline-variant rounded-xl p-4 flex flex-col gap-3 shrink-0 shadow-[0_8px_28px_rgba(0,0,0,0.3)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
              Active Tactics
            </span>
            {isDirty && (
              <span className="w-1.5 h-1.5 rounded-full bg-dark-on-secondary-container" title="Unsaved changes" />
            )}
          </div>
          <span className="font-mono text-[11px] text-dark-on-surface">
            Press {teamTactics.pressingIntensity} · Line {teamTactics.defensiveLine}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onStartExperiment}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0D261A] border border-dark-primary/45 text-dark-primary font-label text-[12px] font-semibold hover:bg-dark-primary hover:text-dark-on-primary transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              science
            </span>
            <span>Start 10-Match Test</span>
          </button>

          {experimentCount > 0 && (
            <button
              type="button"
              onClick={onOpenMergeExperiment}
              title="Merge current formation changes into an experiment for future matches"
              className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container font-label text-[12px] font-semibold hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                merge
              </span>
            </button>
          )}

          {isCustomSelected && (
            <button
              type="button"
              onClick={onCloneVersion}
              title="Clone a new version without overwriting this formation"
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#151E19] border border-dark-outline-variant text-dark-on-surface font-mono text-[12px] hover:border-dark-primary/50 transition-colors"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                content_copy
              </span>
              <span>v{(formationVersion ?? 1) + 1}</span>
            </button>
          )}
        </div>
      </section>

      {/* Card 2: Position Telemetry */}
      <section className="bg-[#0F1512] border border-dark-outline-variant rounded-xl p-4 flex flex-col gap-3 shrink-0 shadow-[0_8px_28px_rgba(0,0,0,0.3)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
              Position Telemetry
            </span>
            {fluidEnabled && (
              <span
                className={`px-1.5 py-0.2 rounded font-mono text-[9px] font-bold uppercase ${
                  fluidPhase === 'defending'
                    ? 'bg-blue-500/20 text-blue-300'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {fluidPhase === 'defending' ? 'DEF' : 'ATK'}
              </span>
            )}
          </div>
          <span
            title={currentZone.name}
            className="font-mono text-[11px] font-semibold text-dark-primary truncate max-w-[140px]"
          >
            Z{currentZone.id} {currentZone.channel.split(' ')[0]}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] text-dark-on-surface-variant">X (%)</span>
              <button
                type="button"
                onClick={() => onSetPlayerCoords(selectedPlayer.id, 50, displaySlot.y)}
                disabled={Math.abs(displaySlot.x - 50) < 0.05}
                title="Center X axis at exactly 50.0%"
                className="font-mono text-[9px] text-dark-primary hover:underline disabled:opacity-30 disabled:pointer-events-none"
              >
                50%
              </button>
            </div>
            <input
              type="number"
              step={0.1}
              min={PITCH_BOUNDS.minX}
              max={PITCH_BOUNDS.maxX}
              aria-label="Position X coordinate (%)"
              value={xInput}
              onFocus={() => {
                editingXRef.current = true;
              }}
              onChange={(e) => {
                const raw = e.target.value;
                setXInput(raw);
                const n = Number(raw);
                if (
                  raw.trim() !== '' &&
                  Number.isFinite(n) &&
                  n >= PITCH_BOUNDS.minX &&
                  n <= PITCH_BOUNDS.maxX
                ) {
                  onSetPlayerCoords(selectedPlayer.id, n, displaySlot.y);
                }
              }}
              onBlur={() => {
                editingXRef.current = false;
                commitCoordInput('x', xInput);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
              className="w-full bg-[#090E0C] border border-dark-outline-variant focus:border-dark-primary rounded-lg px-2.5 py-2 font-mono text-[13px] font-semibold text-white tabular-nums focus:ring-0 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <span className="font-mono text-[10px] text-dark-on-surface-variant">Y (%)</span>
            <input
              type="number"
              step={0.1}
              min={PITCH_BOUNDS.minY}
              max={PITCH_BOUNDS.maxY}
              aria-label="Position Y coordinate (%)"
              value={yInput}
              onFocus={() => {
                editingYRef.current = true;
              }}
              onChange={(e) => {
                const raw = e.target.value;
                setYInput(raw);
                const n = Number(raw);
                if (
                  raw.trim() !== '' &&
                  Number.isFinite(n) &&
                  n >= PITCH_BOUNDS.minY &&
                  n <= PITCH_BOUNDS.maxY
                ) {
                  onSetPlayerCoords(selectedPlayer.id, displaySlot.x, n);
                }
              }}
              onBlur={() => {
                editingYRef.current = false;
                commitCoordInput('y', yInput);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
              className="w-full bg-[#090E0C] border border-dark-outline-variant focus:border-dark-primary rounded-lg px-2.5 py-2 font-mono text-[13px] font-semibold text-white tabular-nums focus:ring-0 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={!canSave}
          onClick={onSavePosition}
          className="w-full inline-flex items-center justify-center px-3 py-2 rounded-lg bg-[#151E19] border border-dark-outline-variant text-white font-label text-[12px] font-semibold hover:border-dark-primary/70 hover:bg-[#192620] disabled:opacity-45 disabled:pointer-events-none transition-colors"
        >
          {saveLabel}
        </button>
      </section>

      {/* Card 3: Clean Matchday Bench (12 Substitutes) */}
      <section className="bg-[#0F1512] border border-dark-outline-variant rounded-xl p-4 flex flex-col gap-3 flex-1 min-h-0 shadow-[0_8px_28px_rgba(0,0,0,0.3)]">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
            Bench
          </span>
          <span className="font-mono text-[11px] font-semibold text-dark-primary tabular-nums">
            {filledBenchCount} / {TOTAL_BENCH_SLOTS} Subs
          </span>
        </div>

        <div className="flex flex-col gap-1.5 overflow-y-auto skills-scrollbar pr-0.5 flex-1 min-h-[160px]">
          {Array.from({ length: TOTAL_BENCH_SLOTS }, (_, idx) => {
            const slotNum = idx + 1;
            const entry = bench.find((b) => b.benchSlot === slotNum);
            const assigned = entry?.assignedPlayer;
            const atkStyle = assigned?.attackingPlaystyle || assigned?.playerPlaystyle;

            if (!assigned) {
              return (
                <button
                  key={slotNum}
                  type="button"
                  onClick={() => onClickBenchSlot(slotNum)}
                  className="w-full rounded-lg border border-dashed border-dark-outline-variant/80 bg-[#0A0F0D]/60 hover:border-dark-primary/60 hover:bg-[#131C17] px-3 py-2 flex items-center justify-between text-left transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[10px] font-semibold text-dark-on-surface-variant w-5">
                      B{slotNum}
                    </span>
                    <span className="font-body text-[12px] text-dark-on-surface-variant">
                      Add Bench Player
                    </span>
                  </div>
                  <span className="material-symbols-outlined text-[15px] text-dark-primary" aria-hidden="true">
                    add
                  </span>
                </button>
              );
            }

            return (
              <div
                key={slotNum}
                className="group rounded-lg border border-transparent hover:border-dark-outline-variant bg-[#0B100E] hover:bg-[#121916] px-2.5 py-2 flex items-center justify-between gap-2 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onClickBenchSlot(slotNum)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                  title="Click to edit or replace bench player"
                >
                  <span className="font-mono text-[10px] font-semibold text-dark-on-surface-variant w-5 shrink-0">
                    B{slotNum}
                  </span>
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-headline text-[12.5px] font-semibold text-white truncate">
                        {assigned.name}
                      </span>
                      {assigned.overallRating !== undefined && (
                        <span className="font-mono text-[11px] font-bold text-dark-primary shrink-0">
                          {assigned.overallRating}
                        </span>
                      )}
                    </div>
                    <span className="font-body text-[11px] text-dark-on-surface-variant truncate">
                      {assigned.naturalPosition}
                      {atkStyle ? ` · ${atkStyle}` : ''}
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSwapWithStarter(slotNum)}
                    title={`Swap into starter #${selectedPlayer.id}`}
                    className="w-7 h-7 rounded-lg bg-[#0D261A] border border-dark-primary/35 text-dark-primary hover:bg-dark-primary hover:text-dark-on-primary inline-flex items-center justify-center transition-colors"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      swap_horiz
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onClearBenchSlot(slotNum)}
                    title={`Clear bench B${slotNum}`}
                    className="w-6 h-7 rounded-lg text-dark-on-surface-variant opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-300 inline-flex items-center justify-center transition-opacity"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </aside>
  );
}
