import { useRef } from 'react';
import { getZoneAtCoords } from '../data/zones';
import type { PlayerSlot } from '../types/formation';
import { PitchZonesOverlay } from './PitchZonesOverlay';
import { PlayerNode } from './PlayerNode';
import type { FluidPhase, PitchInteractionMode } from './PlayerNode';

interface PitchCanvasProps {
  formationWatermark: string;
  players: PlayerSlot[];
  selectedPlayerId: number;
  draggingPlayerId: number | null;
  pitchMode: PitchInteractionMode;
  fluidEnabled: boolean;
  fluidPhase: FluidPhase;
  onChangePitchMode: (mode: PitchInteractionMode) => void;
  onToggleFluid: () => void;
  onSelectFluidPhase: (phase: FluidPhase) => void;
  onSelectPlayer: (id: number) => void;
  onDragStart: (id: number) => void;
  onMovePlayer: (id: number, x: number, y: number) => void;
  onPlayerDragEnd: (didMove: boolean) => void;
  onRequestAssignPlayer?: (id: number) => void;
}

export function getDisplaySlotState(
  player: PlayerSlot,
  fluidEnabled: boolean,
  fluidPhase: FluidPhase
) {
  if (fluidEnabled && fluidPhase === 'defending' && player.defensivePosition) {
    return {
      x: player.defensivePosition.x,
      y: player.defensivePosition.y,
      code: player.defensivePosition.code,
      role: player.defensivePosition.role,
      cat: player.defensivePosition.cat,
    };
  }
  return {
    x: player.x,
    y: player.y,
    code: player.code,
    role: player.role,
    cat: player.cat,
  };
}

