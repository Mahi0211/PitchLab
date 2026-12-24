import { z } from 'zod';
import type { ServerConfig } from '../config.js';
import { computeZoneOccupancy } from '../domain/tactics.js';
import type {
  BlockScreenshotRecord,
  ClubTacticalReport,
  MatchBlockDetail,
  MatchBreakdownItem,
  PlayerSlot,
  PriorityRecommendation,
  ScorecardCategory,
  SixPartRecommendation,
  ZoneRecommendation,
} from '../domain/types.js';
import { getZoneById } from '../domain/zones.js';
import { callGeminiGenerateContent, extractGeminiJson } from './geminiClient.js';
import type { ScreenshotStorageService } from './screenshotStorageService.js';

export const DEFAULT_ANALYST_PROMPT = `Act as an Elite eFootball Tactical Analyst, Football Data Scientist & Competitive Gameplay Coach.

Your mission is to synthesize ALL datasets in this experiment into an executive, scannable, insight-first tactical coaching report:
1. Locked Formation, 20-Zone coordinates, Fluid Formation (Attacking vs. Defending shapes), starters & 12 bench players (Attacking + Defending Playstyles), and Individual Instructions.
2. 10-Match Results & Telemetry (W/D/L early-vs-late trajectory, opponent formation & playstyle, full match stats, per-position match ratings/consistency, sub minutes, mid-match switches, short observations, plus Goal Build-Up origins & Concede Causes).
3. Extracted eFootball Analysis screenshots (Dribbling, Defending, Shooting, Goal Type, Passing, Special Controls) compared against Div. 4/3/2/1 benchmarks.

Strict presentation & reasoning rules:
- NEVER parrot raw M1-M10 scoreboards, full roster lists, or raw screenshot percentages the user already entered. Cite specific figures ONLY inside causal insights explaining WHY results happened, WHICH positions delivered consistently vs. leaked, WHAT improved, and WHAT to change next.
- Evaluate Position Priority & Consistency from logged player ratings and G/A/KP/Def contributions, and connect Individual Instructions + short observations to Goal Build-Up and Concede Causes.
- Suggest concrete improvements using BOTH existing squad roles/Fluid shifts AND external player playstyle profiles (Attacking + Defending).
- Separate confirmed measurements from hypotheses, treat "unknown" goal causes or unrecorded stats honestly without inventing values, and output clean, structured Markdown.`;

const optStr = z.union([z.string(), z.null(), z.undefined()]).transform((v) =>
  typeof v === 'string' && v.trim() ? v.trim() : undefined
);

const optStrArr = z
  .union([z.array(z.string()), z.null(), z.undefined()])
  .transform((arr) =>
    Array.isArray(arr) ? arr.map((s) => s.trim()).filter(Boolean) : undefined
  );

const flexGeminiResponseSchema = z.object({
  customPromptResponse: optStr,
  summary: optStr,
  strengths: optStrArr,
  weaknesses: optStrArr,
  keyTacticalProblems: optStrArr,
  aiInferences: optStrArr,
  sections: z
    .object({
      executiveSummary: optStr,
      formationOverview: optStr,
      tenMatchResultsAnalysis: optStr,
      screenshotExtractionSummary: optStr,
      attackingPerformance: optStr,
      defensivePerformance: optStr,
      midfieldPerformanceAnalysis: optStr,
      specialControlsAndHabitsAnalysis: optStr,
      positionalPlay20ZoneAnalysis: optStr,
      playerPerformanceReview: optStr,
      goalsScoredAndConcededAnalysis: optStr,
      experimentComparisonSummary: optStr,
      suggestedNextExperiment: optStr,
      overallVerdict: optStr,
    })
    .nullish(),
  scorecard: z
    .array(
      z.object({
        category: z.string().trim().min(1),
        score: z
          .union([z.number(), z.string(), z.null(), z.undefined()])
          .transform((v) => {
            if (typeof v === 'number' && Number.isFinite(v)) {
              return Math.max(0, Math.min(100, Math.round(v)));
            }
            if (typeof v === 'string' && Number.isFinite(Number(v))) {
              return Math.max(0, Math.min(100, Math.round(Number(v))));
            }
            return null;
          }),
        basis: z
          .union([z.enum(['data_derived', 'ai_assessed', 'insufficient_data']), z.string(), z.null()])
          .transform((v): 'data_derived' | 'ai_assessed' | 'insufficient_data' => {
            if (v === 'data_derived' || v === 'ai_assessed' || v === 'insufficient_data') {
              return v;
            }
            return 'ai_assessed';
          }),
        reasoning: optStr.transform((v) => v ?? 'Evaluated from available experiment dataset.'),
      })
    )
    .nullish(),
  priorityRecommendations: z
    .array(
      z.object({
        priorityLevel: z
          .union([z.number(), z.string(), z.null(), z.undefined()])
          .transform((v): 1 | 2 | 3 => {
            const n = Number(v);
            return n === 1 ? 1 : n === 3 ? 3 : 2;
          }),
        priorityLabel: optStr.transform((v): 'Critical Improvement' | 'Tactical Improvement' | 'Optional Experiment' => {
          if (v === 'Critical Improvement' || v === 'Optional Experiment') return v;
          return 'Tactical Improvement';
        }),
        title: z.string().trim().min(1),
        whatToChange: optStr.transform((v) => v ?? 'Adjust tactical role or instruction.'),
        whyNeeded: optStr.transform((v) => v ?? 'Observed pattern across experiment data.'),
        weaknessAddressed: optStr.transform((v) => v ?? 'Structural balance.'),
        expectedImprovement: optStr.transform((v) => v ?? 'Higher match consistency.'),
        howToVerify: optStr.transform((v) => v ?? 'Track over next 10-match experiment.'),
        targetZoneId: z
          .union([z.number(), z.null(), z.undefined()])
          .transform((v) => (typeof v === 'number' && v >= 1 && v <= 20 ? Math.round(v) : undefined)),
        recommendedRoles: optStrArr,
      })
    )
    .nullish(),
  finalVerdictChecklist: z
    .object({
      suitableForPlaystyle: optStr,
      shouldContinueUsing: optStr,
      biggestStrengths: optStrArr,
      biggestWeakness: optStr,
      topThreeImprovements: optStrArr,
      worthTestingAlternative: optStr,
    })
    .nullish(),
});

