import type { ServerConfig } from '../config.js';
import { aiAnalysisResponseSchema } from '../domain/schemas.js';
import { computeZoneOccupancy } from '../domain/tactics.js';
import type {
  ClubTacticalReport,
  MatchBlockDetail,
  PlayerSlot,
  SixPartRecommendation,
  ZoneRecommendation,
} from '../domain/types.js';
import { getZoneById } from '../domain/zones.js';
import type { ScreenshotStorageService } from './screenshotStorageService.js';

export interface AnalysisGenerationResult {
  provider: 'gemini' | 'heuristic';
  isPreliminary: boolean;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  zoneRecommendations: ZoneRecommendation[];
  structuredReport: ClubTacticalReport;
}

interface ScreenshotFileRef {
  slotIndex: number;
  storagePath: string;
  mimeType: string;
  originalFilename: string;
}

function summarizePlayers(players: readonly PlayerSlot[]): string {
  return players
    .map((p) => {
      const zone = p.zoneId ? getZoneById(p.zoneId) : null;
      const inst = (p.instructions ?? []).length > 0 ? ` [${(p.instructions ?? []).join(', ')}]` : '';
      return `${p.code}@Z${zone?.id ?? '?'}${inst}`;
    })
    .join(', ');
}

function buildConfirmedStats(block: MatchBlockDetail): string[] {
  const { summary, screenshots } = block;
  const stats: string[] = [
    `Matches Recorded: ${summary.matchesPlayed}/${block.targetMatches} (${summary.wins}W-${summary.draws}D-${summary.losses}L, ${summary.winRatePct}% win rate, ${summary.wins * 3 + summary.draws} pts).`,
    `Goals Record: ${summary.goalsFor} scored / ${summary.goalsAgainst} conceded (GD ${summary.goalDifference >= 0 ? '+' : ''}${summary.goalDifference}).`,
  ];

  if (summary.avgPossessionPct !== null) {
    stats.push(`Average Possession: ${summary.avgPossessionPct}%.`);
  }
  if (summary.avgShots !== null) {
    stats.push(
      `Shooting Output: ${summary.avgShots} shots/match (${summary.avgShotsOnTarget ?? 'n/a'} on target, ${summary.shotConversionPct ?? 'n/a'}% conversion).`
    );
  }
  if (summary.avgPassAccuracyPct !== null || summary.avgTotalPasses !== null) {
    stats.push(
      `Passing Profile: ${summary.avgTotalPasses ?? 'n/a'} avg passes, ${summary.avgPassAccuracyPct ?? 'n/a'}% accuracy.`
    );
  }
  if (
    summary.avgTackles !== null ||
    summary.avgInterceptions !== null ||
    summary.avgClearances !== null
  ) {
    stats.push(
      `Defensive Actions/Match: ${summary.avgTackles ?? 'n/a'} tackles, ${summary.avgInterceptions ?? 'n/a'} interceptions, ${summary.avgClearances ?? 'n/a'} clearances.`
    );
  }
  if (summary.avgRating !== null) {
    stats.push(`Average Squad Rating: ${summary.avgRating}.`);
  }
  if (summary.topScoredZones.length > 0) {
    stats.push(
      `Top Scoring Zones: ${summary.topScoredZones
        .slice(0, 3)
        .map((z) => `Z${z.zoneId} (${z.zoneName}: ${z.count})`)
        .join(', ')}.`
    );
  }
  if (summary.topConcededZones.length > 0) {
    stats.push(
      `Top Conceded Zones: ${summary.topConcededZones
        .slice(0, 3)
        .map((z) => `Z${z.zoneId} (${z.zoneName}: ${z.count})`)
        .join(', ')}.`
    );
  }
  const confirmedScreens = screenshots.filter((s) => s.userConfirmed).length;
  if (screenshots.length > 0) {
    stats.push(`Screenshots Attached: ${screenshots.length}/6 (${confirmedScreens} verified).`);
  }

  return stats;
}

