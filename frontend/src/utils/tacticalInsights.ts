import type { MatchBlockDetail, MatchResult, PlayerRatingEntry } from '../types/formation';
import { estimateEntryMinutes } from './experimentLeaders';
import { normalizeTelemetryName } from './playerTelemetry';

export interface MatchupRow {
  key: string;
  label: string;
  kind: 'formation' | 'playstyle';
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  winRatePct: number;
  goalsFor: number;
  goalsAgainst: number;
  avgGd: number;
  resultsTimeline: MatchResult[];
  status: 'best' | 'struggle' | 'balanced';
}

export interface SubImpactRow {
  playerKey: string;
  playerName: string;
  positionCode: string;
  starterApps: number;
  starterMinutes: number;
  starterGA: number;
  starterGaPer90: number | null;
  starterAvgRating: number | null;
  subApps: number;
  subMinutes: number;
  subGA: number;
  subGaPer90: number | null;
  subAvgRating: number | null;
  roiDeltaPer90: number | null;
  ratingDelta: number | null;
  badge: 'super_sub' | 'starter_core' | 'balanced';
}

export interface PositionSwitchImpactRow {
  id: string;
  blockName: string;
  matchNumber: number;
  result: MatchResult;
  scoreline: string;
  playerName: string;
  fromPos: string;
  toPos: string;
  switchMinute: number;
  rating: number;
  goals: number;
  assists: number;
}

export interface EvolutionNode {
  blockId: string;
  name: string;
  formationName: string;
  playstyle: string;
  status: 'active' | 'completed';
  createdAt: string;
  matchesPlayed: number;
  record: string;
  winRatePct: number;
  goalsForPerGame: number;
  goalsAgainstPerGame: number;
  avgPossessionPct: number | null;
  avgShots: number | null;
  parentBlockId: string | null;
  winRateDelta: number | null;
  gfDelta: number | null;
  gaDelta: number | null;
  tacticalChanges: string[];
}