export interface AnalysisGenerationResult {
  provider: 'gemini' | 'heuristic';
  modelUsed?: string;
  providerReason?: string;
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

function clampScore(val: number): number {
  return Math.max(5, Math.min(98, Math.round(val)));
}

function findEntryNumber(
  shots: readonly BlockScreenshotRecord[],
  screenTypes: readonly string[],
  keyPattern: RegExp
): number | null {
  for (const shot of shots) {
    if (!screenTypes.includes(shot.screenType)) continue;
    for (const entry of shot.entries) {
      if ((keyPattern.test(entry.key) || keyPattern.test(entry.label)) && typeof entry.value === 'number') {
        return entry.value;
      }
    }
  }
  return null;
}

function summarizeScreenshotsByCategory(shots: readonly BlockScreenshotRecord[]): {
  hasDribbling: boolean;
  hasSpecialControls: boolean;
  hasGoalType: boolean;
  hasDefensive: boolean;
  hasPassing: boolean;
  hasAttacking: boolean;
  summaryText: string;
  specialControlsAndHabitsText: string;
  confirmedLines: string[];
  missingScreenGaps: string[];
} {
  if (shots.length === 0) {
    return {
      hasDribbling: false,
      hasSpecialControls: false,
      hasGoalType: false,
      hasDefensive: false,
      hasPassing: false,
      hasAttacking: false,
      summaryText: 'No eFootball in-game Analysis screenshots uploaded yet.',
      specialControlsAndHabitsText:
        'No Special Controls or Dribbling command-usage screenshots were uploaded; command habits cannot be evaluated yet.',
      confirmedLines: [],
      missingScreenGaps: [
        'No eFootball Analysis screenshots attached (Special Controls, Dribbling, Goal Type, Passing, or Defensive screens).',
      ],
    };
  }

  const byType = new Map<string, BlockScreenshotRecord[]>();
  for (const s of shots) {
    const arr = byType.get(s.screenType) ?? [];
    arr.push(s);
    byType.set(s.screenType, arr);
  }

  const confirmedLines: string[] = [];
  const screenDescriptions: string[] = [];
  const habitInsights: string[] = [];

  for (const s of shots) {
    const label = s.screenTitle || s.screenType.replace(/_/g, ' ');
    const metricsSummary =
      s.entries.length > 0
        ? s.entries
            .map((e) => `${e.label}: ${e.value === null ? '?' : e.value}${e.unit ? ` ${e.unit}` : ''}`)
            .join(', ')
        : 'no extracted metrics entered yet';
    screenDescriptions.push(
      `Slot #${s.slotIndex} [${label}] (${s.userConfirmed ? 'Verified' : 'AI/Draft'}): ${metricsSummary}`
    );
    if (s.entries.length > 0) {
      confirmedLines.push(`Screenshot "${label}": ${metricsSummary}.`);
    }
    for (const bench of s.divisionBenchmarks) {
      confirmedLines.push(`Division Comparison (${label}): ${bench}`);
    }
  }

  const hasDribbling = byType.has('dribbling');
  const hasDefending = byType.has('defending') || byType.has('defensive') || byType.has('conceded_goal_type');
  const hasShooting = byType.has('shooting') || byType.has('attacking');
  const hasSpecialControls = byType.has('special_controls');
  const hasGoalType = byType.has('goal_type');
  const hasDefensive = hasDefending;
  const hasPassing = byType.has('passing') || byType.has('possession_passing');
  const hasAttacking = hasShooting;

  if (hasDefending) {
    const pressurePct = findEntryNumber(shots, ['defending'], /^pressure/i);
    const matchUpPct = findEntryNumber(shots, ['defending'], /match/i);
    const movePct = findEntryNumber(shots, ['defending'], /move/i);
    if (pressurePct !== null || matchUpPct !== null) {
      habitInsights.push(
        `Defending command split — Pressure: ${pressurePct ?? 'n/a'}%, Match-up: ${matchUpPct ?? 'n/a'}%, Move: ${movePct ?? 'n/a'}%.`
      );
    }
  }

  if (hasShooting) {
    const normalShot = findEntryNumber(shots, ['shooting'], /normal/i);
    const controlled = findEntryNumber(shots, ['shooting'], /controlled/i);
    const chip = findEntryNumber(shots, ['shooting'], /chip/i);
    const stunning = findEntryNumber(shots, ['shooting'], /stunning/i);
    if (normalShot !== null || stunning !== null) {
      habitInsights.push(
        `Shooting command split — Normal: ${normalShot ?? 'n/a'}%, Controlled: ${controlled ?? 'n/a'}%, Chip: ${chip ?? 'n/a'}%, Stunning: ${stunning ?? 'n/a'}%.`
      );
      if (stunning !== null && stunning >= 30) {
        habitInsights.push(
          `Heavy Stunning Shot frequency (${stunning}%) involves slower wind-up animations inside tight boxes compared to Normal/Controlled finishes.`
        );
      }
    }
  }

  if (byType.has('passing')) {
    const lowPass = findEntryNumber(shots, ['passing'], /^low\s*pass/i);
    const loftedPass = findEntryNumber(shots, ['passing'], /lofted/i);
    const lowThrough = findEntryNumber(shots, ['passing'], /low\s*through/i);
    const cross = findEntryNumber(shots, ['passing'], /^cross/i);
    if (lowPass !== null || lowThrough !== null) {
      habitInsights.push(
        `Passing command split — Low Pass: ${lowPass ?? 'n/a'}%, Low Through Ball: ${lowThrough ?? 'n/a'}%, Lofted: ${loftedPass ?? 'n/a'}%, Cross: ${cross ?? 'n/a'}%.`
      );
      if (lowThrough !== null && lowThrough >= 40) {
        habitInsights.push(
          `Very vertical passing ratio (${lowThrough}% Low Through Balls) risks turnovers against compact back lines when safe Low Pass recycling would retain structure.`
        );
      }
    }
  }

  if (hasSpecialControls) {
    const pressure = findEntryNumber(shots, ['special_controls'], /pressure/i);
    const cursor = findEntryNumber(shots, ['special_controls'], /cursor/i);
    const oneTwo = findEntryNumber(shots, ['special_controls'], /1-?2|one.*two|pass/i);
    const gk = findEntryNumber(shots, ['special_controls'], /gk|keeper/i);
    habitInsights.push(
      `Special Controls extracted — Call for Pressure: ${pressure ?? 'n/a'}, Cursor Change: ${cursor ?? 'n/a'}, 1-2 Pass (Forwards): ${oneTwo ?? 'n/a'}, Bring Out GK: ${gk ?? 'n/a'}.`
    );
    if (pressure !== null && pressure >= 7) {
      habitInsights.push(
        `High Call for Pressure (${pressure}/match) can pull midfielders/defenders out of position unless paired with active Cursor Changes (${cursor ?? 'n/a'}/match).`
      );
    }
    if (oneTwo !== null && oneTwo >= 5) {
      habitInsights.push(
        `Frequent forward 1-2 Pass usage (${oneTwo}/match) drives vertical runners into attacking zones.`
      );
    }
  }

  if (hasDribbling) {
    const dash = findEntryNumber(shots, ['dribbling'], /dash/i);
    const normal = findEntryNumber(shots, ['dribbling'], /normal/i);
    const finesse = findEntryNumber(shots, ['dribbling'], /finesse/i);
    habitInsights.push(
      `Dribbling command split — Normal: ${normal ?? 'n/a'}%, Dash: ${dash ?? 'n/a'}%, Finesse: ${finesse ?? 'n/a'}%.`
    );
    if (dash !== null && dash >= 45 && (finesse ?? 0) <= 5) {
      habitInsights.push(
        'High Dash usage (~45%+) with minimal Finesse Dribble increases turn-overs in congested central pockets (Zones 13–15); sharper close-control dribbling helps evade double presses.'
      );
    }
  }

  if (hasGoalType) {
    const cross = findEntryNumber(shots, ['goal_type'], /^cross$/i);
    const lowPass = findEntryNumber(shots, ['goal_type'], /low.*pass/i);
    const lowThrough = findEntryNumber(shots, ['goal_type'], /low.*through/i);
    const setPiece = findEntryNumber(shots, ['goal_type'], /set.*piece/i);
    habitInsights.push(
      `Goal creation breakdown — Low Pass: ${lowPass ?? 'n/a'}%, Low Through Ball: ${lowThrough ?? 'n/a'}%, Set Piece: ${setPiece ?? 'n/a'}%, Cross: ${cross ?? 'n/a'}%.`
    );
    if (cross !== null && cross === 0) {
      habitInsights.push(
        'Zero goals came from crosses: attacking output relied heavily on ground passes, through balls, and set pieces rather than wide aerial delivery.'
      );
    }
  }

  const missingScreenGaps: string[] = [];
  if (!hasDefensive) {
    missingScreenGaps.push(
      'Defensive/Goals-Conceded analysis screenshots are not uploaded yet — specific causes behind conceded goals cannot be isolated beyond scoreline trends.'
    );
  }
  if (!hasPassing && !hasGoalType) {
    missingScreenGaps.push(
      'Passing completion/distribution screenshots are missing; passing efficiency is marked insufficient unless manual passing stats exist.'
    );
  }
  if (!hasSpecialControls) {
    missingScreenGaps.push('Special Controls screenshot has not been uploaded.');
  }

  return {
    hasDribbling,
    hasSpecialControls,
    hasGoalType,
    hasDefensive,
    hasPassing,
    hasAttacking,
    summaryText: screenDescriptions.join(' | '),
    specialControlsAndHabitsText:
      habitInsights.length > 0
        ? habitInsights.join(' ')
        : 'Screenshots attached, but Special Controls / Dribbling numeric entries await confirmation.',
    confirmedLines,
    missingScreenGaps,
  };
}

function buildConfirmedStats(
  block: MatchBlockDetail,
  screenDigest: ReturnType<typeof summarizeScreenshotsByCategory>
): string[] {
  const { summary } = block;
  const stats: string[] = [
    `Matches Recorded: ${summary.matchesPlayed}/${block.targetMatches} (${summary.wins}W-${summary.draws}D-${summary.losses}L, ${summary.winRatePct}% win rate, ${summary.wins * 3 + summary.draws} pts).`,
    `Goals Record: ${summary.goalsFor} scored / ${summary.goalsAgainst} conceded (GD ${summary.goalDifference >= 0 ? '+' : ''}${summary.goalDifference}).`,
  ];

  if (summary.avgPossessionPct !== null) stats.push(`Average Possession: ${summary.avgPossessionPct}%.`);
  if (summary.avgShots !== null) {
    stats.push(
      `Shooting: ${summary.avgShots} shots/match (${summary.avgShotsOnTarget ?? 'n/a'} SOT, ${summary.shotConversionPct ?? 'n/a'}% conversion).`
    );
  }
  if (summary.avgPassAccuracyPct !== null || summary.avgTotalPasses !== null) {
    stats.push(
      `Passing: ${summary.avgTotalPasses ?? 'n/a'} avg passes, ${summary.avgPassAccuracyPct ?? 'n/a'}% accuracy.`
    );
  }
  if (
    summary.avgTackles !== null ||
    summary.avgInterceptions !== null ||
    summary.avgClearances !== null
  ) {
    stats.push(
      `Defensive Volume: ${summary.avgTackles ?? 'n/a'} tackles, ${summary.avgInterceptions ?? 'n/a'} interceptions, ${summary.avgClearances ?? 'n/a'} clearances.`
    );
  }
  if (summary.avgRating !== null) stats.push(`Average Squad Rating: ${summary.avgRating}.`);
  if (summary.topScoredZones.length > 0) {
    stats.push(
      `Logged Scored Zones: ${summary.topScoredZones
        .slice(0, 3)
        .map((z) => `Z${z.zoneId} (${z.count})`)
        .join(', ')}.`
    );
  }
  if (summary.topConcededZones.length > 0) {
    stats.push(
      `Logged Conceded Zones: ${summary.topConcededZones
        .slice(0, 3)
        .map((z) => `Z${z.zoneId} (${z.count})`)
        .join(', ')}.`
    );
  }
  stats.push(...screenDigest.confirmedLines);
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
    observations.push('No qualitative match observations were written during this experiment.');
  }
  return observations;
}

function buildMissingWarnings(
  block: MatchBlockDetail,
  screenDigest: ReturnType<typeof summarizeScreenshotsByCategory>
): string[] {
  const warnings: string[] = [];
  const { summary, screenshots } = block;
  if (summary.matchesPlayed < block.targetMatches) {
    warnings.push(
      `Incomplete sample: ${summary.matchesPlayed}/${block.targetMatches} matches played.`
    );
  }
  if (summary.avgPossessionPct === null) warnings.push('Match-by-match Possession % was not recorded.');
  if (summary.avgShots === null) warnings.push('Match-by-match Shot volume was not recorded.');
  if (summary.avgTackles === null && summary.avgInterceptions === null && !screenDigest.hasDefensive) {
    warnings.push(
      'No manual defensive actions or defensive eFootball screenshots exist; defensive causal claims are bounded strictly to goals conceded.'
    );
  }
  warnings.push(...screenDigest.missingScreenGaps);

  const unresolvedDiscrepancies = screenshots.reduce((sum, s) => sum + s.discrepancies.length, 0);
  if (unresolvedDiscrepancies > 0) {
    warnings.push(
      `${unresolvedDiscrepancies} discrepancy alert(s) between uploaded screenshots and match logs.`
    );
  }
  const unconfirmed = screenshots.filter((s) => !s.userConfirmed).length;
  if (screenshots.length > 0 && unconfirmed > 0) {
    warnings.push(`${unconfirmed} screenshot(s) remain unconfirmed by user review.`);
  }
  return warnings;
}

