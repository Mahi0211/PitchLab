import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent, RefObject } from 'react';
import { resolvePlayerImageUrl } from '../api/playersApi';
import { PITCH_BOUNDS } from '../data/formations';
import type { PlayerSlot, PositionCategory } from '../types/formation';

export type PitchInteractionMode = 'add' | 'change';
export type FluidPhase = 'attacking' | 'defending';

interface PlayerNodeProps {
  player: PlayerSlot;
  displayX: number;
  displayY: number;
  displayCode: string;
  displayRole: string;
  displayCat: PositionCategory;
  pitchMode: PitchInteractionMode;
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
  if (parts[0].length <= 2) return fullName; // e.g., "J. Cancelo"
  return parts.slice(-1)[0];
}

export function PlayerNode({
  player,
  displayX,
  displayY,
  displayCode,
  displayRole,
  displayCat,
  pitchMode,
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

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    onSelect(player.id);

    if (!canDrag) {
      // In 'Add' mode, clicking a position opens the player search & add dialog directly.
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

  const phaseBorderClass = isSelected
    ? 'border-2 border-dark-primary shadow-[0_0_18px_rgba(26,232,133,0.5)]'
    : fluidEnabled
      ? fluidPhase === 'attacking'
        ? 'border-[1.5px] border-[#FB7185]/85 hover:border-[#F43F5E]'
        : 'border-[1.5px] border-[#60A5FA]/85 hover:border-[#3B82F6]'
      : isGK
        ? 'border-[1.5px] border-[#F5A623]/75 hover:border-[#F5A623]'
        : 'border-[1.5px] border-[#395043] hover:border-dark-primary/70';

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
      className={`player-node absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 focus:outline-none ${
        canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      } ${
        isDragging
          ? 'z-30 scale-105 transition-none'
          : `${isSelected ? 'z-20' : 'z-10'} transition-[left,top,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]`
      }`}
    >
      {assigned ? (
        <>
          {/* Square Top-Half Player Portrait (Left/Right Slightly Trimmed) */}
          <div
            className={`relative w-16 h-16 sm:w-[70px] sm:h-[70px] md:w-[76px] md:h-[76px] rounded-xl overflow-hidden bg-[#0E1914] transition-all duration-150 shadow-lg ${phaseBorderClass}`}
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
                  className="absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-black/50 to-transparent pointer-events-none"
                  aria-hidden="true"
                />
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#172C22] to-[#0B1410] px-1">
                <span className="font-headline text-[16px] sm:text-[18px] font-bold text-white/95 leading-none tabular-nums">
                  {assigned.overallRating ?? '88'}
                </span>
                <span className="font-mono text-[10px] text-dark-primary uppercase mt-0.5 leading-none">
                  {assigned.naturalPosition}
                </span>
              </div>
            )}

            {/* Top-right Current Position Tag */}
            <span
              className={`absolute top-1 right-1 px-1.5 py-0.2 rounded font-mono text-[9px] font-bold uppercase leading-tight shadow ${posBadgeClass}`}
            >
              {displayCode}
            </span>
          </div>

          {/* Crisp Focused Player Name + OVR Plate */}
          <div
            className={`px-2 py-0.5 rounded-full bg-[#07110C]/95 border shadow-md flex items-center gap-1 max-w-[116px] pointer-events-none ${
              isSelected ? 'border-dark-primary/85' : 'border-[#253B2E]'
            }`}
          >
            {assigned.overallRating !== undefined && (
              <span className="font-mono text-[10px] font-bold text-dark-primary tabular-nums leading-none shrink-0">
                {assigned.overallRating}
              </span>
            )}
            <span className="font-headline text-[11px] sm:text-[12px] font-bold tracking-tight text-white antialiased truncate leading-none">
              {getShortDisplayName(assigned.name)}
            </span>
          </div>
        </>
      ) : (
        <>
          {/* Empty Square Position Card (Slightly Enlarged for Pitch Balance) */}
          <div
            className={`relative w-14 h-14 sm:w-[60px] sm:h-[60px] md:w-[66px] md:h-[66px] rounded-xl flex flex-col items-center justify-center bg-[#0D1813]/95 transition-all duration-150 shadow-md ${phaseBorderClass}`}
          >
            <span
              className={`font-headline text-[14px] sm:text-[15px] font-bold tracking-wide leading-none pointer-events-none ${
                isGK ? 'text-[#F5A623]' : isSelected ? 'text-dark-primary' : 'text-white'
              }`}
            >
              {displayCode}
            </span>
            {pitchMode === 'add' && (
              <span className="font-mono text-[9px] text-dark-primary leading-none mt-1">
                + ADD
              </span>
            )}
          </div>
          {pitchMode === 'add' && (
            <span className="px-2 py-0.5 rounded-full bg-[#07110C]/95 border border-dark-primary/50 font-mono text-[10px] font-semibold text-dark-primary leading-none pointer-events-none">
              Click Slot
            </span>
          )}
        </>
      )}
    </button>
  );
}