function round(val: number, decimals = 2): number {
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

export function buildMatchupMatrix(blocks: readonly MatchBlockDetail[]): {
  byFormation: MatchupRow[];
  byPlaystyle: MatchupRow[];
  bestMatchup: MatchupRow | null;
  worstMatchup: MatchupRow | null;
} {
  const accumulate = (
    kind: 'formation' | 'playstyle',
    getter: (b: MatchBlockDetail, m: MatchBlockDetail['matches'][number]) => string
  ): MatchupRow[] => {
    const map = new Map<
      string,
      {
        label: string;
        wins: number;
        draws: number;
        losses: number;
        gf: number;
        ga: number;
        results: MatchResult[];
      }
    >();

    for (const block of blocks) {
      for (const m of block.matches) {
        const label = getter(block, m).trim();
        if (!label) continue;
        const key = label.toLowerCase().replace(/\s+/g, ' ');
        const cur = map.get(key) ?? {
          label,
          wins: 0,
          draws: 0,
          losses: 0,
          gf: 0,
          ga: 0,
          results: [],
        };
        if (m.result === 'W') cur.wins += 1;
        else if (m.result === 'D') cur.draws += 1;
        else cur.losses += 1;
        cur.gf += m.goalsFor;
        cur.ga += m.goalsAgainst;
        cur.results.push(m.result);
        map.set(key, cur);
      }
    }

    return Array.from(map.entries())
      .map(([key, v]) => {
        const matches = v.wins + v.draws + v.losses;
        const winRatePct = matches > 0 ? Math.round((v.wins / matches) * 100) : 0;
        const avgGd = matches > 0 ? round((v.gf - v.ga) / matches, 2) : 0;
        const status: MatchupRow['status'] =
          matches >= 2 && winRatePct >= 65
            ? 'best'
            : matches >= 2 && winRatePct <= 35
              ? 'struggle'
              : 'balanced';
        return {
          key,
          label: v.label,
          kind,
          matches,
          wins: v.wins,
          draws: v.draws,
          losses: v.losses,
          winRatePct,
          goalsFor: v.gf,
          goalsAgainst: v.ga,
          avgGd,
          resultsTimeline: v.results.slice(-12),
          status,
        };
      })
      .sort((a, b) => b.matches - a.matches || b.winRatePct - a.winRatePct);
  };

  const byFormation = accumulate('formation', (_b, m) => m.opponentFormation || '');
  const byPlaystyle = accumulate('playstyle', (_b, m) => m.opponentApproach || '');

  const combined = [...byFormation, ...byPlaystyle].filter((r) => r.matches >= 2);
  const bestMatchup =
    combined.length > 0
      ? [...combined].sort((a, b) => b.winRatePct - a.winRatePct || b.avgGd - a.avgGd)[0]
      : null;
  const worstMatchup =
    combined.length > 1
      ? [...combined].sort((a, b) => a.winRatePct - b.winRatePct || a.avgGd - b.avgGd)[0]
      : null;

  return {
    byFormation,
    byPlaystyle,
    bestMatchup,
    worstMatchup:
      worstMatchup && bestMatchup && worstMatchup.key !== bestMatchup.key ? worstMatchup : null,
  };
}

export interface MatchupMatchEntry {
  blockId: string;
  blockName: string;
  formationName: string;
  teamPlaystyle: string;
  matchId: string;
  matchNumber: number;
  opponent: string;
  opponentFormation: string;
  opponentApproach: string;
  result: MatchResult;
  goalsFor: number;
  goalsAgainst: number;
  possessionPct?: number;
  shots?: number;
  shotsOnTarget?: number;
  passAccuracyPct?: number;
  notes: string;
}

export interface MatchupUserFormationRow {
  key: string;
  formationName: string;
  playstyle: string;
  wins: number;
  draws: number;
  losses: number;
  winRatePct: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface MatchupDetailBreakdown {
  matches: MatchupMatchEntry[];
  avgGoalsFor: number;
  avgGoalsAgainst: number;
  avgPossessionPct: number | null;
  avgShots: number | null;
  avgPassAccuracyPct: number | null;
  scoredZones: Array<{ zoneId: number; count: number }>;
  concededZones: Array<{ zoneId: number; count: number }>;
  buildUpPatterns: Array<{ label: string; count: number }>;
  concedeCauses: Array<{ label: string; count: number }>;
  byUserFormation: MatchupUserFormationRow[];
}

function countMap<T>(items: T[]): Array<{ key: T; count: number }> {
  const m = new Map<T, number>();
  for (const item of items) {
    m.set(item, (m.get(item) ?? 0) + 1);
  }
  return Array.from(m.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);
}

export function getMatchupDetail(
  blocks: readonly MatchBlockDetail[],
  row: MatchupRow
): MatchupDetailBreakdown {
  const matches: MatchupMatchEntry[] = [];
  const scoredZoneList: number[] = [];
  const concededZoneList: number[] = [];
  const buildUpList: string[] = [];
  const concedeList: string[] = [];
  const formMap = new Map<
    string,
    { formationName: string; playstyle: string; w: number; d: number; l: number; gf: number; ga: number }
  >();

  let possSum = 0;
  let possCount = 0;
  let shotSum = 0;
  let shotCount = 0;
  let passSum = 0;
  let passCount = 0;
  let gfSum = 0;
  let gaSum = 0;

  for (const block of blocks) {
    for (const m of block.matches) {
      const rawVal = row.kind === 'formation' ? m.opponentFormation : m.opponentApproach;
      const normKey = (rawVal ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (normKey !== row.key) continue;

      gfSum += m.goalsFor;
      gaSum += m.goalsAgainst;
      if (typeof m.possessionPct === 'number') {
        possSum += m.possessionPct;
        possCount += 1;
      }
      if (typeof m.shots === 'number') {
        shotSum += m.shots;
        shotCount += 1;
      }
      if (typeof m.passAccuracyPct === 'number') {
        passSum += m.passAccuracyPct;
        passCount += 1;
      }

      for (const g of m.scoredGoals ?? []) {
        scoredZoneList.push(g.zoneId);
        if (g.buildUpPattern && g.buildUpPattern !== 'unknown') {
          buildUpList.push(g.buildUpPattern.replace(/_/g, ' '));
        }
      }
      for (const g of m.concededGoals ?? []) {
        concededZoneList.push(g.zoneId);
        if (g.concedeCause && g.concedeCause !== 'unknown') {
          concedeList.push(g.concedeCause.replace(/_/g, ' '));
        }
      }

      const fKey = `${block.formationName}|${block.teamTactics.teamPlaystyle}`;
      const fCur = formMap.get(fKey) ?? {
        formationName: block.formationName,
        playstyle: block.teamTactics.teamPlaystyle,
        w: 0,
        d: 0,
        l: 0,
        gf: 0,
        ga: 0,
      };
      if (m.result === 'W') fCur.w += 1;
      else if (m.result === 'D') fCur.d += 1;
      else fCur.l += 1;
      fCur.gf += m.goalsFor;
      fCur.ga += m.goalsAgainst;
      formMap.set(fKey, fCur);

      matches.push({
        blockId: block.id,
        blockName: block.name,
        formationName: block.formationName,
        teamPlaystyle: block.teamTactics.teamPlaystyle,
        matchId: m.id,
        matchNumber: m.matchNumber,
        opponent: m.opponent,
        opponentFormation: m.opponentFormation || '',
        opponentApproach: m.opponentApproach || '',
        result: m.result,
        goalsFor: m.goalsFor,
        goalsAgainst: m.goalsAgainst,
        possessionPct: m.possessionPct,
        shots: m.shots,
        shotsOnTarget: m.shotsOnTarget,
        passAccuracyPct: m.passAccuracyPct,
        notes: m.notes ?? '',
      });
    }
  }

  const total = Math.max(1, matches.length);
  const byUserFormation: MatchupUserFormationRow[] = Array.from(formMap.entries())
    .map(([key, f]) => {
      const n = f.w + f.d + f.l;
      return {
        key,
        formationName: f.formationName,
        playstyle: f.playstyle,
        wins: f.w,
        draws: f.d,
        losses: f.l,
        winRatePct: Math.round((f.w / Math.max(1, n)) * 100),
        goalsFor: f.gf,
        goalsAgainst: f.ga,
      };
    })
    .sort((a, b) => b.winRatePct - a.winRatePct || b.wins + b.draws + b.losses - (a.wins + a.draws + a.losses));

  return {
    matches,
    avgGoalsFor: round(gfSum / total, 2),
    avgGoalsAgainst: round(gaSum / total, 2),
    avgPossessionPct: possCount > 0 ? round(possSum / possCount, 1) : null,
    avgShots: shotCount > 0 ? round(shotSum / shotCount, 1) : null,
    avgPassAccuracyPct: passCount > 0 ? round(passSum / passCount, 1) : null,
    scoredZones: countMap(scoredZoneList)
      .slice(0, 4)
      .map((z) => ({ zoneId: z.key, count: z.count })),
    concededZones: countMap(concededZoneList)
      .slice(0, 4)
      .map((z) => ({ zoneId: z.key, count: z.count })),
    buildUpPatterns: countMap(buildUpList)
      .slice(0, 4)
      .map((p) => ({ label: p.key, count: p.count })),
    concedeCauses: countMap(concedeList)
      .slice(0, 4)
      .map((c) => ({ label: c.key, count: c.count })),
    byUserFormation,
  };
}

export function buildSubImpactReport(blocks: readonly MatchBlockDetail[]): {
  players: SubImpactRow[];
  switches: PositionSwitchImpactRow[];
} {
  interface Bucket {
    playerKey: string;
    playerName: string;
    positionCode: string;
    starterApps: number;
    starterMinutes: number;
    starterGA: number;
    starterRatingSum: number;
    starterRatingCount: number;
    subApps: number;
    subMinutes: number;
    subGA: number;
    subRatingSum: number;
    subRatingCount: number;
  }

  const buckets = new Map<string, Bucket>();
  const switches: PositionSwitchImpactRow[] = [];

  for (const block of blocks) {
    for (const m of block.matches) {
      for (const r of m.playerRatings ?? []) {
        const entry = r as PlayerRatingEntry;
        const name = entry.playerName?.trim() || entry.code?.trim() || '';
        if (!name && !entry.playerId) continue;
        const key = entry.playerId?.trim()
          ? `id:${entry.playerId.trim()}`
          : `name:${normalizeTelemetryName(name)}`;

        const b = buckets.get(key) ?? {
          playerKey: key,
          playerName: name || entry.playerId || 'Player',
          positionCode: entry.code || '',
          starterApps: 0,
          starterMinutes: 0,
          starterGA: 0,
          starterRatingSum: 0,
          starterRatingCount: 0,
          subApps: 0,
          subMinutes: 0,
          subGA: 0,
          subRatingSum: 0,
          subRatingCount: 0,
        };

        const mins = estimateEntryMinutes(entry);
        const ga = (entry.goals ?? 0) + (entry.assists ?? 0);
        const hasRating = typeof entry.rating === 'number' && Number.isFinite(entry.rating);

        if (entry.appearanceRole === 'sub_on') {
          b.subApps += 1;
          b.subMinutes += mins;
          b.subGA += ga;
          if (hasRating) {
            b.subRatingSum += entry.rating;
            b.subRatingCount += 1;
          }
        } else {
          b.starterApps += 1;
          b.starterMinutes += mins;
          b.starterGA += ga;
          if (hasRating) {
            b.starterRatingSum += entry.rating;
            b.starterRatingCount += 1;
          }
        }

        buckets.set(key, b);

        if (entry.switchedPositions && entry.switchedPositions.length > 1) {
          switches.push({
            id: `${block.id}-${m.id}-${entry.slotId}`,
            blockName: block.name,
            matchNumber: m.matchNumber,
            result: m.result,
            scoreline: `${m.goalsFor}-${m.goalsAgainst}`,
            playerName: b.playerName,
            fromPos: entry.switchedPositions[0].position,
            toPos: entry.switchedPositions[1].position,
            switchMinute: entry.switchedPositions[1].fromMinute ?? 46,
            rating: entry.rating,
            goals: entry.goals ?? 0,
            assists: entry.assists ?? 0,
          });
        }
      }
    }
  }

  const players: SubImpactRow[] = Array.from(buckets.values())
    .filter((b) => b.subApps > 0)
    .map((b) => {
      const starterGaPer90 =
        b.starterMinutes > 0 ? round((b.starterGA / b.starterMinutes) * 90, 2) : null;
      const subGaPer90 = b.subMinutes > 0 ? round((b.subGA / b.subMinutes) * 90, 2) : null;
      const starterAvgRating =
        b.starterRatingCount > 0 ? round(b.starterRatingSum / b.starterRatingCount, 2) : null;
      const subAvgRating =
        b.subRatingCount > 0 ? round(b.subRatingSum / b.subRatingCount, 2) : null;
      const roiDeltaPer90 =
        subGaPer90 !== null && starterGaPer90 !== null ? round(subGaPer90 - starterGaPer90, 2) : null;
      const ratingDelta =
        subAvgRating !== null && starterAvgRating !== null
          ? round(subAvgRating - starterAvgRating, 2)
          : null;

      const badge: SubImpactRow['badge'] =
        (subGaPer90 !== null && subGaPer90 >= 0.8 && (roiDeltaPer90 === null || roiDeltaPer90 >= 0.15)) ||
        (ratingDelta !== null && ratingDelta >= 0.35)
          ? 'super_sub'
          : starterGaPer90 !== null && subGaPer90 !== null && starterGaPer90 > subGaPer90 + 0.25
            ? 'starter_core'
            : 'balanced';

      return {
        playerKey: b.playerKey,
        playerName: b.playerName,
        positionCode: b.positionCode,
        starterApps: b.starterApps,
        starterMinutes: b.starterMinutes,
        starterGA: b.starterGA,
        starterGaPer90,
        starterAvgRating,
        subApps: b.subApps,
        subMinutes: b.subMinutes,
        subGA: b.subGA,
        subGaPer90,
        subAvgRating,
        roiDeltaPer90,
        ratingDelta,
        badge,
      };
    })
    .sort((a, b) => (b.subGaPer90 ?? -1) - (a.subGaPer90 ?? -1) || b.subApps - a.subApps);

  return {
    players,
    switches: switches.sort((a, b) => b.rating - a.rating),
  };
}

export function buildEvolutionTree(blocks: readonly MatchBlockDetail[]): EvolutionNode[] {
  const chronological = [...blocks].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  return chronological.map((block, idx) => {
    const prev = idx > 0 ? chronological[idx - 1] : null;
    const mp = Math.max(1, block.summary.matchesPlayed);
    const gfPerG = round(block.summary.goalsFor / mp, 2);
    const gaPerG = round(block.summary.goalsAgainst / mp, 2);
    const prevMp = prev ? Math.max(1, prev.summary.matchesPlayed) : 1;
    const prevGfPerG = prev ? round(prev.summary.goalsFor / prevMp, 2) : null;
    const prevGaPerG = prev ? round(prev.summary.goalsAgainst / prevMp, 2) : null;

    const tacticalChanges: string[] = [];
    if (prev) {
      if (prev.formationName !== block.formationName) {
        tacticalChanges.push(`Formation: ${prev.formationName} → ${block.formationName}`);
      }
      if (prev.teamTactics.teamPlaystyle !== block.teamTactics.teamPlaystyle) {
        tacticalChanges.push(
          `Playstyle: ${prev.teamTactics.teamPlaystyle} → ${block.teamTactics.teamPlaystyle}`
        );
      }
      if (prev.teamTactics.pressingIntensity !== block.teamTactics.pressingIntensity) {
        tacticalChanges.push(
          `Press: ${prev.teamTactics.pressingIntensity} → ${block.teamTactics.pressingIntensity}`
        );
      }
      if (prev.teamTactics.defensiveLine !== block.teamTactics.defensiveLine) {
        tacticalChanges.push(
          `Line: ${prev.teamTactics.defensiveLine} → ${block.teamTactics.defensiveLine}`
        );
      }
      const prevRoles = prev.players.map((p) => p.code);
      const curRoles = block.players.map((p) => p.code);
      for (let i = 0; i < Math.min(prevRoles.length, curRoles.length); i += 1) {
        if (prevRoles[i] !== curRoles[i]) {
          tacticalChanges.push(`Slot #${i + 1}: ${prevRoles[i]} → ${curRoles[i]}`);
        }
      }
    }

    return {
      blockId: block.id,
      name: block.name,
      formationName: block.formationName,
      playstyle: block.teamTactics.teamPlaystyle,
      status: block.status,
      createdAt: block.createdAt,
      matchesPlayed: block.summary.matchesPlayed,
      record: `${block.summary.wins}W-${block.summary.draws}D-${block.summary.losses}L`,
      winRatePct: block.summary.winRatePct,
      goalsForPerGame: block.summary.matchesPlayed > 0 ? gfPerG : 0,
      goalsAgainstPerGame: block.summary.matchesPlayed > 0 ? gaPerG : 0,
      avgPossessionPct: block.summary.avgPossessionPct,
      avgShots: block.summary.avgShots,
      parentBlockId: prev?.id ?? null,
      winRateDelta:
        prev && block.summary.matchesPlayed > 0 && prev.summary.matchesPlayed > 0
          ? round(block.summary.winRatePct - prev.summary.winRatePct, 1)
          : null,
      gfDelta:
        prev && prevGfPerG !== null && block.summary.matchesPlayed > 0 && prev.summary.matchesPlayed > 0
          ? round(gfPerG - prevGfPerG, 2)
          : null,
      gaDelta:
        prev && prevGaPerG !== null && block.summary.matchesPlayed > 0 && prev.summary.matchesPlayed > 0
          ? round(gaPerG - prevGaPerG, 2)
          : null,
      tacticalChanges: tacticalChanges.slice(0, 5),
    };
  });
}