function buildMatchBreakdown(block: MatchBlockDetail): MatchBreakdownItem[] {
  return block.matches.map((m) => {
    const statParts: string[] = [];
    if (typeof m.possessionPct === 'number') statParts.push(`${m.possessionPct}% poss`);
    if (typeof m.shots === 'number') statParts.push(`${m.shots} shots (${m.shotsOnTarget ?? '?'} SOT)`);
    if (typeof m.passAccuracyPct === 'number') statParts.push(`${m.passAccuracyPct}% pass`);
    if (typeof m.tackles === 'number') statParts.push(`${m.tackles} tackles`);
    if (typeof m.avgRating === 'number') statParts.push(`${m.avgRating} rating`);

    const attackingPattern =
      m.scoredGoals.length > 0
        ? m.scoredGoals.map((g) => `Z${g.zoneId} (${g.method})`).join(', ')
        : m.goalsFor > 0
          ? `${m.goalsFor} goal(s) scored (zone detail not entered)`
          : '0 goals scored';

    const defensivePattern =
      m.concededGoals.length > 0
        ? m.concededGoals.map((g) => `Z${g.zoneId} (${g.method})`).join(', ')
        : m.goalsAgainst > 0
          ? `${m.goalsAgainst} goal(s) conceded (zone detail not entered)`
          : 'Clean sheet';

    const assessment =
      m.result === 'W'
        ? `Effective win (+${m.goalsFor - m.goalsAgainst} GD)${m.goalsAgainst === 0 ? ' with clean sheet' : ''}.`
        : m.result === 'D'
          ? `Shared points (${m.goalsFor}-${m.goalsAgainst}); marginal moments decided outcome.`
          : `Loss conceding ${m.goalsAgainst}${m.goalsFor === 0 ? ' without scoring' : ` while scoring ${m.goalsFor}`}.`;

    return {
      matchNumber: m.matchNumber,
      result: m.result,
      scoreline: `${m.goalsFor}-${m.goalsAgainst}`,
      opponent: m.opponent,
      opponentFormation: m.opponentFormation || 'Not recorded',
      extractedStatsSummary: statParts.length > 0 ? statParts.join(' · ') : 'Scorecard only',
      attackingPattern,
      defensivePattern,
      observation: m.notes || 'No observation recorded',
      assessment,
    };
  });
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
  const screenDigest = summarizeScreenshotsByCategory(block.screenshots);

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const keyTacticalProblems: string[] = [];
  const zoneRecommendations: ZoneRecommendation[] = [];
  const sixPartRecommendations: SixPartRecommendation[] = [];
  const priorityRecommendations: PriorityRecommendation[] = [];

  const matchesPlayed = summary.matchesPlayed;
  const gfPerGame = matchesPlayed > 0 ? summary.goalsFor / matchesPlayed : 0;
  const gaPerGame = matchesPlayed > 0 ? summary.goalsAgainst / matchesPlayed : 0;

  // Trend analysis: first half vs second half
  const halfIdx = Math.floor(matches.length / 2);
  const firstHalfPts = matches
    .slice(0, halfIdx)
    .reduce((sum, m) => sum + (m.result === 'W' ? 3 : m.result === 'D' ? 1 : 0), 0);
  const secondHalfPts = matches
    .slice(halfIdx)
    .reduce((sum, m) => sum + (m.result === 'W' ? 3 : m.result === 'D' ? 1 : 0), 0);
  const formSplitText =
    matches.length >= 4
      ? `First ${halfIdx} matches produced ${firstHalfPts} pts vs ${secondHalfPts} pts in matches ${halfIdx + 1}–${matches.length}.`
      : '';

  if (summary.winRatePct >= 60) {
    strengths.push(
      `Strong ${summary.winRatePct}% win rate across ${matchesPlayed} matches (${summary.wins}W-${summary.draws}D-${summary.losses}L) using ${teamTactics.teamPlaystyle}.`
    );
  } else if (matchesPlayed > 0) {
    weaknesses.push(
      `Win rate is ${summary.winRatePct}% (${summary.wins}W-${summary.draws}D-${summary.losses}L); points trajectory dropped after early fixtures (${formSplitText || 'inconsistent output'}).`
    );
  }

  if (gfPerGame >= 1.8) {
    strengths.push(`Consistent goal threat averaging ${gfPerGame.toFixed(2)} GF/match (${summary.goalsFor} total goals).`);
  } else if (matchesPlayed > 0 && gfPerGame < 1.3) {
    weaknesses.push(`Low scoring rate (${gfPerGame.toFixed(2)} GF/match).`);
    keyTacticalProblems.push('Insufficient chance creation and Zone 13–15 central penetration.');
  }

  if (gaPerGame > 1.5) {
    weaknesses.push(
      `High goals conceded (${summary.goalsAgainst} GA, ${gaPerGame.toFixed(2)}/match) undermined attacking returns.`
    );
    keyTacticalProblems.push(
      `Conceded ${gaPerGame.toFixed(2)} GA/match — without defensive screenshots logged yet, defensive-line depth vs single-pivot transitions should be monitored next.`
    );
  } else if (matchesPlayed > 0) {
    strengths.push(`Disciplined defensive base allowing ${gaPerGame.toFixed(2)} GA/match.`);
  }

  if (matches.length >= 6 && secondHalfPts + 3 < firstHalfPts) {
    keyTacticalProblems.push(
      `Form drop-off from Matches 1–${halfIdx} (${firstHalfPts} pts) to Matches ${halfIdx + 1}–${matches.length} (${secondHalfPts} pts), coinciding with tougher opponents or tactical predictability.`
    );
  }

  const topConceded = summary.topConcededZones[0];
  if (topConceded) {
    const zone = getZoneById(topConceded.zoneId);
    if (zone) {
      zoneRecommendations.push({
        priority: 'high',
        targetZoneId: zone.id,
        targetZoneName: zone.name,
        currentIssue: `${topConceded.count} conceded goal(s) originated in Zone ${zone.id} (${zone.name}).`,
        suggestedAdjustment:
          zone.id >= 6 && zone.id <= 8
            ? 'Deploy an Anchor Man DMF or Defensive fullback to shield Zones 6–8 on transitions.'
            : `Tighten defensive cover in ${zone.channel} and prioritize Interception/Blocker skills.`,
        recommendedRoles: zone.id >= 6 && zone.id <= 8 ? ['DMF', 'CMF'] : [zone.position.code],
      });
    }
  }

  // Pivot / Single DMF check tailored to eFootball tactics (especially LBC/QC 4-1-2-3)
  if ((tacticalBreakdown.pivot === 0 && (countsByZone[7] ?? 0) === 0) || (tacticalBreakdown.pivot === 1 && gaPerGame > 1.5)) {
    const singlePivotExposed = tacticalBreakdown.pivot === 1 && gaPerGame > 1.5;
    const title = singlePivotExposed
      ? 'Protect the Lone Zone 7 Pivot With Deep Line / Defensive Fullback'
      : 'Establish a Zone 7 Anchor Pivot';
    const what = singlePivotExposed
      ? 'Keep the Zone 7 DMF on Anchored or Deep Line AND assign Defensive instruction to one fullback (LB/RB) to form a 3+1 rest defense.'
      : 'Move one CMF into Zone 7 as an Anchor Man DMF with Anchored or Deep Line.';
    const why = singlePivotExposed
      ? `Conceded ${gaPerGame.toFixed(2)} GA/match suggests a single DMF alone cannot screen wide and central counter lanes simultaneously when wingbacks push forward.`
      : 'Zone 7 has no dedicated defensive midfield cover in the base shape.';

    zoneRecommendations.push({
      priority: 'high',
      targetZoneId: 7,
      targetZoneName: 'Central Pivot Zone',
      currentIssue: why,
      suggestedAdjustment: what,
      recommendedRoles: ['DMF', 'LB', 'RB'],
    });
    priorityRecommendations.push({
      priorityLevel: 1,
      priorityLabel: 'Critical Improvement',
      title,
      whatToChange: what,
      whyNeeded: why,
      weaknessAddressed: `${summary.goalsAgainst} GA across ${matchesPlayed} matches`,
      expectedImprovement: 'Reduces counterattack gaps through Zone 7 and half-spaces (Zones 6/8).',
      howToVerify: 'Upload Defensive & Conceded Analysis screenshots in the next 10-match v2 test and target < 1.2 GA/match.',
      targetZoneId: 7,
      recommendedRoles: ['DMF', 'LB', 'RB'],
    });
    sixPartRecommendations.push({
      priority: 'high',
      title,
      whatToChange: what,
      whyNeeded: why,
      supportingEvidence: `Confirmed Goals Against: ${summary.goalsAgainst} (${gaPerGame.toFixed(2)}/match) across ${matchesPlayed} matches.`,
      affectedPlayersAndZones: 'Zone 7 Pivot + Fullbacks (Zones 4/6/8/9)',
      expectedUpside: 'Stronger rest-defense triangle behind attacks.',
      potentialTradeOff: 'Slightly fewer wide overlaps from the defensive fullback.',
      targetZoneId: 7,
      targetZoneName: 'Central Pivot Zone',
      recommendedRoles: ['DMF', 'LB', 'RB'],
      addInstruction: 'Defensive',
    });
  }

  // Screenshot-driven Priority 2 recommendation (e.g., Dribbling / Special Controls / Goal Type)
  const dashPct = findEntryNumber(block.screenshots, ['dribbling'], /dash/i);
  const finessePct = findEntryNumber(block.screenshots, ['dribbling'], /finesse/i);
  const crossPct = findEntryNumber(block.screenshots, ['goal_type'], /^cross$/i);
  if (dashPct !== null && dashPct >= 42 && (finessePct ?? 0) <= 5) {
    priorityRecommendations.push({
      priorityLevel: 2,
      priorityLabel: 'Tactical Improvement',
      title: `Reduce Heavy Dash Dribbling (${dashPct}%) & Unlock Close-Control Angles`,
      whatToChange:
        'Incorporate short Finesse Dribble / L-stick shield touches in Zones 13–15 instead of holding Dash immediately after receiving.',
      whyNeeded: `Extracted Dribbling screen shows ${dashPct}% Dash and ${finessePct ?? 0}% Finesse Dribble; constant sprinting forces heavy touches into high presses.`,
      weaknessAddressed: 'Possession losses in midfield leading to opposition counters.',
      expectedImprovement: 'Higher pass completion before final-third through balls and fewer counter concessions.',
      howToVerify: 'Check next block Dribbling screenshot for higher Normal/Finesse share and improved win rate.',
      targetZoneId: 14,
      recommendedRoles: ['AMF', 'LWF', 'RWF'],
    });
  } else if (crossPct !== null && crossPct === 0) {
    priorityRecommendations.push({
      priorityLevel: 2,
      priorityLabel: 'Tactical Improvement',
      title: 'Diversify Final-Third Entry Beyond Central Ground Passes',
      whatToChange:
        'Use Counter Target or Overlap on one wide channel, or clone to test a dual-pivot 4-2-1-3 vs 4-1-2-3.',
      whyNeeded:
        'Goal Type screenshot confirms 0% goals from crosses and heavy reliance on ground passes/set pieces, which crowded central defenses can shut down.',
      weaknessAddressed: 'Blanking or struggling to break compact opponents (matches scoring 0–1 goals).',
      expectedImprovement: 'Adds secondary wide cutback threat so opponents cannot pack Zone 14.',
      howToVerify: 'Track Goal Type screenshot in v2 to verify Cross/Low Cross share increases from 0%.',
      targetZoneId: 12,
      recommendedRoles: ['LWF', 'RWF', 'LB'],
    });
  } else {
    priorityRecommendations.push({
      priorityLevel: 2,
      priorityLabel: 'Tactical Improvement',
      title: 'Balance Pressing Triggers & Midfield Spacing',
      whatToChange:
        'Avoid over-committing secondary Call for Pressure from CBs; maintain central compact screen before stepping out.',
      whyNeeded: `Conceded ${summary.goalsAgainst} goals in ${matchesPlayed} games despite scoring ${summary.goalsFor}.`,
      weaknessAddressed: 'Transition stability in second-half fixtures.',
      expectedImprovement: 'Turns narrow losses (e.g., 3-4, 0-1) into draws or wins.',
      howToVerify: 'Log Special Controls + Defensive screenshots in next 10-match test.',
      targetZoneId: 14,
      recommendedRoles: ['CMF', 'DMF'],
    });
  }

  // Priority 3 Optional Experiment
  priorityRecommendations.push({
    priorityLevel: 3,
    priorityLabel: 'Optional Experiment',
    title: `Test "${block.formationName}" Against a 4-2-1-3 Double-Pivot Variant`,
    whatToChange:
      'Clone this formation into v2, convert one CMF/AMF into a second DMF (Zone 6/8 double pivot), and run a fresh 10-match Long Ball Counter test.',
    whyNeeded: `Scoring output is healthy (${gfPerGame.toFixed(2)} GF/G), so shifting one midfield runner deeper tests whether defensive drop-off disappears without losing vertical counters.`,
    weaknessAddressed: `Midfield transition exposure (${gaPerGame.toFixed(2)} GA/match).`,
    expectedImprovement: 'More consistent clean sheets and tighter second-5 match form.',
    howToVerify: 'Compare v1 vs v2 in PitchLab Analytics & Compare across Win Rate Δ and GA/Match Δ.',
    targetZoneId: 6,
    recommendedRoles: ['DMF', 'AMF'],
  });

  if (sixPartRecommendations.length === 0) {
    sixPartRecommendations.push({
      priority: 'medium',
      title: priorityRecommendations[0].title,
      whatToChange: priorityRecommendations[0].whatToChange,
      whyNeeded: priorityRecommendations[0].whyNeeded,
      supportingEvidence: `Confirmed 10-match stats: ${summary.wins}W-${summary.draws}D-${summary.losses}L, ${summary.goalsFor} GF / ${summary.goalsAgainst} GA.`,
      affectedPlayersAndZones: 'Midfield / Rest-Defense Corridors (Zones 6, 7, 8)',
      expectedUpside: priorityRecommendations[0].expectedImprovement,
      potentialTradeOff: 'Moderate reduction in forward commitment during build-up.',
      targetZoneId: priorityRecommendations[0].targetZoneId ?? 7,
      targetZoneName: getZoneById(priorityRecommendations[0].targetZoneId ?? 7)?.name ?? 'Central Pivot Zone',
      recommendedRoles: priorityRecommendations[0].recommendedRoles ?? ['DMF'],
    });
  }

  if (zoneRecommendations.length === 0) {
    const rec = sixPartRecommendations[0];
    zoneRecommendations.push({
      priority: rec.priority,
      targetZoneId: rec.targetZoneId,
      targetZoneName: rec.targetZoneName,
      currentIssue: rec.whyNeeded,
      suggestedAdjustment: rec.whatToChange,
      recommendedRoles: rec.recommendedRoles,
    });
  }

  if (strengths.length === 0) {
    strengths.push(
      `Formation "${block.formationName}" (${teamTactics.teamPlaystyle}) tracks ${players.length} structured roles across 20 zones.`
    );
  }
  if (weaknesses.length === 0) {
    weaknesses.push(
      matchesPlayed < block.targetMatches
        ? `Only ${matchesPlayed}/${block.targetMatches} matches logged; full sample improves certainty.`
        : 'Minor tactical variances detected; attach full 6-screen Analysis set for deeper diagnostics.'
    );
  }
  if (keyTacticalProblems.length === 0) {
    keyTacticalProblems.push(
      'Incomplete defensive telemetry makes exact causal isolation tentative until defensive screens are added.'
    );
  }

  // Formation Suitability Scorecard (/100) respecting missing data
  const attackingScore =
    matchesPlayed > 0 ? clampScore(45 + gfPerGame * 18) : null;
  const defensiveScore =
    matchesPlayed > 0 ? clampScore(92 - gaPerGame * 22) : null;
  const consistencyScore =
    matchesPlayed >= 4 ? clampScore(summary.winRatePct * 0.8 + (summary.draws * 3)) : null;
  const passingEfficiencyScore =
    summary.avgPassAccuracyPct !== null
      ? clampScore(summary.avgPassAccuracyPct)
      : screenDigest.hasGoalType
        ? clampScore(60 + (gfPerGame >= 1.5 ? 12 : 0))
        : null;
  const goalEffScore =
    summary.shotConversionPct !== null
      ? clampScore(summary.shotConversionPct * 3.2)
      : matchesPlayed > 0
        ? clampScore(50 + gfPerGame * 14)
        : null;

  const midfielderCount = tacticalBreakdown.pivot + tacticalBreakdown.midfielders.total;
  const midfieldAiScore = clampScore(
    55 +
      (tacticalBreakdown.pivot >= 1 ? 12 : -8) +
      (midfielderCount >= 3 ? 10 : -5) +
      (gaPerGame <= 1.2 ? 8 : -10)
  );

  const numericScores = [attackingScore, defensiveScore, midfieldAiScore, consistencyScore].filter(
    (s): s is number => s !== null
  );
  const overallScore =
    numericScores.length > 0
      ? Math.round(numericScores.reduce((a, b) => a + b, 0) / numericScores.length)
      : null;

  const scorecard: ScorecardCategory[] = [
    {
      category: 'Attacking Performance',
      score: attackingScore,
      basis: attackingScore !== null ? 'data_derived' : 'insufficient_data',
      reasoning:
        attackingScore !== null
          ? `Derived from ${summary.goalsFor} goals across ${matchesPlayed} matches (${gfPerGame.toFixed(2)} GF/game)${screenDigest.hasGoalType ? ' + Goal Type distribution' : ''}.`
          : 'No match results logged yet.',
    },
    {
      category: 'Defensive Stability',
      score: defensiveScore,
      basis: defensiveScore !== null ? 'data_derived' : 'insufficient_data',
      reasoning:
        defensiveScore !== null
          ? `Derived from ${summary.goalsAgainst} goals conceded (${gaPerGame.toFixed(2)} GA/game).${!screenDigest.hasDefensive ? ' Detailed defensive screenshots still missing.' : ''}`
          : 'No match results logged yet.',
    },
    {
      category: 'Midfield Control',
      score: matchesPlayed > 0 ? midfieldAiScore : null,
      basis: matchesPlayed > 0 ? 'ai_assessed' : 'insufficient_data',
      reasoning:
        matchesPlayed > 0
          ? `AI tactical assessment combining ${midfielderCount} midfielders (pivot=${tacticalBreakdown.pivot}) in ${teamTactics.teamPlaystyle} with GF/GA balance.`
          : 'Requires logged matches.',
    },
    {
      category: 'Passing Efficiency',
      score: passingEfficiencyScore,
      basis:
        summary.avgPassAccuracyPct !== null
          ? 'data_derived'
          : passingEfficiencyScore !== null
            ? 'ai_assessed'
            : 'insufficient_data',
      reasoning:
        summary.avgPassAccuracyPct !== null
          ? `Average pass accuracy ${summary.avgPassAccuracyPct}% across logged matches.`
          : screenDigest.hasGoalType
            ? 'Estimated cautiously from ground-pass Goal Type share; upload Passing screenshot for exact %.'
            : 'Insufficient data: no Passing screenshot or match pass accuracy logged.',
    },
    {
      category: 'Goal-Scoring Efficiency',
      score: goalEffScore,
      basis: goalEffScore !== null ? 'data_derived' : 'insufficient_data',
      reasoning:
        summary.shotConversionPct !== null
          ? `${summary.shotConversionPct}% shot-to-goal conversion rate.`
          : goalEffScore !== null
            ? `Based on ${gfPerGame.toFixed(2)} GF/match; upload Attacking/Shots screen for conversion %.`
            : 'Insufficient data.',
    },
    {
      category: 'Tactical Consistency',
      score: consistencyScore,
      basis: consistencyScore !== null ? 'data_derived' : 'insufficient_data',
      reasoning:
        consistencyScore !== null
          ? `${summary.winRatePct}% win rate across ${matchesPlayed} matches. ${formSplitText}`
          : 'Requires at least 4 matches.',
    },
    {
      category: 'Overall Formation Suitability',
      score: overallScore,
      basis: overallScore !== null ? 'ai_assessed' : 'insufficient_data',
      reasoning:
        overallScore !== null
          ? `Weighted composite of measured Attacking (${attackingScore}), Defensive (${defensiveScore}), Midfield AI (${midfieldAiScore}), and Consistency (${consistencyScore ?? 'n/a'}).`
          : 'Insufficient data.',
    },
  ];

  const confirmedStats = buildConfirmedStats(block, screenDigest);
  const userObservations = buildUserObservations(block);
  const missingDataWarnings = buildMissingWarnings(block, screenDigest);
  const matchBreakdown = buildMatchBreakdown(block);

  const aiInferences: string[] = [
    `Hypothesis (Correlation vs Causation): "${block.formationName}" (${teamTactics.teamPlaystyle}) produced ${gfPerGame.toFixed(2)} GF/G but allowed ${gaPerGame.toFixed(2)} GA/G.${!screenDigest.hasDefensive ? ' Because defensive-analysis screenshots are unavailable, the root cause of conceded goals (line depth vs pressing error vs CB positioning) cannot yet be proven conclusively.' : ''}`,
    `${formSplitText || 'Match sample captures baseline behavior.'} Validate any structural change over another full 10-match experiment before discarding the base shape.`,
  ];

  const execSummary = `${isPreliminary ? '[INTERIM PREVIEW] ' : ''}"${block.name}" (${block.formationName} · ${teamTactics.teamPlaystyle}) finished ${matchesPlayed}/${block.targetMatches} matches at ${summary.wins}W-${summary.draws}D-${summary.losses}L (${summary.winRatePct}% win rate, ${summary.goalsFor} GF / ${summary.goalsAgainst} GA). ${screenshotCount}/6 eFootball Analysis screenshot(s) integrated.${focus ? ` Focus: "${focus}".` : ''}`;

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
      formationOverview: `${block.formationName} running ${teamTactics.teamPlaystyle} (${teamTactics.buildUpApproach}, ${teamTactics.attackingApproach}, ${teamTactics.defensiveApproach}, Press ${teamTactics.pressingIntensity}/10, Line ${teamTactics.defensiveLine}/10, Width ${teamTactics.width}/10). 20-Zone Layout: ${summarizePlayers(players)}.`,
      tenMatchResultsAnalysis: `${matchesPlayed}/${block.targetMatches} fixtures logged: ${summary.wins * 3 + summary.draws} points (${summary.wins}W, ${summary.draws}D, ${summary.losses}L; ${summary.winRatePct}% win rate), ${summary.goalsFor} scored vs ${summary.goalsAgainst} conceded (GD ${summary.goalDifference >= 0 ? '+' : ''}${summary.goalDifference}). ${formSplitText}`,
      screenshotExtractionSummary: screenDigest.summaryText,
      attackingPerformance: `Scored ${summary.goalsFor} goals (${gfPerGame.toFixed(2)}/match). ${screenDigest.hasGoalType ? screenDigest.specialControlsAndHabitsText : `Shots avg: ${summary.avgShots ?? 'unavailable'}.`}`,
      defensivePerformance: `Conceded ${summary.goalsAgainst} goals (${gaPerGame.toFixed(2)}/match). ${
        screenDigest.hasDefensive
          ? 'Defensive command / action screens extracted above — balance Match-up lane screening with timely Cursor Changes so secondary Call for Pressure does not drag back-line shape out.'
          : summary.avgTackles !== null
            ? `Defensive metrics logged: ${summary.avgTackles ?? 'n/a'} tackles, ${summary.avgInterceptions ?? 'n/a'} interceptions, ${summary.avgClearances ?? 'n/a'} clearances.`
            : 'Note: Match scorecards show defensive inconsistency, but without Defensive Analysis metrics or goal-zone tags, pitch-level causes (CBs vs pivot vs pressing traps) are not assumed.'
      }`,
      midfieldPerformanceAnalysis: `Midfield structure deploys ${tacticalBreakdown.pivot} pivot(s) + ${tacticalBreakdown.midfielders.total} midfielders under ${teamTactics.teamPlaystyle}. Attack generation (${gfPerGame.toFixed(2)} GF/G) confirms forward link-up works, while ${gaPerGame.toFixed(2)} GA/G flags transition screening load around Zone 7.`,
      specialControlsAndHabitsAnalysis: screenDigest.specialControlsAndHabitsText,
      positionalPlay20ZoneAnalysis: `Occupied zones: ${Object.entries(countsByZone)
        .filter(([, count]) => count > 0)
        .map(([z, count]) => `Z${z}(${count})`)
        .join(', ')}. ${summary.topScoredZones.length > 0 ? `Top scoring zone: Z${summary.topScoredZones[0].zoneId} (${summary.topScoredZones[0].zoneName}).` : 'Log goal zones or upload heatmap screenshots to map channel efficiency.'}`,
      playerPerformanceReview:
        summary.avgRating !== null
          ? `Team average match rating: ${summary.avgRating}. Individual slot observations logged under User Observations.`
          : 'No individual match ratings or Player Ratings screenshot uploaded yet.',
      goalsScoredAndConcededAnalysis: `Scored: ${summary.goalsFor} total (${summary.topScoredZones.map((z) => `Z${z.zoneId} x${z.count}`).join(', ') || 'zone breakdown unavailable'}). Conceded: ${summary.goalsAgainst} total (${summary.topConcededZones.map((z) => `Z${z.zoneId} x${z.count}`).join(', ') || 'zone breakdown unavailable'}).`,
      experimentComparisonSummary: previousComparison
        ? `vs "${previousComparison.previousBlockName}" (${previousComparison.previousFormationName}): Win Rate ${previousComparison.winRateDelta >= 0 ? '+' : ''}${previousComparison.winRateDelta}%, GF/G ${previousComparison.goalsForPerGameDelta >= 0 ? '+' : ''}${previousComparison.goalsForPerGameDelta}, GA/G ${previousComparison.goalsAgainstPerGameDelta >= 0 ? '+' : ''}${previousComparison.goalsAgainstPerGameDelta}.`
        : 'No prior baseline block selected for head-to-head comparison.',
      strengths,
      weaknesses,
      keyTacticalProblems,
      suggestedNextExperiment:
        priorityRecommendations[2]?.title
          ? `${priorityRecommendations[2].title} — ${priorityRecommendations[2].whatToChange}`
          : 'Clone to v2, adjust single-pivot protection, and capture all 6 Analysis screenshots.',
      overallVerdict:
        overallScore !== null
          ? `Suitability Score ${overallScore}/100. ${
              summary.winRatePct >= 60 && gaPerGame <= 1.2
                ? 'Keep the core formation and apply targeted Priority 2 refinements.'
                : 'Attacking concept is viable, but keep/clone with Priority 1 defensive protection and full Analysis screenshots before switching away completely.'
            }`
          : 'Log matches to calculate Formation Suitability Verdict.',
    },
    scorecard,
    matchBreakdown,
    priorityRecommendations,
    finalVerdictChecklist: {
      suitableForPlaystyle:
        matchesPlayed > 0
          ? `${block.formationName} suits ${teamTactics.teamPlaystyle}'s vertical counter structure (${gfPerGame.toFixed(2)} GF/G), provided the single Zone 7 pivot gets rest-defense support.`
          : 'Pending match data.',
      shouldContinueUsing:
        summary.winRatePct >= 50
          ? 'Yes — continue with targeted instruction & pivot adjustments in v2.'
          : 'Keep testing for one more refined v2 block with defensive-instruction tweaks before abandoning the shape.',
      biggestStrengths: strengths.slice(0, 3),
      biggestWeakness: weaknesses[0] ?? 'Insufficient sample size.',
      topThreeImprovements: priorityRecommendations.slice(0, 3).map((r) => `${r.title}: ${r.whatToChange}`),
      worthTestingAlternative:
        'Yes — testing a 4-2-1-3 double-pivot variant in Compare & Diff will isolate whether adding a second DMF cuts conceded goals while keeping counter output.',
    },
    recommendations: sixPartRecommendations,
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

