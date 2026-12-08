import {
  getZoneAllowedPositions,
  getZoneAtCoords,
  normalizeRoleCode,
} from '../data/zones';
import type {
  PlayerSlot,
  TacticalBreakdown,
  TeamTacticsConfig,
  ZonePositionOption,
} from '../types/formation';
import { SquadSummaryStrip } from './SquadSummaryStrip';

interface TacticalStatusBarProps {
  activeFormationName: string;
  formationVersion?: number;
  isCustomSelected: boolean;
  isDirty: boolean;
  selectedPlayer: PlayerSlot;
  pendingPositionSave: boolean;
  totalPlayers: number;
  experimentCount: number;
  teamTactics: TeamTacticsConfig;
  breakdown: TacticalBreakdown;
  onChangePlayerRole: (id: number, option: ZonePositionOption) => void;
  onSavePosition: () => void;
  onCloneVersion: () => void;
  onStartExperiment: () => void;
  onOpenMergeExperiment: () => void;
}

export function TacticalStatusBar({
  activeFormationName,
  formationVersion,
  isCustomSelected,
  isDirty,
  selectedPlayer,
  pendingPositionSave,
  totalPlayers,
  experimentCount,
  teamTactics,
  breakdown,
  onChangePlayerRole,
  onSavePosition,
  onCloneVersion,
  onStartExperiment,
  onOpenMergeExperiment,
}: TacticalStatusBarProps) {
  const currentZone = getZoneAtCoords(selectedPlayer.x, selectedPlayer.y);
  const zoneAllowedPositions =
    selectedPlayer.cat === 'GK' ? [] : getZoneAllowedPositions(currentZone);
  const canonicalSelectedCode = normalizeRoleCode(selectedPlayer.code);
  const canSave = pendingPositionSave || (isCustomSelected && isDirty);
  const saveLabel = isCustomSelected ? 'Save Changes' : 'Save Position';

  return (
    <aside
      aria-label="Formation telemetry and squad breakdown"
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
          </div>
          <span className="px-gutter-sm py-0.5 rounded bg-dark-primary-container border border-dark-primary/35 text-dark-on-primary-container font-headline text-label-sm tabular-nums">
            {selectedPlayer.code}
          </span>
        </div>

        <div className="flex flex-col gap-gutter-sm">
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-body-md font-semibold text-dark-on-surface leading-tight">
              {selectedPlayer.role}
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
            <div className="bg-dark-surface-dim border border-dark-outline-variant rounded px-gutter-sm py-1.5 flex items-center justify-between">
              <span className="font-label text-label-sm text-dark-on-surface-variant">X</span>
              <span className="font-mono text-mono-sm text-dark-on-surface tabular-nums">
                {selectedPlayer.x.toFixed(1)}%
              </span>
            </div>
            <div className="bg-dark-surface-dim border border-dark-outline-variant rounded px-gutter-sm py-1.5 flex items-center justify-between">
              <span className="font-label text-label-sm text-dark-on-surface-variant">Y</span>
              <span className="font-mono text-mono-sm text-dark-on-surface tabular-nums">
                {selectedPlayer.y.toFixed(1)}%
              </span>
            </div>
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

      {/* Card 3: Squad Shape Breakdown */}
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm flex-1 min-h-0 overflow-y-auto skills-scrollbar">
        <div className="flex items-center justify-between gap-gutter-sm shrink-0">
          <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
            Squad Shape
          </span>
          <span className="font-mono text-mono-sm font-semibold text-dark-on-primary-container tabular-nums">
            {totalPlayers} XI
          </span>
        </div>

        <SquadSummaryStrip breakdown={breakdown} />
      </section>
    </aside>
  );
}
