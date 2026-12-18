import { useRef, useState } from 'react';
import { getZoneAtCoords } from '../data/zones';
import type { PlayerSlot } from '../types/formation';
import { PitchZonesOverlay } from './PitchZonesOverlay';
import { PlayerNode } from './PlayerNode';
import type { FluidPhase, PitchInteractionMode, PitchNodeStyle } from './PlayerNode';

interface PitchCanvasProps {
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
  const [nodeStyle, setNodeStyle] = useState<PitchNodeStyle>('rings');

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

  const selectedRaw = players.find((p) => p.id === selectedPlayerId) ?? players[0];
  const selectedEff = selectedRaw
    ? getDisplaySlotState(selectedRaw, fluidEnabled, fluidPhase)
    : null;
  const focusZone = draggedEffectivePlayer
    ? activeZone
    : selectedEff
      ? getZoneAtCoords(selectedEff.x, selectedEff.y)
      : activeZone;

  const ratedStarters = players
    .map((p) => p.assignedPlayer?.overallRating)
    .filter((r): r is number => typeof r === 'number' && Number.isFinite(r));
  const avgStarterOvr =
    ratedStarters.length > 0
      ? Math.round(ratedStarters.reduce((acc, r) => acc + r, 0) / ratedStarters.length)
      : null;
  const hasAnyPhotos = players.some((p) => Boolean(p.assignedPlayer?.imageUrl));