function formatCountMap(counts: Map<string, number>): string {
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([k, v]) => `${k}×${v}`)
    .join(', ');
}

function summarizeHalfSlice(
  label: string,
  slice: readonly MatchBlockDetail['matches'][number][]
): string {
  const n = slice.length;
  if (n === 0) return '';
  let w = 0;
  let d = 0;
  let l = 0;
  let gf = 0;
  let ga = 0;
  const possVals: number[] = [];
  const passVals: number[] = [];
  for (const m of slice) {
    if (m.result === 'W') w += 1;
    else if (m.result === 'D') d += 1;
    else l += 1;
    gf += m.goalsFor;
    ga += m.goalsAgainst;
    if (typeof m.possessionPct === 'number') possVals.push(m.possessionPct);
    if (typeof m.passAccuracyPct === 'number') passVals.push(m.passAccuracyPct);
  }
  const winPct = Math.round((w / n) * 100);
  const gfPg = (gf / n).toFixed(2);
  const gaPg = (ga / n).toFixed(2);
  const avgPoss =
    possVals.length > 0
      ? `${(possVals.reduce((a, b) => a + b, 0) / possVals.length).toFixed(1)}% Poss`
      : null;
  const avgPass =
    passVals.length > 0
      ? `${(passVals.reduce((a, b) => a + b, 0) / passVals.length).toFixed(1)}% Pass`
      : null;
  const extras = [avgPoss, avgPass].filter(Boolean).join(', ');
  return `${label}: ${w}W-${d}D-${l}L (${winPct}% win), GF/G=${gfPg}, GA/G=${gaPg}${extras ? `, ${extras}` : ''}`;
}

