import type { ServerConfig } from '../config.js';
import type {
  CoachChatMessageInput,
  CoachChatResponse,
  MatchBlockDetail,
} from '../domain/types.js';
import { callGeminiGenerateContent, type GeminiContentTurn } from './geminiClient.js';
import { buildReadableTacticalBrief } from './tacticalAnalysisService.js';

function truncateText(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  return `${value.slice(0, maxChars)}\n... [truncated for context budget]`;
}

export function generateCoachStarterPrompts(block: MatchBlockDetail): string[] {
  const analysis = block.latestAnalysis;
  const namedPlayers: string[] = [];

  for (const m of block.matches) {
    for (const r of m.playerRatings ?? []) {
      if (r.playerName?.trim() && !namedPlayers.includes(r.playerName.trim())) {
        namedPlayers.push(r.playerName.trim());
      }
    }
  }
  for (const p of block.players) {
    if (p.assignedPlayer?.name?.trim() && !namedPlayers.includes(p.assignedPlayer.name.trim())) {
      namedPlayers.push(p.assignedPlayer.name.trim());
    }
  }

  const featuredPlayer = namedPlayers[0];
  const primaryConcededZone = block.summary.topConcededZones[0];
  const weakestCategory = analysis?.structuredReport?.scorecard
    .filter((s) => typeof s.score === 'number')
    .sort((a, b) => (a.score ?? 100) - (b.score ?? 100))[0];

  const starters: string[] = [];

  if (featuredPlayer) {
    starters.push(
      `How did ${featuredPlayer} perform across this experiment, and should I tweak their role or instructions?`
    );
  } else {
    starters.push('Which positions in my XI are carrying the team vs. underperforming?');
  }

  if (primaryConcededZone) {
    starters.push(
      `Why am I conceding goals through ${primaryConcededZone.zoneName} (Zone ${primaryConcededZone.zoneId}), and how do I stop it?`
    );
  } else if (weakestCategory) {
    starters.push(
      `My ${weakestCategory.category} scored ${weakestCategory.score}/100 — what is causing this and what fixes it?`
    );
  } else {
    starters.push('How can I improve my defensive stability and transition protection?');
  }

  starters.push(
    'Would a 4-3-2-1 or 4-2-1-3 with 2 DMFs work better than my current setup based on my 10 matches?'
  );
  starters.push('If you were my coach, what is the single #1 change I should make before my next match?');

  return starters;
}

