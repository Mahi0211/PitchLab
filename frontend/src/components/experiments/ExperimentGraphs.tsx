import type { BlockScreenshotRecord, MatchBlockDetail } from '../../types/formation';

function SimpleLineChart({
  title,
  values,
  maxValue,
  unit = '',
  unavailableMessage,
}: {
  title: string;
  values: Array<number | null>;
  maxValue: number;
  unit?: string;
  unavailableMessage: string;
}) {
  const validCount = values.filter((v) => typeof v === 'number').length;
  if (validCount === 0) {
    return (
      <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col justify-between gap-2">
        <h5 className="font-headline text-label-lg text-dark-on-surface">{title}</h5>
        <div className="bg-dark-surface-dim border border-dashed border-dark-outline-variant rounded py-6 px-3 text-center font-body text-[11px] text-dark-on-surface-variant">
          {unavailableMessage}
        </div>
      </div>
    );
  }

  const width = 320;
  const height = 120;
  const padX = 20;
  const padY = 14;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const steps = Math.max(2, values.length);

  const pts = values
    .map((val, idx) => {
      if (val === null) return null;
      const x = padX + (idx / Math.max(1, steps - 1)) * innerW;
      const y = padY + innerH - (Math.min(maxValue, Math.max(0, val)) / maxValue) * innerH;
      return { x, y, val };
    })
    .filter((p): p is { x: number; y: number; val: number } => p !== null);

  const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <h5 className="font-headline text-label-lg text-dark-on-surface">{title}</h5>
        <span className="font-mono text-[10px] text-dark-primary">
          {validCount}/{values.length} matches{unit ? ` (${unit})` : ''}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-28">
        {[0.25, 0.5, 0.75, 1].map((r) => (
          <line
            key={r}
            x1={padX}
            x2={width - padX}
            y1={padY + innerH * (1 - r)}
            y2={padY + innerH * (1 - r)}
            stroke="#24313C"
            strokeDasharray="3 3"
          />
        ))}
        {pts.length >= 2 && <polyline fill="none" stroke="#1AE885" strokeWidth="2.2" points={poly} />}
        {pts.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="3" fill="#1AE885" />
        ))}
      </svg>
    </div>
  );
}

