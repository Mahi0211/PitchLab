import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent, RefObject } from 'react';
import { PITCH_BOUNDS } from '../data/formations';
import type { PlayerSlot } from '../types/formation';

interface PlayerNodeProps {
  player: PlayerSlot;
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

export function PlayerNode({
  player,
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

  const isGK = player.cat === 'GK';
  const skillCount = player.skills.length;
  const assigned = player.assignedPlayer;
  const shortName = assigned
    ? assigned.name.split(' ').slice(-1)[0]
    : null;

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    dragStateRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    onSelect(player.id);
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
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
    const step = e.shiftKey ? 2 : 0.5;
    let dx = 0;
    let dy = 0;

    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;

    e.preventDefault();
    const nextX = clampCoord(player.x + dx, PITCH_BOUNDS.minX, PITCH_BOUNDS.maxX);
    const nextY = clampCoord(player.y + dy, PITCH_BOUNDS.minY, PITCH_BOUNDS.maxY);
    onMove(player.id, nextX, nextY);
    onDragEnd(true);
  };

  return (
    <button
      type="button"
      data-player-id={player.id}
      aria-label={`${player.code} (${player.role}) at ${player.x.toFixed(1)}%, ${player.y.toFixed(1)}%`}
      aria-pressed={isSelected}
      style={{ left: `${player.x}%`, top: `${player.y}%` }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onRequestAssignPlayer?.(player.id);
      }}
      onKeyDown={handleKeyDown}
      className={`player-node absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 cursor-grab active:cursor-grabbing focus:outline-none ${
        isDragging ? 'z-30 scale-105' : isSelected ? 'z-20' : 'z-10'
      }`}
    >
      <div
        className={`relative w-11 h-10 sm:w-12 sm:h-11 md:w-14 md:h-12 rounded flex items-center justify-center bg-[#151D19]/95 transition-all duration-state-change ${
          isSelected
            ? 'border-2 border-dark-primary shadow-[0_0_16px_rgba(26,232,133,0.45)]'
            : 'border border-[#2C3A33] hover:border-dark-primary/60 shadow-sm'
        }`}
      >
        <svg
          viewBox="0 0 64 56"
          className="w-6 h-5 sm:w-7 sm:h-6 md:w-8 md:h-7 pointer-events-none"
          aria-hidden="true"
        >
          <path
            d="M18 6 L25 6 C27 11 37 11 39 6 L46 6 L60 17 L53 28 L46 24 L46 50 L18 50 L18 24 L11 28 L4 17 Z"
            fill={isGK ? '#F5A623' : '#FFFFFF'}
          />
        </svg>
        {skillCount > 0 && (
          <span className="absolute -top-2 -right-2 min-w-[20px] h-5 px-1 rounded-full bg-dark-primary text-dark-on-primary font-mono text-[11px] font-bold tabular-nums flex items-center justify-center border-2 border-[#0E3B21]">
            {skillCount}
          </span>
        )}
      </div>
      <span
        className={`font-headline text-body-sm sm:text-label-lg font-bold tracking-wide leading-none pointer-events-none drop-shadow-sm ${
          isSelected ? 'text-dark-primary' : 'text-white'
        }`}
      >
        {player.code}
      </span>
      {shortName ? (
        <span
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRequestAssignPlayer?.(player.id);
          }}
          title={`${assigned?.name}${assigned?.playerPlaystyle ? ` · ${assigned.playerPlaystyle}` : ''} (Click to search/change player)`}
          className="px-1.5 py-0.5 rounded bg-[#0B1610]/95 border border-dark-primary/50 text-[9px] font-mono text-dark-on-surface leading-none whitespace-nowrap hover:border-dark-primary cursor-pointer shadow"
        >
          {shortName}
        </span>
      ) : (
        isSelected && (
          <span
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onRequestAssignPlayer?.(player.id);
            }}
            className="px-1.5 py-0.5 rounded bg-[#0E2419]/95 border border-dark-primary/60 text-[9px] font-mono text-dark-primary leading-none whitespace-nowrap cursor-pointer hover:bg-dark-primary hover:text-dark-on-primary"
          >
            + Player
          </span>
        )
      )}
    </button>
  );
}
