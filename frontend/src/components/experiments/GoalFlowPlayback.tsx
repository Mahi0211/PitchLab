import { useEffect, useMemo, useState } from 'react';
import { PITCH_ZONES } from '../../data/zones';
import type { GoalEvent, MatchBlockDetail, MatchResult } from '../../types/formation';
import {
  BUILD_UP_PATTERNS,
  CONCEDE_CAUSES,
  formatGoalMinute,
  getGoalHalfBadge,
} from './post-match/postMatchHelpers';

// True 4:3 coordinate system matching container aspect-[4/3] so circles & arcs never stretch.
const VB_W = 120;
const VB_H = 90;
const PAD_X = 6;
const PAD_Y = 5;
const FIELD_W = VB_W - PAD_X * 2; // 108
const FIELD_H = VB_H - PAD_Y * 2; // 80

const PATTERN_LABELS = new Map(BUILD_UP_PATTERNS.map((p) => [p.value, p.label]));
const CAUSE_LABELS = new Map(CONCEDE_CAUSES.map((c) => [c.value, c.label]));

interface Pt {
  x: number;
  y: number;
}

interface ZoneBox {
  id: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

const ZONE_BOXES: ZoneBox[] = PITCH_ZONES.map((z) => {
  const x = PAD_X + (z.rect.left / 100) * FIELD_W;
  const y = PAD_Y + (z.rect.top / 100) * FIELD_H;
  const w = (z.rect.width / 100) * FIELD_W;
  const h = (z.rect.height / 100) * FIELD_H;
  return {
    id: z.id,
    name: z.name,
    x,
    y,
    w,
    h,
    cx: x + w / 2,
    cy: y + h / 2,
  };
});

const ZONE_MAP = new Map<number, ZoneBox>(ZONE_BOXES.map((z) => [z.id, z]));

interface EnrichedGoalEvent {
  id: string;
  matchNumber: number;
  opponent: string;
  result: MatchResult;
  kind: 'scored' | 'conceded';
  event: GoalEvent;
  tagLabel: string;
}

interface LaneAggregate {
  key: string;
  from: number;
  to: number;
  count: number;
  kind: 'scored' | 'conceded';
  events: EnrichedGoalEvent[];
  topTag: string;
  topActors: string[];
}

function getEventTagLabel(kind: 'scored' | 'conceded', event: GoalEvent): string {
  if (kind === 'scored') {
    const pat = event.buildUpPattern && event.buildUpPattern !== 'unknown'
      ? PATTERN_LABELS.get(event.buildUpPattern)
      : undefined;
    return pat ?? event.method ?? 'Goal';
  }
  const cause = event.concedeCause && event.concedeCause !== 'unknown'
    ? CAUSE_LABELS.get(event.concedeCause)
    : undefined;
  return cause ?? event.method ?? 'Conceded';
}

function qPoint(p0: Pt, q: Pt, p2: Pt, t: number): Pt {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * q.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * q.y + t * t * p2.y,
  };
}

function lerp(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

// Trim a quadratic Bezier cleanly to [t0, t1] via de Casteljau subdivision
function sliceQuadratic(p0: Pt, q: Pt, p2: Pt, t0: number, t1: number): { s: Pt; c: Pt; e: Pt } {
  const right0 = lerp(p0, q, t0);
  const right1 = lerp(q, p2, t0);
  const s = lerp(right0, right1, t0);
  const remQ = right1;

  const u = t1 <= t0 ? 0 : (t1 - t0) / (1 - t0);
  const c = lerp(s, remQ, u);
  const e1 = lerp(remQ, p2, u);
  const e = lerp(c, e1, u);
  return { s, c, e };
}

function dist(a: Pt, b: Pt): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

interface LaneGeometry {
  d: string;
  chevronD: string;
  start: Pt;
  end: Pt;
}

function buildLaneGeometry(
  from: ZoneBox,
  to: ZoneBox,
  kind: 'scored' | 'conceded',
  startRadius: number,
  endRadius: number,
  hasReverse: boolean,
  verticalSpread: number
): LaneGeometry | null {
  const p0: Pt = { x: from.cx, y: from.cy };
  const p2: Pt = { x: to.cx, y: to.cy };
  const totalDist = dist(p0, p2);
  if (totalDist < 0.5) return null;

  const dx = p2.x - p0.x;
  const dy = p2.y - p0.y;
  const nx = -dy / totalDist;
  const ny = dx / totalDist;

  // Graceful optical arc offset — bows spine lanes slightly & keeps reverse pairs distinct
  const isNearVertical = Math.abs(dx) < 6;
  const sign = kind === 'scored' ? -1 : 1;
  const curveAmp = hasReverse
    ? Math.min(8, totalDist * 0.22) * sign
    : isNearVertical
      ? Math.min(7.5, totalDist * 0.16) * (sign + verticalSpread * 0.35)
      : Math.min(6, totalDist * 0.13) * (dx > 0 ? -1 : 1);

  const q: Pt = {
    x: (p0.x + p2.x) / 2 + nx * curveAmp,
    y: (p0.y + p2.y) / 2 + ny * curveAmp,
  };

  // Sample to find clean exit/entry parameters outside node radii
  let tStart = 0;
  let tEnd = 1;
  const steps = 40;
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    if (dist(p0, qPoint(p0, q, p2, t)) >= startRadius) {
      tStart = t;
      break;
    }
  }
  for (let i = steps - 1; i >= 0; i -= 1) {
    const t = i / steps;
    if (dist(p2, qPoint(p0, q, p2, t)) >= endRadius) {
      tEnd = t;
      break;
    }
  }
  if (tEnd <= tStart + 0.04) {
    tStart = 0.2;
    tEnd = 0.8;
  }

  const { s, c, e } = sliceQuadratic(p0, q, p2, tStart, tEnd);

  // Sleek broadcast chevron arrow aligned with exact end tangent
  const txRaw = e.x - c.x;
  const tyRaw = e.y - c.y;
  const tLen = Math.hypot(txRaw, tyRaw) || 1;
  const tx = txRaw / tLen;
  const ty = tyRaw / tLen;
  const px = -ty;
  const py = tx;

  const headLen = 2.15;
  const wingW = 1.05;
  const notchLen = 1.35;
  const wing1 = { x: e.x - tx * headLen + px * wingW, y: e.y - ty * headLen + py * wingW };
  const wing2 = { x: e.x - tx * headLen - px * wingW, y: e.y - ty * headLen - py * wingW };
  const notch = { x: e.x - tx * notchLen, y: e.y - ty * notchLen };

  return {
    d: `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} Q ${c.x.toFixed(2)} ${c.y.toFixed(2)} ${e.x.toFixed(2)} ${e.y.toFixed(2)}`,
    chevronD: `M ${wing1.x.toFixed(2)} ${wing1.y.toFixed(2)} L ${e.x.toFixed(2)} ${e.y.toFixed(2)} L ${wing2.x.toFixed(2)} ${wing2.y.toFixed(2)} L ${notch.x.toFixed(2)} ${notch.y.toFixed(2)} Z`,
    start: s,
    end: e,
  };
}