  return (
    <div className="bg-[#0B120F] border border-[#192820] rounded-xl p-3 flex-1 flex flex-col min-h-0 gap-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
      {/* Outside-Pitch Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 shrink-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {fluidEnabled && fluidPhase === 'defending' ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider text-blue-400 uppercase">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400" aria-hidden="true" />
              <span>Defending ↓</span>
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider uppercase ${
                fluidEnabled ? 'text-rose-400' : 'text-dark-primary'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  fluidEnabled ? 'bg-rose-400' : 'bg-dark-primary'
                }`}
                aria-hidden="true"
              />
              <span>Attacking ↑</span>
            </span>
          )}
          <span className="text-dark-outline" aria-hidden="true">
            ·
          </span>
          <span className="font-body text-[12px] text-dark-on-surface-variant">
            Zone {focusZone.id} Focus
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {hasAnyPhotos && (
            <div className="bg-[#080D0B] border border-dark-outline-variant rounded-full p-0.5 flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setNodeStyle('rings')}
                title="Display tactical OVR rings on pitch"
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] transition-colors ${
                  nodeStyle === 'rings'
                    ? 'bg-dark-primary text-dark-on-primary font-bold'
                    : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                Rings
              </button>
              <button
                type="button"
                onClick={() => setNodeStyle('photos')}
                title="Display uploaded card photos on pitch"
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] transition-colors ${
                  nodeStyle === 'photos'
                    ? 'bg-dark-primary text-dark-on-primary font-bold'
                    : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                Photos
              </button>
            </div>
          )}

          <span className="font-mono text-[11px] font-medium tracking-wider text-dark-on-surface-variant tabular-nums">
            {players.length} / 11 ON PITCH
            {avgStarterOvr !== null ? ` · AVG ${avgStarterOvr}` : ''}
          </span>
        </div>
      </div>

      {/* Grass Pitch Canvas */}
      <div
        ref={pitchRef}
        id="pitch-canvas"
        className="relative w-full flex-1 min-h-[450px] aspect-[4/3] lg:aspect-auto pitch-stripes overflow-hidden rounded-lg border border-[#1D4E32]/75 select-none"
      >
        {/* Full-Pitch Geometric Markings (aligned to 20-zone dividers) */}
        <div
          className="absolute inset-[2.5%] border-[1.5px] border-[#266341]/85 pointer-events-none"
          aria-hidden="true"
        >
          <div className="absolute top-0 left-0 w-3.5 h-3.5 overflow-hidden">
            <div className="w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-[#266341]/85" />
          </div>
          <div className="absolute top-0 right-0 w-3.5 h-3.5 overflow-hidden">
            <div className="w-7 h-7 translate-x-0 -translate-y-1/2 rounded-full border-[1.5px] border-[#266341]/85" />
          </div>
          <div className="absolute bottom-0 left-0 w-3.5 h-3.5 overflow-hidden">
            <div className="w-7 h-7 -translate-x-1/2 translate-y-0 rounded-full border-[1.5px] border-[#266341]/85" />
          </div>
          <div className="absolute bottom-0 right-0 w-3.5 h-3.5 overflow-hidden">
            <div className="w-7 h-7 translate-x-0 translate-y-0 rounded-full border-[1.5px] border-[#266341]/85" />
          </div>

          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[52%] h-[16.8%] border-x-[1.5px] border-b-[1.5px] border-[#266341]/85" />
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[24%] h-[6.8%] border-x-[1.5px] border-b-[1.5px] border-[#266341]/85" />
          <div className="absolute top-[16.8%] left-1/2 -translate-x-1/2 w-[18%] h-[6%] overflow-hidden">
            <div className="w-full aspect-square -translate-y-[66%] rounded-full border-[1.5px] border-[#266341]/85" />
          </div>

          <div className="absolute top-1/2 left-0 right-0 h-[1.5px] -translate-y-1/2 bg-[#266341]/85" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[22%] aspect-square rounded-full border-[1.5px] border-[#266341]/85" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-[#2E724C]" />

          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[52%] h-[16.8%] border-x-[1.5px] border-t-[1.5px] border-[#266341]/85" />
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[24%] h-[6.8%] border-x-[1.5px] border-t-[1.5px] border-[#266341]/85" />
          <div className="absolute bottom-[16.8%] left-1/2 -translate-x-1/2 w-[18%] h-[6%] overflow-hidden">
            <div className="w-full aspect-square translate-y-[25%] rounded-full border-[1.5px] border-[#266341]/85" />
          </div>
        </div>

        {/* 20-Zone Tactical Grid & Preview (appears while dragging) */}
        <PitchZonesOverlay
          visible={draggedEffectivePlayer !== null}
          activeZone={activeZone}
          draggedPlayer={draggedEffectivePlayer}
        />

        {/* Top-Right Horizontal Floating Mode Bar: Fluid | Add | Move (+ Fluid ATK/DEF Switch) */}
        <div
          className="absolute top-3 right-3 z-30 flex flex-col items-end gap-1.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="bg-[#08100C]/85 backdrop-blur-md border border-[#23392C] rounded-xl p-1 flex items-center gap-1 shadow-[0_8px_24px_rgba(0,0,0,0.5)]">
            <button
              type="button"
              onClick={onToggleFluid}
              title="Toggle Fluid Formation (In-Possession Attacking vs Out-of-Possession Defending shapes)"
              className={`px-2.5 py-1 rounded-lg font-label text-[11px] font-semibold inline-flex items-center gap-1 transition-all ${
                fluidEnabled
                  ? 'bg-[#12291E] border border-dark-primary/60 text-dark-primary'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                dynamic_feed
              </span>
              <span>Fluid</span>
            </button>

            <button
              type="button"
              onClick={() => onChangePitchMode('add')}
              title="Add Mode: click any position slot to search & assign a player from your DB"
              className={`px-2.5 py-1 rounded-lg font-label text-[11px] font-semibold inline-flex items-center gap-1 transition-all ${
                pitchMode === 'add'
                  ? 'bg-dark-primary text-dark-on-primary shadow-[0_0_12px_rgba(26,232,133,0.3)]'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                person_add
              </span>
              <span>Add</span>
            </button>

            <button
              type="button"
              onClick={() => onChangePitchMode('change')}
              title="Move Mode: drag players across the 20 zones to adjust positions"
              className={`px-2.5 py-1 rounded-lg font-label text-[11px] font-semibold inline-flex items-center gap-1 transition-all ${
                pitchMode === 'change'
                  ? 'bg-dark-primary text-dark-on-primary shadow-[0_0_12px_rgba(26,232,133,0.3)]'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                open_with
              </span>
              <span>Move</span>
            </button>
          </div>

          {fluidEnabled && (
            <div className="bg-[#08100C]/90 backdrop-blur-md border border-[#23392C] rounded-xl p-1 flex items-center gap-1 shadow-[0_8px_24px_rgba(0,0,0,0.5)]">
              <button
                type="button"
                onClick={() => onSelectFluidPhase('attacking')}
                title="In Possession (Attacking Formation)"
                className={`px-2.5 py-1 rounded-lg font-label text-[11px] font-bold inline-flex items-center gap-1 transition-all ${
                  fluidPhase === 'attacking'
                    ? 'bg-[#E11D48] text-white shadow-[0_0_12px_rgba(225,29,72,0.5)]'
                    : 'text-[#FDA4AF] hover:bg-[#2C0E16]'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  double_arrow
                </span>
                <span>Attacking</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectFluidPhase('defending')}
                title="Out of Possession (Defending Formation)"
                className={`px-2.5 py-1 rounded-lg font-label text-[11px] font-bold inline-flex items-center gap-1 transition-all ${
                  fluidPhase === 'defending'
                    ? 'bg-[#2563EB] text-white shadow-[0_0_12px_rgba(37,99,235,0.5)]'
                    : 'text-[#93C5FD] hover:bg-[#0D1B38]'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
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
                nodeStyle={nodeStyle}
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