function buildUserObservations(block: MatchBlockDetail): string[] {
  const observations: string[] = [];
  if (block.notes.trim()) {
    observations.push(`Experiment Hypothesis: "${block.notes.trim()}"`);
  }
  for (const match of block.matches) {
    if (match.notes.trim()) {
      observations.push(`Match ${match.matchNumber} (vs ${match.opponent}): "${match.notes.trim()}"`);
    }
    for (const p of match.playerRatings) {
      if (p.observation?.trim()) {
        observations.push(`M${match.matchNumber} ${p.code}: "${p.observation.trim()}"`);
      }
    }
  }
  if (observations.length === 0) {
    observations.push('No written match observations were entered during this block.');
  }
  return observations;
}

function buildMissingWarnings(block: MatchBlockDetail): string[] {
  const warnings: string[] = [];
  const { summary, matches, screenshots } = block;
  if (summary.matchesPlayed < block.targetMatches) {
    warnings.push(
      `Incomplete sample: ${summary.matchesPlayed}/${block.targetMatches} matches played. Preliminary trends carry higher variance until 10/10 completion.`
    );
  }
  if (summary.avgPossessionPct === null) {
    warnings.push('Possession % was not logged across matches.');
  }
  if (summary.avgShots === null) {
    warnings.push('Shot volume and shots-on-target metrics were not logged.');
  }
  if (summary.avgTackles === null && summary.avgInterceptions === null) {
    warnings.push('Defensive volume (tackles/interceptions/clearances) was omitted.');
  }
  const unresolvedDiscrepancies = screenshots.reduce((sum, s) => sum + s.discrepancies.length, 0);
  if (unresolvedDiscrepancies > 0) {
    warnings.push(
      `${unresolvedDiscrepancies} discrepancy alert(s) detected between uploaded screenshots and manual match logs.`
    );
  }
  const unconfirmedScreens = screenshots.filter((s) => !s.userConfirmed).length;
  if (screenshots.length > 0 && unconfirmedScreens > 0) {
    warnings.push(`${unconfirmedScreens} uploaded screenshot(s) await user confirmation.`);
  }
  if (matches.some((m) => m.goalsAgainst > 0 && m.concededGoals.length === 0)) {
    warnings.push('Some conceded goals lack 20-zone origin annotations.');
  }
  return warnings;
}

