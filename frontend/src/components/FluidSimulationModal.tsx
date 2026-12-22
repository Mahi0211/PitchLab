import { useEffect, useMemo, useRef, useState } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { usePresence } from '../hooks/usePresence';
import type { PlayerSlot } from '../types/formation';

interface FluidSimulationModalProps {
  isOpen: boolean;
  formationName: string;
  players: readonly PlayerSlot[];
  fluidEnabled: boolean;
  onClose: () => void;
}

interface SimPlayer {
  id: number;
  code: string;
  name: string;
  x: number;
  y: number;
  isGk: boolean;
}

function getPhaseCoords(
  p: PlayerSlot,
  progress: number, // 0 = Attacking, 0.5 = Mid-block, 1 = Defending
  fluidEnabled: boolean
): { x: number; y: number; code: string } {
  const atkX = p.x;
  const atkY = p.y;
  const hasDef = fluidEnabled && Boolean(p.defensivePosition);
  // When no custom defending slot exists, synthesize a realistic defensive compact drop by line
  const defFallbackY =
    p.code === 'GK' ? p.y : Math.min(89, p.y + (p.cat === 'FW' ? 26 : p.cat === 'MF' ? 18 : 8));
  const defFallbackX =
    p.code === 'GK' ? p.x : 50 + (p.x - 50) * 0.84;

  const defX = hasDef ? p.defensivePosition!.x : defFallbackX;
  const defY = hasDef ? p.defensivePosition!.y : defFallbackY;
  const code = progress >= 0.65 && hasDef ? p.defensivePosition!.code : p.code;

  return {
    x: atkX + (defX - atkX) * progress,
    y: atkY + (defY - atkY) * progress,
    code,
  };
}