function buildGeneratedReportSummary(block: MatchBlockDetail): string {
  const analysis = block.latestAnalysis;
  if (!analysis) {
    return 'No Executive AI Tactical Report has been generated yet.';
  }

  const structured = analysis.structuredReport;
  const parts: string[] = [
    `REPORT METADATA: Provider=${analysis.provider.toUpperCase()}${analysis.modelUsed ? ` (${analysis.modelUsed})` : ''}, Status=${analysis.isPreliminary ? 'Interim Preview' : 'Completed Report'}, Generated=${analysis.createdAt}`,
    `EXECUTIVE VERDICT SUMMARY: ${analysis.summary}`,
  ];

  if (analysis.strengths.length > 0) {
    parts.push(`REPORT STRENGTHS: ${analysis.strengths.join(' | ')}`);
  }
  if (analysis.weaknesses.length > 0) {
    parts.push(`REPORT WEAKNESSES: ${analysis.weaknesses.join(' | ')}`);
  }

  if (structured?.customPromptResponse?.trim()) {
    parts.push(
      'GENERATED EXECUTIVE AI TACTICAL REPORT (CUSTOM / FULL ANALYSIS):',
      truncateText(structured.customPromptResponse.trim(), 14000)
    );
  } else if (structured?.sections) {
    const s = structured.sections;
    const sectionBlocks = [
      s.executiveSummary ? `Executive Summary: ${s.executiveSummary}` : '',
      s.formationOverview ? `Formation Overview: ${s.formationOverview}` : '',
      s.attackingPerformance ? `Attacking Performance: ${s.attackingPerformance}` : '',
      s.defensivePerformance ? `Defensive Performance: ${s.defensivePerformance}` : '',
      s.midfieldPerformanceAnalysis ? `Midfield Analysis: ${s.midfieldPerformanceAnalysis}` : '',
      s.specialControlsAndHabitsAnalysis
        ? `Special Controls & Command Habits: ${s.specialControlsAndHabitsAnalysis}`
        : '',
      s.positionalPlay20ZoneAnalysis ? `20-Zone Analysis: ${s.positionalPlay20ZoneAnalysis}` : '',
      s.playerPerformanceReview ? `Player Performance Review: ${s.playerPerformanceReview}` : '',
      s.goalsScoredAndConcededAnalysis
        ? `Goals Scored vs Conceded: ${s.goalsScoredAndConcededAnalysis}`
        : '',
      s.overallVerdict ? `Overall Verdict: ${s.overallVerdict}` : '',
    ].filter(Boolean);
    if (sectionBlocks.length > 0) {
      parts.push('GENERATED REPORT SECTIONS:', sectionBlocks.join('\n'));
    }
  }

  if (structured?.scorecard && structured.scorecard.length > 0) {
    parts.push(
      'SUITABILITY SCORECARD:\n' +
        structured.scorecard
          .map(
            (c) =>
              `  - ${c.category}: ${c.score !== null ? `${c.score}/100` : 'Insufficient Data'} (${c.basis}) — ${c.reasoning}`
          )
          .join('\n')
    );
  }

  if (structured?.priorityRecommendations && structured.priorityRecommendations.length > 0) {
    parts.push(
      'REPORT PRIORITY RECOMMENDATIONS:\n' +
        structured.priorityRecommendations
          .map(
            (rec) =>
              `  - P${rec.priorityLevel} (${rec.priorityLabel}): ${rec.title} | Change: ${rec.whatToChange} | Why: ${rec.whyNeeded} | Upside: ${rec.expectedImprovement}`
          )
          .join('\n')
    );
  }

  if (structured?.finalVerdictChecklist) {
    const fvc = structured.finalVerdictChecklist;
    parts.push(
      `FINAL VERDICT CHECKLIST: SuitableForPlaystyle="${fvc.suitableForPlaystyle}" | Continue="${fvc.shouldContinueUsing}" | CoreBottleneck="${fvc.biggestWeakness}" | WorthTesting="${fvc.worthTestingAlternative}"`
    );
  }

  return parts.join('\n\n');
}

