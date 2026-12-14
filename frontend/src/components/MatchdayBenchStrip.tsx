import type { BenchPlayerSlot, PlayerSlot } from '../types/formation';

interface MatchdayBenchStripProps {
  bench: BenchPlayerSlot[];
  selectedStarter: PlayerSlot;
  onClickBenchSlot: (benchSlot: number) => void;
  onSwapWithStarter: (benchSlot: number) => void;
  onClearBenchSlot: (benchSlot: number) => void;
}

export function MatchdayBenchStrip({
  bench,
  selectedStarter,
  onClickBenchSlot,
  onSwapWithStarter,
  onClearBenchSlot,
}: MatchdayBenchStripProps) {
  const bySlot = new Map(bench.map((b) => [b.benchSlot, b]));
  const filledCount = bench.filter((b) => Boolean(b.assignedPlayer)).length;

  return (
    <section
      aria-label="12-Player Matchday Bench"
      className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm shrink-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-title-sm text-dark-secondary" aria-hidden="true">
            groups
          </span>
          <h3 className="font-headline text-label-lg text-dark-on-surface">
            Matchday Bench ({filledCount}/12 Subs)
          </h3>
          <span className="hidden sm:inline font-body text-[11px] text-dark-on-surface-variant">
            Click any B1–B12 slot to search PESDB Player DB · Swap with selected starter (#{selectedStarter.id}{' '}
            {selectedStarter.code})
          </span>
        </div>
        <span className="font-mono text-[10px] text-dark-primary uppercase">
          23-Man Squad Enabled
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-12 gap-1.5">
        {Array.from({ length: 12 }, (_, idx) => {
          const slotNum = idx + 1;
          const entry = bySlot.get(slotNum);
          const assigned = entry?.assignedPlayer;
          return (
            <div
              key={slotNum}
              className={`rounded border p-1.5 flex flex-col justify-between gap-1 min-h-[64px] transition-colors ${
                assigned
                  ? 'bg-[#0F1E17] border-dark-primary/45'
                  : 'bg-dark-surface-dim border-dark-outline-variant/80 hover:border-dark-primary/40'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[9px] text-dark-on-surface-variant">
                  B{slotNum}
                  {assigned ? ` · ${entry?.code || assigned.naturalPosition}` : ''}
                </span>
                {assigned && (
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => onSwapWithStarter(slotNum)}
                      title={`Swap ${assigned.name} with starter #${selectedStarter.id} (${selectedStarter.code})`}
                      className="text-dark-primary hover:opacity-80"
                    >
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                        swap_horiz
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onClearBenchSlot(slotNum)}
                      title={`Remove ${assigned.name} from bench`}
                      className="text-dark-on-surface-variant hover:text-dark-error"
                    >
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onClickBenchSlot(slotNum)}
                className="text-left flex flex-col min-w-0 flex-1 justify-center"
              >
                {assigned ? (
                  <>
                    <span className="font-headline text-[11px] text-dark-on-surface truncate leading-tight">
                      {assigned.name}
                    </span>
                    <span className="font-mono text-[9px] text-dark-secondary truncate leading-tight">
                      {assigned.playerPlaystyle || assigned.cardType || `${assigned.overallRating ?? ''} OVR`}
                    </span>
                  </>
                ) : (
                  <span className="font-mono text-[10px] text-dark-on-surface-variant/75 text-center py-1">
                    + Assign
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
