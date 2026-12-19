import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent, RefObject } from 'react';
import { resolvePlayerImageUrl } from '../api/playersApi';
import { PITCH_BOUNDS } from '../data/formations';
import type { PlayerSlot, PositionCategory } from '../types/formation';

export type PitchInteractionMode = 'add' | 'change';
export type FluidPhase = 'attacking' | 'defending';
export type PitchNodeStyle = 'rings' | 'photos';

interface PlayerNodeProps {
  player: PlayerSlot;
  displayX: number;
  displayY: number;
  displayCode: string;
  displayRole: string;
  displayCat: PositionCategory;
  pitchMode: PitchInteractionMode;
  nodeStyle: PitchNodeStyle;
  fluidEnabled: boolean;
  fluidPhase: FluidPhase;
  isSelected: boolean;
  isDragging: boolean;
  pitchRef: RefObject<HTMLDivElement | null>;
  onSelect: (id: number) => void;
  onDragStart: (id: number) => void;
  onMove: (id: number, x: number, y: number) => void;
  onDragEnd: (didMove: boolean) => void;
  onRequestAssignPlayer?: (id: number) => void;
}

function clampCoord(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value * 10) / 10));
}

function getShortDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  if (parts[0].length <= 2) return fullName; // e.g., "N. Kanté", "J. Cancelo"
  return parts.slice(-1)[0];
}

function getCategoryRingClasses(
  cat: PositionCategory,
  isSelected: boolean,
  fluidEnabled: boolean,
  fluidPhase: FluidPhase
) {
  if (isSelected) {
    return {
      ring: 'border-2 border-dark-primary shadow-[0_0_24px_rgba(26,232,133,0.45)] ring-4 ring-dark-primary/15',
      tagText: 'text-dark-primary',
      pillBorder: 'border-dark-primary/80 bg-[#0A1D13]/95',
    };
  }
  if (fluidEnabled) {
    return fluidPhase === 'attacking'
      ? {
          ring: 'border-[1.5px] border-[#FB7185]/85 hover:border-[#F43F5E]',
          tagText: 'text-[#FDA4AF]',
          pillBorder: 'border-[#9F1239]/80 bg-[#1B0A10]/95',
        }
      : {
          ring: 'border-[1.5px] border-[#60A5FA]/85 hover:border-[#3B82F6]',
          tagText: 'text-[#93C5FD]',
          pillBorder: 'border-[#1E40AF]/80 bg-[#0A1429]/95',
        };
  }
  switch (cat) {
    case 'GK':
      return {
        ring: 'border-[1.5px] border-[#D99B26]/85 hover:border-[#F5B041]',
        tagText: 'text-[#F5B041]',
        pillBorder: 'border-[#544018] bg-[#0B0F0D]/95',
      };
    case 'DF':
      return {
        ring: 'border-[1.5px] border-[#528BFF]/75 hover:border-[#7AA6FF]',
        tagText: 'text-[#7AA6FF]',
        pillBorder: 'border-[#253B2E] bg-[#080E0B]/95',
      };
    case 'FW':
      return {
        ring: 'border-[1.5px] border-[#E06C75]/80 hover:border-[#FB7185]',
        tagText: 'text-[#FB7185]',
        pillBorder: 'border-[#253B2E] bg-[#080E0B]/95',
      };
    default:
      return {
        ring: 'border-[1.5px] border-[#6B8778] hover:border-dark-primary/80',
        tagText: 'text-[#5CE8A5]',
        pillBorder: 'border-[#253B2E] bg-[#080E0B]/95',
      };
  }
}

