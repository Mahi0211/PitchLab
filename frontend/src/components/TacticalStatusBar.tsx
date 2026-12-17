import { useEffect, useRef, useState } from 'react';
import { resolvePlayerImageUrl } from '../api/playersApi';
import { PITCH_BOUNDS } from '../data/formations';
import {
  getZoneAllowedPositions,
  getZoneAtCoords,
  normalizeRoleCode,
} from '../data/zones';
import type {
  BenchPlayerSlot,
  PlayerSlot,
  TeamTacticsConfig,
  ZonePositionOption,
} from '../types/formation';
import { getDisplaySlotState } from './PitchCanvas';

const TOTAL_BENCH_SLOTS = 12;

interface TacticalStatusBarProps {
  activeFormationName: string;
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
  onChangePlayerRole: (id: number, option: ZonePositionOption) => void;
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
  activeFormationName,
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
  onChangePlayerRole,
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
  const zoneAllowedPositions =
    displaySlot.cat === 'GK' ? [] : getZoneAllowedPositions(currentZone);
  const canonicalSelectedCode = normalizeRoleCode(displaySlot.code);
  const canSave = pendingPositionSave || (isCustomSelected && isDirty);
  const saveLabel = isCustomSelected ? 'Save Changes' : 'Save Position';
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
      className="order-2 lg:order-3 w-full flex flex-col gap-gutter-md lg:h-[calc(100dvh-92px)] lg:min-h-[540px]"
    >
      {/* Card 1: Active Formation & Experiment Launcher */}
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm shrink-0">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-1.5">
            <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
              Active Formation
            </span>
            {isCustomSelected && formationVersion && (
              <span className="px-1.5 py-0.5 rounded bg-dark-surface-container-high border border-dark-outline-variant font-mono text-[10px] text-dark-secondary tabular-nums">
                v{formationVersion}
              </span>
            )}
          </div>
          {isDirty && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container font-label text-label-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-dark-on-secondary-container" aria-hidden="true" />
              <span>Modified</span>
            </span>
          )}
        </div>

        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-title-sm text-dark-on-surface tabular-nums break-words">
            {activeFormationName}
          </h2>
          <span className="font-mono text-[11px] text-dark-on-surface-variant truncate">
            {teamTactics.teamPlaystyle} · Press {teamTactics.pressingIntensity} · Line {teamTactics.defensiveLine}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-xs pt-0.5">
          <button
            type="button"
            onClick={onStartExperiment}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-dark-primary-container border border-dark-primary/45 text-dark-on-primary-container font-label text-label-sm font-semibold hover:bg-dark-primary hover:text-dark-on-primary transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              science
            </span>
            <span>Start 10-Match Test</span>
          </button>

          <button
            type="button"
            disabled={experimentCount === 0}
            onClick={onOpenMergeExperiment}
            title={
              experimentCount > 0
                ? 'Merge current formation changes into an experiment for future matches'
                : 'Start a 10-match experiment first to merge changes'
            }
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container font-label text-label-sm font-semibold hover:opacity-90 disabled:opacity-45 disabled:pointer-events-none transition-opacity duration-state-change"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              merge
            </span>
            <span>Experiment</span>
          </button>

          {isCustomSelected && (
            <button
              type="button"
              onClick={onCloneVersion}
              title="Save a new version without overwriting this formation"
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-label-sm hover:bg-dark-surface-bright transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                content_copy
              </span>
              <span>v{(formationVersion ?? 1) + 1}</span>
            </button>
          )}
        </div>
      </section>

      {/* Card 2: Position Telemetry & Save Position */}
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm shrink-0">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-xs">
            <span
              className="material-symbols-outlined text-title-sm text-dark-on-primary-container"
              aria-hidden="true"
            >
              my_location
            </span>
            <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
              Position Telemetry
            </span>
            {fluidEnabled && (
              <span
                className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold uppercase ${
                  fluidPhase === 'defending'
                    ? 'bg-blue-500/20 text-blue-300 border border-blue-400/40'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                }`}
              >
                {fluidPhase === 'defending' ? 'Defending' : 'Attacking'}
              </span>
            )}
          </div>
          <span className="px-gutter-sm py-0.5 rounded bg-dark-primary-container border border-dark-primary/35 text-dark-on-primary-container font-headline text-label-sm tabular-nums">
            {displaySlot.code}
          </span>
        </div>

        <div className="flex flex-col gap-gutter-sm">
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-body-md font-semibold text-dark-on-surface leading-tight">
              {displaySlot.role}
            </span>
            <span className="font-mono text-[11px] text-dark-on-primary-container truncate">
              Z{currentZone.id} · {currentZone.name}
            </span>
          </div>
          {zoneAllowedPositions.length > 1 && (
            <div className="flex items-center justify-between gap-2 bg-dark-surface-dim border border-dark-primary/35 rounded px-2.5 py-1.5">
              <span className="font-label text-[10px] text-dark-secondary uppercase tracking-wider">
                Z{currentZone.id} Position
              </span>
              <div className="flex items-center gap-1.5">
                {zoneAllowedPositions.map((option) => {
                  const isActive = canonicalSelectedCode === option.code.toUpperCase();
                  return (
                    <button
                      key={option.code}
                      type="button"
                      onClick={() => onChangePlayerRole(selectedPlayer.id, option)}
                      className={`px-2 py-0.5 rounded font-headline text-[11px] font-bold transition-colors ${
                        isActive
                          ? 'bg-dark-primary text-dark-on-primary'
                          : 'bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
                      }`}
                    >
                      {option.code}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-gutter-sm">
            <label className="bg-dark-surface-dim border border-dark-outline-variant focus-within:border-dark-primary rounded px-gutter-sm py-1 flex items-center justify-between gap-1.5 transition-colors">
              <span className="font-label text-label-sm text-dark-on-surface-variant shrink-0">
                X
              </span>
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() => onSetPlayerCoords(selectedPlayer.id, 50, displaySlot.y)}
                  disabled={Math.abs(displaySlot.x - 50) < 0.05}
                  title="Center X axis at exactly 50.0%"
                  className="px-1 py-0.5 rounded bg-dark-surface-container-high border border-dark-outline-variant font-mono text-[9px] text-dark-primary hover:border-dark-primary/60 disabled:opacity-35 disabled:pointer-events-none shrink-0"
                >
                  50%
                </button>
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
                  className="w-14 bg-transparent border-0 p-0 text-right font-mono text-mono-sm text-dark-on-surface tabular-nums focus:ring-0 focus:outline-none"
                />
                <span className="font-mono text-[11px] text-dark-on-surface-variant shrink-0">
                  %
                </span>
              </div>
            </label>

            <label className="bg-dark-surface-dim border border-dark-outline-variant focus-within:border-dark-primary rounded px-gutter-sm py-1 flex items-center justify-between gap-1.5 transition-colors">
              <span className="font-label text-label-sm text-dark-on-surface-variant shrink-0">
                Y
              </span>
              <div className="flex items-center gap-1 min-w-0">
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
                  className="w-16 bg-transparent border-0 p-0 text-right font-mono text-mono-sm text-dark-on-surface tabular-nums focus:ring-0 focus:outline-none"
                />
                <span className="font-mono text-[11px] text-dark-on-surface-variant shrink-0">
                  %
                </span>
              </div>
            </label>
          </div>
        </div>

        <button
          type="button"
          disabled={!canSave}
          onClick={onSavePosition}
          className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-dark-primary text-dark-on-primary font-label text-label-lg font-semibold disabled:bg-dark-surface-container disabled:text-dark-on-surface-variant disabled:border disabled:border-dark-outline-variant disabled:pointer-events-none hover:opacity-90 transition-opacity duration-state-change"
        >
          <span>{saveLabel}</span>
        </button>
      </section>

      {/* Card 3: Matchday Bench (12 Substitutes) */}
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm flex-1 min-h-0">
        <div className="flex items-center justify-between gap-gutter-sm shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-dark-primary" aria-hidden="true">
              chair
            </span>
            <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
              Bench
            </span>
          </div>
          <span className="font-mono text-mono-sm font-semibold text-dark-on-primary-container tabular-nums">
            {filledBenchCount}/{TOTAL_BENCH_SLOTS} Subs
          </span>
        </div>

        <p className="font-body text-[11px] text-dark-on-surface-variant shrink-0">
          Assign up to 12 substitutes. Swap any sub into selected starter{' '}
          <strong className="text-dark-on-surface">
            #{selectedPlayer.id} ({displaySlot.code})
          </strong>
          .
        </p>

        <div className="flex flex-col gap-1.5 overflow-y-auto skills-scrollbar pr-0.5 flex-1 min-h-[160px]">
          {Array.from({ length: TOTAL_BENCH_SLOTS }, (_, idx) => {
            const slotNum = idx + 1;
            const entry = bench.find((b) => b.benchSlot === slotNum);
            const assigned = entry?.assignedPlayer;
            const imgSrc = resolvePlayerImageUrl(assigned?.imageUrl);
            const atkStyle = assigned?.attackingPlaystyle || assigned?.playerPlaystyle;

            if (!assigned) {
              return (
                <button
                  key={slotNum}
                  type="button"
                  onClick={() => onClickBenchSlot(slotNum)}
                  className="w-full rounded border border-dashed border-dark-outline-variant bg-dark-surface-dim/55 hover:border-dark-primary/70 hover:bg-dark-surface-container px-2.5 py-2 flex items-center justify-between text-left transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-dark-on-surface-variant w-6">
                      B{slotNum}
                    </span>
                    <span className="font-label text-[11px] text-dark-on-surface-variant">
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
                className="rounded border border-dark-outline-variant bg-dark-surface-container hover:border-dark-primary/50 px-2 py-1.5 flex items-center justify-between gap-2 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onClickBenchSlot(slotNum)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left"
                  title="Click to change or edit bench player"
                >
                  <span className="font-mono text-[10px] font-bold text-dark-secondary w-5 shrink-0">
                    B{slotNum}
                  </span>
                  {imgSrc ? (
                    <div className="w-8 h-8 rounded-lg overflow-hidden border border-dark-primary/40 shrink-0 bg-dark-surface-dim">
                      <img
                        src={imgSrc}
                        alt={assigned.name}
                        className="w-full h-full object-cover object-top scale-[1.32] origin-[50%_10%]"
                      />
                    </div>
                  ) : (
                    <span className="w-8 h-8 rounded-lg bg-dark-primary-container/60 border border-dark-primary/35 flex items-center justify-center font-mono text-[10px] font-bold text-dark-on-primary-container shrink-0">
                      {assigned.overallRating ?? assigned.naturalPosition}
                    </span>
                  )}
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="font-headline text-[12px] font-semibold text-dark-on-surface truncate">
                        {assigned.name}
                      </span>
                      {assigned.overallRating !== undefined && (
                        <span className="font-mono text-[10px] font-bold text-dark-primary shrink-0">
                          {assigned.overallRating}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-dark-on-surface-variant truncate">
                      {assigned.naturalPosition}
                      {atkStyle ? ` · ${atkStyle}` : ''}
                      {assigned.defendingPlaystyle ? ` / ${assigned.defendingPlaystyle}` : ''}
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSwapWithStarter(slotNum)}
                    title={`Swap into starter #${selectedPlayer.id}`}
                    className="p-1 rounded bg-dark-primary-container/70 text-dark-on-primary-container hover:bg-dark-primary hover:text-dark-on-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      swap_horiz
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onClearBenchSlot(slotNum)}
                    title={`Clear bench B${slotNum}`}
                    className="p-1 rounded bg-dark-surface-dim text-dark-on-surface-variant hover:text-rose-300 transition-colors"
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