export function buildReadableTacticalBrief(block: MatchBlockDetail): string {
  const { players, bench, teamTactics, summary, matches, screenshots, tacticalBreakdown, previousComparison } = block;
  const { countsByZone } = computeZoneOccupancy(players);

  const playerLines = players.map((p) => {
    const z = p.zoneId ? getZoneById(p.zoneId) : null;
    const ap = p.assignedPlayer;
    const atkStyle = ap?.attackingPlaystyle || ap?.playerPlaystyle;
    const defStyle = ap?.defendingPlaystyle;
    const styleLabel =
      atkStyle && defStyle
        ? `ATK: ${atkStyle}, DEF: ${defStyle}`
        : atkStyle
          ? `Playstyle: ${atkStyle}`
          : defStyle
            ? `Defending: ${defStyle}`
            : '';
    const assigned = ap
      ? `${ap.name} (${ap.cardType ?? 'Card'}${styleLabel ? `, ${styleLabel}` : ''}${ap.overallRating ? `, OVR ${ap.overallRating}` : ''})`
      : 'Unassigned';
    const fluidDef =
      block.fluidFormationEnabled && p.defensivePosition
        ? ` | Defending Shape: ${p.defensivePosition.code}@Z${p.defensivePosition.zoneId ?? '?'} (${p.defensivePosition.x.toFixed(0)}%, ${p.defensivePosition.y.toFixed(0)}%)`
        : '';
    const inst = (p.instructions ?? []).length > 0 ? (p.instructions ?? []).join(', ') : 'none';
    return `  - #${p.id} ${p.code} (${p.role}) @ Zone ${z?.id ?? '?'} (${z?.name ?? '?'})${fluidDef} | Player: ${assigned} | Instructions: ${inst}`;
  });

  const benchLines = (bench ?? [])
    .filter((b) => Boolean(b.assignedPlayer))
    .map((b) => {
      const a = b.assignedPlayer!;
      const atkStyle = a.attackingPlaystyle || a.playerPlaystyle;
      const defStyle = a.defendingPlaystyle;
      const styleStr =
        atkStyle && defStyle
          ? `ATK: ${atkStyle} / DEF: ${defStyle}`
          : atkStyle || defStyle || 'No playstyle';
      return `  - B${b.benchSlot} (${b.code}): ${a.name} (${styleStr}, Nat ${a.naturalPosition}${a.overallRating ? `, OVR ${a.overallRating}` : ''})`;
    });

  // Aggregate per-slot/player match ratings across all matches so AI has zero arithmetic drift
  const ratingAgg = new Map<
    string,
    {
      slotId: number;
      code: string;
      playerName: string;
      playstyle: string;
      positions: Set<string>;
      ratings: number[];
      starters: number;
      subs: number;
      goals: number;
      assists: number;
      keyPasses: number;
      defContrib: number;
      momCount: number;
      standouts: number;
      underperf: number;
      observations: string[];
    }
  >();

  const scoredPatterns = new Map<string, number>();
  const scoredPaths = new Map<string, number>();
  const concedeCauses = new Map<string, number>();
  const concedePaths = new Map<string, number>();
  const concedeInvolved = new Map<string, number>();

  const matchLines = matches.map((m) => {
    const stats = [
      m.opponentFormation ? `OppForm=${m.opponentFormation}` : null,
      m.opponentApproach ? `OppPlaystyle=${m.opponentApproach}` : null,
      typeof m.possessionPct === 'number' ? `Poss=${m.possessionPct}%` : null,
      typeof m.shots === 'number' ? `Shots=${m.shots}(${m.shotsOnTarget ?? '?'} SOT)` : null,
      typeof m.totalPasses === 'number' || typeof m.successfulPasses === 'number'
        ? `Passes=${m.successfulPasses ?? '?'}/${m.totalPasses ?? '?'}${typeof m.passAccuracyPct === 'number' ? ` (${m.passAccuracyPct}%)` : ''}`
        : typeof m.passAccuracyPct === 'number'
          ? `PassAcc=${m.passAccuracyPct}%`
          : null,
      typeof m.crosses === 'number' ? `Crosses=${m.crosses}` : null,
      typeof m.interceptions === 'number' ? `Int=${m.interceptions}` : null,
      typeof m.tackles === 'number' ? `Tackles=${m.tackles}` : null,
      typeof m.saves === 'number' ? `Saves=${m.saves}` : null,
      typeof m.corners === 'number' ? `Corners=${m.corners}` : null,
      typeof m.freeKicks === 'number' ? `FK=${m.freeKicks}` : null,
      typeof m.fouls === 'number' ? `Fouls=${m.fouls}` : null,
      typeof m.offsides === 'number' ? `Offsides=${m.offsides}` : null,
      typeof m.avgRating === 'number' ? `Rating=${m.avgRating}` : null,
    ]
      .filter(Boolean)
      .join(', ');

    const allRatingNotes = (m.playerRatings ?? []).map((r) => {
      const slotMeta = players.find((p) => p.id === r.slotId);
      const displayName = r.playerName || slotMeta?.assignedPlayer?.name || '';
      const displayStyle =
        r.playerPlaystyle ||
        slotMeta?.assignedPlayer?.attackingPlaystyle ||
        slotMeta?.assignedPlayer?.playerPlaystyle ||
        '';
      const aggKey = `${r.slotId}::${displayName || r.code}`;
      const existing = ratingAgg.get(aggKey) ?? {
        slotId: r.slotId,
        code: r.code,
        playerName: displayName,
        playstyle: displayStyle,
        positions: new Set<string>(),
        ratings: [],
        starters: 0,
        subs: 0,
        goals: 0,
        assists: 0,
        keyPasses: 0,
        defContrib: 0,
        momCount: 0,
        standouts: 0,
        underperf: 0,
        observations: [],
      };
      existing.positions.add(r.code);
      for (const sw of r.switchedPositions ?? []) {
        if (sw.position) existing.positions.add(sw.position);
      }
      existing.ratings.push(r.rating);
      if (r.appearanceRole === 'sub_on') existing.subs += 1;
      else existing.starters += 1;
      existing.goals += r.goals ?? 0;
      existing.assists += r.assists ?? 0;
      existing.keyPasses += r.keyPasses ?? 0;
      existing.defContrib += r.defensiveContributions ?? 0;
      if (r.isMom) existing.momCount += 1;
      if (r.performanceTag === 'standout') existing.standouts += 1;
      if (r.performanceTag === 'underperformed') existing.underperf += 1;
      if (r.observation?.trim()) existing.observations.push(`M${m.matchNumber}: ${r.observation.trim()}`);
      ratingAgg.set(aggKey, existing);

      const who = displayName ? `#${r.slotId} ${displayName}(${r.code})` : `#${r.slotId} ${r.code}`;
      const switchChain =
        r.switchedPositions && r.switchedPositions.length > 1
          ? `[Switched:${r.switchedPositions
              .map((s) => `${s.position}${typeof s.fromMinute === 'number' ? `@${s.fromMinute}'` : ''}`)
              .join('→')}]`
          : '';
      const subTag =
        r.appearanceRole === 'sub_on'
          ? `[SubOn ${r.minuteOn ?? '?'}']`
          : typeof r.minuteOff === 'number' && r.minuteOff < 90
            ? `[Off ${r.minuteOff}']`
            : '';
      const perfTag = r.performanceTag && r.performanceTag !== 'neutral' ? `(${r.performanceTag})` : '';
      const contribs = [
        r.isMom ? '★MOM' : '',
        r.goals ? `${r.goals}G` : '',
        r.assists ? `${r.assists}A` : '',
        r.keyPasses ? `${r.keyPasses}KP` : '',
        r.defensiveContributions ? `${r.defensiveContributions}Def` : '',
      ]
        .filter(Boolean)
        .join('/');
      const obsNote = r.observation?.trim() ? ` "${r.observation.trim()}"` : '';
      return `${who}${subTag}${switchChain}:${r.rating}${perfTag}${contribs ? `(${contribs})` : ''}${obsNote}`;
    });

    const formatGoalTimeTag = (minute?: number, stoppageMinute?: number): string => {
      if (minute === undefined) return '';
      if (stoppageMinute !== undefined && stoppageMinute > 0) {
        const period =
          minute <= 45 ? '1H+' : minute <= 90 ? '2H+' : minute <= 105 ? 'ET1+' : 'ET2+';
        return `${minute}+${stoppageMinute}'(${period}) `;
      }
      const period = minute <= 45 ? '1H' : minute <= 90 ? '2H' : minute <= 105 ? 'ET1' : 'ET2';
      return `${minute}'(${period}) `;
    };

    const scoredLines = (m.scoredGoals ?? []).map((g) => {
      const pathStr = g.originZoneId ? `Z${g.originZoneId}->Z${g.zoneId}` : `Z${g.zoneId}`;
      const pat = g.buildUpPattern || 'unknown';
      scoredPaths.set(pathStr, (scoredPaths.get(pathStr) ?? 0) + 1);
      scoredPatterns.set(pat, (scoredPatterns.get(pat) ?? 0) + 1);
      const actors = [
        g.scorerCode ? `S=${g.scorerCode}` : '',
        g.assistCode ? `A=${g.assistCode}` : '',
      ]
        .filter(Boolean)
        .join(',');
      return `${formatGoalTimeTag(g.minute, g.stoppageMinute)}${pathStr}[pat=${pat}${actors ? `,${actors}` : ''}${g.method ? `:"${g.method}"` : ''}${g.notes ? `(${g.notes})` : ''}]`;
    });

    const concededLines = (m.concededGoals ?? []).map((g) => {
      const pathStr = g.originZoneId ? `Z${g.originZoneId}->Z${g.zoneId}` : `Z${g.zoneId}`;
      const cause = g.concedeCause || 'unknown';
      concedePaths.set(pathStr, (concedePaths.get(pathStr) ?? 0) + 1);
      concedeCauses.set(cause, (concedeCauses.get(cause) ?? 0) + 1);
      for (const code of g.involvedPlayerCodes ?? []) {
        concedeInvolved.set(code, (concedeInvolved.get(code) ?? 0) + 1);
      }
      const inv =
        g.involvedPlayerCodes && g.involvedPlayerCodes.length > 0
          ? `,exposed=${g.involvedPlayerCodes.join('/')}`
          : '';
      return `${formatGoalTimeTag(g.minute, g.stoppageMinute)}${pathStr}[cause=${cause}${inv}${g.method ? `:"${g.method}"` : ''}${g.notes ? `(${g.notes})` : ''}]`;
    });

    const endTag =
      m.matchEndType === 'rage_quit_disconnect'
        ? ` [END=rage_quit_disconnect${typeof m.endedAtMinute === 'number' ? ` ~${m.endedAtMinute}'` : ''}, stats_unavailable_excluded_from_averages]`
        : m.matchEndType === 'in_game_forfeit'
          ? ` [END=in_game_forfeit${typeof m.endedAtMinute === 'number' ? ` ~${m.endedAtMinute}'` : ''}]`
          : '';

    const segments = [
      `  - M${m.matchNumber}: ${m.result} ${m.goalsFor}-${m.goalsAgainst} vs ${m.opponent}${endTag}${stats ? ` [${stats}]` : ''}`,
      scoredLines.length > 0 ? `ScoredGoals: ${scoredLines.join('; ')}` : '',
      concededLines.length > 0 ? `ConcededGoals: ${concededLines.join('; ')}` : '',
      allRatingNotes.length > 0 ? `PlayerRatings(${allRatingNotes.length}): ${allRatingNotes.join('; ')}` : '',
      m.notes ? `MatchObs: "${m.notes}"` : '',
    ].filter(Boolean);

    return segments.join(' | ');
  });

  const playerAggregateLines = Array.from(ratingAgg.values())
    .sort((a, b) => a.slotId - b.slotId)
    .map((agg) => {
      const avg = (agg.ratings.reduce((s, v) => s + v, 0) / agg.ratings.length).toFixed(2);
      const min = Math.min(...agg.ratings).toFixed(1);
      const max = Math.max(...agg.ratings).toFixed(1);
      const label = agg.playerName
        ? `#${agg.slotId} ${agg.playerName} (${agg.playstyle || agg.code})`
        : `#${agg.slotId} ${agg.code}`;
      const obsJoined =
        agg.observations.length > 0 ? ` | Notes: ${agg.observations.slice(0, 4).join(' ; ')}` : '';
      return `  - ${label} | PosPlayed: ${Array.from(agg.positions).join(',')} | Apps: ${agg.ratings.length} (${agg.starters} Start/${agg.subs} Sub) | Rating: avg ${avg} (${min}–${max}) | G/A/KP/Def/MOM: ${agg.goals}/${agg.assists}/${agg.keyPasses}/${agg.defContrib}/${agg.momCount} | Tags: ${agg.standouts} standout, ${agg.underperf} underperf${obsJoined}`;
    });

  const matchAveragesLine = [
    summary.avgPossessionPct !== null ? `Poss=${summary.avgPossessionPct}%` : null,
    summary.avgShots !== null ? `Shots=${summary.avgShots} (${summary.avgShotsOnTarget ?? '?'} SOT)` : null,
    summary.shotConversionPct !== null ? `ShotConv=${summary.shotConversionPct}%` : null,
    summary.avgTotalPasses !== null || summary.avgSuccessfulPasses !== null
      ? `Passes=${summary.avgSuccessfulPasses ?? '?'}/${summary.avgTotalPasses ?? '?'}`
      : null,
    summary.avgPassAccuracyPct !== null ? `PassAcc=${summary.avgPassAccuracyPct}%` : null,
    summary.avgCrosses !== null ? `Crosses=${summary.avgCrosses}` : null,
    summary.avgInterceptions !== null ? `Int=${summary.avgInterceptions}` : null,
    summary.avgTackles !== null ? `Tackles=${summary.avgTackles}` : null,
    summary.avgSaves !== null ? `Saves=${summary.avgSaves}` : null,
    summary.avgCorners !== null ? `Corners=${summary.avgCorners}` : null,
    summary.avgFreeKicks !== null ? `FK=${summary.avgFreeKicks}` : null,
    summary.avgFouls !== null ? `Fouls=${summary.avgFouls}` : null,
    summary.avgOffsides !== null ? `Offsides=${summary.avgOffsides}` : null,
    summary.avgRating !== null ? `TeamRating=${summary.avgRating}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const trajectoryLine =
    matches.length >= 4
      ? (() => {
          const mid = Math.floor(matches.length / 2);
          const early = summarizeHalfSlice(`Early (M1–M${mid})`, matches.slice(0, mid));
          const late = summarizeHalfSlice(
            `Late (M${mid + 1}–M${matches.length})`,
            matches.slice(mid)
          );
          return `PROGRESSION TRAJECTORY: ${early} | ${late}`;
        })()
      : '';

  const goalSummaryLines = [
    scoredPaths.size > 0 || scoredPatterns.size > 0
      ? `SCORED GOAL SUMMARY: Paths=[${formatCountMap(scoredPaths) || 'none'}] | Patterns=[${formatCountMap(scoredPatterns) || 'none'}]`
      : '',
    concedePaths.size > 0 || concedeCauses.size > 0
      ? `CONCEDED GOAL SUMMARY: Paths=[${formatCountMap(concedePaths) || 'none'}] | Causes=[${formatCountMap(concedeCauses) || 'none'}]${concedeInvolved.size > 0 ? ` | ExposedPositions=[${formatCountMap(concedeInvolved)}]` : ''}`
      : '',
  ].filter(Boolean);

  const screenshotLines = screenshots.map((s) => {
    const entriesText =
      s.entries.length > 0
        ? s.entries
            .map(
              (e) =>
                `${e.label}: ${e.value ?? '?'}${e.unit ? ` ${e.unit}` : ''}${e.divisionComparison ? ` (${e.divisionComparison})` : ''}`
            )
            .join('; ')
        : 'No numeric entries extracted';
    const benchText = s.divisionBenchmarks.length > 0 ? ` | Benchmarks: ${s.divisionBenchmarks.join(' / ')}` : '';
    return `  - Slot #${s.slotIndex} [${s.screenTitle || s.screenType}] (${s.userConfirmed ? 'Verified' : 'AI Draft'}): ${entriesText}${benchText}`;
  });

  const endBreakdownNote =
    (summary.inGameForfeitMatches ?? 0) > 0 || (summary.rageQuitMatches ?? 0) > 0
      ? ` | MatchEndings: ${summary.fullTimeMatches ?? 0} full-time, ${summary.inGameForfeitMatches ?? 0} in-game forfeit, ${summary.rageQuitMatches ?? 0} rage-quit/DC (unavailable stats excluded from averages; never fabricate missing DC stats and treat earned rage-quit wins as positive pressure context)`
      : '';

  return [
    `EXPERIMENT: "${block.name}" | Status: ${summary.matchesPlayed}/${block.targetMatches} matches (${summary.wins}W-${summary.draws}D-${summary.losses}L, ${summary.winRatePct}% win, ${summary.goalsFor} GF / ${summary.goalsAgainst} GA)${endBreakdownNote}`,
    block.notes ? `HYPOTHESIS / NOTES: ${block.notes}` : '',
    `FORMATION: ${block.formationName}${block.fluidFormationEnabled ? ' [Fluid Formation: Attacking vs Defending]' : ''} | Playstyle: ${teamTactics.teamPlaystyle} | Attacking: ${teamTactics.attackingApproach} | Defensive: ${teamTactics.defensiveApproach} | Build-Up: ${teamTactics.buildUpApproach} | Passing: ${teamTactics.passingStyle} | Tempo: ${teamTactics.tempo} | Sliders: Press ${teamTactics.pressingIntensity}/10, Line ${teamTactics.defensiveLine}/10, Width ${teamTactics.width}/10`,
    `SQUAD SHAPE: GK=${tacticalBreakdown.goalkeeper}, Pivot=${tacticalBreakdown.pivot}, DF=${tacticalBreakdown.defenders.total}, MF=${tacticalBreakdown.midfielders.total}, Wing=${tacticalBreakdown.wingers.total}, FW=${tacticalBreakdown.forwards.total}`,
    `20-ZONE OCCUPANCY: ${Object.entries(countsByZone)
      .filter(([, c]) => c > 0)
      .map(([z, c]) => `Z${z}:${c}`)
      .join(', ')}`,
    'STARTING XI, PLAYSTYLES & INSTRUCTIONS:',
    ...playerLines,
    benchLines.length > 0 ? 'SUBSTITUTE BENCH OPTIONS:' : '',
    ...benchLines,
    matchAveragesLine ? `MATCH TELEMETRY AVERAGES: ${matchAveragesLine}` : '',
    trajectoryLine,
    ...goalSummaryLines,
    playerAggregateLines.length > 0 ? 'POSITION & PLAYER PERFORMANCE AGGREGATE ACROSS MATCHES:' : '',
    ...playerAggregateLines,
    'MATCH-BY-MATCH RESULTS, GOALS, RATINGS & OBSERVATIONS:',
    ...(matchLines.length > 0 ? matchLines : ['  - No matches logged']),
    'IN-GAME eFOOTBALL ANALYSIS SCREENSHOTS (You vs Div. 4-1):',
    ...(screenshotLines.length > 0 ? screenshotLines : ['  - None uploaded']),
    previousComparison
      ? `BASELINE COMPARISON VS "${previousComparison.previousBlockName}": WinRate ${previousComparison.winRateDelta}%, GF/G ${previousComparison.goalsForPerGameDelta}, GA/G ${previousComparison.goalsAgainstPerGameDelta}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function generateTacticalAnalysis(params: {
  block: MatchBlockDetail;
  screenshotFiles: ScreenshotFileRef[];
  storageService: ScreenshotStorageService;
  config: ServerConfig;
  focus?: string;
  preliminary?: boolean;
  customPrompt?: string;
  promptName?: string;
}): Promise<AnalysisGenerationResult> {
  const {
    block,
    screenshotFiles,
    storageService,
    config,
    focus,
    preliminary = false,
    customPrompt,
    promptName,
  } = params;
  const fallback = buildStructuredHeuristic({
    block,
    screenshotCount: screenshotFiles.length,
    isPreliminary: preliminary,
    focus,
  });

  if (!config.geminiApiKey) {
    return {
      ...fallback,
      providerReason: 'GEMINI_API_KEY is not configured on the backend server.',
    };
  }

  try {
    const parts: Array<Record<string, unknown>> = [];
    const activeAnalystInstructions = customPrompt?.trim() || DEFAULT_ANALYST_PROMPT;
    const tacticalBrief = buildReadableTacticalBrief(block);

    const prompt = [
      '=== USER-CONFIGURED ANALYST TRAINING PROMPT (PRIMARY DIRECTIVE) ===',
      activeAnalystInstructions,
      '',
      '=== COMPLETE EXPERIMENT DATASET (INTERNAL CONTEXT — DO NOT PARROT RAW TABLES BACK) ===',
      tacticalBrief,
      '',
      preliminary
        ? 'EVALUATION STATUS: Interim Preliminary Preview (<10 matches). Note limited sample caveats briefly.'
        : 'EVALUATION STATUS: Completed 10/10 Experiment. Follow EVERY rule, section, and tone requested in the User Training Prompt above.',
      focus ? `SPECIFIC FOCUS REQUESTED BY USER: "${focus}"` : '',
      '',
      'STRICT REPORT EFFICIENCY RULES:',
      '1. DO NOT repeat raw M1-M10 scorecards, roster dumps, or raw metric tables the user already gave you — only cite specific figures INSIDE causal tactical insights (e.g. explaining WHY conceding accelerated or WHICH habit clashes with Div. 1 benchmarks).',
      '2. Spend 85%+ of your output inside "customPromptResponse", strictly following the structure, criteria, and depth specified by the User Training Prompt above using clean Markdown (## Headings, concise bullet points, bold emphasis, small Markdown comparison tables where helpful).',
      '',
      'Respond ONLY with a single valid JSON object matching this compact schema:',
      '{',
      '  "customPromptResponse": "Complete, scannable Markdown coaching report obeying the User Training Prompt above with zero raw-data repetition.",',
      '  "summary": "2 crisp sentences: core tactical verdict and primary adjustment needed",',
      '  "strengths": ["2-4 highest-impact genuine tactical strengths"],',
      '  "weaknesses": ["2-4 highest-impact tactical vulnerabilities"],',
      '  "scorecard": [',
      '    { "category": "Attacking Performance", "score": 0-100|null, "basis": "data_derived|ai_assessed|insufficient_data", "reasoning": "1 crisp sentence" },',
      '    { "category": "Defensive Stability", "score": 0-100|null, "basis": "...", "reasoning": "..." },',
      '    { "category": "Midfield Control", "score": 0-100|null, "basis": "...", "reasoning": "..." },',
      '    { "category": "Passing Efficiency", "score": 0-100|null, "basis": "...", "reasoning": "..." },',
      '    { "category": "Goal-Scoring Efficiency", "score": 0-100|null, "basis": "...", "reasoning": "..." },',
      '    { "category": "Tactical Consistency", "score": 0-100|null, "basis": "...", "reasoning": "..." },',
      '    { "category": "Overall Formation Suitability", "score": 0-100|null, "basis": "...", "reasoning": "..." }',
      '  ],',
      '  "priorityRecommendations": [',
      '    { "priorityLevel": 1|2|3, "priorityLabel": "Critical Improvement|Tactical Improvement|Optional Experiment", "title": "...", "whatToChange": "...", "whyNeeded": "...", "weaknessAddressed": "...", "expectedImprovement": "...", "howToVerify": "...", "targetZoneId": 1..20, "recommendedRoles": ["DMF"] }',
      '  ],',
      '  "finalVerdictChecklist": {',
      '    "suitableForPlaystyle": "concise verdict",',
      '    "shouldContinueUsing": "concise yes/no/condition",',
      '    "biggestWeakness": "1 sentence",',
      '    "worthTestingAlternative": "concrete next test"',
      '  }',
      '}',
    ]
      .filter(Boolean)
      .join('\n');

    parts.push({ text: prompt });

    // Only attach raw image bytes for screenshots that do NOT already have extracted entries,
    // keeping payload compact and fast when all 6 screens have already been OCR'd.
    const extractedMap = new Set(
      block.screenshots.filter((s) => s.entries.length > 0).map((s) => s.slotIndex)
    );
    for (const file of screenshotFiles.slice(0, 6)) {
      if (extractedMap.has(file.slotIndex)) continue;
      const bytes = await storageService.readScreenshot(file.storagePath);
      parts.push({
        inlineData: {
          mimeType: file.mimeType,
          data: bytes.toString('base64'),
        },
      });
    }

    const callResult = await callGeminiGenerateContent({
      apiKey: config.geminiApiKey,
      preferredModel: config.geminiModel,
      parts,
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.3,
        maxOutputTokens: 16384,
      },
    });

    if (!callResult.ok) {
      return {
        ...fallback,
        providerReason: callResult.reason,
      };
    }

    const rawJson = extractGeminiJson(callResult.text);
    const parsed = flexGeminiResponseSchema.safeParse(rawJson);
    if (!parsed.success) {
      const issue = parsed.error.issues
        .slice(0, 2)
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      return {
        ...fallback,
        providerReason: `Gemini report JSON validation mismatch (${issue})`,
      };
    }

    const g = parsed.data;
    const base = fallback.structuredReport;
    const mergedSections = {
      ...base.sections,
      ...(g.sections?.executiveSummary ? { executiveSummary: g.sections.executiveSummary } : {}),
      ...(g.sections?.formationOverview ? { formationOverview: g.sections.formationOverview } : {}),
      ...(g.sections?.tenMatchResultsAnalysis
        ? { tenMatchResultsAnalysis: g.sections.tenMatchResultsAnalysis }
        : {}),
      ...(g.sections?.screenshotExtractionSummary
        ? { screenshotExtractionSummary: g.sections.screenshotExtractionSummary }
        : {}),
      ...(g.sections?.attackingPerformance
        ? { attackingPerformance: g.sections.attackingPerformance }
        : {}),
      ...(g.sections?.defensivePerformance
        ? { defensivePerformance: g.sections.defensivePerformance }
        : {}),
      ...(g.sections?.midfieldPerformanceAnalysis
        ? { midfieldPerformanceAnalysis: g.sections.midfieldPerformanceAnalysis }
        : {}),
      ...(g.sections?.specialControlsAndHabitsAnalysis
        ? { specialControlsAndHabitsAnalysis: g.sections.specialControlsAndHabitsAnalysis }
        : {}),
      ...(g.sections?.positionalPlay20ZoneAnalysis
        ? { positionalPlay20ZoneAnalysis: g.sections.positionalPlay20ZoneAnalysis }
        : {}),
      ...(g.sections?.playerPerformanceReview
        ? { playerPerformanceReview: g.sections.playerPerformanceReview }
        : {}),
      ...(g.sections?.goalsScoredAndConcededAnalysis
        ? { goalsScoredAndConcededAnalysis: g.sections.goalsScoredAndConcededAnalysis }
        : {}),
      ...(g.sections?.experimentComparisonSummary
        ? { experimentComparisonSummary: g.sections.experimentComparisonSummary }
        : {}),
      ...(g.sections?.suggestedNextExperiment
        ? { suggestedNextExperiment: g.sections.suggestedNextExperiment }
        : {}),
      ...(g.sections?.overallVerdict
        ? { overallVerdict: g.sections.overallVerdict }
        : g.summary
          ? { overallVerdict: g.summary }
          : {}),
      ...(g.strengths?.length ? { strengths: g.strengths } : {}),
      ...(g.weaknesses?.length ? { weaknesses: g.weaknesses } : {}),
      ...(g.keyTacticalProblems?.length ? { keyTacticalProblems: g.keyTacticalProblems } : {}),
    };

    const mergedReport: ClubTacticalReport = {
      ...base,
      customPromptResponse: g.customPromptResponse,
      promptUsedName: promptName || (customPrompt ? 'Custom Trained Prompt' : 'Default Analyst Prompt'),
      evidence: {
        ...base.evidence,
        ...(g.aiInferences?.length ? { aiInferences: g.aiInferences } : {}),
      },
      sections: mergedSections,
      scorecard: g.scorecard?.length ? g.scorecard : base.scorecard,
      priorityRecommendations: g.priorityRecommendations?.length
        ? g.priorityRecommendations
        : base.priorityRecommendations,
      finalVerdictChecklist: {
        ...base.finalVerdictChecklist,
        ...(g.finalVerdictChecklist?.suitableForPlaystyle
          ? { suitableForPlaystyle: g.finalVerdictChecklist.suitableForPlaystyle }
          : {}),
        ...(g.finalVerdictChecklist?.shouldContinueUsing
          ? { shouldContinueUsing: g.finalVerdictChecklist.shouldContinueUsing }
          : {}),
        ...(g.finalVerdictChecklist?.biggestStrengths?.length
          ? { biggestStrengths: g.finalVerdictChecklist.biggestStrengths }
          : {}),
        ...(g.finalVerdictChecklist?.biggestWeakness
          ? { biggestWeakness: g.finalVerdictChecklist.biggestWeakness }
          : {}),
        ...(g.finalVerdictChecklist?.topThreeImprovements?.length
          ? { topThreeImprovements: g.finalVerdictChecklist.topThreeImprovements }
          : {}),
        ...(g.finalVerdictChecklist?.worthTestingAlternative
          ? { worthTestingAlternative: g.finalVerdictChecklist.worthTestingAlternative }
          : {}),
      },
    };

    return {
      provider: 'gemini',
      modelUsed: callResult.modelUsed,
      isPreliminary: preliminary,
      summary: g.summary ?? mergedSections.executiveSummary,
      strengths: mergedSections.strengths,
      weaknesses: mergedSections.weaknesses,
      zoneRecommendations: fallback.zoneRecommendations,
      structuredReport: mergedReport,
    };
  } catch (err) {
    return {
      ...fallback,
      providerReason: err instanceof Error ? err.message : 'Unexpected Gemini synthesis failure',
    };
  }
}
