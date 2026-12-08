import type { ServerConfig } from '../config.js';
import type {
  MatchBlockDetail,
  TacticalMemoryCitation,
  TacticalMemoryQueryResult,
} from '../domain/types.js';

export async function queryTacticalMemory(params: {
  question: string;
  blocks: MatchBlockDetail[];
  savedFormationCount: number;
  config: ServerConfig;
}): Promise<TacticalMemoryQueryResult> {
  const { question, blocks, savedFormationCount, config } = params;

  if (blocks.length === 0) {
    return {
      provider: 'heuristic',
      answer: `You currently have ${savedFormationCount} saved formation(s) and 0 tracked 10-match experiments. Launch and log matches inside an experiment to populate AI Tactical Memory.`,
      citations: [],
      suggestedFollowUps: [
        'Start a 10-match experiment from your current 4-1-2-3 setup.',
        'Log at least 3–10 matches so zone and goal correlations can be tracked.',
      ],
    };
  }

  const withMatches = blocks.filter((b) => b.summary.matchesPlayed > 0);
  const pool = withMatches.length > 0 ? withMatches : blocks;

  const citations: TacticalMemoryCitation[] = pool.slice(0, 6).map((b) => {
    const gfPerGame =
      b.summary.matchesPlayed > 0
        ? (b.summary.goalsFor / b.summary.matchesPlayed).toFixed(2)
        : '0.00';
    const gaPerGame =
      b.summary.matchesPlayed > 0
        ? (b.summary.goalsAgainst / b.summary.matchesPlayed).toFixed(2)
        : '0.00';
    return {
      blockId: b.id,
      blockName: b.name,
      formationName: b.formationName,
      teamPlaystyle: b.teamTactics.teamPlaystyle,
      record: `${b.summary.wins}W-${b.summary.draws}D-${b.summary.losses}L (${b.summary.winRatePct}%)`,
      keyStat: `${gfPerGame} GF/G · ${gaPerGame} GA/G · ${b.summary.matchesPlayed}/${b.targetMatches} matches`,
    };
  });

  if (config.geminiApiKey) {
    try {
      const compactRecords = blocks.map((b) => ({
        id: b.id,
        name: b.name,
        formationName: b.formationName,
        status: b.status,
        teamTactics: b.teamTactics,
        summary: {
          matchesPlayed: b.summary.matchesPlayed,
          wins: b.summary.wins,
          draws: b.summary.draws,
          losses: b.summary.losses,
          winRatePct: b.summary.winRatePct,
          goalsFor: b.summary.goalsFor,
          goalsAgainst: b.summary.goalsAgainst,
          avgPossessionPct: b.summary.avgPossessionPct,
          avgPassAccuracyPct: b.summary.avgPassAccuracyPct,
          avgRating: b.summary.avgRating,
          topScoredZones: b.summary.topScoredZones,
          topConcededZones: b.summary.topConcededZones,
        },
        latestSummary: b.latestAnalysis?.summary ?? null,
      }));

      const prompt = [
        'You are PitchLab Tactical Memory, a grounded cross-experiment football intelligence assistant.',
        'Answer the user question STRICTLY using the historical experiment records provided below.',
        'RULES:',
        '- Cite exact block names, formations, playstyles, W/D/L records, and 20-zone IDs from the records.',
        '- NEVER invent statistics or experiments not listed below.',
        '- If data is sparse (< 10 matches or missing stats), explicitly mention sample limitations.',
        '',
        `Question: "${question}"`,
        `Saved Formations Count: ${savedFormationCount}`,
        `Experiments Dataset: ${JSON.stringify(compactRecords)}`,
        '',
        'Provide a concise, analytical Markdown-free plain text answer (3-6 sentences).',
      ].join('\n');

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        config.geminiModel
      )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2 },
        }),
      });

      if (response.ok) {
        const payload = (await response.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const answer = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (answer) {
          return {
            provider: 'gemini',
            answer,
            citations,
            suggestedFollowUps: [
              'Which zones conceded the most goals across my experiments?',
              'Compare my highest-scoring formation against my best defensive block.',
            ],
          };
        }
      }
    } catch {
      // Fall through cleanly to deterministic grounded memory engine.
    }
  }

  // Deterministic grounded query engine fallback
  const q = question.toLowerCase();
  const rankedByAttack = [...pool].sort((a, b) => {
    const aRate = a.summary.matchesPlayed > 0 ? a.summary.goalsFor / a.summary.matchesPlayed : 0;
    const bRate = b.summary.matchesPlayed > 0 ? b.summary.goalsFor / b.summary.matchesPlayed : 0;
    return bRate - aRate;
  });
  const rankedByDefense = [...pool].sort((a, b) => {
    const aRate =
      a.summary.matchesPlayed > 0 ? a.summary.goalsAgainst / a.summary.matchesPlayed : 999;
    const bRate =
      b.summary.matchesPlayed > 0 ? b.summary.goalsAgainst / b.summary.matchesPlayed : 999;
    return aRate - bRate;
  });
  const rankedByWinRate = [...pool].sort((a, b) => b.summary.winRatePct - a.summary.winRatePct);

  let answer: string;
  if (q.includes('attack') || q.includes('scor') || q.includes('goal') && !q.includes('conced')) {
    const top = rankedByAttack[0];
    const gf =
      top.summary.matchesPlayed > 0
        ? (top.summary.goalsFor / top.summary.matchesPlayed).toFixed(2)
        : '0.00';
    const topZone = top.summary.topScoredZones[0];
    answer = `Best recorded attacking block is "${top.name}" (${top.formationName} · ${top.teamTactics.teamPlaystyle}), averaging ${gf} goals/match across ${top.summary.matchesPlayed} match(es) (${top.summary.goalsFor} GF total).${topZone ? ` Primary scoring channel: Zone ${topZone.zoneId} (${topZone.zoneName}, ${topZone.count} goals).` : ''}`;
  } else if (q.includes('defen') || q.includes('fewest') || q.includes('conced') || q.includes('leak')) {
    const bestDef = rankedByDefense[0];
    const ga =
      bestDef.summary.matchesPlayed > 0
        ? (bestDef.summary.goalsAgainst / bestDef.summary.matchesPlayed).toFixed(2)
        : '0.00';
    const leakZone = rankedByDefense[rankedByDefense.length - 1]?.summary.topConcededZones[0];
    answer = `Tightest defensive record belongs to "${bestDef.name}" (${bestDef.formationName} · ${bestDef.teamTactics.teamPlaystyle}) at ${ga} goals conceded/match across ${bestDef.summary.matchesPlayed} match(es) (${bestDef.summary.wins}W-${bestDef.summary.draws}D-${bestDef.summary.losses}L).${leakZone ? ` Elsewhere, the most frequent vulnerability appeared in Zone ${leakZone.zoneId} (${leakZone.zoneName}).` : ''}`;
  } else if (q.includes('zone')) {
    const zoneScored = new Map<number, { name: string; count: number }>();
    const zoneConceded = new Map<number, { name: string; count: number }>();
    for (const b of pool) {
      for (const z of b.summary.topScoredZones) {
        const cur = zoneScored.get(z.zoneId) ?? { name: z.zoneName, count: 0 };
        cur.count += z.count;
        zoneScored.set(z.zoneId, cur);
      }
      for (const z of b.summary.topConcededZones) {
        const cur = zoneConceded.get(z.zoneId) ?? { name: z.zoneName, count: 0 };
        cur.count += z.count;
        zoneConceded.set(z.zoneId, cur);
      }
    }
    const topS = [...zoneScored.entries()].sort((a, b) => b[1].count - a[1].count)[0];
    const topC = [...zoneConceded.entries()].sort((a, b) => b[1].count - a[1].count)[0];
    answer = `Across ${pool.length} tracked experiment(s), ${
      topS ? `Zone ${topS[0]} (${topS[1].name}) produced the most goals (${topS[1].count})` : 'no scoring zones are logged yet'
    }, while ${
      topC ? `Zone ${topC[0]} (${topC[1].name}) was the highest-conceding corridor (${topC[1].count})` : 'no conceded zones are logged yet'
    }.`;
  } else {
    const leader = rankedByWinRate[0];
    const runnerUp = rankedByWinRate[1];
    answer = `Across ${blocks.length} stored experiment(s) (${savedFormationCount} saved formations), "${leader.name}" (${leader.formationName} · ${leader.teamTactics.teamPlaystyle}) leads with ${leader.summary.winRatePct}% win rate (${leader.summary.wins}W-${leader.summary.draws}D-${leader.summary.losses}L across ${leader.summary.matchesPlayed} matches).${runnerUp ? ` Second highest is "${runnerUp.name}" (${runnerUp.formationName}) at ${runnerUp.summary.winRatePct}%.` : ''}`;
  }

  return {
    provider: 'heuristic',
    answer,
    citations,
    suggestedFollowUps: [
      'Which formation has produced the best attacking output?',
      'Which setup conceded the fewest goals?',
      'Which 20-zone corridors create or concede the most goals?',
    ],
  };
}
