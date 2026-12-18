import { useState } from 'react';
import { PITCH_ZONES } from '../../data/zones';
import type {
  CompareBlocksResponse,
  RadarDimensionPoint,
  ZoneDiffMetric,
} from '../../types/formation';

function DualLineChart({
  title,
  subtitle,
  seriesA,
  seriesB,
  maxValue,
  unit = '',
}: {
  title: string;
  subtitle: string;
  seriesA: Array<number | null>;
  seriesB: Array<number | null>;
  maxValue: number;
  unit?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 340;
  const height = 148;
  const padX = 20;
  const padY = 18;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const steps = Math.max(seriesA.length, seriesB.length, 2);

  const toCoords = (data: Array<number | null>) =>
    data.map((val, idx) => {
      if (val === null) return null;
      const x = padX + (idx / Math.max(1, steps - 1)) * innerW;
      const y = padY + innerH - (Math.min(maxValue, Math.max(0, val)) / maxValue) * innerH;
      return { x, y, val, idx };
    });

  const ptsA = toCoords(seriesA);
  const ptsB = toCoords(seriesB);
  const polyA = ptsA
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const polyB = ptsB
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  const hoveredA = hoverIdx !== null ? ptsA[hoverIdx] ?? null : null;
  const hoveredB = hoverIdx !== null ? ptsB[hoverIdx] ?? null : null;

  return (
    <div className="bg-[#0F1512] border border-dark-outline-variant rounded-xl p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="font-headline text-[13.5px] font-bold text-white truncate">{title}</h4>
          <span className="font-body text-[11px] text-dark-on-surface-variant">
            {hoverIdx !== null
              ? `M${hoverIdx + 1}: A=${hoveredA ? `${hoveredA.val}${unit}` : '—'} · B=${
                  hoveredB ? `${hoveredB.val}${unit}` : '—'
                }`
              : subtitle}
          </span>
        </div>
        <div className="flex items-center gap-2.5 font-mono text-[10.5px] shrink-0">
          <span className="inline-flex items-center gap-1 text-dark-on-secondary-container">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F5B041]" />A
          </span>
          <span className="inline-flex items-center gap-1 text-dark-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1AE885]" />B
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-36 overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padY + innerH * (1 - ratio);
          return (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="#1C2621"
              strokeDasharray="3 3"
            />
          );
        })}

        {/* Baseline */}
        <line
          x1={padX}
          x2={width - padX}
          y1={padY + innerH}
          y2={padY + innerH}
          stroke="#1AE88533"
          strokeDasharray="2 3"
        />

        {polyA && (
          <polyline
            fill="none"
            stroke="#F5B041"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyA}
          />
        )}
        {polyB && (
          <polyline
            fill="none"
            stroke="#1AE885"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyB}
          />
        )}

        {ptsA.map(
          (p) =>
            p && (
              <circle
                key={`a-${p.idx}`}
                cx={p.x}
                cy={p.y}
                r={hoverIdx === p.idx ? 4.2 : 2.6}
                fill="#F5B041"
                stroke="#0F1512"
                strokeWidth="1"
              />
            )
        )}
        {ptsB.map(
          (p) =>
            p && (
              <circle
                key={`b-${p.idx}`}
                cx={p.x}
                cy={p.y}
                r={hoverIdx === p.idx ? 4.4 : 2.8}
                fill="#1AE885"
                stroke="#0F1512"
                strokeWidth="1"
              />
            )
        )}

        {/* Invisible vertical hover hit targets */}
        {Array.from({ length: steps }, (_, idx) => {
          const sliceW = innerW / Math.max(1, steps);
          const x = padX + (idx / Math.max(1, steps - 1)) * innerW - sliceW / 2;
          return (
            <rect
              key={`hit-${idx}`}
              x={x}
              y={0}
              width={sliceW}
              height={height}
              fill="transparent"
              className="cursor-crosshair"
              onMouseEnter={() => setHoverIdx(idx)}
            />
          );
        })}
      </svg>
    </div>
  );
}