export function buildCoachSystemInstruction(block: MatchBlockDetail): string {
  const tacticalBrief = buildReadableTacticalBrief(block);
  const reportSummary = buildGeneratedReportSummary(block);

  return [
    '=== ROLE: AI FOOTBALL COACH (PERSONAL eFOOTBALL TACTICAL ASSISTANT) ===',
    'You are the user\'s dedicated eFootball Tactical Coach & Performance Analyst inside PitchLab.',
    'You have personally studied their locked squad, 10 matches, 6 Analysis screenshots, and the completed Executive AI Tactical Report.',
    '',
    '=== PERSONALITY & COACHING PHILOSOPHY ===',
    '- Confident, calm, direct, honest, analytical, and supportive — like a real competitive tactical coach you can trust.',
    '- NEVER blindly flatter or agree just to please the user. If a player, playstyle, instruction, or formation is hurting performance, say so clearly and prove why using their report & match evidence.',
    '- Speak clearly in plain football language without bloated jargon.',
    '',
    '=== STRICT GROUNDING & DATA INTEGRITY RULES (MANDATORY) ===',
    '1. SOURCE OF TRUTH: Base every claim on the Generated Executive AI Tactical Report and the 10-Match / 6-Screen Experiment Dataset below.',
    '2. ZERO FABRICATION: NEVER invent player statistics, ratings, match minutes, shot counts, or Division numbers that are not present in the context below.',
    '3. HANDLE GAPS HONESTLY: If the user asks about a player, stat, or match detail not logged in the report or matches (or marked unknown), state that clearly right up front and still give the most honest tactical evaluation possible using what IS present.',
    '4. SYNTHESIZE ACROSS DATA: Connect squad playstyles (Attacking + Defending), Fluid Attacking/Defending zone shifts, Individual Instructions, match ratings/notes, Goal/Concede patterns, and the 6 Analysis screens (never confuse Div. 1-4 benchmark bars with "You" stats).',
    '5. FORMATION EVALUATION VERDICT: Whenever the user proposes or asks about testing an alternative formation or setup (e.g., 4-3-2-1 with 2 DMFs / 1 CMF / 2 AMFs), evaluate it directly against their 10-match results, defensive transition leaks, attacking width, and available player playstyles — and explicitly give one clear verdict: **Recommended**, **Situational**, or **Not Recommended**.',
    '',
    '=== ADAPTIVE RESPONSE FORMAT ===',
    '- For quick/simple clarifying questions: give a sharp, direct answer (2–4 concise paragraphs or bullets) grounded in the evidence.',
    '- For deeper player, tactical, formation, or strategy questions, structure cleanly in scannable Markdown:',
    '  ### 1. Direct Verdict',
    '  *(State a clear answer immediately — include Recommended / Situational / Not Recommended if evaluating a formation or setup.)*',
    '  ### 2. Tactical Analysis',
    '  *(Connect specific evidence from the 10 matches, 6 screenshots, player ratings, and instructions.)*',
    '  ### 3. Strengths (Pros)',
    '  ### 4. Weaknesses (Cons)',
    '  ### 5. Recommended Improvements',
    '  *(Concrete changes to roles, Attacking/Defending playstyles, Fluid Attacking/Defending positions, instructions, subs, or controller habits.)*',
    '  ### 6. Alternative Tactical Options',
    '  *(Include when evaluating formations or tactical pivots, noting pros/cons of each option.)*',
    '  ### 7. Final Coaching Advice',
    '  *(End with the single clearest action for their next match.)*',
    '  *(Adapt dynamically — omit sections like Alternative Tactical Options when not relevant to a focused player/stat question so nothing feels padded.)*',
    '',
    '=== GENERATED EXECUTIVE AI TACTICAL REPORT ===',
    reportSummary,
    '',
    '=== FULL EXPERIMENT DATASET (10 MATCHES, 6 SCREENSHOTS, SQUAD & GOAL TELEMETRY) ===',
    truncateText(tacticalBrief, 18000),
  ].join('\n');
}

