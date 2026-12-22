import type { ServerConfig } from '../config.js';
import type { MatchBlockDetail } from '../domain/types.js';
import { callGeminiGenerateContent, extractGeminiJson } from './geminiClient.js';

export interface OpponentScoutBrief {
  opponentFormation: string;
  opponentPlaystyle: string;
  matchedMatchesCount: number;
  matchScope: 'exact_both' | 'formation_only' | 'playstyle_only' | 'all_history' | 'none';
  record: {
    wins: number;
    draws: number;
    losses: number;
    winRatePct: number;
    avgGoalsFor: number | null;
    avgGoalsAgainst: number | null;
  };
  bestFormation: { name: string; playstyle: string; record: string; winRatePct: number } | null;
  zonesToAttack: number[];
  zonesToProtect: number[];
  topConcedeCauses: string[];
  topBuildUpPatterns: string[];
  headline: string;
  recommendedInstructions: string[];
  pressTrigger: string;
  subPlan: string;
  keyWarnings: string[];
  provider: 'gemini' | 'data_grounded';
  modelUsed?: string;
}

function norm(s: string | undefined): string {
  return (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function countSorted<T>(items: T[]): Array<{ key: T; count: number }> {
  const map = new Map<T, number>();
  for (const item of items) {
    map.set(item, (map.get(item) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);
}

export async function buildOpponentScoutBrief(params: {
  opponentFormation?: string;
  opponentPlaystyle?: string;
  blocks: MatchBlockDetail[];
  config: ServerConfig;
}): Promise<OpponentScoutBrief> {
  const targetForm = (params.opponentFormation ?? '').trim();
  const targetStyle = (params.opponentPlaystyle ?? '').trim();
  const targetFormNorm = norm(targetForm);
  const targetStyleNorm = norm(targetStyle);

  interface EnrichedMatch {
    block: MatchBlockDetail;
    match: MatchBlockDetail['matches'][number];
  }

  const allMatches: EnrichedMatch[] = [];
  for (const block of params.blocks) {
    for (const match of block.matches) {
      allMatches.push({ block, match });
    }
  }

  const exactBoth =
    targetFormNorm && targetStyleNorm
      ? allMatches.filter(
          (x) =>
            norm(x.match.opponentFormation).includes(targetFormNorm) &&
            norm(x.match.opponentApproach).includes(targetStyleNorm)
        )
      : [];

  const formOnly = targetFormNorm
    ? allMatches.filter((x) => norm(x.match.opponentFormation).includes(targetFormNorm))
    : [];

  const styleOnly = targetStyleNorm
    ? allMatches.filter((x) => norm(x.match.opponentApproach).includes(targetStyleNorm))
    : [];

  let chosen: EnrichedMatch[] = [];
  let matchScope: OpponentScoutBrief['matchScope'] = 'none';
  if (exactBoth.length > 0) {
    chosen = exactBoth;
    matchScope = 'exact_both';
  } else if (formOnly.length > 0) {
    chosen = formOnly;
    matchScope = 'formation_only';
  } else if (styleOnly.length > 0) {
    chosen = styleOnly;
    matchScope = 'playstyle_only';
  } else if (allMatches.length > 0) {
    chosen = allMatches;
    matchScope = 'all_history';
  }

  const wins = chosen.filter((x) => x.match.result === 'W').length;
  const draws = chosen.filter((x) => x.match.result === 'D').length;
  const losses = chosen.filter((x) => x.match.result === 'L').length;
  const count = chosen.length;
  const winRatePct = count > 0 ? Math.round((wins / count) * 100) : 0;
  const avgGoalsFor =
    count > 0
      ? Math.round((chosen.reduce((s, x) => s + x.match.goalsFor, 0) / count) * 100) / 100
      : null;
  const avgGoalsAgainst =
    count > 0
      ? Math.round((chosen.reduce((s, x) => s + x.match.goalsAgainst, 0) / count) * 100) / 100
      : null;

  // Best user formation against this sample
  const byFormation = new Map<
    string,
    { name: string; playstyle: string; w: number; d: number; l: number }
  >();
  for (const x of chosen) {
    const key = `${x.block.formationName}|${x.block.teamTactics.teamPlaystyle}`;
    const cur = byFormation.get(key) ?? {
      name: x.block.formationName,
      playstyle: x.block.teamTactics.teamPlaystyle,
      w: 0,
      d: 0,
      l: 0,
    };
    if (x.match.result === 'W') cur.w += 1;
    else if (x.match.result === 'D') cur.d += 1;
    else cur.l += 1;
    byFormation.set(key, cur);
  }
  const rankedFormations = Array.from(byFormation.values())
    .map((f) => {
      const total = f.w + f.d + f.l;
      return { ...f, total, winRatePct: Math.round((f.w / Math.max(1, total)) * 100) };
    })
    .sort((a, b) => b.winRatePct - a.winRatePct || b.total - a.total);
  const bestForm = rankedFormations[0]
    ? {
        name: rankedFormations[0].name,
        playstyle: rankedFormations[0].playstyle,
        record: `${rankedFormations[0].w}W-${rankedFormations[0].d}D-${rankedFormations[0].l}L`,
        winRatePct: rankedFormations[0].winRatePct,
      }
    : null;

  const scoredZones = countSorted(
    chosen.flatMap((x) => x.match.scoredGoals.map((g) => g.zoneId))
  );
  const concededZones = countSorted(
    chosen.flatMap((x) => x.match.concededGoals.map((g) => g.zoneId))
  );
  const concedeCauses = countSorted(
    chosen
      .flatMap((x) => x.match.concededGoals.map((g) => g.concedeCause))
      .filter((c): c is NonNullable<typeof c> => Boolean(c && c !== 'unknown'))
  );
  const buildUps = countSorted(
    chosen
      .flatMap((x) => x.match.scoredGoals.map((g) => g.buildUpPattern))
      .filter((b): b is NonNullable<typeof b> => Boolean(b && b !== 'unknown'))
  );

  // Average sub minute on from logged subs in sample
  const subMinutes = chosen
    .flatMap((x) =>
      x.match.playerRatings
        .filter((r) => r.appearanceRole === 'sub_on' && typeof r.minuteOn === 'number')
        .map((r) => r.minuteOn!)
    );
  const avgSubMin =
    subMinutes.length > 0
      ? Math.round(subMinutes.reduce((s, m) => s + m, 0) / subMinutes.length)
      : 60;

  // Deterministic grounded fallback brief
  const fallbackBrief: OpponentScoutBrief = {
    opponentFormation: targetForm || 'Unspecified',
    opponentPlaystyle: targetStyle || 'Unspecified',
    matchedMatchesCount: count,
    matchScope,
    record: { wins, draws, losses, winRatePct, avgGoalsFor, avgGoalsAgainst },
    bestFormation: bestForm,
    zonesToAttack: scoredZones.slice(0, 3).map((z) => z.key),
    zonesToProtect: concededZones.slice(0, 3).map((z) => z.key),
    topConcedeCauses: concedeCauses.slice(0, 3).map((c) => c.key.replace(/_/g, ' ')),
    topBuildUpPatterns: buildUps.slice(0, 3).map((b) => b.key.replace(/_/g, ' ')),
    headline:
      count === 0
        ? 'No logged match history yet — log matches with opponent formation & playstyle to unlock matchup scouting.'
        : matchScope === 'exact_both'
          ? `Exact matchup data (${count}M): ${wins}W-${draws}D-${losses}L (${winRatePct}% win rate).`
          : `Grounded across ${count} related match(es) (${matchScope.replace('_', ' ')}): ${wins}W-${draws}D-${losses}L.`,
    recommendedInstructions: [
      concedeCauses[0]?.key === 'through_ball'
        ? 'Anchor or Defensive instruction on deepest DMF to block central through-balls.'
        : 'Assign Defensive on one fullback if opponent overloads the wide channels.',
      scoredZones[0]
        ? `Prioritize progression into Zone ${scoredZones[0].key} (your highest-yield scoring zone in this sample).`
        : 'Keep Counter Target on your highest-stamina forward to preserve late transitions.',
    ],
    pressTrigger:
      targetStyleNorm.includes('long ball') || targetStyleNorm.includes('quick counter')
        ? 'Avoid dragging CBs out with Call for Pressure early; press wide touchline passes and protect central lanes.'
        : 'Press aggressively when opponent passes backwards or receives facing their own goal.',
    subPlan:
      subMinutes.length > 0
        ? `Introduce fresh legs around ${avgSubMin}' (based on your logged sub timing across ${subMinutes.length} appearances).`
        : "Standard 60'–65' refresh: swap tired midfield/wide runner to sustain transition pace.",
    keyWarnings: [
      matchScope === 'all_history'
        ? 'No exact opponent match found yet — falling back to your overall experiment history.'
        : `Sample size: ${count} match(es).`,
      ...(concedeCauses.length > 0
        ? [`Recurring threat: ${concedeCauses[0].key.replace(/_/g, ' ')} (${concedeCauses[0].count}x).`]
        : []),
    ],
    provider: 'data_grounded',
  };

  if (!params.config.geminiApiKey || count === 0) {
    return fallbackBrief;
  }

  const prompt = [
    'You are an eFootball pre-match tactical scout. Generate a concise, sharp, evidence-based Gameplan Cheat Sheet strictly grounded in the real JSON stats below.',
    'Do NOT invent statistics or player names not present in the JSON.',
    `Target opponent: Formation="${targetForm || 'Unspecified'}", Playstyle="${targetStyle || 'Unspecified'}".`,
    `Data context: ${JSON.stringify({
      matchScope,
      matchedMatchesCount: count,
      record: fallbackBrief.record,
      bestFormation: bestForm,
      scoredZones: scoredZones.slice(0, 5),
      concededZones: concededZones.slice(0, 5),
      concedeCauses: concedeCauses.slice(0, 4),
      buildUps: buildUps.slice(0, 4),
      avgSubMin,
    })}`,
    'Return STRICT JSON ONLY with keys: headline (string), recommendedInstructions (string[2..4]), pressTrigger (string), subPlan (string), keyWarnings (string[1..3]).',
  ].join('\n');

  const geminiRes = await callGeminiGenerateContent({
    apiKey: params.config.geminiApiKey,
    preferredModel: params.config.geminiModel,
    parts: [{ text: prompt }],
    generationConfig: { temperature: 0.25, responseMimeType: 'application/json' },
  });

  if (!geminiRes.ok) {
    return fallbackBrief;
  }

  try {
    const raw = extractGeminiJson(geminiRes.text) as Record<string, unknown>;
    return {
      ...fallbackBrief,
      headline:
        typeof raw.headline === 'string' && raw.headline.trim()
          ? raw.headline.trim()
          : fallbackBrief.headline,
      recommendedInstructions: Array.isArray(raw.recommendedInstructions)
        ? raw.recommendedInstructions
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .slice(0, 4)
        : fallbackBrief.recommendedInstructions,
      pressTrigger:
        typeof raw.pressTrigger === 'string' && raw.pressTrigger.trim()
          ? raw.pressTrigger.trim()
          : fallbackBrief.pressTrigger,
      subPlan:
        typeof raw.subPlan === 'string' && raw.subPlan.trim()
          ? raw.subPlan.trim()
          : fallbackBrief.subPlan,
      keyWarnings: Array.isArray(raw.keyWarnings)
        ? raw.keyWarnings
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .slice(0, 3)
        : fallbackBrief.keyWarnings,
      provider: 'gemini',
      modelUsed: geminiRes.modelUsed,
    };
  } catch {
    return fallbackBrief;
  }
}
