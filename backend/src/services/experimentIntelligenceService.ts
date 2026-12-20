import type {
  FormationExperimentRecordSummary,
  KnowledgePatternItem,
  MatchBlockDetail,
  PersistentGameplayKnowledge,
  PositionPerformanceInsight,
} from '../domain/types.js';
import type { BlockRepository } from '../repositories/blockRepo.js';
import { normalizePlayerSearchText } from '../repositories/playerRepo.js';

function roundTo(val: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

function stdDev(values: readonly number[]): number | null {
  if (values.length < 2) return null;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return roundTo(Math.sqrt(variance), 2);
}

function recommendPlaystylesForPosition(code: string, concedeCauses: Map<string, number>): string[] {
  const upper = code.toUpperCase();
  const throughLeak = (concedeCauses.get('through_ball') ?? 0) + (concedeCauses.get('counterattack') ?? 0);
  if (upper === 'DMF') return ['Anchor Man', 'Destroyer', 'Orchestrator'];
  if (upper === 'CB') {
    return throughLeak > 0 ? ['Build Up', 'Defensive Full-back (cover)', 'Destroyer'] : ['Build Up', 'Destroyer'];
  }
  if (upper === 'LB' || upper === 'RB') {
    return throughLeak > 0 ? ['Defensive Full-back', 'Offensive Full-back'] : ['Offensive Full-back', 'Full-back Finisher'];
  }
  if (upper === 'CMF') return ['Box-to-Box', 'Orchestrator', 'Hole Player'];
  if (upper === 'AMF') return ['Creative Playmaker', 'Hole Player', 'Classic No. 10'];
  if (upper === 'LWF' || upper === 'RWF' || upper === 'LMF' || upper === 'RMF') {
    return ['Prolific Winger', 'Roaming Flank', 'Cross Specialist'];
  }
  if (upper === 'CF' || upper === 'SS') return ['Goal Poacher', 'Deep-Lying Forward', 'Fox in the Box'];
  return ['Offensive Goalkeeper', 'Defensive Goalkeeper'];
}

function summarizeBlock(block: MatchBlockDetail): FormationExperimentRecordSummary {
  const mp = block.summary.matchesPlayed;
  const gfPg = mp > 0 ? roundTo(block.summary.goalsFor / mp, 2) : 0;
  const gaPg = mp > 0 ? roundTo(block.summary.goalsAgainst / mp, 2) : 0;
  return {
    blockId: block.id,
    blockName: block.name,
    formationName: block.formationName,
    teamPlaystyle: block.teamTactics.teamPlaystyle,
    status: block.status,
    matchesPlayed: mp,
    targetMatches: block.targetMatches,
    record: `${block.summary.wins}W-${block.summary.draws}D-${block.summary.losses}L`,
    winRatePct: block.summary.winRatePct,
    gfPerGame: gfPg,
    gaPerGame: gaPg,
    avgPossessionPct: block.summary.avgPossessionPct,
    avgPassAccuracyPct: block.summary.avgPassAccuracyPct,
    avgShots: block.summary.avgShots,
    avgRating: block.summary.avgRating,
    screenshotsConfirmed: block.screenshots.filter((s) => s.userConfirmed).length,
    hasFinalReport: Boolean(block.latestAnalysis),
    topConcededZones: block.summary.topConcededZones.slice(0, 3),
    topScoredZones: block.summary.topScoredZones.slice(0, 3),
    primaryWeakness:
      block.latestAnalysis?.structuredReport?.finalVerdictChecklist.biggestWeakness ??
      block.latestAnalysis?.weaknesses[0],
  };
}

export async function loadDetailedExperiments(
  blockRepo: BlockRepository,
  maxBlocks = 16
): Promise<MatchBlockDetail[]> {
  const list = await blockRepo.listBlocks();
  // Prioritize completed/finalized experiments + newest blocks efficiently
  const prioritized = [...list].sort((a, b) => {
    const aDone = a.status === 'completed' ? 1 : 0;
    const bDone = b.status === 'completed' ? 1 : 0;
    if (aDone !== bDone) return bDone - aDone;
    return b.createdAt.localeCompare(a.createdAt);
  });

  const details = await Promise.all(
    prioritized.slice(0, maxBlocks).map((b) => blockRepo.getBlockDetail(b.id))
  );
  return details.filter((b): b is MatchBlockDetail => b !== null);
}

export function buildPersistentGameplayKnowledge(
  blocks: readonly MatchBlockDetail[]
): PersistentGameplayKnowledge {
  const totalExperiments = blocks.length;
  const finalizedExperiments = blocks.filter((b) => b.status === 'completed').length;
  const totalMatchesLogged = blocks.reduce((sum, b) => sum + b.summary.matchesPlayed, 0);
  const totalScreenshots = blocks.reduce((sum, b) => sum + b.screenshots.length, 0);
  const summaries = blocks.map(summarizeBlock);
  const withMatches = summaries.filter((s) => s.matchesPlayed > 0);
  const missingDataNotes: string[] = [];

  if (totalExperiments === 0) {
    missingDataNotes.push('No Formation Lab experiments have been logged yet.');
  } else if (finalizedExperiments === 0) {
    missingDataNotes.push(
      'No 10/10 finalized experiments yet — insights rely on in-progress match samples.'
    );
  }
  if (totalScreenshots === 0) {
    missingDataNotes.push(
      'No eFootball Analysis screenshots uploaded yet — command habits and division benchmarks cannot be evaluated.'
    );
  }

  // Preferred playstyle weighted by matches played
  const playstyleMatches = new Map<string, number>();
  for (const b of blocks) {
    const ps = b.teamTactics.teamPlaystyle;
    playstyleMatches.set(ps, (playstyleMatches.get(ps) ?? 0) + Math.max(1, b.summary.matchesPlayed));
  }
  const preferredPlaystyle =
    [...playstyleMatches.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  const ranked = [...withMatches].sort(
    (a, b) =>
      b.winRatePct - a.winRatePct ||
      (b.gfPerGame - b.gaPerGame) - (a.gfPerGame - a.gaPerGame) ||
      b.matchesPlayed - a.matchesPlayed
  );
  const bestExperiment = ranked[0] ?? null;
  const weakestExperiment = ranked.length > 1 ? ranked[ranked.length - 1] : null;

  // Cross-experiment recurring causes, patterns & position stats
  const concedeCauses = new Map<string, number>();
  const buildUpPatterns = new Map<string, number>();
  const concededExposureByCode = new Map<string, number>();
  const commandHabitNotes: string[] = [];

  const posAgg = new Map<
    string,
    {
      ratings: number[];
      goals: number;
      assists: number;
      momCount: number;
      players: Map<string, number[]>;
    }
  >();

  let totalRatingsLogged = 0;

  for (const b of blocks) {
    for (const m of b.matches) {
      for (const g of m.concededGoals ?? []) {
        if (g.concedeCause && g.concedeCause !== 'unknown') {
          concedeCauses.set(g.concedeCause, (concedeCauses.get(g.concedeCause) ?? 0) + 1);
        }
        for (const exposedCode of g.involvedPlayerCodes ?? []) {
          const upper = exposedCode.trim().toUpperCase();
          if (upper) {
            concededExposureByCode.set(upper, (concededExposureByCode.get(upper) ?? 0) + 1);
          }
        }
      }
      for (const g of m.scoredGoals ?? []) {
        if (g.buildUpPattern && g.buildUpPattern !== 'unknown') {
          buildUpPatterns.set(g.buildUpPattern, (buildUpPatterns.get(g.buildUpPattern) ?? 0) + 1);
        }
      }
      for (const r of m.playerRatings ?? []) {
        totalRatingsLogged += 1;
        const code = r.code.trim().toUpperCase();
        if (!code) continue;
        const entry = posAgg.get(code) ?? {
          ratings: [],
          goals: 0,
          assists: 0,
          momCount: 0,
          players: new Map<string, number[]>(),
        };
        entry.ratings.push(r.rating);
        entry.goals += r.goals ?? 0;
        entry.assists += r.assists ?? 0;
        entry.momCount += r.isMom ? 1 : 0;
        if (r.playerName?.trim()) {
          const pName = r.playerName.trim();
          const list = entry.players.get(pName) ?? [];
          list.push(r.rating);
          entry.players.set(pName, list);
        }
        posAgg.set(code, entry);
      }
    }

    for (const shot of b.screenshots) {
      if (shot.screenType === 'special_controls' && shot.entries.length > 0) {
        const summaryParts = shot.entries
          .filter((e) => e.value !== null && e.value !== '')
          .slice(0, 4)
          .map(
            (e) =>
              `${e.label}: ${e.value}${e.unit ?? ''}${e.divisionComparison ? ` (${e.divisionComparison})` : ''}`
          );
        if (summaryParts.length > 0) {
          commandHabitNotes.push(`${b.name} — ${summaryParts.join(', ')}`);
        }
      }
    }
  }

  if (totalMatchesLogged > 0 && totalRatingsLogged === 0) {
    missingDataNotes.push(
      'Individual player match ratings have not been logged yet — position upgrade priority relies on scoreline & zone trends.'
    );
  }

  const positionInsights: PositionPerformanceInsight[] = [...posAgg.entries()]
    .map(([code, data]) => {
      const avg =
        data.ratings.length > 0
          ? roundTo(data.ratings.reduce((s, v) => s + v, 0) / data.ratings.length, 2)
          : null;
      const vol = stdDev(data.ratings);
      const exposed = concededExposureByCode.get(code) ?? 0;
      const status: PositionPerformanceInsight['status'] =
        data.ratings.length < 2
          ? 'insufficient_data'
          : avg !== null && avg >= 6.95
            ? 'strong'
            : avg !== null && avg < 6.2
              ? 'weak'
              : exposed >= 3
                ? 'weak'
                : 'solid';
      const topPlayers = [...data.players.entries()]
        .map(([name, ratings]) => ({
          name,
          avg: ratings.reduce((s, v) => s + v, 0) / ratings.length,
        }))
        .sort((a, b) => b.avg - a.avg)
        .slice(0, 2)
        .map((p) => `${p.name} (${p.avg.toFixed(2)})`);

      return {
        code,
        avgRating: avg,
        ratingVolatility: vol,
        appearances: data.ratings.length,
        goals: data.goals,
        assists: data.assists,
        momCount: data.momCount,
        concededExposure: exposed,
        status,
        topPlayers,
      };
    })
    .sort((a, b) => (a.avgRating ?? 99) - (b.avgRating ?? 99));

  const priorityUpgradePositions = positionInsights
    .filter((p) => p.status === 'weak' || (p.avgRating !== null && p.avgRating < 6.45) || p.concededExposure >= 2)
    .slice(0, 4)
    .map((p) => {
      const reasons: string[] = [];
      if (p.avgRating !== null && p.avgRating < 6.45) {
        reasons.push(`avg rating ${p.avgRating.toFixed(2)} across ${p.appearances} apps`);
      }
      if (p.concededExposure > 0) {
        reasons.push(`linked to ${p.concededExposure} conceded goal(s)`);
      }
      const severity: 'high' | 'medium' | 'low' =
        (p.avgRating !== null && p.avgRating < 6.0) || p.concededExposure >= 3
          ? 'high'
          : 'medium';
      return {
        code: p.code,
        reason: reasons.join(' · ') || 'Below-target positional consistency',
        severity,
        recommendedPlaystyles: recommendPlaystylesForPosition(p.code, concedeCauses),
      };
    });

  const recurringConcedeCauses = [...concedeCauses.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([cause, count]) => ({ cause, count }));

  const recurringBuildUpPatterns = [...buildUpPatterns.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([pattern, count]) => ({ pattern, count }));

  // Build confirmed vs experimental patterns strictly grounded in real counts
  const patterns: KnowledgePatternItem[] = [];
  const multiExpLevel: 'confirmed' | 'experimental' =
    withMatches.length >= 2 || totalMatchesLogged >= 8 ? 'confirmed' : 'experimental';

  if (bestExperiment) {
    patterns.push({
      id: 'best-block',
      title: `Top Performing Setup: ${bestExperiment.formationName}`,
      detail: `"${bestExperiment.blockName}" (${bestExperiment.teamPlaystyle}) delivered ${bestExperiment.record} (${bestExperiment.winRatePct}% win rate, ${bestExperiment.gfPerGame} GF/G vs ${bestExperiment.gaPerGame} GA/G across ${bestExperiment.matchesPlayed} matches).`,
      evidenceLevel: bestExperiment.matchesPlayed >= 8 ? 'confirmed' : 'experimental',
      category: 'formation',
    });
  }

  if (withMatches.length > 0) {
    const avgGa =
      withMatches.reduce((s, e) => s + e.gaPerGame * e.matchesPlayed, 0) /
      Math.max(1, totalMatchesLogged);
    const avgGf =
      withMatches.reduce((s, e) => s + e.gfPerGame * e.matchesPlayed, 0) /
      Math.max(1, totalMatchesLogged);
    if (avgGa >= 1.6) {
      patterns.push({
        id: 'high-concede-rate',
        title: 'Defensive Concession Rate Needs Tightening',
        detail: `Conceding ${avgGa.toFixed(2)} GA/match across ${totalMatchesLogged} logged matches${
          recurringConcedeCauses[0]
            ? ` (top recorded cause: ${recurringConcedeCauses[0].cause} ×${recurringConcedeCauses[0].count})`
            : ''
        }.`,
        evidenceLevel: multiExpLevel,
        category: 'weakness',
      });
    }
    if (avgGf >= 1.9) {
      patterns.push({
        id: 'strong-scoring-rate',
        title: 'Consistent Attacking Output',
        detail: `Scoring ${avgGf.toFixed(2)} GF/match across ${totalMatchesLogged} matches${
          recurringBuildUpPatterns[0]
            ? ` (primary build-up: ${recurringBuildUpPatterns[0].pattern} ×${recurringBuildUpPatterns[0].count})`
            : ''
        }.`,
        evidenceLevel: multiExpLevel,
        category: 'strength',
      });
    }
  }

  const strongestPos = positionInsights.find((p) => p.status === 'strong');
  if (strongestPos && strongestPos.avgRating !== null) {
    patterns.push({
      id: `strong-pos-${strongestPos.code}`,
      title: `Strongest Position: ${strongestPos.code}`,
      detail: `${strongestPos.code} averaged ${strongestPos.avgRating.toFixed(2)} across ${strongestPos.appearances} apps (${strongestPos.goals}G / ${strongestPos.assists}A).`,
      evidenceLevel: strongestPos.appearances >= 6 ? 'confirmed' : 'experimental',
      category: 'role',
    });
  }

  const weakestPos = positionInsights.find((p) => p.status === 'weak');
  if (weakestPos && weakestPos.avgRating !== null) {
    patterns.push({
      id: `weak-pos-${weakestPos.code}`,
      title: `Priority Weak Position: ${weakestPos.code}`,
      detail: `${weakestPos.code} averaged ${weakestPos.avgRating.toFixed(2)} across ${weakestPos.appearances} apps${
        weakestPos.concededExposure > 0
          ? ` and was linked to ${weakestPos.concededExposure} conceded goal(s)`
          : ''
      }.`,
      evidenceLevel: weakestPos.appearances >= 6 ? 'confirmed' : 'experimental',
      category: 'weakness',
    });
  }

  if (commandHabitNotes.length > 0) {
    patterns.push({
      id: 'command-habits',
      title: 'In-Game Command & Special Controls Tracked',
      detail: commandHabitNotes.slice(0, 2).join(' | '),
      evidenceLevel: commandHabitNotes.length >= 2 ? 'confirmed' : 'experimental',
      category: 'habit',
    });
  }

  return {
    totalExperiments,
    finalizedExperiments,
    totalMatchesLogged,
    totalScreenshots,
    preferredPlaystyle,
    bestExperiment,
    weakestExperiment,
    patterns,
    positionInsights,
    priorityUpgradePositions,
    recurringConcedeCauses,
    recurringBuildUpPatterns,
    commandHabitNotes: commandHabitNotes.slice(0, 4),
    recentExperiments: summaries.slice(0, 6),
    missingDataNotes,
  };
}

/** Efficiently pick only the top-K most relevant experiments for the active query & formation. */
export function selectRelevantExperiments(params: {
  blocks: readonly MatchBlockDetail[];
  formationName: string;
  question: string;
  limit?: number;
}): MatchBlockDetail[] {
  const { blocks, formationName, question, limit = 4 } = params;
  if (blocks.length <= limit) return [...blocks];

  const formNorm = normalizePlayerSearchText(formationName);
  const qNorm = normalizePlayerSearchText(question);

  const scored = blocks.map((b) => {
    let score = 0;
    if (b.status === 'completed') score += 4;
    if (b.latestAnalysis) score += 3;
    if (b.summary.matchesPlayed >= 8) score += 3;
    const bForm = normalizePlayerSearchText(b.formationName);
    if (formNorm && (bForm === formNorm || bForm.includes(formNorm) || formNorm.includes(bForm))) {
      score += 5;
    }
    if (qNorm.includes(normalizePlayerSearchText(b.name)) || qNorm.includes(bForm)) {
      score += 4;
    }
    // Check if any player name mentioned in question appears in this block
    if (qNorm.length >= 3) {
      const hasMentionedPlayer = b.players.some(
        (p) =>
          p.assignedPlayer?.name &&
          qNorm.includes(normalizePlayerSearchText(p.assignedPlayer.name))
      );
      if (hasMentionedPlayer) score += 5;
    }
    return { block: b, score };
  });

  return scored
    .sort(
      (a, b) =>
        b.score - a.score || b.block.createdAt.localeCompare(a.block.createdAt)
    )
    .slice(0, limit)
    .map((item) => item.block);
}

export function formatKnowledgeForPrompt(
  knowledge: PersistentGameplayKnowledge,
  relevantBlocks: readonly MatchBlockDetail[]
): string {
  const lines: string[] = [
    `HISTORICAL COVERAGE: ${knowledge.totalExperiments} experiments (${knowledge.finalizedExperiments} finalized 10/10), ${knowledge.totalMatchesLogged} matches logged, ${knowledge.totalScreenshots} Analysis screenshots. Preferred playstyle: ${knowledge.preferredPlaystyle ?? 'Not yet established'}.`,
  ];

  if (knowledge.patterns.length > 0) {
    lines.push(
      'CROSS-EXPERIMENT PATTERNS (DISTINGUISH CONFIRMED VS EXPERIMENTAL):\n' +
        knowledge.patterns
          .map((p) => `  - [${p.evidenceLevel.toUpperCase()}] ${p.title}: ${p.detail}`)
          .join('\n')
    );
  }

  if (knowledge.priorityUpgradePositions.length > 0) {
    lines.push(
      'PRIORITY UPGRADE POSITIONS:\n' +
        knowledge.priorityUpgradePositions
          .map(
            (u) =>
              `  - ${u.code} (${u.severity.toUpperCase()}): ${u.reason} | Target Playstyles: ${u.recommendedPlaystyles.join(', ')}`
          )
          .join('\n')
    );
  }

  if (knowledge.recurringConcedeCauses.length > 0) {
    lines.push(
      `RECURRING CONCEDE CAUSES: ${knowledge.recurringConcedeCauses.map((c) => `${c.cause}×${c.count}`).join(', ')}`
    );
  }
  if (knowledge.recurringBuildUpPatterns.length > 0) {
    lines.push(
      `RECURRING BUILD-UP PATTERNS: ${knowledge.recurringBuildUpPatterns.map((p) => `${p.pattern}×${p.count}`).join(', ')}`
    );
  }
  if (knowledge.commandHabitNotes.length > 0) {
    lines.push(`SPECIAL CONTROLS / COMMAND HABITS: ${knowledge.commandHabitNotes.join(' || ')}`);
  }

  if (relevantBlocks.length > 0) {
    const expLines = relevantBlocks.map((b) => {
      const s = b.summary;
      const reportHint = b.latestAnalysis?.summary ? ` | Report: "${b.latestAnalysis.summary.slice(0, 180)}"` : '';
      return `  - "${b.name}" (${b.formationName}, ${b.teamTactics.teamPlaystyle}, ${b.status}): ${s.wins}W-${s.draws}D-${s.losses}L (${s.winRatePct}%), GF=${s.goalsFor}/GA=${s.goalsAgainst}, Poss=${s.avgPossessionPct ?? 'n/a'}%, PassAcc=${s.avgPassAccuracyPct ?? 'n/a'}%, AvgRtg=${s.avgRating ?? 'n/a'}${reportHint}`;
    });
    lines.push(`MOST RELEVANT EXPERIMENTS (${relevantBlocks.length}):\n${expLines.join('\n')}`);
  }

  if (knowledge.missingDataNotes.length > 0) {
    lines.push(`DATA GAPS: ${knowledge.missingDataNotes.join(' | ')}`);
  }

  return lines.join('\n\n');
}
