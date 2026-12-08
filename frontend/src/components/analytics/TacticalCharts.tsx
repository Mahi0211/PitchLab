import { PITCH_ZONES } from '../../data/zones';
import type {
  CompareBlocksResponse,
  RadarDimensionPoint,
  ZoneDiffMetric,
} from '../../types/formation';

function DualLineChart({
  title,
  subtitle,
  labelA,
  labelB,
  seriesA,
  seriesB,
  maxValue,
}: {
  title: string;
  subtitle: string;
  labelA: string;
  labelB: string;
  seriesA: Array<number | null>;
  seriesB: Array<number | null>;
  maxValue: number;
}) {
  const width = 340;
  const height = 140;
  const padX = 24;
  const padY = 18;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const steps = Math.max(seriesA.length, seriesB.length, 2);

  const buildPolyline = (data: Array<number | null>): string =>
    data
      .map((val, idx) => {
        if (val === null) return null;
        const x = padX + (idx / Math.max(1, steps - 1)) * innerW;
        const y = padY + innerH - (Math.min(maxValue, Math.max(0, val)) / maxValue) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .filter((pt): pt is string => pt !== null)
      .join(' ');

  const polyA = buildPolyline(seriesA);
  const polyB = buildPolyline(seriesB);

  return (
    <div className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-3 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="font-headline text-label-lg text-dark-on-surface">{title}</h4>
          <span className="font-body text-[11px] text-dark-on-surface-variant">{subtitle}</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="text-dark-secondary">● {labelA}</span>
          <span className="text-dark-primary">● {labelB}</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36">
        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padY + innerH * (1 - ratio);
          return (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="#24313C"
              strokeDasharray="3 3"
            />
          );
        })}
        {polyA && <polyline fill="none" stroke="#F5B041" strokeWidth="2.2" points={polyA} />}
        {polyB && <polyline fill="none" stroke="#1AE885" strokeWidth="2.4" points={polyB} />}
      </svg>
    </div>
  );
}