function DualBarComparison({
  metrics,
}: {
  metrics: Array<{ label: string; valueA: number; valueB: number; maxCap: number; unit?: string }>;
}) {
  return (
    <div className="bg-[#0F1512] border border-dark-outline-variant rounded-xl p-4 flex flex-col gap-3">
      <div>
        <h4 className="font-headline text-[13.5px] font-bold text-white">
          Per-Match Output &amp; Volume
        </h4>
        <span className="font-body text-[11px] text-dark-on-surface-variant">
          Baseline A vs Compared B
        </span>
      </div>

      <div className="flex flex-col gap-2.5 my-auto">
        {metrics.map((m) => {
          const maxVal = Math.max(m.maxCap, m.valueA, m.valueB, 1);
          const pctA = Math.min(100, (m.valueA / maxVal) * 100);
          const pctB = Math.min(100, (m.valueB / maxVal) * 100);
          return (
            <div key={m.label} className="flex flex-col gap-1">
              <div className="flex justify-between items-baseline font-body text-[11.5px]">
                <span className="text-dark-on-surface-variant">{m.label}</span>
                <span className="font-mono text-[11.5px] font-bold text-white tabular-nums">
                  {m.valueA}
                  {m.unit ?? ''} vs{' '}
                  <span className={m.valueB > 0 ? 'text-dark-primary' : 'text-dark-on-surface-variant'}>
                    {m.valueB}
                    {m.unit ?? ''}
                  </span>
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#18211C] overflow-hidden relative">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-[#F5B041]"
                  style={{ width: `${pctA}%` }}
                />
                {m.valueB > 0 && (
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-[#1AE885]/80 mix-blend-screen"
                    style={{ width: `${pctB}%` }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TacticalRadarChart({
  series,
}: {
  series: RadarDimensionPoint[];
}) {
  const [hoverDim, setHoverDim] = useState<RadarDimensionPoint | null>(null);

  const cx = 130;
  const cy = 114;
  const radius = 74;
  const n = Math.max(3, series.length);

  const toHexRing = (ratio: number) =>
    series
      .map((_, i) => {
        const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
        const r = radius * ratio;
        return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
      })
      .join(' ');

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
    <div className="bg-[#0F1512] border border-dark-outline-variant rounded-xl p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="font-headline text-[13.5px] font-bold text-white">
            Tactical Radar Profile
          </h4>
          <span className="font-body text-[11px] text-dark-on-surface-variant">
            {hoverDim
              ? `${hoverDim.dimension}: A=${hoverDim.valueA} · B=${hoverDim.valueB}`
              : '6-axis tactical shape'}
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10.5px] shrink-0">
          <span className="text-dark-on-secondary-container">▲ A</span>
          <span className="text-dark-primary">▲ B</span>
        </div>
      </div>

      <svg viewBox="0 0 260 228" className="w-full max-w-[260px] mx-auto">
        {[0.33, 0.66, 1].map((ring) => (
          <polygon
            key={ring}
            points={toHexRing(ring)}
            fill="none"
            stroke="#223029"
            strokeWidth="1"
          />
        ))}
        {series.map((s, i) => {
          const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
          const x = cx + radius * Math.cos(angle);
          const y = cy + radius * Math.sin(angle);
          const lx = cx + (radius + 20) * Math.cos(angle);
          const ly = cy + (radius + 15) * Math.sin(angle);
          return (
            <g
              key={s.dimension}
              className="cursor-pointer"
              onMouseEnter={() => setHoverDim(s)}
              onMouseLeave={() => setHoverDim(null)}
            >
              <line x1={cx} y1={cy} x2={x} y2={y} stroke="#223029" />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                fill={hoverDim?.dimension === s.dimension ? '#1AE885' : '#8D9F95'}
                fontSize="8.5"
                fontFamily="monospace"
              >
                {s.dimension}
              </text>
            </g>
          );
        })}
        <polygon points={polyA} fill="#F5B0412A" stroke="#F5B041" strokeWidth="1.8" />
        <polygon points={polyB} fill="#1AE8852A" stroke="#1AE885" strokeWidth="2" />
      </svg>
    </div>
  );
}

function ZoneHeatmapDiffPitch({
  zones,
  selectedZoneId,
  onSelectZone,
}: {
  zones: ZoneDiffMetric[];
  selectedZoneId?: number;
  onSelectZone: (zoneId: number) => void;
}) {
  const byId = new Map(zones.map((z) => [z.zoneId, z]));

  return (
    <div className="bg-[#0F1512] border border-dark-outline-variant rounded-xl p-4 flex flex-col gap-2.5">
      <div>
        <h4 className="font-headline text-[13.5px] font-bold text-white">
          20-Zone Scoring &amp; Diff (B − A)
        </h4>
        <span className="font-body text-[11px] text-dark-on-surface-variant">
          Click any zone to inspect in drawer
        </span>
      </div>

      <div
        className="relative w-full aspect-[4/3] max-w-[360px] mx-auto rounded-lg border border-[#1E4E33] overflow-hidden"
        style={{
          background: 'linear-gradient(180deg, #0D2919 0%, #091E12 50%, #0D2919 100%)',
        }}
      >
        {PITCH_ZONES.map((zone) => {
          const d = byId.get(zone.id);
          const scoredDiff = (d?.scoredB ?? 0) - (d?.scoredA ?? 0);
          const concededDiff = (d?.concededB ?? 0) - (d?.concededA ?? 0);
          const net = scoredDiff - concededDiff;
          const isSelected = selectedZoneId === zone.id;
          const cellStyle =
            net > 0
              ? 'bg-[#0F3F26]/75 text-dark-primary'
              : net < 0
                ? 'bg-[#3D1620]/75 text-[#F27988]'
                : 'text-white/55 hover:bg-white/5';

          return (
            <button
              key={zone.id}
              type="button"
              onClick={() => onSelectZone(zone.id)}
              title={`Z${zone.id} ${zone.name}: Scored A=${d?.scoredA ?? 0} B=${d?.scoredB ?? 0} | Conceded A=${d?.concededA ?? 0} B=${d?.concededB ?? 0}`}
              style={{
                left: `${zone.rect.left}%`,
                top: `${zone.rect.top}%`,
                width: `${zone.rect.width}%`,
                height: `${zone.rect.height}%`,
              }}
              className={`absolute border border-[#1E4E33]/55 flex flex-col items-center justify-center font-mono text-[9.5px] leading-tight transition-colors ${cellStyle} ${
                isSelected ? 'ring-2 ring-inset ring-dark-primary z-10' : ''
              }`}
            >
              <span>Z{zone.id}</span>
              {(scoredDiff !== 0 || concededDiff !== 0) && (
                <span className="font-bold">{net > 0 ? `+${net}` : net}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TacticalCharts({
  data,
  selectedZoneId,
  onSelectZone,
}: {
  data: CompareBlocksResponse;
  selectedZoneId?: number;
  onSelectZone: (zoneId: number) => void;
}) {
  const { blockA, blockB } = data;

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

  const avgGfA = blockA.summary.matchesPlayed > 0 ? (blockA.summary.goalsFor / mpA).toFixed(1) : '0.0';
  const possValues = blockA.summary.trendSeries
    .map((t) => t.possessionPct)
    .filter((v): v is number => typeof v === 'number');
  const possRange =
    possValues.length > 0
      ? `Range: ${Math.min(...possValues)}% – ${Math.max(...possValues)}%`
      : 'Match control consistency';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
      <DualLineChart
        title="Cumulative Points Trend"
        subtitle="Matches 1 → 10"
        seriesA={ptsA}
        seriesB={ptsB}
        maxValue={30}
        unit=" pts"
      />
      <DualLineChart
        title="Goals Scored Per Match"
        subtitle={`Avg: ${avgGfA} GF`}
        seriesA={blockA.summary.trendSeries.map((t) => t.goalsFor)}
        seriesB={blockB.summary.trendSeries.map((t) => t.goalsFor)}
        maxValue={Math.max(
          4,
          ...blockA.summary.trendSeries.map((t) => t.goalsFor),
          ...blockB.summary.trendSeries.map((t) => t.goalsFor)
        )}
        unit=" GF"
      />
      <DualLineChart
        title="Possession % Trend"
        subtitle={possRange}
        seriesA={blockA.summary.trendSeries.map((t) => t.possessionPct)}
        seriesB={blockB.summary.trendSeries.map((t) => t.possessionPct)}
        maxValue={100}
        unit="%"
      />
      <DualBarComparison
        metrics={[
          {
            label: 'Goals For / Match',
            valueA: Number((blockA.summary.goalsFor / mpA).toFixed(1)),
            valueB: blockB.summary.matchesPlayed > 0 ? Number((blockB.summary.goalsFor / mpB).toFixed(1)) : 0,
            maxCap: 5,
          },
          {
            label: 'Goals Against / Match',
            valueA: Number((blockA.summary.goalsAgainst / mpA).toFixed(1)),
            valueB: blockB.summary.matchesPlayed > 0 ? Number((blockB.summary.goalsAgainst / mpB).toFixed(1)) : 0,
            maxCap: 5,
          },
          {
            label: 'Avg Shots',
            valueA: Number((blockA.summary.avgShots ?? 0).toFixed(1)),
            valueB: Number((blockB.summary.avgShots ?? 0).toFixed(1)),
            maxCap: 15,
          },
          {
            label: 'Pass Accuracy %',
            valueA: Number((blockA.summary.avgPassAccuracyPct ?? 0).toFixed(1)),
            valueB: Number((blockB.summary.avgPassAccuracyPct ?? 0).toFixed(1)),
            maxCap: 100,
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
            maxCap: 30,
          },
        ]}
      />
      <TacticalRadarChart series={data.radarSeries} />
      <ZoneHeatmapDiffPitch
        zones={data.zoneHeatmapDiff}
        selectedZoneId={selectedZoneId}
        onSelectZone={onSelectZone}
      />
    </div>
  );
}