export function PlayerNode({
  player,
  displayX,
  displayY,
  displayCode,
  displayRole,
  displayCat,
  pitchMode,
  nodeStyle,
  fluidEnabled,
  fluidPhase,
  isSelected,
  isDragging,
  pitchRef,
  onSelect,
  onDragStart,
  onMove,
  onDragEnd,
  onRequestAssignPlayer,
}: PlayerNodeProps) {
  const dragStateRef = useRef({
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
  });

  const isGK = displayCat === 'GK';
  const assigned = player.assignedPlayer;
  const resolvedImg = resolvePlayerImageUrl(assigned?.imageUrl);
  const canDrag = pitchMode === 'change';
  const catStyle = getCategoryRingClasses(displayCat, isSelected, fluidEnabled, fluidPhase);

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    onSelect(player.id);

    if (!canDrag) {
      onRequestAssignPlayer?.(player.id);
      return;
    }

    dragStateRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!canDrag) return;
    const state = dragStateRef.current;
    if (!state.dragging || !pitchRef.current) return;

    if (!state.moved) {
      if (Math.hypot(e.clientX - state.startX, e.clientY - state.startY) < 2) {
        return;
      }
      state.moved = true;
      onDragStart(player.id);
    }

    const rect = pitchRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const rawX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100;
    const nextX = clampCoord(rawX, PITCH_BOUNDS.minX, PITCH_BOUNDS.maxX);
    const nextY = clampCoord(rawY, PITCH_BOUNDS.minY, PITCH_BOUNDS.maxY);
    onMove(player.id, nextX, nextY);
  };

  const finishDrag = (e: PointerEvent<HTMLButtonElement>) => {
    const state = dragStateRef.current;
    if (!state.dragging) return;
    const didMove = state.moved;
    state.dragging = false;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    onDragEnd(didMove);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!canDrag) return;
    const step = e.shiftKey ? 2 : 0.5;
    let dx = 0;
    let dy = 0;

    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;

    e.preventDefault();
    const nextX = clampCoord(displayX + dx, PITCH_BOUNDS.minX, PITCH_BOUNDS.maxX);
    const nextY = clampCoord(displayY + dy, PITCH_BOUNDS.minY, PITCH_BOUNDS.maxY);
    onMove(player.id, nextX, nextY);
    onDragEnd(true);
  };

  const posBadgeClass = fluidEnabled
    ? fluidPhase === 'attacking'
      ? 'bg-[#E11D48] text-white'
      : 'bg-[#2563EB] text-white'
    : isGK
      ? 'bg-[#F5A623] text-[#111512]'
      : 'bg-dark-primary text-dark-on-primary';

  return (
    <button
      type="button"
      data-player-id={player.id}
      aria-label={`${assigned ? `${assigned.name} · ` : ''}${displayCode} (${displayRole}) at ${displayX.toFixed(1)}%, ${displayY.toFixed(1)}%`}
      aria-pressed={isSelected}
      style={{ left: `${displayX}%`, top: `${displayY}%` }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onRequestAssignPlayer?.(player.id);
      }}
      onKeyDown={handleKeyDown}
      className={`player-node absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 focus:outline-none ${
        canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      } ${
        isDragging
          ? 'z-30 scale-105 transition-none'
          : `${isSelected ? 'z-20' : 'z-10'} transition-[left,top,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]`
      }`}
    >
      {nodeStyle === 'photos' && assigned ? (
        <>
          <div
            className={`relative w-16 h-16 sm:w-[70px] sm:h-[70px] md:w-[74px] md:h-[74px] rounded-lg overflow-hidden bg-[#0E1914] transition-all duration-150 shadow-lg ${catStyle.ring}`}
          >
            {resolvedImg ? (
              <>
                <img
                  src={resolvedImg}
                  alt={assigned.name}
                  draggable={false}
                  className="w-full h-full object-cover object-top scale-[1.34] origin-[50%_10%] select-none pointer-events-none"
                />
                <div
                  className="absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-black/55 to-transparent pointer-events-none"
                  aria-hidden="true"
                />
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#172C22] to-[#0B1410] px-1">
                <span className="font-headline text-[17px] font-bold text-white/95 leading-none tabular-nums">
                  {assigned.overallRating ?? '—'}
                </span>
                <span className="font-mono text-[10px] text-dark-primary uppercase mt-0.5 leading-none">
                  {assigned.naturalPosition}
                </span>
              </div>
            )}

            <span
              className={`absolute top-1 right-1 px-1.5 py-0.2 rounded font-mono text-[9px] font-bold uppercase leading-tight shadow ${posBadgeClass}`}
            >
              {displayCode}
            </span>
          </div>

          <div
            className={`px-2.5 py-0.5 rounded-full border shadow-md flex items-center gap-1 max-w-[116px] pointer-events-none ${catStyle.pillBorder}`}
          >
            {assigned.overallRating !== undefined && (
              <span className="font-mono text-[10px] font-bold text-dark-primary tabular-nums leading-none shrink-0">
                {assigned.overallRating}
              </span>
            )}
            <span className="font-headline text-[11px] font-bold tracking-tight text-white antialiased truncate leading-none">
              {getShortDisplayName(assigned.name)}
            </span>
          </div>
        </>
      ) : (
        <>
          {/* Stitch Liquid Glass Ring Node */}
          <div className="relative">
            <div
              className={`liquid-orb w-[50px] h-[50px] sm:w-[56px] sm:h-[56px] rounded-full flex flex-col items-center justify-center transition-all duration-150 ${catStyle.ring}`}
            >
              {assigned ? (
                <span
                  className={`font-headline text-[17px] sm:text-[18px] font-bold tracking-tight leading-none tabular-nums ${
                    isSelected ? 'text-white' : 'text-white/95'
                  }`}
                >
                  {assigned.overallRating ?? displayCode}
                </span>
              ) : (
                <>
                  <span
                    className={`font-headline text-[13px] sm:text-[14px] font-bold tracking-wide leading-none ${
                      isGK ? 'text-[#F5B041]' : isSelected ? 'text-dark-primary' : 'text-white'
                    }`}
                  >
                    {displayCode}
                  </span>
                  {pitchMode === 'add' && (
                    <span className="font-mono text-[8px] text-dark-primary uppercase mt-0.5 leading-none">
                      + Add
                    </span>
                  )}
                </>
              )}
            </div>

            {/* Top-Right Position Code Pill on Ring Edge */}
            <span
              className={`absolute -top-1 -right-2 px-1.5 py-[1px] rounded-full bg-[#08100C]/85 backdrop-blur-md border border-white/20 font-mono text-[9px] font-bold uppercase tracking-tight leading-none shadow-[0_4px_10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.2)] ${catStyle.tagText}`}
            >
              {displayCode}
            </span>
          </div>

          {/* Sleek Frosted Nameplate Pill Below Node */}
          <div
            className={`px-2.5 py-[3px] rounded-full border backdrop-blur-md shadow-[0_6px_16px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] max-w-[118px] pointer-events-none ${catStyle.pillBorder}`}
          >
            <span className="block font-headline text-[11px] font-semibold tracking-tight text-white antialiased truncate leading-none">
              {assigned
                ? getShortDisplayName(assigned.name)
                : pitchMode === 'add'
                  ? 'Click Slot'
                  : displayCode}
            </span>
          </div>
        </>
      )}
    </button>
  );
}