function DualBarComparison({
  title,
  metrics,
  labelA,
  labelB,
}: {
  title: string;
  labelA: string;
  labelB: string;
  metrics: Array<{ label: string; valueA: number; valueB: number; unit?: string }>;
}) {
  const maxVal = Math.max(1, ...metrics.flatMap((m) => [m.valueA, m.valueB]));

  return (
    <div className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h4 className="font-headline text-label-lg text-dark-on-surface">{title}</h4>
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="text-dark-secondary">■ {labelA}</span>
          <span className="text-dark-primary">■ {labelB}</span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {metrics.map((m) => (
          <div key={m.label} className="flex flex-col gap-1">
            <div className="flex justify-between font-mono text-[11px]">
              <span className="text-dark-on-surface-variant">{m.label}</span>
              <span className="text-dark-on-surface tabular-nums">
                <span className="text-dark-secondary">{m.valueA}</span> vs{' '}
                <span className="text-dark-primary">{m.valueB}</span>
                {m.unit ?? ''}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 h-2">
              <div className="bg-dark-surface-dim rounded overflow-hidden flex justify-end">
                <div
                  className="bg-[#F5B041] h-full rounded"
                  style={{ width: `${Math.min(100, (m.valueA / maxVal) * 100)}%` }}
                />
              </div>
              <div className="bg-dark-surface-dim rounded overflow-hidden">
                <div
                  className="bg-[#1AE885] h-full rounded"
                  style={{ width: `${Math.min(100, (m.valueB / maxVal) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TacticalRadarChart({
  series,
  labelA,
  labelB,
}: {
  series: RadarDimensionPoint[];
  labelA: string;
  labelB: string;
}) {
  const cx = 130;
  const cy = 115;
  const radius = 78;
  const n = series.length;

  const toPolygon = (values: number[]) =>
    values
      .map((val, i) => {
        const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
        const r = (Math.max(0, Math.min(100, val)) / 100) * radius;
        return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
      })
      .join(' ');

  const polyA = toPolygon(series.map((s) => s.valueA));
  const polyB = toPolygon(series.map((s) => s.valueB));

  return (
    <div className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-3 flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <h4 className="font-headline text-label-lg text-dark-on-surface">
          Tactical Radar Profile
        </h4>
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="text-dark-secondary">▲ {labelA}</span>
          <span className="text-dark-primary">▲ {labelB}</span>
        </div>
      </div>

      <svg viewBox="0 0 260 230" className="w-full max-w-[260px] mx-auto">
        {[0.33, 0.66, 1].map((ring) => (
          <circle
            key={ring}
            cx={cx}
            cy={cy}
            r={radius * ring}
            fill="none"
            stroke="#24313C"
          />
        ))}
        {series.map((s, i) => {
          const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
          const x = cx + radius * Math.cos(angle);
          const y = cy + radius * Math.sin(angle);
          const lx = cx + (radius + 18) * Math.cos(angle);
          const ly = cy + (radius + 14) * Math.sin(angle);
          return (
            <g key={s.dimension}>
              <line x1={cx} y1={cy} x2={x} y2={y} stroke="#24313C" />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                fill="#9CA8B4"
                fontSize="8.5"
                fontFamily="monospace"
              >
                {s.dimension}
              </text>
            </g>
          );
        })}
        <polygon points={polyA} fill="#F5B04133" stroke="#F5B041" strokeWidth="1.8" />
        <polygon points={polyB} fill="#1AE88533" stroke="#1AE885" strokeWidth="2" />
      </svg>
    </div>
  );
}

function ZoneHeatmapDiffPitch({ zones }: { zones: ZoneDiffMetric[] }) {
  const byId = new Map(zones.map((z) => [z.zoneId, z]));

  return (
    <div className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="font-headline text-label-lg text-dark-on-surface">
            20-Zone Scoring &amp; Vulnerability Diff (B − A)
          </h4>
          <span className="font-body text-[11px] text-dark-on-surface-variant">
            Green = B scored more or conceded fewer · Red = B conceded more
          </span>
        </div>
      </div>

      <div
        className="relative w-full aspect-[4/3] max-w-[340px] mx-auto rounded border border-[#2C6B43] overflow-hidden"
        style={{
          background: 'linear-gradient(180deg, #113220 0%, #0D2518 50%, #113220 100%)',
        }}
      >
        {PITCH_ZONES.map((zone) => {
          const d = byId.get(zone.id);
          const scoredDiff = (d?.scoredB ?? 0) - (d?.scoredA ?? 0);
          const concededDiff = (d?.concededB ?? 0) - (d?.concededA ?? 0);
          const net = scoredDiff - concededDiff;
          const bg =
            net > 0
              ? 'bg-dark-primary/30 text-white'
              : net < 0
                ? 'bg-dark-tertiary/35 text-white'
                : 'text-white/60';
          return (
            <div
              key={zone.id}
              title={`Z${zone.id} ${zone.name}: Scored A=${d?.scoredA ?? 0} B=${d?.scoredB ?? 0} | Conceded A=${d?.concededA ?? 0} B=${d?.concededB ?? 0}`}
              style={{
                left: `${zone.rect.left}%`,
                top: `${zone.rect.top}%`,
                width: `${zone.rect.width}%`,
                height: `${zone.rect.height}%`,
              }}
              className={`absolute border border-[#2C6B43]/40 flex flex-col items-center justify-center font-mono text-[9px] leading-tight ${bg}`}
            >
              <span>Z{zone.id}</span>
              {(scoredDiff !== 0 || concededDiff !== 0) && (
                <span className="font-bold">
                  {net > 0 ? `+${net}` : net}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TacticalCharts({ data }: { data: CompareBlocksResponse }) {
  const { blockA, blockB } = data;
  const labelA = blockA.name.slice(0, 14);
  const labelB = blockB.name.slice(0, 14);

  let cumA = 0;
  const ptsA = blockA.summary.trendSeries.map((t) => {
    cumA += t.points;
    return cumA;
  });
  let cumB = 0;
  const ptsB = blockB.summary.trendSeries.map((t) => {
    cumB += t.points;
    return cumB;
  });

  const mpA = Math.max(1, blockA.summary.matchesPlayed);
  const mpB = Math.max(1, blockB.summary.matchesPlayed);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
      <DualLineChart
        title="Cumulative Points Trend"
        subtitle="Points pace across matches 1 → 10"
        labelA={labelA}
        labelB={labelB}
        seriesA={ptsA}
        seriesB={ptsB}
        maxValue={30}
      />
      <DualLineChart
        title="Goals Scored Per Match"
        subtitle="Match-by-match attacking output"
        labelA={labelA}
        labelB={labelB}
        seriesA={blockA.summary.trendSeries.map((t) => t.goalsFor)}
        seriesB={blockB.summary.trendSeries.map((t) => t.goalsFor)}
        maxValue={Math.max(
          4,
          ...blockA.summary.trendSeries.map((t) => t.goalsFor),
          ...blockB.summary.trendSeries.map((t) => t.goalsFor)
        )}
      />
      <DualLineChart
        title="Possession % Trend"
        subtitle="Match control consistency"
        labelA={labelA}
        labelB={labelB}
        seriesA={blockA.summary.trendSeries.map((t) => t.possessionPct)}
        seriesB={blockB.summary.trendSeries.map((t) => t.possessionPct)}
        maxValue={100}
      />
      <DualBarComparison
        title="Per-Match Output & Defensive Volume"
        labelA={labelA}
        labelB={labelB}
        metrics={[
          {
            label: 'Goals For / Match',
            valueA: Number((blockA.summary.goalsFor / mpA).toFixed(2)),
            valueB: Number((blockB.summary.goalsFor / mpB).toFixed(2)),
          },
          {
            label: 'Goals Against / Match',
            valueA: Number((blockA.summary.goalsAgainst / mpA).toFixed(2)),
            valueB: Number((blockB.summary.goalsAgainst / mpB).toFixed(2)),
          },
          {
            label: 'Avg Shots',
            valueA: blockA.summary.avgShots ?? 0,
            valueB: blockB.summary.avgShots ?? 0,
          },
          {
            label: 'Pass Accuracy %',
            valueA: blockA.summary.avgPassAccuracyPct ?? 0,
            valueB: blockB.summary.avgPassAccuracyPct ?? 0,
            unit: '%',
          },
          {
            label: 'Tackles + Intercepts',
            valueA: Number(
              ((blockA.summary.avgTackles ?? 0) + (blockA.summary.avgInterceptions ?? 0)).toFixed(1)
            ),
            valueB: Number(
              ((blockB.summary.avgTackles ?? 0) + (blockB.summary.avgInterceptions ?? 0)).toFixed(1)
            ),
          },
        ]}
      />
      <TacticalRadarChart series={data.radarSeries} labelA={labelA} labelB={labelB} />
      <ZoneHeatmapDiffPitch zones={data.zoneHeatmapDiff} />
    </div>
  );
}