function buildStructuredHeuristic(params: {
  block: MatchBlockDetail;
  screenshotCount: number;
  isPreliminary: boolean;
  focus?: string;
}): AnalysisGenerationResult {
  const { block, screenshotCount, isPreliminary, focus } = params;
  const { summary, tacticalBreakdown, players, previousComparison, teamTactics, matches } = block;
  const { countsByZone } = computeZoneOccupancy(players);

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const keyTacticalProblems: string[] = [];
  const zoneRecommendations: ZoneRecommendation[] = [];
  const recommendations: SixPartRecommendation[] = [];

  const matchesPlayed = summary.matchesPlayed;
  const gfPerGame = matchesPlayed > 0 ? summary.goalsFor / matchesPlayed : 0;
  const gaPerGame = matchesPlayed > 0 ? summary.goalsAgainst / matchesPlayed : 0;

  if (summary.winRatePct >= 60) {
    strengths.push(
      `Strong ${summary.winRatePct}% win rate across ${matchesPlayed} matches (${summary.wins}W-${summary.draws}D-${summary.losses}L) using ${teamTactics.teamPlaystyle}.`
    );
  } else if (matchesPlayed > 0) {
    weaknesses.push(
      `Win rate is ${summary.winRatePct}% across ${matchesPlayed} matches (${summary.wins}W-${summary.draws}D-${summary.losses}L).`
    );
  }

  if (gfPerGame >= 2) {
    strengths.push(`Productive attack averaging ${gfPerGame.toFixed(2)} goals per match.`);
  } else if (matchesPlayed > 0 && gfPerGame < 1.3) {
    weaknesses.push(
      `Below-par scoring rate (${gfPerGame.toFixed(2)} goals/game); progression into Zones 13–15 needs support.`
    );
    keyTacticalProblems.push(
      `Final-third conversion yielded only ${summary.goalsFor} goals across ${matchesPlayed} match(es).`
    );
  }

  if (gaPerGame > 1.4) {
    weaknesses.push(
      `Conceding ${gaPerGame.toFixed(2)} goals per match exposes rest-defense gaps in transitions.`
    );
    keyTacticalProblems.push(
      `Defensive structure conceded ${gaPerGame.toFixed(2)} GA/match with line ${teamTactics.defensiveLine}/10.`
    );
  } else if (matchesPlayed > 0) {
    strengths.push(`Solid defensive platform allowing ${gaPerGame.toFixed(2)} goals per match.`);
  }

  if (previousComparison) {
    const winSign = previousComparison.winRateDelta >= 0 ? '+' : '';
    const gaSign = previousComparison.goalsAgainstPerGameDelta >= 0 ? '+' : '';
    if (previousComparison.winRateDelta >= 0) {
      strengths.push(
        `Win rate changed by ${winSign}${previousComparison.winRateDelta}% vs "${previousComparison.previousBlockName}" (${previousComparison.previousFormationName}).`
      );
    } else {
      weaknesses.push(
        `Win rate fell by ${previousComparison.winRateDelta}% compared to "${previousComparison.previousBlockName}".`
      );
    }
    if (previousComparison.goalsAgainstPerGameDelta > 0.2) {
      weaknesses.push(
        `Conceded ${gaSign}${previousComparison.goalsAgainstPerGameDelta} more goals/game than the baseline block.`
      );
    }
  }

  const topConceded = summary.topConcededZones[0];
  if (topConceded) {
    const zone = getZoneById(topConceded.zoneId);
    weaknesses.push(
      `${topConceded.count} conceded goal(s) originated in Zone ${topConceded.zoneId} (${topConceded.zoneName}).`
    );
    keyTacticalProblems.push(
      `Repeated opponent breakthroughs through Zone ${topConceded.zoneId} (${topConceded.zoneName}).`
    );
    if (zone) {
      const isPivotOrHalfSpace = zone.id >= 6 && zone.id <= 8;
      const suggestedAdjustment = isPivotOrHalfSpace
        ? 'Assign a dedicated Anchor Man DMF or Defensive fullback instruction to shield Zones 6–8 in defensive transition.'
        : `Tighten defensive cover in ${zone.channel} and add Tight Marking / Interception skills.`;
      const recommendedRoles = isPivotOrHalfSpace ? ['DMF', 'CMF'] : [zone.position.code];

      zoneRecommendations.push({
        priority: 'high',
        targetZoneId: zone.id,
        targetZoneName: zone.name,
        currentIssue: `${topConceded.count} goals conceded through Zone ${zone.id} (${zone.name}).`,
        suggestedAdjustment,
        recommendedRoles,
      });

      recommendations.push({
        priority: 'high',
        title: `Reinforce Zone ${zone.id} (${zone.name})`,
        whatToChange: suggestedAdjustment,
        whyNeeded: `${topConceded.count} of ${summary.goalsAgainst} conceded goals traced back to Zone ${zone.id}.`,
        supportingEvidence: `Confirmed Conceded Zone Map: Z${zone.id} logged ${topConceded.count} breach(es); overall GA/game is ${gaPerGame.toFixed(2)}.`,
        affectedPlayersAndZones: `Players covering ${zone.channel} (Zone ${zone.id})`,
        expectedUpside: 'Reduces transition vulnerability and central cutbacks before shots materialize.',
        potentialTradeOff: 'Lower forward numbers in transition when an extra defender holds deeper cover.',
        targetZoneId: zone.id,
        targetZoneName: zone.name,
        recommendedRoles,
        addInstruction: isPivotOrHalfSpace ? 'Defensive' : 'Tight Marking',
      });
    }
  }

  if (tacticalBreakdown.pivot === 0 && (countsByZone[7] ?? 0) === 0) {
    keyTacticalProblems.push('Zone 7 (Central Pivot) has zero assigned midfield screen.');
    zoneRecommendations.push({
      priority: 'high',
      targetZoneId: 7,
      targetZoneName: 'Central Pivot Zone',
      currentIssue: 'No dedicated Pivot (DMF) occupies Zone 7 to shield the back line.',
      suggestedAdjustment:
        'Drop one central midfielder into Zone 7 as an Anchor Man or Deep Line DMF for rest defense.',
      recommendedRoles: ['DMF'],
    });
    recommendations.push({
      priority: 'high',
      title: 'Establish a Zone 7 Anchor Pivot',
      whatToChange: 'Reposition one CMF into Zone 7 as an Anchor Man DMF with Anchored or Deep Line.',
      whyNeeded: 'Leaving Zone 7 vacant invites opponents straight at your CBs between the lines.',
      supportingEvidence: `Confirmed Squad Shape: pivot = ${tacticalBreakdown.pivot}, Zone 7 occupancy = 0.`,
      affectedPlayersAndZones: 'Central Midfield slot #6/#7 → Zone 7 (Central Pivot Zone)',
      expectedUpside: 'Stabilizes first-phase build-up and cuts counterattacks through Zone 14.',
      potentialTradeOff: 'Slightly fewer late runs into the penalty box during slow positional attacks.',
      targetZoneId: 7,
      targetZoneName: 'Central Pivot Zone',
      recommendedRoles: ['DMF'],
      addInstruction: 'Anchored',
    });
  }

  const halfSpaceCount = (countsByZone[13] ?? 0) + (countsByZone[14] ?? 0) + (countsByZone[15] ?? 0);
  if (halfSpaceCount === 0) {
    zoneRecommendations.push({
      priority: 'medium',
      targetZoneId: 14,
      targetZoneName: 'Central Attacking Zone (Zone 14)',
      currentIssue: 'Attacking half-spaces (Zones 13/15) and Zone 14 lack a dedicated playmaker.',
      suggestedAdjustment:
        'Move a midfielder or SS into Zone 13, 14, or 15 (Hole Player / Creative Playmaker).',
      recommendedRoles: ['AMF', 'CMF', 'SS'],
    });
    recommendations.push({
      priority: 'medium',
      title: 'Populate Attacking Half-Spaces / Zone 14',
      whatToChange: 'Advance an AMF or inverting winger into Zones 13–15 with Offensive or Invert Inside.',
      whyNeeded: 'Central zone support bridges build-up to your striker line (Zones 18–20).',
      supportingEvidence: `Confirmed 20-Zone Occupancy: Zones 13, 14, and 15 count = ${halfSpaceCount}.`,
      affectedPlayersAndZones: 'Advanced MF / Wing slots → Zones 13, 14, 15',
      expectedUpside: 'Increases through-ball lanes and combination triangles around Zone 14.',
      potentialTradeOff: 'Higher stamina load on attacking midfielders during pressing phases.',
      targetZoneId: 14,
      targetZoneName: 'Central Attacking Zone (Zone 14)',
      recommendedRoles: ['AMF', 'CMF', 'SS'],
      addInstruction: 'Offensive',
    });
  }

  if (zoneRecommendations.length === 0) {
    const bestScored = summary.topScoredZones[0];
    const targetZone = getZoneById(bestScored?.zoneId ?? 14)!;
    zoneRecommendations.push({
      priority: 'low',
      targetZoneId: targetZone.id,
      targetZoneName: targetZone.name,
      currentIssue: `Balanced squad shape (${tacticalBreakdown.defenders.total}-${tacticalBreakdown.pivot + tacticalBreakdown.midfielders.total}-${tacticalBreakdown.wingers.total + tacticalBreakdown.forwards.total}).`,
      suggestedAdjustment: `Continue overloading ${targetZone.name} with One-touch Pass and Through Passing links.`,
      recommendedRoles: [targetZone.position.code],
    });
    recommendations.push({
      priority: 'low',
      title: `Double Down on Productive Zone ${targetZone.id}`,
      whatToChange: `Clone to next version and refine skill combos around ${targetZone.name}.`,
      whyNeeded: `${targetZone.name} shows the strongest offensive return without glaring structural leaks.`,
      supportingEvidence: `Confirmed Top Scoring Zone: Z${targetZone.id} (${bestScored?.count ?? 0} goals); ${summary.winRatePct}% win rate.`,
      affectedPlayersAndZones: `${targetZone.position.code} · Zone ${targetZone.id} (${targetZone.name})`,
      expectedUpside: 'Marginal gains in final-third efficiency while preserving defensive balance.',
      potentialTradeOff: 'Over-focusing one channel can become predictable against low blocks.',
      targetZoneId: targetZone.id,
      targetZoneName: targetZone.name,
      recommendedRoles: [targetZone.position.code],
    });
  }

  if (strengths.length === 0) {
    strengths.push(
      `Formation "${block.formationName}" (${teamTactics.teamPlaystyle}) tracks ${players.length} assigned roles across the 20-zone grid.`
    );
  }
  if (weaknesses.length === 0) {
    weaknesses.push(
      matchesPlayed < block.targetMatches
        ? `Only ${matchesPlayed}/${block.targetMatches} matches logged; full 10-match completion needed for statistical certainty.`
        : 'No acute weaknesses flagged in logged metrics; iterate small instruction refinements next block.'
    );
  }
  if (keyTacticalProblems.length === 0) {
    keyTacticalProblems.push(
      matchesPlayed < block.targetMatches
        ? 'Insufficient match sample for definitive structural failure diagnosis.'
        : 'Minor chance-quality variance between winning and non-winning matches.'
    );
  }

  const confirmedStats = buildConfirmedStats(block);
  const userObservations = buildUserObservations(block);
  const missingDataWarnings = buildMissingWarnings(block);

  const aiInferences: string[] = [
    `Hypothesis (Correlation vs Causation): With ${teamTactics.teamPlaystyle} (Press ${teamTactics.pressingIntensity}/10, Line ${teamTactics.defensiveLine}/10), defensive exposure aligns with ${topConceded ? `breaches in Zone ${topConceded.zoneId}` : 'transitional spacing'}. Confirm across match footage before locking permanent changes.`,
    `Hypothesis: Offensive generation concentrates around ${summary.topScoredZones[0] ? `Zone ${summary.topScoredZones[0].zoneId} (${summary.topScoredZones[0].zoneName})` : 'central attacking corridors'}; verify whether opponent deep blocks forced low-xG shots.`,
  ];

  // Player review summary from individual logs
  const playerAgg = new Map<string, { sum: number; count: number; goals: number; assists: number }>();
  for (const m of matches) {
    for (const p of m.playerRatings) {
      const cur = playerAgg.get(p.code) ?? { sum: 0, count: 0, goals: 0, assists: 0 };
      cur.sum += p.rating;
      cur.count += 1;
      cur.goals += p.goals ?? 0;
      cur.assists += p.assists ?? 0;
      playerAgg.set(p.code, cur);
    }
  }
  const rankedPlayers = [...playerAgg.entries()]
    .map(([code, data]) => ({ code, avg: data.sum / data.count, goals: data.goals, assists: data.assists }))
    .sort((a, b) => b.avg - a.avg);

  const playerReviewText =
    rankedPlayers.length > 0
      ? `Top rated performers across logged player grades: ${rankedPlayers
          .slice(0, 3)
          .map((p) => `${p.code} (${p.avg.toFixed(2)} avg, ${p.goals}G/${p.assists}A)`)
          .join(', ')}.${
          rankedPlayers.length > 3
            ? ` Lowest average rating: ${rankedPlayers[rankedPlayers.length - 1].code} (${rankedPlayers[rankedPlayers.length - 1].avg.toFixed(2)}).`
            : ''
        }`
      : `Individual per-player match ratings were not detailed (${summary.avgRating !== null ? `team avg ${summary.avgRating}` : 'no rating data'}).`;

  const screenshotNote =
    screenshotCount > 0 ? ` ${screenshotCount}/6 screenshot(s) attached.` : '';
  const focusNote = focus ? ` Focus requested: "${focus}".` : '';
  const prefix = isPreliminary ? '[INTERIM PREVIEW] ' : '';
  const execSummary = `${prefix}Evaluated "${block.name}" (${block.formationName} · ${teamTactics.teamPlaystyle}) over ${matchesPlayed}/${block.targetMatches} matches: ${summary.wins}W-${summary.draws}D-${summary.losses}L (${summary.winRatePct}% win rate), ${summary.goalsFor} GF / ${summary.goalsAgainst} GA.${screenshotNote}${focusNote}`;

  const structuredReport: ClubTacticalReport = {
    isPreliminary,
    evidence: {
      confirmedStats,
      userObservations,
      aiInferences,
      missingDataWarnings,
    },
    sections: {
      executiveSummary: execSummary,
      formationOverview: `${block.formationName} running ${teamTactics.teamPlaystyle} (${teamTactics.buildUpApproach}, ${teamTactics.attackingApproach}, ${teamTactics.defensiveApproach}, Press ${teamTactics.pressingIntensity}/10, Line ${teamTactics.defensiveLine}/10, Width ${teamTactics.width}/10). Layout: ${summarizePlayers(players)}.`,
      tenMatchResultsAnalysis: `Played ${matchesPlayed}/${block.targetMatches} matches yielding ${summary.wins * 3 + summary.draws} points (${summary.wins}W, ${summary.draws}D, ${summary.losses}L; ${summary.winRatePct}% win rate). Average data completeness: ${summary.avgCompletenessPct}%.`,
      attackingPerformance: `Scored ${summary.goalsFor} goals (${gfPerGame.toFixed(2)}/match). Shots avg: ${summary.avgShots ?? 'not logged'} (SOT avg: ${summary.avgShotsOnTarget ?? 'n/a'}, conversion: ${summary.shotConversionPct !== null ? `${summary.shotConversionPct}%` : 'n/a'}).`,
      defensivePerformance: `Conceded ${summary.goalsAgainst} goals (${gaPerGame.toFixed(2)}/match). Defensive actions avg: ${summary.avgTackles ?? 'n/a'} tackles, ${summary.avgInterceptions ?? 'n/a'} interceptions, ${summary.avgClearances ?? 'n/a'} clearances.`,
      positionalPlay20ZoneAnalysis: `Occupied zones: ${Object.entries(countsByZone)
        .filter(([, count]) => count > 0)
        .map(([z, count]) => `Z${z}(${count})`)
        .join(', ')}. ${summary.topScoredZones.length > 0 ? `Primary scoring outlet: Z${summary.topScoredZones[0].zoneId} (${summary.topScoredZones[0].zoneName}).` : 'Log goal-origin zones to sharpen channel heatmaps.'}`,
      playerPerformanceReview: playerReviewText,
      goalsScoredAndConcededAnalysis: `Scored zone frequency: ${
        summary.topScoredZones.map((z) => `Z${z.zoneId} x${z.count}`).join(', ') || 'none recorded'
      }. Conceded zone frequency: ${
        summary.topConcededZones.map((z) => `Z${z.zoneId} x${z.count}`).join(', ') || 'none recorded'
      }.`,
      experimentComparisonSummary: previousComparison
        ? `Compared to "${previousComparison.previousBlockName}" (${previousComparison.previousFormationName}): Win Rate ${previousComparison.winRateDelta >= 0 ? '+' : ''}${previousComparison.winRateDelta}%, GF/G ${previousComparison.goalsForPerGameDelta >= 0 ? '+' : ''}${previousComparison.goalsForPerGameDelta}, GA/G ${previousComparison.goalsAgainstPerGameDelta >= 0 ? '+' : ''}${previousComparison.goalsAgainstPerGameDelta}.`
        : 'No prior experiment block selected as baseline for delta benchmarking.',
      strengths,
      weaknesses,
      keyTacticalProblems,
      suggestedNextExperiment:
        recommendations[0]?.title
          ? `Clone "${block.formationName}" into next version, apply "${recommendations[0].title}" (${recommendations[0].whatToChange}), and run another 10-match verification block.`
          : 'Clone formation to v2 and adjust midfield pivot coverage.',
      overallVerdict:
        isPreliminary
          ? `Preliminary check (${matchesPlayed}/${block.targetMatches} matches): complete all ${block.targetMatches} fixtures before finalizing permanent tactical overhauls.`
          : summary.winRatePct >= 60 && gaPerGame <= 1.2
            ? 'Effective tactical setup ready for incremental micro-optimizations in the next 10-match block.'
            : 'Functional foundation with identifiable structural leaks—apply the top high-priority recommendation in a cloned v2 block.',
    },
    recommendations,
  };

  return {
    provider: 'heuristic',
    isPreliminary,
    summary: execSummary,
    strengths,
    weaknesses,
    zoneRecommendations,
    structuredReport,
  };
}