function ScreenshotBarsWidget({ shot }: { shot: BlockScreenshotRecord }) {
  const numericEntries = shot.entries.filter((e) => typeof e.value === 'number');
  if (numericEntries.length === 0) return null;

  const isPct = numericEntries.some((e) => e.unit === '%');
  const maxVal = isPct
    ? 100
    : Math.max(1, ...numericEntries.map((e) => Number(e.value) || 0));

  return (
    <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h5 className="font-headline text-label-lg text-dark-on-surface">
          {shot.screenTitle || shot.screenType.replace(/_/g, ' ')}
        </h5>
        <span className="font-mono text-[10px] text-dark-secondary uppercase">
          Extracted (&ldquo;You&rdquo;)
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        {numericEntries.map((entry) => {
          const val = Number(entry.value) || 0;
          const pctWidth = Math.min(100, (val / maxVal) * 100);
          return (
            <div key={entry.key} className="flex flex-col gap-0.5">
              <div className="flex justify-between gap-2 font-mono text-[11px]">
                <span className="text-dark-on-surface truncate">{entry.label}</span>
                <span className="text-dark-primary font-semibold shrink-0 tabular-nums">
                  {val}
                  {entry.unit ? ` ${entry.unit}` : ''}
                </span>
              </div>
              <div className="w-full h-2 rounded bg-dark-surface-dim overflow-hidden">
                <div className="h-full rounded bg-dark-primary" style={{ width: `${pctWidth}%` }} />
              </div>
              {entry.divisionComparison && (
                <span className="font-body text-[10px] text-dark-on-surface-variant">
                  Div Benchmarks: {entry.divisionComparison}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ExperimentGraphs({ block }: { block: MatchBlockDetail }) {
  const { summary, matches, screenshots } = block;
  const totalMatches = Math.max(1, summary.matchesPlayed);
  const wPct = Math.round((summary.wins / totalMatches) * 100);
  const dPct = Math.round((summary.draws / totalMatches) * 100);
  const lPct = Math.max(0, 100 - wPct - dPct);

  const maxGoals = Math.max(3, ...matches.flatMap((m) => [m.goalsFor, m.goalsAgainst]));
  const screenCharts = screenshots.filter((s) => s.entries.some((e) => typeof e.value === 'number'));

  return (
    <section className="flex flex-col gap-gutter-sm">
      <div className="flex items-center justify-between">
        <h4 className="font-headline text-title-sm text-dark-on-surface">
          10. Graphs &amp; Statistical Comparisons
        </h4>
        <span className="font-mono text-[10px] text-dark-on-surface-variant">
          Only recorded match &amp; screenshot values plotted (missing metrics flagged)
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-sm">
        {/* 1. Match-by-Match GF vs GA Bars */}
        <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h5 className="font-headline text-label-lg text-dark-on-surface">
              Match-by-Match Goals (GF vs GA)
            </h5>
            <div className="flex items-center gap-2 font-mono text-[10px]">
              <span className="text-dark-primary">■ GF ({summary.goalsFor})</span>
              <span className="text-dark-tertiary">■ GA ({summary.goalsAgainst})</span>
            </div>
          </div>
          {matches.length === 0 ? (
            <div className="py-6 text-center font-body text-[11px] text-dark-on-surface-variant">
              No matches logged yet.
            </div>
          ) : (
            <div className="grid grid-cols-10 gap-1 items-end h-28 pt-2 border-b border-dark-outline-variant pb-1">
              {matches.map((m) => (
                <div key={m.id} className="flex flex-col items-center gap-1 h-full justify-end">
                  <div className="flex items-end gap-0.5 h-20 w-full justify-center">
                    <div
                      title={`M${m.matchNumber}: ${m.goalsFor} GF`}
                      className="w-2 rounded-t bg-dark-primary"
                      style={{ height: `${Math.max(4, (m.goalsFor / maxGoals) * 100)}%` }}
                    />
                    <div
                      title={`M${m.matchNumber}: ${m.goalsAgainst} GA`}
                      className="w-2 rounded-t bg-dark-tertiary"
                      style={{ height: `${Math.max(4, (m.goalsAgainst / maxGoals) * 100)}%` }}
                    />
                  </div>
                  <span className="font-mono text-[9px] text-dark-on-surface-variant">
                    M{m.matchNumber}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. W / D / L Distribution */}
        <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col justify-between gap-2">
          <h5 className="font-headline text-label-lg text-dark-on-surface">
            Win / Draw / Loss Distribution
          </h5>
          <div className="flex h-5 w-full rounded overflow-hidden border border-dark-outline-variant">
            {summary.wins > 0 && (
              <div
                style={{ width: `${wPct}%` }}
                className="bg-dark-primary text-dark-on-primary font-mono text-[10px] font-bold flex items-center justify-center"
              >
                {summary.wins}W
              </div>
            )}
            {summary.draws > 0 && (
              <div
                style={{ width: `${dPct}%` }}
                className="bg-[#F5B041] text-black font-mono text-[10px] font-bold flex items-center justify-center"
              >
                {summary.draws}D
              </div>
            )}
            {summary.losses > 0 && (
              <div
                style={{ width: `${lPct}%` }}
                className="bg-dark-tertiary text-white font-mono text-[10px] font-bold flex items-center justify-center"
              >
                {summary.losses}L
              </div>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 font-mono text-[11px] pt-1">
            <div className="bg-dark-surface-dim rounded p-2 text-center">
              <div className="text-[10px] text-dark-on-surface-variant">WIN RATE</div>
              <div className="text-dark-primary font-semibold">{summary.winRatePct}%</div>
            </div>
            <div className="bg-dark-surface-dim rounded p-2 text-center">
              <div className="text-[10px] text-dark-on-surface-variant">POINTS</div>
              <div className="text-dark-on-surface font-semibold">
                {summary.wins * 3 + summary.draws}/{block.targetMatches * 3}
              </div>
            </div>
            <div className="bg-dark-surface-dim rounded p-2 text-center">
              <div className="text-[10px] text-dark-on-surface-variant">GOAL DIFF</div>
              <div className="text-dark-on-surface font-semibold">
                {summary.goalDifference >= 0 ? `+${summary.goalDifference}` : summary.goalDifference}
              </div>
            </div>
          </div>
        </div>

        {/* 3. Possession / Attacking / Defensive Trends */}
        <SimpleLineChart
          title="Possession % Trend"
          values={summary.trendSeries.map((t) => t.possessionPct)}
          maxValue={100}
          unit="%"
          unavailableMessage="Possession % unavailable per match — upload Possession screens or log match stats."
        />
        <SimpleLineChart
          title="Attacking Trend (Shots / Match)"
          values={summary.trendSeries.map((t) => t.shots)}
          maxValue={20}
          unit="shots"
          unavailableMessage="Match-by-match shots unavailable — upload Attacking screens or log shots."
        />
        <SimpleLineChart
          title="Passing Trend (Pass Accuracy %)"
          values={summary.trendSeries.map((t) => t.passAccuracyPct)}
          maxValue={100}
          unit="%"
          unavailableMessage="Match-by-match passing accuracy unavailable — upload Passing screens."
        />
        <SimpleLineChart
          title="Defensive Trend (Tackles)"
          values={summary.trendSeries.map((t) => t.tackles)}
          maxValue={25}
          unit="tackles"
          unavailableMessage="Match-by-match defensive volume unavailable — upload Defensive Analysis screens."
        />

        {/* Extracted eFootball Screenshot Charts (Dribbling, Goal Type, Special Controls, etc.) */}
        {screenCharts.map((shot) => (
          <ScreenshotBarsWidget key={shot.id} shot={shot} />
        ))}
      </div>
    </section>
  );
}
