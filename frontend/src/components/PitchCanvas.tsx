import { useRef } from 'react';
import { getZoneAtCoords } from '../data/zones';
import type { PlayerSlot } from '../types/formation';
import { PitchZonesOverlay } from './PitchZonesOverlay';
import { PlayerNode } from './PlayerNode';

interface PitchCanvasProps {
  formationWatermark: string;
  players: PlayerSlot[];
  selectedPlayerId: number;
  draggingPlayerId: number | null;
  onSelectPlayer: (id: number) => void;
  onDragStart: (id: number) => void;
  onMovePlayer: (id: number, x: number, y: number) => void;
  onPlayerDragEnd: (didMove: boolean) => void;
  onRequestAssignPlayer?: (id: number) => void;
}

export function PitchCanvas({
  formationWatermark,
  players,
  selectedPlayerId,
  draggingPlayerId,
  onSelectPlayer,
  onDragStart,
  onMovePlayer,
  onPlayerDragEnd,
  onRequestAssignPlayer,
}: PitchCanvasProps) {
  const pitchRef = useRef<HTMLDivElement>(null);

  const draggedPlayer =
    draggingPlayerId !== null
      ? players.find((p) => p.id === draggingPlayerId) ?? null
      : null;

  const activeZone = draggedPlayer
    ? getZoneAtCoords(draggedPlayer.x, draggedPlayer.y)
    : getZoneAtCoords(50, 50);

  return (
    <div className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-md flex-1 flex flex-col min-h-0">
      <div
        ref={pitchRef}
        id="pitch-canvas"
        className="relative w-full flex-1 min-h-[380px] aspect-[4/3] lg:aspect-auto pitch-stripes overflow-hidden rounded border border-pitch-line/35 select-none"
      >
        {/* Full-Pitch Geometric Markings (aligned to 20-zone dividers) */}
        <div
          className="absolute inset-[2.5%] border-[1.5px] border-pitch-line/85 pointer-events-none"
          aria-hidden="true"
        >
          {/* Corner Arcs */}
          <div className="absolute top-0 left-0 w-3.5 h-3.5 overflow-hidden">
            <div className="w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-pitch-line/85" />
          </div>
          <div className="absolute top-0 right-0 w-3.5 h-3.5 overflow-hidden">
            <div className="w-7 h-7 translate-x-0 -translate-y-1/2 rounded-full border-[1.5px] border-pitch-line/85" />
          </div>
          <div className="absolute bottom-0 left-0 w-3.5 h-3.5 overflow-hidden">
            <div className="w-7 h-7 -translate-x-1/2 translate-y-0 rounded-full border-[1.5px] border-pitch-line/85" />
          </div>
          <div className="absolute bottom-0 right-0 w-3.5 h-3.5 overflow-hidden">
            <div className="w-7 h-7 translate-x-0 translate-y-0 rounded-full border-[1.5px] border-pitch-line/85" />
          </div>

          {/* Top Penalty Area (24%..76%, 0..16.8%) */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[52%] h-[16.8%] border-x-[1.5px] border-b-[1.5px] border-pitch-line/85" />
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[24%] h-[6.8%] border-x-[1.5px] border-b-[1.5px] border-pitch-line/85" />
          <div className="absolute top-[16.8%] left-1/2 -translate-x-1/2 w-[18%] h-[6%] overflow-hidden">
            <div className="w-full aspect-square -translate-y-[66%] rounded-full border-[1.5px] border-pitch-line/85" />
          </div>

          {/* Halfway Line & Center Circle */}
          <div className="absolute top-1/2 left-0 right-0 h-[1.5px] -translate-y-1/2 bg-pitch-line/85" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[22%] aspect-square rounded-full border-[1.5px] border-pitch-line/85" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-pitch-line" />

          {/* Bottom Penalty Area (24%..76%, 83.2%..100%) */}
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[52%] h-[16.8%] border-x-[1.5px] border-t-[1.5px] border-pitch-line/85" />
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[24%] h-[6.8%] border-x-[1.5px] border-t-[1.5px] border-pitch-line/85" />
          <div className="absolute bottom-[16.8%] left-1/2 -translate-x-1/2 w-[18%] h-[6%] overflow-hidden">
            <div className="w-full aspect-square translate-y-[25%] rounded-full border-[1.5px] border-pitch-line/85" />
          </div>
        </div>

        {/* 20-Zone Tactical Grid & Preview (appears while dragging) */}
        <PitchZonesOverlay
          visible={draggedPlayer !== null}
          activeZone={activeZone}
          draggedPlayer={draggedPlayer}
        />

        {/* Attack Direction Indicator (top-left) */}
        <div className="absolute top-4 left-5 flex items-center gap-1.5 pointer-events-none z-20">
          <span className="w-1.5 h-1.5 rounded-full bg-dark-primary" aria-hidden="true" />
          <span className="font-mono text-[11px] font-medium tracking-wider text-[#B6D4C2] uppercase">
            Attack Direction ↑
          </span>
        </div>

        {/* Watermark Formation Title (bottom-left) */}
        <div className="absolute bottom-4 left-5 pointer-events-none z-20">
          <span className="font-display text-display-lg-mobile md:text-display-lg text-white/90 tabular-nums">
            {formationWatermark}
          </span>
        </div>

        {/* On-Pitch Player Count Pill (bottom-right) */}
        <div className="absolute bottom-4 right-5 pointer-events-none z-20">
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#091E12]/90 border border-pitch-line/60 font-mono text-[11px] font-semibold tracking-wider text-dark-on-primary-container tabular-nums">
            {players.length} / 11 ON PITCH
          </span>
        </div>

        {/* Interactive Player Nodes Layer */}
        <div className="absolute inset-0 z-20">
          {players.map((player) => (
            <PlayerNode
              key={player.id}
              player={player}
              isSelected={player.id === selectedPlayerId}
              isDragging={player.id === draggingPlayerId}
              pitchRef={pitchRef}
              onSelect={onSelectPlayer}
              onDragStart={onDragStart}
              onMove={onMovePlayer}
              onDragEnd={onPlayerDragEnd}
              onRequestAssignPlayer={onRequestAssignPlayer}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