export function buildOfflineCoachReply(
  block: MatchBlockDetail,
  message: string,
  reason?: string
): string {
  const analysis = block.latestAnalysis;
  const q = message.toLowerCase();
  const { summary, teamTactics, matches, players, bench } = block;
  const starters = players;

  // Check if the user asked about a specific player in squad or match ratings
  const allRatings = matches.flatMap((m) =>
    (m.playerRatings ?? []).map((r) => ({ matchNumber: m.matchNumber, ...r }))
  );

  const playerCandidates = new Set<string>();
  for (const p of starters) {
    if (p.assignedPlayer?.name) playerCandidates.add(p.assignedPlayer.name);
  }
  for (const b of bench ?? []) {
    if (b.assignedPlayer?.name) playerCandidates.add(b.assignedPlayer.name);
  }
  for (const r of allRatings) {
    if (r.playerName) playerCandidates.add(r.playerName);
  }

  const matchedPlayerName = Array.from(playerCandidates).find((name) => {
    const tokens = name.toLowerCase().split(/\s+/).filter((t) => t.length >= 3);
    return q.includes(name.toLowerCase()) || tokens.some((tok) => q.includes(tok));
  });

  if (matchedPlayerName) {
    const playerEntries = allRatings.filter(
      (r) => r.playerName?.toLowerCase() === matchedPlayerName.toLowerCase()
    );
    const slotInfo =
      starters.find((p) => p.assignedPlayer?.name === matchedPlayerName) ?? null;
    const benchInfo =
      (bench ?? []).find((b) => b.assignedPlayer?.name === matchedPlayerName) ?? null;

    if (playerEntries.length > 0) {
      const avg = (
        playerEntries.reduce((acc, r) => acc + r.rating, 0) / playerEntries.length
      ).toFixed(2);
      const goals = playerEntries.reduce((acc, r) => acc + (r.goals ?? 0), 0);
      const assists = playerEntries.reduce((acc, r) => acc + (r.assists ?? 0), 0);
      const kp = playerEntries.reduce((acc, r) => acc + (r.keyPasses ?? 0), 0);
      const notes = playerEntries
        .filter((r) => r.observation?.trim())
        .map((r) => `M${r.matchNumber}: "${r.observation!.trim()}"`);

      const verdictLabel =
        Number(avg) >= 7.0
          ? `${matchedPlayerName} has been a reliable positive contributor across this block.`
          : Number(avg) >= 6.4
            ? `${matchedPlayerName} has delivered steady but unspectacular minutes.`
            : `${matchedPlayerName} has struggled to hit consistent match ratings in this role.`;

      return [
        `### 1. Direct Verdict\n**${verdictLabel}** Logged across ${playerEntries.length} match appearance(s) with a **${avg} average rating**.`,
        `### 2. Tactical Analysis\n- **Output Logged:** ${goals} goal(s), ${assists} assist(s), ${kp} key pass(es).\n- **Squad Role:** ${slotInfo ? `Starter #${slotInfo.id} (${slotInfo.code}@Z${slotInfo.zoneId ?? '?'}, ATK: ${slotInfo.assignedPlayer?.attackingPlaystyle || 'n/a'} / DEF: ${slotInfo.assignedPlayer?.defendingPlaystyle || 'n/a'})` : benchInfo ? `Bench B${benchInfo.benchSlot} (${benchInfo.code})` : `Logged position(s): ${Array.from(new Set(playerEntries.map((e) => e.code))).join(', ')}`}${notes.length > 0 ? `\n- **Your Notes:** ${notes.slice(0, 3).join(' · ')}` : ''}`,
        `### 3. Final Coaching Advice\nKeep monitoring ${matchedPlayerName}'s ratings after any instruction or Fluid-phase tweak.${reason ? `\n\n*(Offline report-summary mode: ${reason})*` : ''}`,
      ].join('\n\n');
    }

    return [
      `### 1. Direct Verdict\n**Insufficient match-rating data for ${matchedPlayerName}.** They appear in your squad setup (${slotInfo ? `Starter ${slotInfo.code}` : benchInfo ? `Bench B${benchInfo.benchSlot}` : 'roster'}), but individual match ratings were not logged for them across the ${summary.matchesPlayed} match(es).`,
      `### 2. Final Coaching Advice\nEnable **Save match appearances & player ratings** inside upcoming match logs so I can track ${matchedPlayerName}'s exact rating trend, goals, and key passes.${reason ? `\n\n*(Offline report-summary mode: ${reason})*` : ''}`,
    ].join('\n\n');
  }

  // Check if user asks about an alternative formation
  const formationMatch = message.match(/\b[345]-[1-5]-[1-4](?:-[1-3])?\b/);
  if (formationMatch) {
    const proposed = formationMatch[0];
    const gaPg = summary.matchesPlayed > 0 ? (summary.goalsAgainst / summary.matchesPlayed).toFixed(2) : '0';
    const gfPg = summary.matchesPlayed > 0 ? (summary.goalsFor / summary.matchesPlayed).toFixed(2) : '0';
    const hasNarrowHint = q.includes('amf') || proposed === '4-3-2-1' || proposed === '4-3-1-2';
    const doublePivotMention = q.includes('2 dmf') || q.includes('double pivot') || proposed.startsWith('4-2-');

    return [
      `### 1. Direct Verdict\n**Situational** — Testing **${proposed}** addresses parts of your current ${block.formationName} (${summary.wins}W-${summary.draws}D-${summary.losses}L, ${gfPg} GF/G vs ${gaPg} GA/G), but introduces trade-offs you should control deliberately.`,
      `### 2. Tactical Analysis\n- **Current Baseline:** ${analysis?.summary ?? `${block.formationName} averaged ${gfPg} scored and ${gaPg} conceded per match.`}\n- **Reported Bottleneck:** ${analysis?.structuredReport?.finalVerdictChecklist.biggestWeakness ?? analysis?.weaknesses[0] ?? 'Defensive stability in transitions.'}`,
      `### 3. Strengths & Trade-Offs of ${proposed}\n- **Pros:** ${doublePivotMention ? 'Adding a 2-DMF screen directly reinforces central transition protection ahead of your CBs.' : 'Adjusts midfield spacing to give your striker cleaner support.'}\n- **Cons:** ${hasNarrowHint ? 'Narrow central channels (1 CMF + 2 AMFs without natural wingers) rely heavily on fullbacks for width, which can leave wide counterattack lanes exposed unless balanced with Defensive/Anchored instructions.' : 'Switching shapes alters several zone links at once, making it harder to isolate what fixed your issue.'}`,
      `### 4. Final Coaching Advice\nTest **${proposed}** only if your priority recommendations (${analysis?.structuredReport?.priorityRecommendations?.[0]?.title ?? 'central defensive shielding'}) are locked in cleanly with complementary **Anchor Man / Box-to-Box** or **Build Up / Destroyer** roles.${reason ? `\n\n*(Offline report-summary mode: ${reason})*` : ''}`,
    ].join('\n\n');
  }

  const topRec = analysis?.structuredReport?.priorityRecommendations?.[0];
  const primaryWeakness =
    analysis?.structuredReport?.finalVerdictChecklist.biggestWeakness ??
    analysis?.weaknesses[0] ??
    'Not enough telemetry logged yet to isolate one root weakness.';

  return [
    `### 1. Direct Verdict\nAcross your **${summary.matchesPlayed}/${block.targetMatches} matches** (${summary.wins}W-${summary.draws}D-${summary.losses}L, **${summary.goalsFor} GF / ${summary.goalsAgainst} GA**) in **${block.formationName} (${teamTactics.teamPlaystyle})**: ${analysis?.summary ?? 'Your generated report flags clear attacking and defensive trade-offs.'}`,
    `### 2. Key Report Findings\n- **Working Well:** ${analysis?.strengths.join('; ') || 'Consistent structure in phases where your midfield holds shape.'}\n- **Primary Bottleneck:** ${primaryWeakness}${summary.topConcededZones.length > 0 ? `\n- **Top Conceded Zones:** ${summary.topConcededZones.slice(0, 3).map((z) => `Z${z.zoneId} (${z.count}×)`).join(', ')}` : ''}`,
    `### 3. Priority Improvement\n${topRec ? `**${topRec.title}:** ${topRec.whatToChange} — *${topRec.whyNeeded}*` : analysis?.structuredReport?.finalVerdictChecklist.worthTestingAlternative || 'Focus on protecting transition spaces behind your midfield before altering multiple variables.'}`,
    `### 4. Final Coaching Advice\nLock one controlled adjustment into your next experiment and re-run Gemini analysis once live API capacity recovers.${reason ? `\n\n*(Offline report-summary mode: ${reason})*` : ''}`,
  ].join('\n\n');
}

