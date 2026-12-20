import type { PlayerEvaluationResult } from '../../types/formation';

function verdictStyle(verdict: PlayerEvaluationResult['verdict']): {
  label: string;
  badge: string;
  border: string;
} {
  switch (verdict) {
    case 'top_pick':
      return {
        label: 'TOP PICK',
        badge: 'bg-amber-400/20 border-amber-400/65 text-amber-300',
        border: 'border-amber-400/55 bg-gradient-to-br from-amber-400/12 to-[#09120D]/90',
      };
    case 'strong_alt':
      return {
        label: 'STRONG ALT',
        badge: 'bg-sky-400/20 border-sky-400/60 text-sky-300',
        border: 'border-sky-400/45 bg-gradient-to-br from-sky-400/10 to-[#09120D]/90',
      };
    case 'situational':
      return {
        label: 'SITUATIONAL',
        badge: 'bg-dark-primary/15 border-dark-primary/50 text-dark-primary',
        border: 'border-white/15 bg-[#09120D]/90',
      };
    default:
      return {
        label: 'AVOID',
        badge: 'bg-rose-500/15 border-rose-400/55 text-rose-300',
        border: 'border-rose-400/35 bg-rose-950/20',
      };
  }
}

export function PlayerComparisonCards({
  evaluations,
  playerImagesMap,
}: {
  evaluations: readonly PlayerEvaluationResult[];
  playerImagesMap?: Record<string, string>;
}) {
  if (evaluations.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      {evaluations.map((ev, idx) => {
        const style = verdictStyle(ev.verdict);
        const imgUrl = playerImagesMap?.[ev.candidate.name.trim().toLowerCase()];
        return (
          <article
            key={`${ev.candidate.name}-${idx}`}
            className={`rounded-xl border p-3 flex flex-col gap-2 ${style.border}`}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {imgUrl && (
                  <div className="w-11 h-11 rounded-lg overflow-hidden border border-white/20 bg-black/50 shrink-0">
                    <img
                      src={imgUrl}
                      alt={ev.candidate.name}
                      className="w-full h-full object-cover object-top scale-[1.25] origin-[50%_10%]"
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] text-dark-on-surface-variant">
                      #{idx + 1}
                    </span>
                    <h4 className="font-headline text-[13px] font-bold text-white truncate">
                      {ev.candidate.name}
                    </h4>
                    <span className="px-1.5 py-0.2 rounded bg-white/10 font-mono text-[9.5px] font-semibold text-dark-primary">
                      {ev.targetPosition}
                    </span>
                    {ev.candidate.overallRating && (
                      <span className="font-mono text-[10px] text-dark-on-surface-variant tabular-nums">
                        OVR {ev.candidate.overallRating}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-dark-on-surface-variant block mt-0.5 truncate">
                    {ev.candidate.attackingPlaystyle || 'Playstyle unknown'}
                    {ev.replacesPlayerName ? ` · vs ${ev.replacesPlayerName}` : ''}
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                <span
                  className={`px-2 py-0.5 rounded-full border font-mono text-[9px] font-bold ${style.badge}`}
                >
                  {style.label}
                </span>
                <span className="font-mono text-[11px] font-bold text-white tabular-nums">
                  Fit {ev.fitScore}/100
                </span>
              </div>
            </div>

            {/* Score Breakdown Bar Row */}
            <div className="grid grid-cols-3 gap-1.5 font-mono text-[9.5px]">
              <div className="rounded bg-black/30 px-2 py-1 flex items-center justify-between">
                <span className="text-dark-on-surface-variant">Pos</span>
                <span className="text-white font-semibold tabular-nums">{ev.positionFitScore}</span>
              </div>
              <div className="rounded bg-black/30 px-2 py-1 flex items-center justify-between">
                <span className="text-dark-on-surface-variant">Style</span>
                <span className="text-sky-300 font-semibold tabular-nums">{ev.playstyleFitScore}</span>
              </div>
              <div className="rounded bg-black/30 px-2 py-1 flex items-center justify-between">
                <span className="text-dark-on-surface-variant">Attr</span>
                <span className="text-dark-primary font-semibold tabular-nums">
                  {ev.attributeFitScore ?? '—'}
                </span>
              </div>
            </div>

            {ev.pros.length > 0 && (
              <ul className="flex flex-col gap-0.5 text-[11px] font-body text-emerald-100/90">
                {ev.pros.slice(0, 2).map((pro, i) => (
                  <li key={i}>+ {pro}</li>
                ))}
              </ul>
            )}

            {ev.cons.length > 0 && (
              <ul className="flex flex-col gap-0.5 text-[11px] font-body text-rose-200/90">
                {ev.cons.slice(0, 2).map((con, i) => (
                  <li key={i}>− {con}</li>
                ))}
              </ul>
            )}

            {ev.missingDataWarnings.length > 0 && (
              <p className="font-mono text-[9.5px] text-amber-300/90 bg-amber-400/10 border border-amber-400/25 rounded px-2 py-1">
                Data note: {ev.missingDataWarnings[0]}
              </p>
            )}
          </article>
        );
      })}
    </div>
  );
}
