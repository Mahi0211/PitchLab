import { Suspense, lazy, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getZoneAtCoords } from '../data/zones';
import { cloneSearchParams } from '../utils/routing';
import type { PlayerSlot } from '../types/formation';
import { PitchZonesOverlay } from './PitchZonesOverlay';
import { PlayerNode } from './PlayerNode';
import type { FluidPhase, PitchInteractionMode, PitchNodeStyle } from './PlayerNode';

const FluidSimulationModal = lazy(() => import('./FluidSimulationModal'));

interface PitchCanvasProps {
  formationName?: string;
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
  formationName = 'Formation',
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
  const [simOpen, setSimOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const nodeStyle: PitchNodeStyle =
    searchParams.get('nodes') === 'photos' ? 'photos' : 'rings';
  const setNodeStyle = (nextStyle: PitchNodeStyle) => {
    setSearchParams(cloneSearchParams(searchParams, { nodes: nextStyle }));
  };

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
    <div className="liquid-glass rounded-lg p-3 flex-1 flex flex-col min-h-0 gap-2.5">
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
            <div className="liquid-glass-well border border-white/10 rounded-full p-0.5 flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setNodeStyle('rings')}
                title="Display tactical OVR rings on pitch"
                className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] transition-all ${
                  nodeStyle === 'rings'
                    ? 'liquid-pill-active font-bold'
                    : 'text-dark-on-surface-variant hover:text-white'
                }`}
              >
                Rings
              </button>
              <button
                type="button"
                onClick={() => setNodeStyle('photos')}
                title="Display uploaded card photos on pitch"
                className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] transition-all ${
                  nodeStyle === 'photos'
                    ? 'liquid-pill-active font-bold'
                    : 'text-dark-on-surface-variant hover:text-white'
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

        {/* Top-Right Horizontal Liquid Glass Mode Dock: Fluid | Add | Move */}
        <div
          className="absolute top-3 right-3 z-30 flex flex-col items-end gap-1.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="liquid-glass rounded-full p-1 flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleFluid}
              title="Toggle Fluid Formation (In-Possession Attacking vs Out-of-Possession Defending shapes)"
              className={`px-3 py-1 rounded-full font-label text-[11px] font-semibold inline-flex items-center gap-1 transition-all ${
                fluidEnabled
                  ? 'liquid-glass-emerald text-dark-primary'
                  : 'text-white/80 hover:text-white hover:bg-white/[0.06]'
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
              className={`px-3 py-1 rounded-full font-label text-[11px] font-semibold inline-flex items-center gap-1 transition-all ${
                pitchMode === 'add'
                  ? 'liquid-pill-active font-bold'
                  : 'text-white/80 hover:text-white hover:bg-white/[0.06]'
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
              className={`px-3 py-1 rounded-full font-label text-[11px] font-semibold inline-flex items-center gap-1 transition-all ${
                pitchMode === 'change'
                  ? 'liquid-pill-active font-bold'
                  : 'text-white/80 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                open_with
              </span>
              <span>Move</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSimOpen(true)}
            title="Live Match Fluid Transition Simulation (Attacking → Mid-Block → Defending)"
            className="liquid-glass rounded-full px-3 py-1 font-label text-[11px] font-semibold text-dark-primary hover:brightness-110 inline-flex items-center gap-1 transition-all"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              play_circle
            </span>
            <span>Simulate</span>
          </button>

          {fluidEnabled && (
            <div className="liquid-glass rounded-full p-1 flex items-center gap-1">
              <button
                type="button"
                onClick={() => onSelectFluidPhase('attacking')}
                title="In Possession (Attacking Formation)"
                className={`px-3 py-1 rounded-full font-label text-[11px] font-bold inline-flex items-center gap-1 transition-all ${
                  fluidPhase === 'attacking'
                    ? 'bg-gradient-to-br from-[#F43F5E] to-[#BE123C] text-white shadow-[0_0_16px_rgba(244,63,94,0.55),inset_0_1px_1px_rgba(255,255,255,0.45)]'
                    : 'text-[#FDA4AF] hover:bg-[#2C0E16]/70'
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
                className={`px-3 py-1 rounded-full font-label text-[11px] font-bold inline-flex items-center gap-1 transition-all ${
                  fluidPhase === 'defending'
                    ? 'bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] text-white shadow-[0_0_16px_rgba(59,130,246,0.55),inset_0_1px_1px_rgba(255,255,255,0.45)]'
                    : 'text-[#93C5FD] hover:bg-[#0D1B38]/70'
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

      <Suspense fallback={null}>
        <FluidSimulationModal
          isOpen={simOpen}
          formationName={formationName}
          players={players}
          fluidEnabled={fluidEnabled}
          onClose={() => setSimOpen(false)}
        />
      </Suspense>
    </div>
  );
}
