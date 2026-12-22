import { useRef } from 'react';
import { getZoneAllowedPositions, getZoneById } from '../../data/zones';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { usePresence } from '../../hooks/usePresence';
import type { ZoneDiffMetric } from '../../types/formation';

interface ZoneAnalysisDrawerProps {
  isOpen: boolean;
  selectedZoneId: number;
  labelA: string;
  labelB: string;
  zones: readonly ZoneDiffMetric[];
  onSelectZone: (zoneId: number) => void;
  onClose: () => void;
}

export function ZoneAnalysisDrawer({
  isOpen,
  selectedZoneId,
  labelA,
  labelB,
  zones,
  onSelectZone,
  onClose,
}: ZoneAnalysisDrawerProps) {
  const drawerRef = useRef<HTMLElement>(null);
  const { mounted, closing } = usePresence(isOpen, 180);

  useDialogA11y({
    isOpen,
    containerRef: drawerRef,
    onClose,
  });

  if (!mounted) return null;

  const zoneDef = getZoneById(selectedZoneId);
  const metric = zones.find((z) => z.zoneId === selectedZoneId);
  const scoredA = metric?.scoredA ?? 0;
  const scoredB = metric?.scoredB ?? 0;
  const concededA = metric?.concededA ?? 0;
  const concededB = metric?.concededB ?? 0;
  const net = scoredB - scoredA - (concededB - concededA);
  const allowed = zoneDef ? getZoneAllowedPositions(zoneDef) : [];

  const activeZones = zones
    .filter((z) => z.scoredA + z.scoredB + z.concededA + z.concededB > 0)
    .sort((a, b) => {
      const volA = a.scoredA + a.scoredB + a.concededA + a.concededB;
      const volB = b.scoredA + b.scoredB + b.concededA + b.concededB;
      return volB - volA;
    });

  return (
    <div
      className={`${
        closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
      } fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex justify-end`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Zone Analysis Drawer"
    >
      <aside
        ref={drawerRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`${
          closing ? 'drawer-exit' : 'drawer-enter'
        } w-full max-w-md liquid-glass-chrome border-l border-white/10 h-full flex flex-col focus:outline-none`}
      >
        <header className="px-5 py-4 border-b border-dark-outline-variant flex items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-[16px] font-bold text-white">
              20-Zone Tactical Breakdown
            </h2>
            <p className="font-mono text-[11px] text-dark-primary">
              {labelA} (Baseline) vs {labelB} (Compared)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close zone analysis drawer"
            className="w-8 h-8 rounded-lg bg-[#141C18] border border-dark-outline-variant text-dark-on-surface-variant hover:text-white inline-flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto skills-scrollbar p-5 flex flex-col gap-5">
          {/* Focused Zone Detail */}
          <section className="liquid-glass-emerald rounded-lg p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono text-[11px] font-bold text-dark-primary">
                  ZONE {selectedZoneId}
                </span>
                <h3 className="font-headline text-[16px] font-bold text-white">
                  {zoneDef?.name ?? `Zone ${selectedZoneId}`}
                </h3>
                {zoneDef && (
                  <span className="font-body text-[12px] text-dark-on-surface-variant">
                    {zoneDef.channel} · {zoneDef.level}
                  </span>
                )}
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg font-mono text-[12px] font-bold ${
                  net > 0
                    ? 'bg-[#0F2A1C] text-dark-primary'
                    : net < 0
                      ? 'bg-[#281318] text-[#F27988]'
                      : 'bg-[#151E19] text-dark-on-surface-variant'
                }`}
              >
                Net {net > 0 ? `+${net}` : net}
              </span>
            </div>

            {zoneDef && (
              <p className="font-body text-[12px] text-dark-on-surface-variant leading-relaxed">
                {zoneDef.tacticalMeaning}
              </p>
            )}

            {allowed.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono text-[10px] uppercase text-dark-on-surface-variant">
                  Compatible Roles:
                </span>
                {allowed.map((opt) => (
                  <span
                    key={opt.code}
                    className="px-2 py-0.5 rounded bg-[#090E0C] border border-dark-outline-variant font-mono text-[10px] text-dark-primary font-semibold"
                  >
                    {opt.code}
                  </span>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="bg-[#090E0C] border border-dark-outline-variant rounded-lg p-3">
                <span className="block font-mono text-[10px] text-dark-on-surface-variant uppercase">
                  Goals Scored
                </span>
                <div className="mt-1 flex items-baseline gap-2 font-mono text-[13px] font-bold">
                  <span className="text-dark-on-secondary-container">A: {scoredA}</span>
                  <span className="text-dark-on-surface-variant">→</span>
                  <span className="text-dark-primary">B: {scoredB}</span>
                </div>
              </div>
              <div className="bg-[#090E0C] border border-dark-outline-variant rounded-lg p-3">
                <span className="block font-mono text-[10px] text-dark-on-surface-variant uppercase">
                  Goals Conceded
                </span>
                <div className="mt-1 flex items-baseline gap-2 font-mono text-[13px] font-bold">
                  <span className="text-dark-on-secondary-container">A: {concededA}</span>
                  <span className="text-dark-on-surface-variant">→</span>
                  <span className="text-[#F27988]">B: {concededB}</span>
                </div>
              </div>
            </div>
          </section>

          {/* All Active Zones Ledger */}
          <section className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
              All Active Goal Zones ({activeZones.length})
            </span>

            {activeZones.length === 0 ? (
              <p className="font-body text-[12px] text-dark-on-surface-variant py-4 text-center">
                No zone goal data logged yet across these two experiments.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {activeZones.map((z) => {
                  const def = getZoneById(z.zoneId);
                  const zNet = z.scoredB - z.scoredA - (z.concededB - z.concededA);
                  const isActive = z.zoneId === selectedZoneId;
                  return (
                    <button
                      key={z.zoneId}
                      type="button"
                      onClick={() => onSelectZone(z.zoneId)}
                      className={`w-full text-left rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-[#0F2319] border-dark-primary/70'
                          : 'bg-[#101714] border-dark-outline-variant hover:border-dark-outline'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-[11px] font-bold text-white">
                          Z{z.zoneId}
                        </span>
                        <span className="ml-2 font-body text-[12px] text-dark-on-surface-variant truncate">
                          {def?.name ?? ''}
                        </span>
                        <span className="block font-mono text-[10px] text-dark-on-surface-variant mt-0.5">
                          GF A:{z.scoredA}/B:{z.scoredB} · GA A:{z.concededA}/B:{z.concededB}
                        </span>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-bold shrink-0 ${
                          zNet > 0
                            ? 'text-dark-primary'
                            : zNet < 0
                              ? 'text-[#F27988]'
                              : 'text-dark-on-surface-variant'
                        }`}
                      >
                        {zNet > 0 ? `+${zNet}` : zNet}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
