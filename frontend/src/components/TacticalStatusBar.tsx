import { getZoneAtCoords } from '../data/zones';
import type { PlayerSlot, TacticalBreakdown } from '../types/formation';
import { SquadSummaryStrip } from './SquadSummaryStrip';

interface TacticalStatusBarProps {
  activeFormationName: string;
  isDirty: boolean;
  selectedPlayer: PlayerSlot;
  pendingPositionSave: boolean;
  totalPlayers: number;
  breakdown: TacticalBreakdown;
  onSavePosition: () => void;
}

export function TacticalStatusBar({
  activeFormationName,
  isDirty,
  selectedPlayer,
  pendingPositionSave,
  totalPlayers,
  breakdown,
  onSavePosition,
}: TacticalStatusBarProps) {
  const currentZone = getZoneAtCoords(selectedPlayer.x, selectedPlayer.y);
  return (
    <aside
      aria-label="Formation telemetry and squad breakdown"
      className="order-2 lg:order-3 w-full flex flex-col gap-gutter-md lg:h-[calc(100dvh-92px)] lg:min-h-[540px]"
    >
      {/* Card 1: Active Formation */}
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm shrink-0">
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
            Active Formation
          </span>
          {isDirty && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container font-label text-label-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-dark-on-secondary-container" aria-hidden="true" />
              <span>Modified</span>
            </span>
          )}
        </div>
        <h2 className="font-headline text-title-sm text-dark-on-surface tabular-nums break-words">
          {activeFormationName}
        </h2>
      </section>

      {/* Card 2: Position Telemetry & Save Position */}
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shrink-0">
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
          disabled={!pendingPositionSave}
          onClick={onSavePosition}
          className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-dark-primary text-dark-on-primary font-label text-label-lg font-semibold disabled:bg-dark-surface-container disabled:text-dark-on-surface-variant disabled:border disabled:border-dark-outline-variant disabled:pointer-events-none hover:opacity-90 transition-opacity duration-state-change"
        >
          <span>Save Position</span>
        </button>
      </section>

      {/* Card 3: Squad Shape Breakdown */}
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm flex-1 min-h-0 overflow-y-auto skills-scrollbar">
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
