import {
  PITCH_ZONES,
  getZoneAllowedPositions,
  resolveZonePosition,
} from '../data/zones';
import type { PitchZoneDefinition, PlayerSlot } from '../types/formation';

interface PitchZonesOverlayProps {
  visible: boolean;
  activeZone: PitchZoneDefinition;
  draggedPlayer: PlayerSlot | null;
}

export function PitchZonesOverlay({
  visible,
  activeZone,
  draggedPlayer,
}: PitchZonesOverlayProps) {
  if (!visible || !draggedPlayer) return null;

  const isTopHalf = draggedPlayer.y < 50;
  const isGK = draggedPlayer.cat === 'GK';
  const resolvedPosition = isGK
    ? { code: 'GK', role: 'Goalkeeper', cat: 'GK' as const }
    : resolveZonePosition(activeZone, draggedPlayer.code);
  const nextPositionCode = resolvedPosition.code;
  const allowedPositions = isGK ? [] : getZoneAllowedPositions(activeZone);
  const hasMultipleRoles = allowedPositions.length > 1;

  return (
    <>
      {/* 20-Zone Tactical Grid Inside Touchlines */}
      <div
        className="absolute inset-[2.5%] pointer-events-none z-10"
        aria-hidden="true"
      >
        {PITCH_ZONES.map((zone) => {
          const isCurrent = zone.id === activeZone.id;
          return (
            <div
              key={zone.id}
              style={{
                left: `${zone.rect.left}%`,
                top: `${zone.rect.top}%`,
                width: `${zone.rect.width}%`,
                height: `${zone.rect.height}%`,
              }}
              className={`absolute border border-dashed flex items-center justify-center transition-colors duration-state-change ${
                isCurrent
                  ? 'bg-dark-primary/20 border-dark-primary/90 ring-1 ring-inset ring-dark-primary/70 z-10'
                  : 'bg-[#072012]/25 border-[#49F2A6]/35'
              }`}
            >
              <span
                className={`font-display tabular-nums leading-none select-none ${
                  isCurrent
                    ? 'text-headline-lg text-dark-primary drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]'
                    : 'text-title-sm text-[#8EE6BA]/60'
                }`}
              >
                {zone.id}
              </span>
            </div>
          );
        })}
      </div>

      {/* Prominent Zone Selection Preview HUD (positioned away from cursor half) */}
      <div
        className={`popover-center-enter absolute left-1/2 -translate-x-1/2 z-30 pointer-events-none w-[calc(100%-32px)] max-w-[440px] ${
          isTopHalf ? 'bottom-3.5' : 'top-3.5'
        }`}
        role="status"
        aria-live="polite"
      >
        <div className="bg-[#0B1410]/95 backdrop-blur-sm border border-dark-primary/65 rounded-md px-3.5 py-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.65)] flex items-center gap-3">
          {/* Prominent Zone Number */}
          <div className="w-12 h-12 rounded bg-dark-primary-container border border-dark-primary/60 flex flex-col items-center justify-center shrink-0">
            <span className="font-mono text-[9px] uppercase tracking-wider text-dark-on-primary-container/80 leading-none">
              Zone
            </span>
            <span className="font-display text-headline-lg font-bold text-dark-primary tabular-nums leading-tight">
              {activeZone.id}
            </span>
          </div>

          {/* Tactical Name, Role & Channel/Level */}
          <div className="flex-1 min-w-0 flex flex-col gap-0.5">
            <span className="font-headline text-title-sm text-dark-on-surface leading-tight truncate">
              {activeZone.name}
            </span>
            <span className="font-body text-body-sm text-dark-on-primary-container leading-tight truncate">
              {isGK
                ? `GK Slot · ${activeZone.tacticalMeaning}`
                : `${activeZone.shortRole} · ${activeZone.tacticalMeaning}`}
            </span>
            <span className="font-mono text-[10px] text-dark-secondary leading-tight truncate">
              {activeZone.channel} · {activeZone.level}
            </span>
          </div>

          {/* Resulting Position Badge */}
          <div className="flex flex-col items-end gap-0.5 shrink-0">
            <span className="px-2.5 py-1 rounded bg-dark-primary text-dark-on-primary font-headline text-label-lg font-bold tabular-nums">
              {nextPositionCode}
            </span>
            {isGK && (
              <span className="font-mono text-[9px] text-dark-on-surface-variant uppercase">
                GK Locked
              </span>
            )}
            {hasMultipleRoles && (
              <span className="font-mono text-[9px] text-dark-secondary uppercase whitespace-nowrap">
                {allowedPositions.map((o) => o.code).join(' / ')}
              </span>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
