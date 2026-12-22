import { useEffect, useMemo, useState } from 'react';
import { PITCH_ZONES } from '../../data/zones';
import type { MatchBlockDetail } from '../../types/formation';

function getZoneCenter(zoneId: number): { x: number; y: number } {
  const z = PITCH_ZONES.find((item) => item.id === zoneId);
  if (!z) return { x: 50, y: 50 };
  return {
    x: z.rect.left + z.rect.width / 2,
    y: z.rect.top + z.rect.height / 2,
  };
}

interface LaneAggregate {
  from: number;
  to: number;
  count: number;
  kind: 'scored' | 'conceded';
}

export function GoalFlowPlayback({ block }: { block: MatchBlockDetail }) {
  const [selectedMatchIdx, setSelectedMatchIdx] = useState<number>(-1); // -1 = All
  const [mode, setMode] = useState<'both' | 'scored' | 'conceded'>('both');
  const [playing, setPlaying] = useState(false);

  const matchCount = block.matches.length;

  useEffect(() => {
    if (!playing || matchCount === 0) return;
    const timer = window.setInterval(() => {
      setSelectedMatchIdx((prev) => {
        if (prev + 1 >= matchCount) {
          setPlaying(false);
          return matchCount - 1;
        }
        return prev + 1;
      });
    }, 1150);
    return () => window.clearInterval(timer);
  }, [playing, matchCount]);

  const activeMatches = useMemo(() => {
    if (selectedMatchIdx < 0) return block.matches;
    const m = block.matches[selectedMatchIdx];
    return m ? [m] : [];
  }, [block.matches, selectedMatchIdx]);

  const { scoredHeat, concededHeat, lanes, totalScored, totalConceded } = useMemo(() => {
    const sHeat = new Map<number, number>();
    const cHeat = new Map<number, number>();
    const laneMap = new Map<string, LaneAggregate>();
    let tScored = 0;
    let tConceded = 0;

    for (const m of activeMatches) {
      if (mode === 'both' || mode === 'scored') {
        for (const g of m.scoredGoals ?? []) {
          tScored += 1;
          sHeat.set(g.zoneId, (sHeat.get(g.zoneId) ?? 0) + 1);
          if (g.originZoneId && g.originZoneId !== g.zoneId) {
            const key = `s:${g.originZoneId}:${g.zoneId}`;
            const cur = laneMap.get(key) ?? {
              from: g.originZoneId,
              to: g.zoneId,
              count: 0,
              kind: 'scored',
            };
            cur.count += 1;
            laneMap.set(key, cur);
          }
        }
      }
      if (mode === 'both' || mode === 'conceded') {
        for (const g of m.concededGoals ?? []) {
          tConceded += 1;
          cHeat.set(g.zoneId, (cHeat.get(g.zoneId) ?? 0) + 1);
          if (g.originZoneId && g.originZoneId !== g.zoneId) {
            const key = `c:${g.originZoneId}:${g.zoneId}`;
            const cur = laneMap.get(key) ?? {
              from: g.originZoneId,
              to: g.zoneId,
              count: 0,
              kind: 'conceded',
            };
            cur.count += 1;
            laneMap.set(key, cur);
          }
        }
      }
    }

    return {
      scoredHeat: sHeat,
      concededHeat: cHeat,
      lanes: Array.from(laneMap.values()).sort((a, b) => b.count - a.count),
      totalScored: tScored,
      totalConceded: tConceded,
    };
  }, [activeMatches, mode]);

  const maxHeat = Math.max(
    1,
    ...Array.from(scoredHeat.values()),
    ...Array.from(concededHeat.values())
  );

  const hasAnyGoalEvents = block.matches.some(
    (m) => (m.scoredGoals?.length ?? 0) > 0 || (m.concededGoals?.length ?? 0) > 0
  );

  const activeMatch = selectedMatchIdx >= 0 ? block.matches[selectedMatchIdx] : null;

  return (
    <section className="liquid-glass rounded-lg p-5 flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-headline text-[16px] font-bold text-white">
            Goal Flow &amp; Passing Network Playback
          </h3>
          <p className="font-body text-[12px] text-dark-on-surface-variant">
            {activeMatch
              ? `Match #${activeMatch.matchNumber} (${activeMatch.result} ${activeMatch.goalsFor}-${activeMatch.goalsAgainst} vs ${activeMatch.opponent})`
              : `Cumulative across ${block.matches.length} logged match(es) · ${totalScored} scored · ${totalConceded} conceded events`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'both', label: 'Both' },
              { id: 'scored', label: 'Scored' },
              { id: 'conceded', label: 'Conceded' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`px-3 py-1 rounded-full font-mono text-[11px] border transition-colors ${
                mode === item.id
                  ? item.id === 'conceded'
                    ? 'bg-rose-500/20 border-rose-400 text-rose-200 font-bold'
                    : 'liquid-pill-active border-transparent font-bold'
                  : 'liquid-glass-well border-white/10 text-dark-on-surface-variant hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {!hasAnyGoalEvents ? (
        <div className="rounded-lg border border-white/10 bg-white/[0.02] p-6 text-center font-body text-[12.5px] text-dark-on-surface-variant">
          No goal zone events logged in this experiment yet. Add scored or conceded events in the
          <strong className="text-white"> Goal Zones</strong> tab when logging or editing matches to
          unlock animated vector pass lanes and heatmaps.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] gap-5 items-start">
          {/* Interactive SVG Pitch */}
          <div className="flex flex-col gap-3">
            <div className="relative w-full aspect-[4/3] max-h-[440px] rounded-xl overflow-hidden border border-[#2E724C]/80 pitch-stripes">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
                <defs>
                  <marker
                    id="arrow-scored"
                    viewBox="0 0 10 10"
                    refX="7"
                    refY="5"
                    markerWidth="4.5"
                    markerHeight="4.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#1AE885" />
                  </marker>
                  <marker
                    id="arrow-conceded"
                    viewBox="0 0 10 10"
                    refX="7"
                    refY="5"
                    markerWidth="4.5"
                    markerHeight="4.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#FB7185" />
                  </marker>
                </defs>

                {/* 20-Zone Heat Cells */}
                {PITCH_ZONES.map((z) => {
                  const sVal = scoredHeat.get(z.id) ?? 0;
                  const cVal = concededHeat.get(z.id) ?? 0;
                  const sAlpha = sVal > 0 ? Math.min(0.45, 0.12 + (sVal / maxHeat) * 0.34) : 0;
                  const cAlpha = cVal > 0 ? Math.min(0.45, 0.12 + (cVal / maxHeat) * 0.34) : 0;
                  const fill =
                    sVal > cVal
                      ? `rgba(26, 232, 133, ${sAlpha})`
                      : cVal > 0
                        ? `rgba(244, 63, 94, ${cAlpha})`
                        : 'transparent';
                  return (
                    <g key={z.id}>
                      <rect
                        x={z.rect.left}
                        y={z.rect.top}
                        width={z.rect.width}
                        height={z.rect.height}
                        fill={fill}
                        stroke="rgba(255,255,255,0.08)"
                        strokeWidth="0.25"
                      />
                      <text
                        x={z.rect.left + 1.4}
                        y={z.rect.top + 3.4}
                        fill="rgba(255,255,255,0.34)"
                        fontSize="2.2"
                        fontFamily="Source Code Pro, monospace"
                      >
                        Z{z.id}
                      </text>
                      {(sVal > 0 || cVal > 0) && (
                        <text
                          x={z.rect.left + z.rect.width / 2}
                          y={z.rect.top + z.rect.height / 2 + 1}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontWeight="700"
                          fontSize="3.1"
                          fontFamily="Source Code Pro, monospace"
                        >
                          {sVal > 0 && cVal > 0 ? `${sVal}G/${cVal}C` : sVal > 0 ? `+${sVal}` : `-${cVal}`}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Centerline & Boxes */}
                <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.22)" strokeWidth="0.35" />
                <circle cx="50" cy="50" r="9.5" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.35" />

                {/* Animated Vector Pass / Danger Lanes */}
                {lanes.map((lane) => {
                  const p1 = getZoneCenter(lane.from);
                  const p2 = getZoneCenter(lane.to);
                  const midX = (p1.x + p2.x) / 2 + (lane.kind === 'scored' ? -2.5 : 2.5);
                  const midY = (p1.y + p2.y) / 2;
                  const strokeWidth = Math.min(2.2, 0.55 + lane.count * 0.35);
                  return (
                    <path
                      key={`${lane.kind}-${lane.from}-${lane.to}`}
                      d={`M ${p1.x} ${p1.y} Q ${midX} ${midY} ${p2.x} ${p2.y}`}
                      fill="none"
                      stroke={lane.kind === 'scored' ? '#1AE885' : '#FB7185'}
                      strokeWidth={strokeWidth}
                      strokeDasharray="2.4 1.6"
                      strokeLinecap="round"
                      markerEnd={
                        lane.kind === 'scored' ? 'url(#arrow-scored)' : 'url(#arrow-conceded)'
                      }
                      className="flow-lane-animated"
                      opacity={0.9}
                    />
                  );
                })}
              </svg>
            </div>

            {/* M1 -> M10 Timeline Scrubber */}
            <div className="liquid-glass-well rounded-lg border border-white/10 px-3.5 py-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (playing) {
                    setPlaying(false);
                  } else {
                    if (selectedMatchIdx >= matchCount - 1) setSelectedMatchIdx(0);
                    else if (selectedMatchIdx < 0) setSelectedMatchIdx(0);
                    setPlaying(true);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full liquid-pill-active font-label text-[11px] font-bold shrink-0"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  {playing ? 'pause' : 'play_arrow'}
                </span>
                <span>{playing ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setSelectedMatchIdx(-1);
                }}
                className={`px-2.5 py-1 rounded-full font-mono text-[10.5px] border ${
                  selectedMatchIdx === -1
                    ? 'bg-white/15 border-white/35 text-white font-bold'
                    : 'border-white/10 text-dark-on-surface-variant hover:text-white'
                }`}
              >
                All
              </button>

              <div className="flex flex-wrap gap-1 flex-1">
                {block.matches.map((m, idx) => {
                  const active = selectedMatchIdx === idx;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        setSelectedMatchIdx(idx);
                      }}
                      className={`px-2 py-0.5 rounded font-mono text-[10px] border transition-colors ${
                        active
                          ? 'bg-dark-primary/25 border-dark-primary text-dark-primary font-bold'
                          : 'border-white/10 text-dark-on-surface-variant hover:text-white'
                      }`}
                    >
                      M{m.matchNumber}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Top Vector Corridors List */}
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
              Top Vector Lanes ({lanes.length})
            </span>
            {lanes.length === 0 ? (
              <div className="liquid-glass-well rounded-lg border border-white/10 p-3 font-body text-[12px] text-dark-on-surface-variant">
                No origin → finish zone pairs logged in this slice yet. Log an Origin Zone on goals
                to render pass lane vectors.
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {lanes.slice(0, 8).map((lane) => (
                  <div
                    key={`row-${lane.kind}-${lane.from}-${lane.to}`}
                    className="liquid-glass-well rounded-lg border border-white/10 px-3 py-2 flex items-center justify-between gap-2 font-mono text-[11.5px]"
                  >
                    <span
                      className={
                        lane.kind === 'scored' ? 'text-dark-primary font-bold' : 'text-rose-300 font-bold'
                      }
                    >
                      Z{lane.from} → Z{lane.to}
                    </span>
                    <span className="text-dark-on-surface-variant text-[10px] uppercase">
                      {lane.kind === 'scored' ? 'Scored' : 'Conceded'}
                    </span>
                    <span className="text-white font-bold tabular-nums">×{lane.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
