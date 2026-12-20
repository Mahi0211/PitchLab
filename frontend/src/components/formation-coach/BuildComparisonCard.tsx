import type { BuildOptimizationResult } from '../../types/formation';

export function BuildComparisonCard({ report }: { report: BuildOptimizationResult }) {
  const verdictTone =
    report.verdict === 'keep'
      ? 'bg-dark-primary/15 border-dark-primary/50 text-dark-primary'
      : report.verdict === 'adjust'
        ? 'bg-amber-400/15 border-amber-400/55 text-amber-300'
        : 'bg-rose-500/15 border-rose-400/55 text-rose-300';

  return (
    <section className="rounded-lg border border-white/15 bg-[#09120D]/90 p-3 flex flex-col gap-2.5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-headline text-[12.5px] font-bold text-white truncate">
              {report.playerName || `${report.position} Build Comparison`}
            </span>
            <span className="px-1.5 py-0.2 rounded bg-white/10 font-mono text-[9.5px] text-dark-primary font-semibold">
              {report.position}
            </span>
          </div>
          <span className="font-mono text-[10px] text-dark-on-surface-variant">
            {report.playstyle ? `${report.playstyle} · ` : ''}
            {report.teamPlaystyle || 'Verified 4-Level Band Math'}
          </span>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full border font-mono text-[9.5px] font-bold uppercase ${verdictTone}`}
        >
          {report.verdict}
        </span>
      </header>

      {/* Verified Point Totals */}
      <div className="grid grid-cols-2 gap-2 font-mono text-[10.5px]">
        <div
          className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between ${
            report.originalValid
              ? 'border-white/10 bg-black/30 text-dark-on-surface'
              : 'border-rose-400/55 bg-rose-500/10 text-rose-300'
          }`}
        >
          <span>Original</span>
          <strong className="tabular-nums">
            {report.originalPointsUsed}/{report.budget} pts
          </strong>
        </div>
        <div className="rounded-lg border border-dark-primary/50 bg-dark-primary/10 px-2.5 py-1.5 flex items-center justify-between text-dark-primary">
          <span>Optimized</span>
          <strong className="tabular-nums">
            {report.recommendedPointsUsed}/{report.budget} pts
          </strong>
        </div>
      </div>

      {/* Category Side-by-Side Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left font-mono text-[10.5px]">
          <thead>
            <tr className="text-dark-on-surface-variant border-b border-white/10">
              <th className="py-1 pr-2 font-normal">Category</th>
              <th className="py-1 px-1 text-center font-normal">Orig</th>
              <th className="py-1 px-1 text-center font-normal">Opt</th>
              <th className="py-1 pl-1 text-right font-normal">Delta</th>
            </tr>
          </thead>
          <tbody>
            {report.categoryRows.map((row) => (
              <tr key={row.key} className="border-b border-white/5 last:border-b-0">
                <td className="py-1 pr-2 text-white">
                  <span className="font-semibold">{row.shortLabel}</span>
                  <span className="text-dark-on-surface-variant ml-1.5 text-[9.5px] hidden sm:inline">
                    {row.label}
                  </span>
                </td>
                <td className="py-1 px-1 text-center tabular-nums text-dark-on-surface-variant">
                  {row.originalLevel} ({row.originalCost}p)
                </td>
                <td className="py-1 px-1 text-center tabular-nums text-white font-semibold">
                  {row.recommendedLevel} ({row.recommendedCost}p)
                </td>
                <td
                  className={`py-1 pl-1 text-right tabular-nums font-bold ${
                    row.levelDelta > 0
                      ? 'text-dark-primary'
                      : row.levelDelta < 0
                        ? 'text-amber-300'
                        : 'text-dark-on-surface-variant'
                  }`}
                >
                  {row.levelDelta > 0 ? `+${row.levelDelta}` : row.levelDelta}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Attribute Deltas when Base Stats were Provided */}
      {report.attributeDeltas.length > 0 && (
        <div className="pt-1.5 border-t border-white/10 flex flex-wrap gap-1.5">
          {report.attributeDeltas.slice(0, 8).map((attr) => (
            <span
              key={attr.attribute}
              className={`px-2 py-0.5 rounded-full border font-mono text-[9.5px] tabular-nums ${
                attr.delta > 0
                  ? 'border-dark-primary/40 bg-dark-primary/10 text-dark-primary'
                  : 'border-amber-400/35 bg-amber-400/10 text-amber-300'
              }`}
            >
              {attr.attribute}: {attr.originalValue}→{attr.recommendedValue} (
              {attr.delta > 0 ? `+${attr.delta}` : attr.delta})
            </span>
          ))}
        </div>
      )}

      {/* Verdict & Key Reasons */}
      <p className="font-body text-[11.5px] text-dark-on-surface leading-snug">
        {report.verdictReason}
      </p>

      {report.inefficiencies.length > 0 && (
        <div className="rounded bg-amber-400/10 border border-amber-400/30 px-2.5 py-1.5 text-[10.5px] text-amber-200 font-body">
          {report.inefficiencies[0]}
        </div>
      )}
    </section>
  );
}