export function FluidSimulationModal({
  isOpen,
  formationName,
  players,
  fluidEnabled,
  onClose,
}: FluidSimulationModalProps) {
  const [progress, setProgress] = useState(0); // 0 = Attacking, 0.5 = Mid-block, 1 = Defending
  const [playing, setPlaying] = useState(true);
  const directionRef = useRef<1 | -1>(1);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { mounted, closing } = usePresence(isOpen, 180);

  useDialogA11y({ isOpen, containerRef: dialogRef, onClose });

  useEffect(() => {
    if (!isOpen || !playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setProgress((prev) => {
        let next = prev + directionRef.current * dt * 0.34;
        if (next >= 1) {
          next = 1;
          directionRef.current = -1;
        } else if (next <= 0) {
          next = 0;
          directionRef.current = 1;
        }
        return next;
      });
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, playing]);

  const simPlayers = useMemo<SimPlayer[]>(() => {
    return players.map((p) => {
      const c = getPhaseCoords(p, progress, fluidEnabled);
      return {
        id: p.id,
        code: c.code,
        name: p.assignedPlayer?.name?.split(/\s+/).slice(-1)[0] ?? c.code,
        x: c.x,
        y: c.y,
        isGk: p.code === 'GK',
      };
    });
  }, [players, progress, fluidEnabled]);

  const diagnostics = useMemo(() => {
    const outfield = simPlayers.filter((p) => !p.isGk);
    const ys = outfield.map((p) => p.y);
    const xs = outfield.map((p) => p.x);
    const depthSpan = ys.length > 0 ? Math.round(Math.max(...ys) - Math.min(...ys)) : 0;
    const widthSpan = xs.length > 0 ? Math.round(Math.max(...xs) - Math.min(...xs)) : 0;

    // Check left/right half-space coverage (x in [20..40] / [60..80], y in [42..72])
    const leftHalfSpaceCount = outfield.filter(
      (p) => p.x >= 20 && p.x <= 40 && p.y >= 42 && p.y <= 72
    ).length;
    const rightHalfSpaceCount = outfield.filter(
      (p) => p.x >= 60 && p.x <= 80 && p.y >= 42 && p.y <= 72
    ).length;
    // Check central pivot / rest-defense shield (x in [36..64], y in [50..74])
    const centralPivotCount = outfield.filter(
      (p) => p.x >= 36 && p.x <= 64 && p.y >= 50 && p.y <= 74
    ).length;

    return {
      depthSpan,
      widthSpan,
      leftHalfSpaceExposed: leftHalfSpaceCount === 0,
      rightHalfSpaceExposed: rightHalfSpaceCount === 0,
      pivotWarning: centralPivotCount <= 1,
      centralPivotCount,
    };
  }, [simPlayers]);

  if (!mounted) return null;

  const phaseLabel =
    progress < 0.33
      ? 'Attacking Shape'
      : progress < 0.67
        ? 'Mid-Block Transition'
        : 'Defending Shape';

  return (
    <div
      className={`${
        closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
      } fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4`}
      role="dialog"
      aria-modal="true"
      aria-label="Fluid Formation Simulation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`${
          closing ? 'modal-exit' : 'modal-enter'
        } w-full max-w-4xl max-h-[92vh] liquid-glass border rounded-lg flex flex-col overflow-hidden focus:outline-none`}
      >
        <header className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-headline text-[16px] font-bold text-white">
              Fluid Transition Simulation
            </h2>
            <p className="font-mono text-[11px] text-dark-primary">
              {formationName} · {phaseLabel} ({Math.round(progress * 100)}%)
              {!fluidEnabled ? ' · Using tactical compact drop preview' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close simulation"
            className="w-8 h-8 rounded-lg bg-[#141C18] border border-dark-outline-variant text-dark-on-surface-variant hover:text-white inline-flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_270px] gap-5 overflow-y-auto skills-scrollbar">
          {/* Interactive Simulation Pitch */}
          <div className="flex flex-col gap-3">
            <div className="relative w-full aspect-[4/3] max-h-[460px] rounded-xl overflow-hidden border border-[#2E724C]/80 pitch-stripes">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
                {/* Field lines */}
                <rect x="2" y="2" width="96" height="96" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="0.4" />
                <line x1="2" y1="50" x2="98" y2="50" stroke="rgba(255,255,255,0.2)" strokeWidth="0.4" />
                <circle cx="50" cy="50" r="10" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="0.4" />
                <rect x="24" y="2" width="52" height="14" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="0.4" />
                <rect x="24" y="84" width="52" height="14" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="0.4" />

                {/* Exposed Half-Space & Pivot Warning Zones */}
                {diagnostics.leftHalfSpaceExposed && (
                  <rect
                    x="20"
                    y="42"
                    width="20"
                    height="30"
                    rx="2"
                    fill="rgba(244, 63, 94, 0.22)"
                    stroke="rgba(251, 113, 133, 0.7)"
                    strokeDasharray="2 1.5"
                    strokeWidth="0.45"
                  />
                )}
                {diagnostics.rightHalfSpaceExposed && (
                  <rect
                    x="60"
                    y="42"
                    width="20"
                    height="30"
                    rx="2"
                    fill="rgba(244, 63, 94, 0.22)"
                    stroke="rgba(251, 113, 133, 0.7)"
                    strokeDasharray="2 1.5"
                    strokeWidth="0.45"
                  />
                )}
                {diagnostics.pivotWarning && (
                  <ellipse
                    cx="50"
                    cy="62"
                    rx="14"
                    ry="11"
                    fill="rgba(245, 158, 11, 0.18)"
                    stroke="rgba(251, 191, 36, 0.75)"
                    strokeDasharray="2 1.5"
                    strokeWidth="0.45"
                  />
                )}
              </svg>

              {/* Animated Players */}
              {simPlayers.map((p) => (
                <div
                  key={p.id}
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 pointer-events-none"
                >
                  <div
                    className={`w-9 h-9 rounded-full border-2 flex items-center justify-center font-mono text-[10px] font-bold shadow-lg ${
                      p.isGk
                        ? 'bg-[#3B2B0B]/95 border-amber-400 text-amber-200'
                        : progress < 0.35
                          ? 'bg-[#091F14]/95 border-dark-primary text-white'
                          : progress > 0.65
                            ? 'bg-[#091726]/95 border-sky-400 text-sky-100'
                            : 'bg-[#121C18]/95 border-emerald-300/80 text-white'
                    }`}
                  >
                    {p.code}
                  </div>
                  <span className="px-1.5 py-0.2 rounded-full bg-black/70 text-[9px] font-headline text-white leading-tight whitespace-nowrap">
                    {p.name}
                  </span>
                </div>
              ))}
            </div>

            {/* Scrubber Controls */}
            <div className="liquid-glass-well rounded-lg border border-white/10 px-4 py-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setPlaying((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-pill-active font-label text-[12px] font-bold shrink-0"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {playing ? 'pause' : 'play_arrow'}
                </span>
                <span>{playing ? 'Pause' : 'Play'}</span>
              </button>

              <div className="flex-1 min-w-[180px] flex flex-col gap-1">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(progress * 100)}
                  onChange={(e) => {
                    setPlaying(false);
                    setProgress(Number(e.target.value) / 100);
                  }}
                  aria-label="Formation phase scrubber"
                  className="w-full accent-[#1AE885] cursor-pointer"
                />
                <div className="flex justify-between font-mono text-[9.5px] text-dark-on-surface-variant">
                  <button type="button" onClick={() => { setPlaying(false); setProgress(0); }} className="hover:text-rose-300">
                    Attacking
                  </button>
                  <button type="button" onClick={() => { setPlaying(false); setProgress(0.5); }} className="hover:text-white">
                    Mid-Block
                  </button>
                  <button type="button" onClick={() => { setPlaying(false); setProgress(1); }} className="hover:text-sky-300">
                    Defending
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Live Structural Telemetry */}
          <div className="flex flex-col gap-3">
            <div className="liquid-glass-well rounded-lg border border-white/10 p-3.5 flex flex-col gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                Live Compactness
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded bg-white/[0.03] border border-white/10 p-2">
                  <span className="block font-mono text-[9.5px] text-dark-on-surface-variant">Depth</span>
                  <span className="font-mono text-[18px] font-bold text-white tabular-nums">
                    {diagnostics.depthSpan}%
                  </span>
                </div>
                <div className="rounded bg-white/[0.03] border border-white/10 p-2">
                  <span className="block font-mono text-[9.5px] text-dark-on-surface-variant">Width</span>
                  <span className="font-mono text-[18px] font-bold text-white tabular-nums">
                    {diagnostics.widthSpan}%
                  </span>
                </div>
              </div>
            </div>

            <div className="liquid-glass-well rounded-lg border border-white/10 p-3.5 flex flex-col gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                Coverage Alerts
              </span>

              <div
                className={`rounded-lg border px-2.5 py-2 font-body text-[11.5px] ${
                  diagnostics.pivotWarning
                    ? 'bg-amber-400/10 border-amber-400/40 text-amber-200'
                    : 'bg-emerald-500/10 border-dark-primary/35 text-emerald-200'
                }`}
              >
                {diagnostics.pivotWarning
                  ? `Single/zero pivot alert (${diagnostics.centralPivotCount} central shield player${diagnostics.centralPivotCount === 1 ? '' : 's'}).`
                  : `Solid central shield (${diagnostics.centralPivotCount} players protecting Zone 7/Central).`}
              </div>

              <div
                className={`rounded-lg border px-2.5 py-2 font-body text-[11.5px] ${
                  diagnostics.leftHalfSpaceExposed
                    ? 'bg-rose-500/10 border-rose-400/40 text-rose-200'
                    : 'bg-emerald-500/10 border-dark-primary/35 text-emerald-200'
                }`}
              >
                {diagnostics.leftHalfSpaceExposed
                  ? 'Left half-space exposed during this phase.'
                  : 'Left half-space covered.'}
              </div>

              <div
                className={`rounded-lg border px-2.5 py-2 font-body text-[11.5px] ${
                  diagnostics.rightHalfSpaceExposed
                    ? 'bg-rose-500/10 border-rose-400/40 text-rose-200'
                    : 'bg-emerald-500/10 border-dark-primary/35 text-emerald-200'
                }`}
              >
                {diagnostics.rightHalfSpaceExposed
                  ? 'Right half-space exposed during this phase.'
                  : 'Right half-space covered.'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default FluidSimulationModal;