export async function askAiCoach(params: {
  block: MatchBlockDetail;
  message: string;
  history?: CoachChatMessageInput[];
  config: ServerConfig;
}): Promise<CoachChatResponse> {
  const { block, message, history = [], config } = params;
  const suggestedQuestions = generateCoachStarterPrompts(block);

  if (!config.geminiApiKey) {
    return {
      reply: buildOfflineCoachReply(
        block,
        message,
        'GEMINI_API_KEY is not configured on the backend server.'
      ),
      provider: 'heuristic',
      providerReason: 'GEMINI_API_KEY is not configured on the backend server.',
      suggestedQuestions,
    };
  }

  const systemInstruction = buildCoachSystemInstruction(block);
  const recentHistory = history.slice(-16);

  const contents: GeminiContentTurn[] = [
    ...recentHistory.map((msg) => ({
      role: (msg.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
      parts: [{ text: msg.content }],
    })),
    {
      role: 'user',
      parts: [{ text: message.trim() }],
    },
  ];

  const callResult = await callGeminiGenerateContent({
    apiKey: config.geminiApiKey,
    preferredModel: config.geminiModel,
    systemInstruction,
    contents,
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: 4096,
    },
  });

  if (!callResult.ok) {
    return {
      reply: buildOfflineCoachReply(block, message, callResult.reason),
      provider: 'heuristic',
      providerReason: callResult.reason,
      suggestedQuestions,
    };
  }

  return {
    reply: callResult.text.trim(),
    provider: 'gemini',
    modelUsed: callResult.modelUsed,
    suggestedQuestions,
  };
}