export async function generateTacticalAnalysis(params: {
  block: MatchBlockDetail;
  screenshotFiles: ScreenshotFileRef[];
  storageService: ScreenshotStorageService;
  config: ServerConfig;
  focus?: string;
  preliminary?: boolean;
}): Promise<AnalysisGenerationResult> {
  const { block, screenshotFiles, storageService, config, focus, preliminary = false } = params;
  const fallback = buildStructuredHeuristic({
    block,
    screenshotCount: screenshotFiles.length,
    isPreliminary: preliminary,
    focus,
  });

  if (!config.geminiApiKey) {
    return fallback;
  }

  try {
    const parts: Array<Record<string, unknown>> = [];
    const { countsByZone } = computeZoneOccupancy(block.players);

    const prompt = [
      'You are PitchLab AI, an elite football/eFootball club tactical analyst.',
      'Produce a strict JSON 14-section Club Tactical Report & 6-part Evidence-Backed Recommendations.',
      'EVIDENCE PROVENANCE RULES (CRITICAL):',
      '1. Never invent missing stats. Cite ONLY recorded numbers in confirmedStats.',
      '2. Put written match/player notes strictly in userObservations.',
      '3. Mark interpretations and correlation-vs-causation notes in aiInferences.',
      '4. List unlogged fields or unresolved screenshot discrepancies in missingDataWarnings.',
      preliminary
        ? 'NOTE: This is an INTERIM PRELIMINARY PREVIEW before 10/10 completion — explicitly caution against premature overhauls.'
        : 'This is a COMPLETED 10/10 evaluation.',
      '',
      `Block: ${block.name} (${block.summary.matchesPlayed}/${block.targetMatches} matches)`,
      `Formation: ${block.formationName}`,
      `Team Tactics: ${JSON.stringify(block.teamTactics)}`,
      `Players & Individual Instructions: ${JSON.stringify(block.players)}`,
      `20-Zone Occupancy Counts: ${JSON.stringify(countsByZone)}`,
      `Block Summary: ${JSON.stringify(block.summary)}`,
      `Previous Block Comparison: ${JSON.stringify(block.previousComparison)}`,
      `Logged Matches: ${JSON.stringify(block.matches)}`,
      `Verified Screenshots Metadata: ${JSON.stringify(block.screenshots)}`,
      focus ? `User Focus: ${focus}` : '',
      '',
      'Return strict JSON with top-level keys:',
      '{ summary: string, strengths: string[], weaknesses: string[], zoneRecommendations: [{ priority, targetZoneId, targetZoneName, currentIssue, suggestedAdjustment, recommendedRoles }], structuredReport: { isPreliminary: boolean, evidence: { confirmedStats, userObservations, aiInferences, missingDataWarnings }, sections: { executiveSummary, formationOverview, tenMatchResultsAnalysis, attackingPerformance, defensivePerformance, positionalPlay20ZoneAnalysis, playerPerformanceReview, goalsScoredAndConcededAnalysis, experimentComparisonSummary, strengths, weaknesses, keyTacticalProblems, suggestedNextExperiment, overallVerdict }, recommendations: [{ priority, title, whatToChange, whyNeeded, supportingEvidence, affectedPlayersAndZones, expectedUpside, potentialTradeOff, targetZoneId, targetZoneName, recommendedRoles, addInstruction? }] } }.',
    ]
      .filter(Boolean)
      .join('\n');

    parts.push({ text: prompt });

    for (const file of screenshotFiles.slice(0, 6)) {
      const bytes = await storageService.readScreenshot(file.storagePath);
      parts.push({
        inlineData: {
          mimeType: file.mimeType,
          data: bytes.toString('base64'),
        },
      });
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.geminiModel
    )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.25,
        },
      }),
    });

    if (!response.ok) {
      return fallback;
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return fallback;
    }

    const parsed = aiAnalysisResponseSchema.safeParse(JSON.parse(rawText));
    if (!parsed.success) {
      return fallback;
    }

    return {
      provider: 'gemini',
      isPreliminary: preliminary,
      summary: parsed.data.summary,
      strengths: parsed.data.strengths,
      weaknesses: parsed.data.weaknesses,
      zoneRecommendations: parsed.data.zoneRecommendations,
      structuredReport: parsed.data.structuredReport ?? fallback.structuredReport,
    };
  } catch {
    return fallback;
  }
}