function getFinishNodeRadius(totalCount: number, maxCount: number): number {
  if (totalCount <= 0) return 0;
  const ratio = Math.sqrt(totalCount / Math.max(1, maxCount));
  return 2.65 + ratio * 1.95; // 2.65..4.60 SVG units
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

function resultDotClass(result: MatchResult): string {
  if (result === 'W') return 'bg-emerald-400';
  if (result === 'D') return 'bg-amber-400';
  return 'bg-rose-400';
}

export function GoalFlowPlayback({ block }: { block: MatchBlockDetail }) {
  const [selectedMatchIdx, setSelectedMatchIdx] = useState<number>(-1); // -1 = All
  const [mode, setMode] = useState<'both' | 'scored' | 'conceded'>('both');
  const [railTab, setRailTab] = useState<'corridors' | 'events'>('corridors');
  const [playing, setPlaying] = useState(false);
  const [hoveredLaneKey, setHoveredLaneKey] = useState<string | null>(null);
  const [pinnedLaneKey, setPinnedLaneKey] = useState<string | null>(null);
  const [hoveredZoneId, setHoveredZoneId] = useState<number | null>(null);
  const reducedMotion = usePrefersReducedMotion();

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
    }, 1250);
    return () => window.clearInterval(timer);
  }, [playing, matchCount]);

  // Clear pinned selection when slice changes if corridor no longer exists
  const activeMatches = useMemo(() => {
    if (selectedMatchIdx < 0) return block.matches;
    const m = block.matches[selectedMatchIdx];
    return m ? [m] : [];
  }, [block.matches, selectedMatchIdx]);

  const {
    scoredHeat,
    concededHeat,
    originZones,
    lanes,
    events,
    totalScored,
    totalConceded,
    topScoredZone,
    topConcededZone,
  } = useMemo(() => {
    const sHeat = new Map<number, number>();
    const cHeat = new Map<number, number>();
    const origins = new Set<number>();
    const laneMap = new Map<string, LaneAggregate>();
    const allEvents: EnrichedGoalEvent[] = [];
    let tScored = 0;
    let tConceded = 0;

    const pushLane = (
      kind: 'scored' | 'conceded',
      from: number,
      to: number,
      enriched: EnrichedGoalEvent
    ) => {
      origins.add(from);
      const key = `${kind}:${from}:${to}`;
      let agg = laneMap.get(key);
      if (!agg) {
        agg = {
          key,
          from,
          to,
          count: 0,
          kind,
          events: [],
          topTag: '',
          topActors: [],
        };
        laneMap.set(key, agg);
      }
      agg.count += 1;
      agg.events.push(enriched);
    };

    for (const m of activeMatches) {
      if (mode === 'both' || mode === 'scored') {
        (m.scoredGoals ?? []).forEach((g, idx) => {
          tScored += 1;
          sHeat.set(g.zoneId, (sHeat.get(g.zoneId) ?? 0) + 1);
          const enriched: EnrichedGoalEvent = {
            id: `s-${m.id}-${idx}`,
            matchNumber: m.matchNumber,
            opponent: m.opponent,
            result: m.result,
            kind: 'scored',
            event: g,
            tagLabel: getEventTagLabel('scored', g),
          };
          allEvents.push(enriched);
          if (g.originZoneId && g.originZoneId !== g.zoneId) {
            pushLane('scored', g.originZoneId, g.zoneId, enriched);
          }
        });
      }
      if (mode === 'both' || mode === 'conceded') {
        (m.concededGoals ?? []).forEach((g, idx) => {
          tConceded += 1;
          cHeat.set(g.zoneId, (cHeat.get(g.zoneId) ?? 0) + 1);
          const enriched: EnrichedGoalEvent = {
            id: `c-${m.id}-${idx}`,
            matchNumber: m.matchNumber,
            opponent: m.opponent,
            result: m.result,
            kind: 'conceded',
            event: g,
            tagLabel: getEventTagLabel('conceded', g),
          };
          allEvents.push(enriched);
          if (g.originZoneId && g.originZoneId !== g.zoneId) {
            pushLane('conceded', g.originZoneId, g.zoneId, enriched);
          }
        });
      }
    }

    // Summarize top pattern/cause & actor slots per corridor
    for (const lane of laneMap.values()) {
      const tagCounts = new Map<string, number>();
      const actorCounts = new Map<string, number>();
      for (const item of lane.events) {
        if (item.tagLabel) {
          tagCounts.set(item.tagLabel, (tagCounts.get(item.tagLabel) ?? 0) + 1);
        }
        const codes =
          lane.kind === 'scored'
            ? [item.event.scorerCode, item.event.assistCode]
            : item.event.involvedPlayerCodes ?? [];
        for (const c of codes) {
          if (c) actorCounts.set(c, (actorCounts.get(c) ?? 0) + 1);
        }
      }
      lane.topTag =
        Array.from(tagCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
      lane.topActors = Array.from(actorCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([code, cnt]) => (cnt > 1 ? `${code}×${cnt}` : code));
    }

    const sortedLanes = Array.from(laneMap.values()).sort(
      (a, b) => b.count - a.count || a.from - b.from || a.to - b.to
    );

    const bestScored = Array.from(sHeat.entries()).sort((a, b) => b[1] - a[1])[0] ?? null;
    const bestConceded = Array.from(cHeat.entries()).sort((a, b) => b[1] - a[1])[0] ?? null;

    return {
      scoredHeat: sHeat,
      concededHeat: cHeat,
      originZones: origins,
      lanes: sortedLanes,
      events: allEvents,
      totalScored: tScored,
      totalConceded: tConceded,
      topScoredZone: bestScored,
      topConcededZone: bestConceded,
    };
  }, [activeMatches, mode]);

  const maxZoneFinish = useMemo(() => {
    let best = 1;
    for (const z of ZONE_BOXES) {
      const total = (scoredHeat.get(z.id) ?? 0) + (concededHeat.get(z.id) ?? 0);
      if (total > best) best = total;
    }
    return best;
  }, [scoredHeat, concededHeat]);

  const maxLaneCount = Math.max(1, lanes[0]?.count ?? 1);
  const topLane = lanes[0] ?? null;

  const activeLaneKey = hoveredLaneKey ?? pinnedLaneKey;
  const activeLane = useMemo(
    () => (activeLaneKey ? lanes.find((l) => l.key === activeLaneKey) ?? null : null),
    [activeLaneKey, lanes]
  );

  // Reverse-pair awareness so opposing lanes separate cleanly
  const lanePairSet = useMemo(() => new Set(lanes.map((l) => `${l.from}:${l.to}`)), [lanes]);

  const renderedLanes = useMemo(() => {
    return lanes
      .map((lane) => {
        const from = ZONE_MAP.get(lane.from);
        const to = ZONE_MAP.get(lane.to);
        if (!from || !to) return null;

        const fromFinishes = (scoredHeat.get(from.id) ?? 0) + (concededHeat.get(from.id) ?? 0);
        const toFinishes = (scoredHeat.get(to.id) ?? 0) + (concededHeat.get(to.id) ?? 0);
        const startR = fromFinishes > 0 ? getFinishNodeRadius(fromFinishes, maxZoneFinish) + 0.5 : 2.1;
        const endR = toFinishes > 0 ? getFinishNodeRadius(toFinishes, maxZoneFinish) + 1.15 : 2.6;
        const hasReverse = lanePairSet.has(`${lane.to}:${lane.from}`);
        const verticalSpread = lane.from === 14 || lane.from === 7 ? 0.5 : 0;

        const geom = buildLaneGeometry(
          from,
          to,
          lane.kind,
          startR,
          endR,
          hasReverse,
          verticalSpread
        );
        if (!geom) return null;

        const coreWidth = 0.34 + Math.sqrt(lane.count / maxLaneCount) * 0.78; // 0.34..1.12 (refined!)
        return { lane, geom, coreWidth };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [lanes, scoredHeat, concededHeat, maxZoneFinish, maxLaneCount, lanePairSet]);

  const hasAnyGoalEvents = block.matches.some(
    (m) => (m.scoredGoals?.length ?? 0) > 0 || (m.concededGoals?.length ?? 0) > 0
  );

  const activeMatch = selectedMatchIdx >= 0 ? block.matches[selectedMatchIdx] : null;
  const playProgressPct =
    selectedMatchIdx < 0 || matchCount <= 1 ? 0 : ((selectedMatchIdx + 1) / matchCount) * 100;

  const isLaneFocused = (lane: LaneAggregate): boolean => {
    if (activeLaneKey) return lane.key === activeLaneKey;
    if (hoveredZoneId !== null) return lane.from === hoveredZoneId || lane.to === hoveredZoneId;
    return true;
  };

  const isZoneFocused = (zoneId: number): boolean => {
    if (activeLane) return activeLane.from === zoneId || activeLane.to === zoneId;
    if (hoveredZoneId !== null) {
      if (zoneId === hoveredZoneId) return true;
      return lanes.some(
        (l) =>
          (l.from === hoveredZoneId && l.to === zoneId) ||
          (l.to === hoveredZoneId && l.from === zoneId)
      );
    }
    return true;
  };

  const hoveredZoneObj = hoveredZoneId !== null ? ZONE_MAP.get(hoveredZoneId) ?? null : null;
  const hoveredZoneScored = hoveredZoneId !== null ? scoredHeat.get(hoveredZoneId) ?? 0 : 0;
  const hoveredZoneConceded = hoveredZoneId !== null ? concededHeat.get(hoveredZoneId) ?? 0 : 0;

  const togglePinLane = (key: string) => {
    setPinnedLaneKey((prev) => (prev === key ? null : key));
  };

  const renderEvents = railTab === 'events';

  return (
    <section className="relative overflow-hidden liquid-glass rounded-xl p-4 sm:p-5 flex flex-col gap-4 border border-white/10">
      {/* Subtle ambient depth glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-emerald-500/[0.06] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-rose-500/[0.05] blur-3xl"
      />

      {/* Top Command Header */}
      <header className="relative flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.18em] text-dark-primary/90">
              <span className="w-1.5 h-1.5 rounded-full bg-dark-primary animate-pulse" />
              Vector Flow Telemetry · 20-Zone Grid
            </span>
          </div>
          <h3 className="font-headline text-[18px] sm:text-[19px] font-bold text-white tracking-tight">
            Goal Flow &amp; Passing Network
          </h3>
          <p className="font-body text-[12px] text-dark-on-surface-variant truncate">
            {activeMatch
              ? `Match #${activeMatch.matchNumber} · ${activeMatch.result} ${activeMatch.goalsFor}-${activeMatch.goalsAgainst} vs ${activeMatch.opponent}`
              : `Cumulative across ${block.matches.length} logged match(es) · ${totalScored} scored · ${totalConceded} conceded`}
          </p>
        </div>

        {/* Sleek Liquid Glass Mode Switch */}
        <div
          role="tablist"
          aria-label="Filter goal flow direction"
          className="liquid-glass-well p-1 rounded-full border border-white/10 inline-flex items-center gap-0.5 shrink-0"
        >
          {(
            [
              { id: 'both', label: 'All Flow', activeClass: 'bg-white/15 text-white border-white/25' },
              {
                id: 'scored',
                label: 'Scored',
                activeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45',
              },
              {
                id: 'conceded',
                label: 'Conceded',
                activeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/45',
              },
            ] as const
          ).map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setMode(item.id);
                  setPinnedLaneKey(null);
                }}
                className={`px-3 py-1 rounded-full font-mono text-[10.5px] font-semibold border transition-all ${
                  active
                    ? item.activeClass
                    : 'border-transparent text-dark-on-surface-variant hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Compact Telemetry KPI Strip */}
      {hasAnyGoalEvents && (
        <div className="relative grid grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="liquid-glass-well rounded-lg border border-white/[0.08] px-3 py-2 flex flex-col gap-0.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-dark-on-surface-variant">
              Slice Volume
            </span>
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-[15px] font-bold text-emerald-300">{totalScored}G</span>
              <span className="text-[11px] text-white/25">/</span>
              <span className="text-[15px] font-bold text-rose-300">{totalConceded}C</span>
            </div>
          </div>

          <div className="liquid-glass-well rounded-lg border border-white/[0.08] px-3 py-2 flex flex-col gap-0.5 min-w-0">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-dark-on-surface-variant">
              Primary Corridor
            </span>
            <div className="flex items-baseline gap-1.5 font-mono tabular-nums truncate">
              <span
                className={`text-[14px] font-bold ${
                  !topLane
                    ? 'text-white/40'
                    : topLane.kind === 'scored'
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                }`}
              >
                {topLane ? `Z${topLane.from}→Z${topLane.to}` : '—'}
              </span>
              {topLane && (
                <span className="text-[10.5px] text-dark-on-surface-variant">
                  ×{topLane.count}
                </span>
              )}
            </div>
          </div>

          <div className="liquid-glass-well rounded-lg border border-white/[0.08] px-3 py-2 flex flex-col gap-0.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-dark-on-surface-variant">
              Top Finish Zone
            </span>
            <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
              <span className="text-[14px] font-bold text-emerald-300">
                {topScoredZone ? `Z${topScoredZone[0]}` : '—'}
              </span>
              {topScoredZone && (
                <span className="text-[10.5px] text-dark-on-surface-variant">
                  {topScoredZone[1]} scored
                </span>
              )}
            </div>
          </div>

          <div className="liquid-glass-well rounded-lg border border-white/[0.08] px-3 py-2 flex flex-col gap-0.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-dark-on-surface-variant">
              Danger Zone
            </span>
            <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
              <span className="text-[14px] font-bold text-rose-300">
                {topConcededZone ? `Z${topConcededZone[0]}` : '—'}
              </span>
              {topConcededZone && (
                <span className="text-[10.5px] text-dark-on-surface-variant">
                  {topConcededZone[1]} conceded
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {!hasAnyGoalEvents ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center flex flex-col items-center gap-2">
          <span
            className="material-symbols-outlined text-[28px] text-dark-primary/60"
            aria-hidden="true"
          >
            hub
          </span>
          <p className="font-body text-[13px] text-dark-on-surface-variant max-w-md">
            No goal zone events logged in this experiment yet. Add scored or conceded events in the
            <strong className="text-white"> Goal Zones</strong> tab when logging or editing matches
            to unlock optical vector pass lanes and thermal heatmaps.
          </p>
        </div>
      ) : (
        <div className="relative grid grid-cols-1 xl:grid-cols-[minmax(0,1.22fr)_minmax(0,0.78fr)] gap-4 items-start">
          {/* LEFT: Broadcast Tactical Pitch Stage + Match Deck */}
          <div className="flex flex-col gap-3 min-w-0">
            <div
              className="relative rounded-xl overflow-hidden border border-white/12 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)]"
              style={{
                background:
                  'radial-gradient(ellipse 90% 70% at 50% 42%, rgba(16,58,36,0.92) 0%, rgba(7,22,15,0.96) 58%, rgba(4,10,8,0.99) 100%)',
              }}
            >
              {/* Top-left/right minimal HUD overlays */}
              <div className="pointer-events-none absolute top-2.5 left-3 right-3 z-10 flex items-center justify-between gap-2 text-[9.5px] font-mono uppercase tracking-[0.14em]">
                <span className="px-2 py-0.5 rounded-full bg-black/45 backdrop-blur-sm border border-white/10 text-white/75">
                  Attacking ↑
                </span>
                <div className="flex items-center gap-2.5 px-2.5 py-0.5 rounded-full bg-black/45 backdrop-blur-sm border border-white/10 text-white/70">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-0.5 rounded-full bg-emerald-400" />
                    Scored
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-0.5 rounded-full bg-rose-400" />
                    Conceded
                  </span>
                </div>
              </div>

              {/* True 4:3 SVG Broadcast Tactical Board */}
              <div className="w-full aspect-[4/3]">
                <svg
                  viewBox={`0 0 ${VB_W} ${VB_H}`}
                  preserveAspectRatio="xMidYMid meet"
                  className="w-full h-full select-none"
                  role="img"
                  aria-label="Interactive 20-zone goal flow and passing network pitch map"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) setPinnedLaneKey(null);
                  }}
                >
                  <defs>
                    {/* Mowed turf stripes */}
                    <pattern id="gf-turf" width="120" height="16" patternUnits="userSpaceOnUse">
                      <rect x="0" y="0" width="120" height="8" fill="rgba(255,255,255,0.018)" />
                      <rect x="0" y="8" width="120" height="8" fill="rgba(0,0,0,0.05)" />
                    </pattern>

                    {/* Soft thermal plume blur */}
                    <filter id="gf-heat-blur" x="-60%" y="-60%" width="220%" height="220%">
                      <feGaussianBlur stdDeviation="4.6" />
                    </filter>

                    {/* Optical neon lane bloom */}
                    <filter id="gf-lane-glow" x="-30%" y="-30%" width="160%" height="160%">
                      <feGaussianBlur stdDeviation="1.05" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>

                    {/* Radial heat gradients */}
                    <radialGradient id="gf-grad-scored">
                      <stop offset="0%" stopColor="#1AE885" stopOpacity="0.92" />
                      <stop offset="48%" stopColor="#10B981" stopOpacity="0.34" />
                      <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id="gf-grad-conceded">
                      <stop offset="0%" stopColor="#FB7185" stopOpacity="0.92" />
                      <stop offset="48%" stopColor="#F43F5E" stopOpacity="0.36" />
                      <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id="gf-node-bg" cx="35%" cy="28%" r="75%">
                      <stop offset="0%" stopColor="#14231C" />
                      <stop offset="100%" stopColor="#060B09" />
                    </radialGradient>
                  </defs>

                  {/* Pitch turf fill */}
                  <rect
                    x={PAD_X}
                    y={PAD_Y}
                    width={FIELD_W}
                    height={FIELD_H}
                    rx="1.6"
                    fill="url(#gf-turf)"
                  />

                  {/* Layer 1: Soft Blurred Thermal Heat Plumes */}
                  <g filter="url(#gf-heat-blur)" className="pointer-events-none">
                    {ZONE_BOXES.map((z) => {
                      const sVal = scoredHeat.get(z.id) ?? 0;
                      const cVal = concededHeat.get(z.id) ?? 0;
                      if (sVal === 0 && cVal === 0) return null;
                      const sR = Math.min(18, 6.5 + Math.sqrt(sVal / maxZoneFinish) * 11.5);
                      const cR = Math.min(18, 6.5 + Math.sqrt(cVal / maxZoneFinish) * 11.5);
                      const dimmed = !isZoneFocused(z.id);
                      return (
                        <g key={`heat-${z.id}`} opacity={dimmed ? 0.16 : 0.72}>
                          {sVal > 0 && (
                            <circle
                              cx={z.cx + (cVal > 0 ? -3.2 : 0)}
                              cy={z.cy}
                              r={sR}
                              fill="url(#gf-grad-scored)"
                            />
                          )}
                          {cVal > 0 && (
                            <circle
                              cx={z.cx + (sVal > 0 ? 3.2 : 0)}
                              cy={z.cy}
                              r={cR}
                              fill="url(#gf-grad-conceded)"
                            />
                          )}
                        </g>
                      );
                    })}
                  </g>

                  {/* Layer 2: Subtle 20-Zone Tactical Blueprint Grid */}
                  <g>
                    {ZONE_BOXES.map((z) => {
                      const focused = hoveredZoneId === z.id;
                      return (
                        <g key={`grid-${z.id}`}>
                          <rect
                            x={z.x}
                            y={z.y}
                            width={z.w}
                            height={z.h}
                            fill={focused ? 'rgba(255,255,255,0.05)' : 'transparent'}
                            stroke={focused ? 'rgba(26,232,133,0.4)' : 'rgba(255,255,255,0.055)'}
                            strokeWidth={focused ? 0.35 : 0.18}
                          />
                          <text
                            x={z.x + 1.3}
                            y={z.y + 3.0}
                            fill={focused ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.22)'}
                            fontSize="2.0"
                            fontFamily="Source Code Pro, monospace"
                            fontWeight={focused ? 700 : 400}
                            className="pointer-events-none"
                          >
                            Z{z.id}
                          </text>
                        </g>
                      );
                    })}
                  </g>

                  {/* Layer 3: Regulation Pitch Markings (1:1 true proportions) */}
                  <g
                    fill="none"
                    stroke="rgba(218, 255, 236, 0.22)"
                    strokeWidth="0.32"
                    className="pointer-events-none"
                  >
                    {/* Outer boundary */}
                    <rect x={PAD_X} y={PAD_Y} width={FIELD_W} height={FIELD_H} rx="1.4" />
                    {/* Halfway line & center circle */}
                    <line x1={PAD_X} y1={45} x2={PAD_X + FIELD_W} y2={45} />
                    <circle cx={60} cy={45} r={8.2} />
                    <circle cx={60} cy={45} r={0.65} fill="rgba(218,255,236,0.38)" stroke="none" />

                    {/* Top (attacking) penalty box, 6-yard box, spot, arc, goal */}
                    <rect x={31.92} y={PAD_Y} width={56.16} height={13.44} />
                    <rect x={46.8} y={PAD_Y} width={26.4} height={4.8} />
                    <circle cx={60} cy={14.1} r={0.55} fill="rgba(218,255,236,0.35)" stroke="none" />
                    <path d="M 53.5 18.44 A 7.8 7.8 0 0 0 66.5 18.44" />
                    <rect
                      x={53.6}
                      y={3.2}
                      width={12.8}
                      height={1.8}
                      stroke="rgba(26,232,133,0.42)"
                      fill="rgba(26,232,133,0.06)"
                    />

                    {/* Bottom (defending) penalty box, 6-yard box, spot, arc, goal */}
                    <rect x={31.92} y={PAD_Y + FIELD_H - 13.44} width={56.16} height={13.44} />
                    <rect x={46.8} y={PAD_Y + FIELD_H - 4.8} width={26.4} height={4.8} />
                    <circle cx={60} cy={75.9} r={0.55} fill="rgba(218,255,236,0.35)" stroke="none" />
                    <path d="M 53.5 71.56 A 7.8 7.8 0 0 1 66.5 71.56" />
                    <rect
                      x={53.6}
                      y={85}
                      width={12.8}
                      height={1.8}
                      stroke="rgba(251,113,133,0.42)"
                      fill="rgba(251,113,133,0.06)"
                    />

                    {/* Corner arcs */}
                    <path d="M 6 7.4 A 2.4 2.4 0 0 0 8.4 5" />
                    <path d="M 111.6 5 A 2.4 2.4 0 0 0 114 7.4" />
                    <path d="M 6 82.6 A 2.4 2.4 0 0 1 8.4 85" />
                    <path d="M 111.6 85 A 2.4 2.4 0 0 1 114 82.6" />
                  </g>

                  {/* Layer 4: Fiber-Optic Curved Vector Flow Arcs */}
                  <g>
                    {renderedLanes.map(({ lane, geom, coreWidth }) => {
                      const focused = isLaneFocused(lane);
                      const isSpotlight = activeLaneKey === lane.key;
                      const strokeColor = lane.kind === 'scored' ? '#1AE885' : '#FB7185';
                      const pulseDur = Math.max(1.3, 2.7 - lane.count * 0.14);
                      const pulseCount = lane.count >= 5 ? 2 : 1;

                      return (
                        <g
                          key={lane.key}
                          opacity={focused ? 1 : 0.1}
                          style={{ transition: 'opacity 180ms ease-out' }}
                        >
                          {/* Invisible generous hit target for hover/click */}
                          <path
                            d={geom.d}
                            fill="none"
                            stroke="transparent"
                            strokeWidth={3.8}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredLaneKey(lane.key)}
                            onMouseLeave={() => setHoveredLaneKey(null)}
                            onClick={() => togglePinLane(lane.key)}
                          />

                          {/* Soft outer light ribbon */}
                          <path
                            d={geom.d}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={coreWidth * (isSpotlight ? 3.8 : 2.9)}
                            strokeLinecap="round"
                            opacity={isSpotlight ? 0.28 : 0.14}
                            className="pointer-events-none"
                          />

                          {/* Razor-sharp core vector curve */}
                          <path
                            d={geom.d}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={coreWidth * (isSpotlight ? 1.35 : 1)}
                            strokeLinecap="round"
                            filter={isSpotlight ? 'url(#gf-lane-glow)' : undefined}
                            opacity={isSpotlight ? 1 : 0.85}
                            className="pointer-events-none"
                          />

                          {/* Sleek broadcast chevron arrowhead */}
                          <path
                            d={geom.chevronD}
                            fill={strokeColor}
                            filter={isSpotlight ? 'url(#gf-lane-glow)' : undefined}
                            className="pointer-events-none"
                          />

                          {/* Optical tracer pulse dots gliding origin -> finish */}
                          {!reducedMotion &&
                            focused &&
                            Array.from({ length: pulseCount }, (_, idx) => (
                              <circle
                                key={`pulse-${idx}`}
                                r={isSpotlight ? 0.95 : 0.68}
                                fill="#FFFFFF"
                                opacity={0.95}
                                className="pointer-events-none"
                              >
                                <animateMotion
                                  dur={`${pulseDur.toFixed(2)}s`}
                                  begin={`${((idx * pulseDur) / pulseCount).toFixed(2)}s`}
                                  repeatCount="indefinite"
                                  path={geom.d}
                                />
                              </circle>
                            ))}
                        </g>
                      );
                    })}
                  </g>

                  {/* Layer 5: Interactive Telemetry Zone Nodes (Always crisp above arcs!) */}
                  <g>
                    {ZONE_BOXES.map((z) => {
                      const sVal = scoredHeat.get(z.id) ?? 0;
                      const cVal = concededHeat.get(z.id) ?? 0;
                      const total = sVal + cVal;
                      const isOriginOnly = total === 0 && originZones.has(z.id);

                      if (total === 0 && !isOriginOnly) return null;

                      const focused = isZoneFocused(z.id);
                      const isHovered = hoveredZoneId === z.id;

                      if (isOriginOnly) {
                        return (
                          <g
                            key={`node-${z.id}`}
                            opacity={focused ? 1 : 0.2}
                            style={{ transition: 'opacity 180ms ease-out' }}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredZoneId(z.id)}
                            onMouseLeave={() => setHoveredZoneId(null)}
                          >
                            <circle
                              cx={z.cx}
                              cy={z.cy}
                              r={isHovered ? 2.5 : 1.9}
                              fill="#08120D"
                              stroke="rgba(255,255,255,0.58)"
                              strokeWidth="0.4"
                            />
                            <circle
                              cx={z.cx}
                              cy={z.cy}
                              r={0.68}
                              fill="rgba(255,255,255,0.85)"
                            />
                          </g>
                        );
                      }

                      const r = getFinishNodeRadius(total, maxZoneFinish);
                      const isMixed = sVal > 0 && cVal > 0;
                      const ringColor = isMixed
                        ? '#FBBF24'
                        : sVal > 0
                          ? '#1AE885'
                          : '#FB7185';
                      const labelText = isMixed ? `${sVal}/${cVal}` : `${total}`;

                      return (
                        <g
                          key={`node-${z.id}`}
                          opacity={focused ? 1 : 0.24}
                          style={{ transition: 'opacity 180ms ease-out' }}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredZoneId(z.id)}
                          onMouseLeave={() => setHoveredZoneId(null)}
                        >
                          {/* Subtle outer target ring */}
                          <circle
                            cx={z.cx}
                            cy={z.cy}
                            r={r + (isHovered ? 1.55 : 0.95)}
                            fill="none"
                            stroke={ringColor}
                            strokeWidth={isHovered ? 0.35 : 0.2}
                            opacity={isHovered ? 0.85 : 0.38}
                          />

                          {/* Deep obsidian glass badge core */}
                          <circle
                            cx={z.cx}
                            cy={z.cy}
                            r={r}
                            fill="url(#gf-node-bg)"
                            stroke={ringColor}
                            strokeWidth={isHovered ? 0.72 : 0.52}
                          />

                          {/* Crisp numeric count */}
                          <text
                            x={z.cx}
                            y={z.cy + (isMixed ? 0.82 : 1.02)}
                            textAnchor="middle"
                            fill="#FFFFFF"
                            fontWeight="800"
                            fontSize={isMixed ? 2.15 : total >= 10 ? 2.75 : 2.95}
                            fontFamily="Source Code Pro, monospace"
                          >
                            {labelText}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                </svg>
              </div>

              {/* Floating Footer Telemetry Readout */}
              <div className="border-t border-white/[0.08] bg-[#060C09]/85 backdrop-blur-md px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 min-h-[38px]">
                {activeLane ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded font-bold text-[10px] uppercase ${
                          activeLane.kind === 'scored'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-400/35'
                        }`}
                      >
                        {activeLane.kind === 'scored' ? 'Scored' : 'Conceded'}
                      </span>
                      <span className="text-white font-bold">
                        Z{activeLane.from} → Z{activeLane.to}
                      </span>
                      <span className="text-dark-on-surface-variant tabular-nums">
                        ×{activeLane.count} (
                        {Math.round(
                          (activeLane.count /
                            Math.max(
                              1,
                              activeLane.kind === 'scored' ? totalScored : totalConceded
                            )) *
                            100
                        )}
                        %)
                      </span>
                      {activeLane.topTag && (
                        <span className="text-slate-300 truncate max-w-[180px]">
                          · {activeLane.topTag}
                        </span>
                      )}
                      {activeLane.topActors.length > 0 && (
                        <span className="text-dark-on-surface-variant hidden sm:inline">
                          · {activeLane.topActors.join(', ')}
                        </span>
                      )}
                    </div>
                    {pinnedLaneKey === activeLane.key && (
                      <button
                        type="button"
                        onClick={() => setPinnedLaneKey(null)}
                        className="font-mono text-[10px] text-dark-primary hover:underline shrink-0"
                      >
                        Clear pin
                      </button>
                    )}
                  </>
                ) : hoveredZoneObj ? (
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="text-white font-bold">
                      Z{hoveredZoneObj.id} · {hoveredZoneObj.name}
                    </span>
                    <span className="text-emerald-300 tabular-nums">{hoveredZoneScored}G</span>
                    <span className="text-white/25">/</span>
                    <span className="text-rose-300 tabular-nums">{hoveredZoneConceded}C</span>
                  </div>
                ) : (
                  <span className="font-mono text-[10.5px] text-dark-on-surface-variant">
                    Hover or click any corridor, node, or row to isolate its telemetry
                  </span>
                )}
              </div>
            </div>

            {/* Upgraded Match Timeline Deck */}
            <div className="relative overflow-hidden liquid-glass-well rounded-xl border border-white/10 p-2.5 flex flex-col gap-2">
              {playProgressPct > 0 && (
                <div
                  aria-hidden="true"
                  className="absolute top-0 left-0 h-[2px] bg-gradient-to-r from-emerald-400 to-teal-300 transition-all duration-500"
                  style={{ width: `${playProgressPct}%` }}
                />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (playing) {
                      setPlaying(false);
                    } else {
                      if (selectedMatchIdx >= matchCount - 1 || selectedMatchIdx < 0) {
                        setSelectedMatchIdx(0);
                      }
                      setPlaying(true);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full liquid-pill-active font-label text-[11px] font-bold shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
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
                  className={`px-2.5 py-1.5 rounded-full font-mono text-[10.5px] border shrink-0 transition-colors ${
                    selectedMatchIdx === -1
                      ? 'bg-white/15 border-white/35 text-white font-bold'
                      : 'border-white/10 text-dark-on-surface-variant hover:text-white'
                  }`}
                >
                  ALL
                </button>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
                  {block.matches.map((m, idx) => {
                    const active = selectedMatchIdx === idx;
                    const sCnt = m.scoredGoals?.length ?? 0;
                    const cCnt = m.concededGoals?.length ?? 0;
                    const hasData = sCnt > 0 || cCnt > 0;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setPlaying(false);
                          setSelectedMatchIdx(idx);
                        }}
                        title={`M${m.matchNumber} · ${m.result} ${m.goalsFor}-${m.goalsAgainst} vs ${m.opponent} (${sCnt}G/${cCnt}C logged)`}
                        className={`shrink-0 px-2.5 py-1 rounded-lg border flex flex-col items-center gap-0.5 min-w-[46px] transition-all ${
                          active
                            ? 'bg-dark-primary/20 border-dark-primary text-white shadow-[0_0_16px_rgba(26,232,133,0.22)]'
                            : hasData
                              ? 'bg-white/[0.03] border-white/10 text-slate-200 hover:border-white/25'
                              : 'bg-white/[0.015] border-white/[0.06] text-dark-on-surface-variant/60 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-1 font-mono text-[9.5px] font-bold">
                          <span className={`w-1.5 h-1.5 rounded-full ${resultDotClass(m.result)}`} />
                          <span>M{m.matchNumber}</span>
                          {m.matchEndType === 'rage_quit_disconnect' && (
                            <span className="text-[8px] text-sky-300">DC</span>
                          )}
                          {m.matchEndType === 'in_game_forfeit' && (
                            <span className="text-[8px] text-amber-300">FF</span>
                          )}
                        </div>
                        <span className="font-mono text-[9.5px] tabular-nums text-dark-on-surface-variant">
                          {m.goalsFor}-{m.goalsAgainst}
                        </span>
                        <div className="flex items-center gap-0.5 h-1" aria-hidden="true">
                          {Array.from({ length: Math.min(4, sCnt) }, (_, i) => (
                            <span key={`sd-${i}`} className="w-1 h-1 rounded-full bg-emerald-400" />
                          ))}
                          {Array.from({ length: Math.min(4, cCnt) }, (_, i) => (
                            <span key={`cd-${i}`} className="w-1 h-1 rounded-full bg-rose-400" />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Tactical Telemetry Rail (Corridors / Event Log) */}
          <aside className="liquid-glass-well rounded-xl border border-white/10 overflow-hidden flex flex-col min-w-0 xl:max-h-[590px]">
            <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
              <div className="inline-flex items-center gap-1 p-0.5 rounded-full bg-black/35 border border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setRailTab('corridors')}
                  className={`px-2.5 py-1 rounded-full font-mono text-[10px] uppercase tracking-wider font-semibold transition-colors ${
                    railTab === 'corridors'
                      ? 'bg-white/15 text-white'
                      : 'text-dark-on-surface-variant hover:text-white'
                  }`}
                >
                  Corridors ({lanes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRailTab('events')}
                  className={`px-2.5 py-1 rounded-full font-mono text-[10px] uppercase tracking-wider font-semibold transition-colors ${
                    railTab === 'events'
                      ? 'bg-white/15 text-white'
                      : 'text-dark-on-surface-variant hover:text-white'
                  }`}
                >
                  Event Log ({events.length})
                </button>
              </div>
              {pinnedLaneKey && (
                <button
                  type="button"
                  onClick={() => setPinnedLaneKey(null)}
                  className="font-mono text-[10px] text-dark-primary hover:underline"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto skills-scrollbar p-2.5 flex flex-col gap-1.5">
              {!renderEvents ? (
                lanes.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-white/10 p-4 text-center font-body text-[12px] text-dark-on-surface-variant">
                    No origin → finish zone pairs logged in this slice yet. Log an Origin Zone on
                    goals to render optical vector corridors.
                  </div>
                ) : (
                  lanes.map((lane, idx) => {
                    const isPinned = pinnedLaneKey === lane.key;
                    const isHovered = hoveredLaneKey === lane.key;
                    const pctWidth = Math.max(6, Math.round((lane.count / maxLaneCount) * 100));
                    const sharePct = Math.round(
                      (lane.count /
                        Math.max(1, lane.kind === 'scored' ? totalScored : totalConceded)) *
                        100
                    );
                    const isScored = lane.kind === 'scored';

                    return (
                      <button
                        key={lane.key}
                        type="button"
                        onMouseEnter={() => setHoveredLaneKey(lane.key)}
                        onMouseLeave={() => setHoveredLaneKey(null)}
                        onClick={() => togglePinLane(lane.key)}
                        className={`relative overflow-hidden w-full text-left rounded-lg border px-3 py-2.5 flex flex-col gap-1.5 transition-all ${
                          isPinned
                            ? isScored
                              ? 'bg-emerald-500/[0.12] border-emerald-400/55 shadow-[0_0_20px_rgba(26,232,133,0.14)]'
                              : 'bg-rose-500/[0.12] border-rose-400/55 shadow-[0_0_20px_rgba(244,63,94,0.14)]'
                            : isHovered
                              ? 'bg-white/[0.06] border-white/22'
                              : 'bg-white/[0.02] border-white/[0.07] hover:bg-white/[0.045]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-[10px] text-white/35 tabular-nums w-4 shrink-0">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span
                              className={`font-mono text-[12.5px] font-bold tracking-tight ${
                                isScored ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              Z{lane.from}
                              <span className="mx-1 text-white/35 font-normal">→</span>
                              Z{lane.to}
                            </span>
                            <span
                              className={`px-1.5 py-px rounded text-[8.5px] font-mono uppercase tracking-wider font-semibold ${
                                isScored
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {isScored ? 'ATK' : 'CON'}
                            </span>
                          </div>

                          <div className="flex items-baseline gap-1.5 shrink-0 font-mono tabular-nums">
                            <span className="text-[10px] text-dark-on-surface-variant">
                              {sharePct}%
                            </span>
                            <span className="text-[13px] font-bold text-white">×{lane.count}</span>
                          </div>
                        </div>

                        {(lane.topTag || lane.topActors.length > 0) && (
                          <div className="pl-6 flex items-center justify-between gap-2 text-[10.5px] font-body text-dark-on-surface-variant">
                            <span className="truncate">{lane.topTag || '—'}</span>
                            {lane.topActors.length > 0 && (
                              <span className="font-mono text-[9.5px] text-white/45 shrink-0">
                                {lane.topActors.slice(0, 2).join(' · ')}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Razor-thin glowing intensity bar */}
                        <div
                          aria-hidden="true"
                          className="h-[2px] w-full rounded-full bg-white/[0.06] overflow-hidden"
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isScored
                                ? 'bg-gradient-to-r from-emerald-500/60 to-emerald-300'
                                : 'bg-gradient-to-r from-rose-500/60 to-rose-300'
                            }`}
                            style={{ width: `${pctWidth}%` }}
                          />
                        </div>
                      </button>
                    );
                  })
                )
              ) : events.length === 0 ? (
                <div className="rounded-lg border border-dashed border-white/10 p-4 text-center font-body text-[12px] text-dark-on-surface-variant">
                  No goal events in this filter slice.
                </div>
              ) : (
                events.map((item) => {
                  const isScored = item.kind === 'scored';
                  const hasLane =
                    Boolean(item.event.originZoneId) &&
                    item.event.originZoneId !== item.event.zoneId;
                  const laneKey = hasLane
                    ? `${item.kind}:${item.event.originZoneId}:${item.event.zoneId}`
                    : null;
                  const minStr = formatGoalMinute(item.event.minute, item.event.stoppageMinute);
                  const halfBadge = item.event.stoppageMinute
                    ? getGoalHalfBadge(item.event.minute, item.event.stoppageMinute)
                    : '';
                  const routeText = hasLane
                    ? `Z${item.event.originZoneId} → Z${item.event.zoneId}`
                    : `Z${item.event.zoneId}`;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => {
                        if (laneKey) setHoveredLaneKey(laneKey);
                        else setHoveredZoneId(item.event.zoneId);
                      }}
                      onMouseLeave={() => {
                        setHoveredLaneKey(null);
                        setHoveredZoneId(null);
                      }}
                      onClick={() => {
                        if (laneKey) togglePinLane(laneKey);
                      }}
                      className="w-full text-left rounded-lg border border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.05] hover:border-white/18 px-3 py-2 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-1.5 h-6 rounded-full shrink-0 ${
                            isScored ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                        />
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5 font-mono text-[11px]">
                            <span className="text-white/50">M{item.matchNumber}</span>
                            {minStr && (
                              <span
                                className={
                                  halfBadge
                                    ? 'text-amber-300 font-semibold'
                                    : 'text-white/80 font-semibold'
                                }
                              >
                                {minStr}
                                {halfBadge ? ` ${halfBadge}` : ''}
                              </span>
                            )}
                            <span
                              className={`font-bold ${
                                isScored ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              {routeText}
                            </span>
                          </div>
                          <span className="font-body text-[10.5px] text-dark-on-surface-variant truncate">
                            {item.tagLabel}
                            {item.event.scorerCode ? ` · ${item.event.scorerCode}` : ''}
                            {item.event.assistCode ? ` ← ${item.event.assistCode}` : ''}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