export function PitchCanvas({
  formationWatermark,
  players,
  selectedPlayerId,
  draggingPlayerId,
  pitchMode,
  fluidEnabled,
  fluidPhase,
  onChangePitchMode,
  onToggleFluid,
  onSelectFluidPhase,
  onSelectPlayer,
  onDragStart,
  onMovePlayer,
  onPlayerDragEnd,
  onRequestAssignPlayer,
}: PitchCanvasProps) {
  const pitchRef = useRef<HTMLDivElement>(null);

  const draggedRawPlayer =
    draggingPlayerId !== null
      ? players.find((p) => p.id === draggingPlayerId) ?? null
      : null;

  const draggedEffectivePlayer: PlayerSlot | null = draggedRawPlayer
    ? (() => {
        const eff = getDisplaySlotState(draggedRawPlayer, fluidEnabled, fluidPhase);
        return {
          ...draggedRawPlayer,
          x: eff.x,
          y: eff.y,
          code: eff.code,
          role: eff.role,
          cat: eff.cat,
        };
      })()
    : null;

  const activeZone = draggedEffectivePlayer
    ? getZoneAtCoords(draggedEffectivePlayer.x, draggedEffectivePlayer.y)
    : getZoneAtCoords(50, 50);

  return (
    <div className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-md flex-1 flex flex-col min-h-0 gap-2">
      {/* Outside-Pitch Header Strip: Attack Direction, Formation Name, Fluid Badge, 11/11 Count */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 shrink-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider text-dark-primary uppercase">
            <span className="w-1.5 h-1.5 rounded-full bg-dark-primary" aria-hidden="true" />
            <span>Attack Direction ↑</span>
          </span>
          <span className="text-dark-outline" aria-hidden="true">
            ·
          </span>
          <span className="font-headline text-title-sm text-white truncate">
            {formationWatermark}
          </span>
          {fluidEnabled && (
            <span
              className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase tracking-wider ${
                fluidPhase === 'attacking'
                  ? 'bg-[#E11D48]/20 border border-[#F43F5E]/65 text-[#FDA4AF]'
                  : 'bg-[#2563EB]/20 border border-[#60A5FA]/65 text-[#93C5FD]'
              }`}
            >
              Fluid · {fluidPhase === 'attacking' ? 'Attacking (Red)' : 'Defending (Blue)'}
            </span>
          )}
        </div>

        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#091E12] border border-pitch-line/60 font-mono text-[11px] font-semibold tracking-wider text-dark-on-primary-container tabular-nums shrink-0">
          {players.length} / 11 ON PITCH
        </span>
      </div>

      {/* Clean Grass Pitch Canvas */}
      <div
        ref={pitchRef}
        id="pitch-canvas"
        className="relative w-full flex-1 min-h-[430px] aspect-[4/3] lg:aspect-auto pitch-stripes overflow-hidden rounded border border-pitch-line/35 select-none"
      >
        {/* Full-Pitch Geometric Markings (aligned to 20-zone dividers) */}
        <div
          className="absolute inset-[2.5%] border-[1.5px] border-pitch-line/85 pointer-events-none"
          aria-hidden="true"
        >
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

          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[52%] h-[16.8%] border-x-[1.5px] border-b-[1.5px] border-pitch-line/85" />
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[24%] h-[6.8%] border-x-[1.5px] border-b-[1.5px] border-pitch-line/85" />
          <div className="absolute top-[16.8%] left-1/2 -translate-x-1/2 w-[18%] h-[6%] overflow-hidden">
            <div className="w-full aspect-square -translate-y-[66%] rounded-full border-[1.5px] border-pitch-line/85" />
          </div>

          <div className="absolute top-1/2 left-0 right-0 h-[1.5px] -translate-y-1/2 bg-pitch-line/85" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[22%] aspect-square rounded-full border-[1.5px] border-pitch-line/85" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-pitch-line" />

          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[52%] h-[16.8%] border-x-[1.5px] border-t-[1.5px] border-pitch-line/85" />
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[24%] h-[6.8%] border-x-[1.5px] border-t-[1.5px] border-pitch-line/85" />
          <div className="absolute bottom-[16.8%] left-1/2 -translate-x-1/2 w-[18%] h-[6%] overflow-hidden">
            <div className="w-full aspect-square translate-y-[25%] rounded-full border-[1.5px] border-pitch-line/85" />
          </div>
        </div>

        {/* 20-Zone Tactical Grid & Preview (appears while dragging) */}
        <PitchZonesOverlay
          visible={draggedEffectivePlayer !== null}
          activeZone={activeZone}
          draggedPlayer={draggedEffectivePlayer}
        />

        {/* Top-Right Vertical Mode Controls: Fluid, Add, Change (+ Red Attacking / Blue Defending) */}
        <div
          className="absolute top-3.5 right-3.5 z-30 flex flex-col items-end gap-1.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onToggleFluid}
            title="Toggle Fluid Formation (In-Possession Attacking vs Out-of-Possession Defending shapes)"
            className={`w-24 px-2.5 py-1.5 rounded-md border font-label text-[11px] font-semibold inline-flex items-center justify-between gap-1.5 backdrop-blur-sm transition-all ${
              fluidEnabled
                ? 'bg-[#12291E]/95 border-dark-primary text-dark-primary shadow-[0_0_12px_rgba(26,232,133,0.3)]'
                : 'bg-[#0B1410]/90 border-dark-outline-variant text-dark-on-surface hover:border-dark-primary/60'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              dynamic_feed
            </span>
            <span>Fluid</span>
          </button>

          <button
            type="button"
            onClick={() => onChangePitchMode('add')}
            title="Add Mode: click any position slot to search & assign a player from your DB"
            className={`w-24 px-2.5 py-1.5 rounded-md border font-label text-[11px] font-semibold inline-flex items-center justify-between gap-1.5 backdrop-blur-sm transition-all ${
              pitchMode === 'add'
                ? 'bg-dark-primary border-dark-primary text-dark-on-primary shadow-[0_0_12px_rgba(26,232,133,0.35)]'
                : 'bg-[#0B1410]/90 border-dark-outline-variant text-dark-on-surface hover:border-dark-primary/60'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              person_add
            </span>
            <span>Add</span>
          </button>

          <button
            type="button"
            onClick={() => onChangePitchMode('change')}
            title="Change Mode: drag players across the 20 zones to adjust positions"
            className={`w-24 px-2.5 py-1.5 rounded-md border font-label text-[11px] font-semibold inline-flex items-center justify-between gap-1.5 backdrop-blur-sm transition-all ${
              pitchMode === 'change'
                ? 'bg-dark-primary border-dark-primary text-dark-on-primary shadow-[0_0_12px_rgba(26,232,133,0.35)]'
                : 'bg-[#0B1410]/90 border-dark-outline-variant text-dark-on-surface hover:border-dark-primary/60'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              open_with
            </span>
            <span>Change</span>
          </button>

          {fluidEnabled && (
            <div className="mt-1 pt-1.5 border-t border-white/15 flex flex-col gap-1.5 w-24">
              <button
                type="button"
                onClick={() => onSelectFluidPhase('attacking')}
                title="In Possession (Attacking Formation)"
                className={`w-full px-2 py-1.5 rounded-md border font-label text-[11px] font-bold inline-flex items-center justify-between gap-1 transition-all ${
                  fluidPhase === 'attacking'
                    ? 'bg-[#E11D48] border-[#FDA4AF] text-white shadow-[0_0_14px_rgba(225,29,72,0.55)]'
                    : 'bg-[#2C0E16]/90 border-[#9F1239] text-[#FDA4AF] hover:bg-[#4C1020]'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  double_arrow
                </span>
                <span>Attacking</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectFluidPhase('defending')}
                title="Out of Possession (Defending Formation)"
                className={`w-full px-2 py-1.5 rounded-md border font-label text-[11px] font-bold inline-flex items-center justify-between gap-1 transition-all ${
                  fluidPhase === 'defending'
                    ? 'bg-[#2563EB] border-[#93C5FD] text-white shadow-[0_0_14px_rgba(37,99,235,0.55)]'
                    : 'bg-[#0D1B38]/90 border-[#1E40AF] text-[#93C5FD] hover:bg-[#132954]'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  shield
                </span>
                <span>Defending</span>
              </button>
            </div>
          )}
        </div>

        {/* Interactive Player Nodes Layer */}
        <div className="absolute inset-0 z-20">
          {players.map((player) => {
            const eff = getDisplaySlotState(player, fluidEnabled, fluidPhase);
            return (
              <PlayerNode
                key={player.id}
                player={player}
                displayX={eff.x}
                displayY={eff.y}
                displayCode={eff.code}
                displayRole={eff.role}
                displayCat={eff.cat}
                pitchMode={pitchMode}
                fluidEnabled={fluidEnabled}
                fluidPhase={fluidPhase}
                isSelected={player.id === selectedPlayerId}
                isDragging={player.id === draggingPlayerId}
                pitchRef={pitchRef}
                onSelect={onSelectPlayer}
                onDragStart={onDragStart}
                onMove={onMovePlayer}
                onDragEnd={onPlayerDragEnd}
                onRequestAssignPlayer={onRequestAssignPlayer}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
