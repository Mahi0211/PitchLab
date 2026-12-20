import type { ServerConfig } from '../config.js';
import type { ProgressionAllocation } from '../domain/efootballProgression.js';
import type {
  BuildOptimizationResult,
  CandidatePlayerProfile,
  FormationCoachAttachmentMeta,
  FormationCoachMessage,
  FormationCoachMode,
  FormationCoachStructuredPayload,
  PersistentGameplayKnowledge,
  PlayerEvaluationResult,
} from '../domain/types.js';
import type { BlockRepository } from '../repositories/blockRepo.js';
import type { PlayerRepository } from '../repositories/playerRepo.js';
import {
  analyzeAndOptimizeBuild,
  type BuildAnalysisInput,
} from './buildOptimizationEngine.js';
import { isSupportedCoachMimeType } from './coachService.js';
import {
  catalogRecordToCandidate,
  extractEfhubPlayersFromAttachments,
  findCatalogPlayersMentioned,
  type EfhubAttachmentFile,
} from './efhubPlayerDataService.js';
import {
  buildPersistentGameplayKnowledge,
  formatKnowledgeForPrompt,
  loadDetailedExperiments,
  selectRelevantExperiments,
} from './experimentIntelligenceService.js';
import {
  buildFormationContext,
  formatFormationContextForPrompt,
  type FormationContextSnapshot,
  type RawFormationContextInput,
} from './formationContextService.js';
import { callGeminiGenerateContent, type GeminiContentTurn } from './geminiClient.js';
import { evaluateCandidatePlayers } from './playerRecommendationEngine.js';

export { isSupportedCoachMimeType };

const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

function normalizeMime(mime: string, filename: string): string {
  const lower = mime.toLowerCase();
  if (IMAGE_MIMES.has(lower) || lower === 'application/pdf') return lower;
  const dot = filename.lastIndexOf('.');
  const ext = dot !== -1 ? filename.slice(dot).toLowerCase() : '';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.json') return 'application/json';
  if (ext === '.csv') return 'text/csv';
  if (ext === '.md') return 'text/markdown';
  if (lower.startsWith('text/')) return lower;
  return 'text/plain';
}

export function inferCoachMode(params: {
  explicitMode?: FormationCoachMode;
  message: string;
  candidateCount: number;
  hasBuildInput: boolean;
}): FormationCoachMode {
  if (params.explicitMode && params.explicitMode !== 'general') return params.explicitMode;
  if (params.hasBuildInput) return 'build_optimize';
  const q = params.message.toLowerCase();
  if (
    q.includes('build') ||
    q.includes('progression') ||
    q.includes('allocation') ||
    q.includes('optimize') ||
    q.includes('points')
  ) {
    return 'build_optimize';
  }
  if (
    params.candidateCount >= 2 ||
    q.includes('pack') ||
    q.includes('festive') ||
    q.includes('should i sign') ||
    q.includes('which player') ||
    q.includes('draw') ||
    q.includes('spin')
  ) {
    return 'pack_eval';
  }
  if (q.includes('compare') || q.includes('better than') || /\bvs\.?\b/.test(q)) {
    return 'player_compare';
  }
  if (
    q.includes('learn') ||
    q.includes('previous experiment') ||
    q.includes('history') ||
    q.includes('pattern')
  ) {
    return 'experiment_learnings';
  }
  if (
    q.includes('weakness') ||
    q.includes('upgrade first') ||
    q.includes('missing playstyle') ||
    q.includes('balanced') ||
    q.includes('formation')
  ) {
    return 'formation_audit';
  }
  return 'general';
}

export function buildFormationCoachStarters(
  ctx: FormationContextSnapshot,
  knowledge: PersistentGameplayKnowledge
): string[] {
  const starters: string[] = [];
  const topWeakPos = knowledge.priorityUpgradePositions[0];

  if (topWeakPos) {
    starters.push(
      `What is my biggest weakness in ${ctx.formationName} — and what profile should replace ${topWeakPos.code}?`
    );
  } else {
    starters.push(`What is the biggest weakness in my current ${ctx.formationName}, and which position should I upgrade first?`);
  }

  starters.push(
    'Which player from a new pack fits my formation and experiments the most? (Attach pack screenshots or paste player names/stats)'
  );
  starters.push(
    'Attach an eFHUB reference build screenshot — is it optimal for my gameplay, or how should I adjust it?'
  );

  if (knowledge.totalExperiments > 0) {
    starters.push(
      'What confirmed patterns have you learned across all my previous experiments?'
    );
  } else {
    starters.push(
      'What playstyle or role balance is missing from my starting XI right now?'
    );
  }

  return starters;
}

function buildSystemInstruction(params: {
  ctx: FormationContextSnapshot;
  relevantBlocksText: string;
  mode: FormationCoachMode;
  evaluations?: PlayerEvaluationResult[];
  buildReport?: BuildOptimizationResult;
  missingEfhubPlayers: string[];
}): string {
  const { ctx, relevantBlocksText, mode, evaluations, buildReport, missingEfhubPlayers } = params;

  const evalText =
    evaluations && evaluations.length > 0
      ? `PRE-COMPUTED CANDIDATE EVALUATIONS (DO NOT RANK BY OVR ALONE):\n${evaluations
          .map(
            (e, idx) =>
              `  ${idx + 1}. ${e.candidate.name} (${e.candidate.naturalPosition}${
                e.candidate.overallRating ? `, OVR ${e.candidate.overallRating}` : ''
              }${e.candidate.attackingPlaystyle ? `, ${e.candidate.attackingPlaystyle}` : ''}) -> Verdict=${e.verdict.toUpperCase()}, Fit=${e.fitScore}/100, PosFit=${e.positionFitScore}, StyleFit=${e.playstyleFitScore}, AttrFit=${
                e.attributeFitScore ?? 'NO_DATA'
              }, Target=${e.targetPosition}${e.replacesPlayerName ? ` (vs ${e.replacesPlayerName})` : ''} | Pros: ${e.pros.join('; ')} | Cons: ${e.cons.join('; ')}${
                e.missingDataWarnings.length ? ` | Missing: ${e.missingDataWarnings.join(', ')}` : ''
              }`
          )
          .join('\n')}`
      : '';

  const buildText = buildReport
    ? `VERIFIED eFOOTBALL PROGRESSION BUILD ANALYSIS (4-LEVEL BAND MATH: 1-4=1pt, 5-8=2pt, 9-12=3pt, 13+=4pt):\n` +
      `  Player=${buildReport.playerName ?? 'Target'} | Pos=${buildReport.position} | Playstyle=${buildReport.playstyle ?? 'unspecified'} | Team=${buildReport.teamPlaystyle}\n` +
      `  Budget=${buildReport.budget} | OriginalUsed=${buildReport.originalPointsUsed} (valid=${buildReport.originalValid}) | RecommendedUsed=${buildReport.recommendedPointsUsed} (valid=${buildReport.recommendedValid})\n` +
      `  Verdict=${buildReport.verdict.toUpperCase()} — ${buildReport.verdictReason}\n` +
      `  Changes:\n${buildReport.categoryRows
        .map(
          (r) =>
            `    - ${r.label} (${r.attributes.join('/')}): ${r.originalLevel}→${r.recommendedLevel} (${r.originalCost}→${r.recommendedCost} pts)`
        )
        .join('\n')}\n` +
      (buildReport.inefficiencies.length > 0
        ? `  Inefficiencies: ${buildReport.inefficiencies.join(' | ')}\n`
        : '') +
      (buildReport.benefits.length > 0 ? `  Benefits: ${buildReport.benefits.join(' | ')}\n` : '') +
      (buildReport.tradeOffs.length > 0 ? `  TradeOffs: ${buildReport.tradeOffs.join(' | ')}\n` : '')
    : '';

  const missingWarning =
    missingEfhubPlayers.length > 0
      ? `EFHUB DATA NOTICE: Missing verified attribute/build data for: ${missingEfhubPlayers.join(', ')}. NEVER fabricate their stats, skills, or builds — clearly state they need to attach an eFHUB screenshot/JSON or save those details into the Player DB.`
      : '';

  return [
    '=== ROLE: AI FORMATION COACH (PERSONALIZED eFOOTBALL TACTICAL ANALYST, RECRUITMENT SCOUT & BUILD SPECIALIST) ===',
    'You sit directly inside PitchLab Formation Lab with persistent memory of the user\'s saved squad, live formation, and historical 10-match experiments.',
    `ACTIVE FOCUS MODE: ${mode}`,
    '',
    '=== CRITICAL DECISION & ACCURACY RULES (MANDATORY) ===',
    '1. NEVER recommend a player or build based on Overall Rating (OVR) alone.',
    '2. ALWAYS ground recommendations in the user\'s actual Formation Context, positional weaknesses, playstyle synergies, and verified historical experiment results below.',
    '3. DISTINGUISH CONFIRMED vs EXPERIMENTAL evidence explicitly (e.g., patterns from 2+ experiments / 8+ matches vs single-experiment signals).',
    '4. ZERO FABRICATION: NEVER invent eFHUB stats, attributes, skills, boosters, weak foot, progression allocations, match scores, or ratings that are not provided below or visible in attached images.',
    '5. PROGRESSION MATH: When discussing progression builds, rely ONLY on the VERIFIED 4-level band numbers computed below (1-4=1pt, 5-8=2pt, 9-12=3pt, 13-16=4pt). Never propose an unverified over-budget distribution.',
    '6. EFHUB LIMITATION TRANSPARENCY: eFHUB has no public scraping API, so if the user asks about players not in their Player DB or attachments, clearly ask them to attach an eFHUB card/pack/build screenshot or paste the stats/JSON instead of guessing.',
    '',
    '=== VISUAL PRESENTATION & RESPONSE FORMAT (CHATGPT-GRADE SCANNABLE UI) ===',
    '- Start EVERY substantial reply with a crisp 1–2 sentence **TL;DR blockquote callout** (`> **Verdict:** ...`).',
    '- Use clear `##` section headings with concise titles so the UI renders each section as a distinct color-coded card (e.g., `## 1. Formation Requirements & Weaknesses`, `## 2. Player Comparison`, `## 3. Strengths (Pros)`, `## 4. Weaknesses & Risks`, `## 5. Recommended Build`, `## 6. Final Recommendation & Verdict`).',
    '- ALWAYS use **Markdown tables** when comparing 2+ players (`| Player | Pos | Playstyle | Fit | Verdict | Key Trade-off |`) or showing progression allocations (`| Category | Orig | Recommended | Why |`). Use exact status tags in cells: `TOP PICK`, `STRONG ALT`, `SITUATIONAL`, `AVOID`, `KEEP`, `ADJUST`, `REBUILD`.',
    '- Write short, scannable key-value bullets (`- **Label:** concise point`) — NEVER write long walls of text.',
    '- For Pack / Player Recruitment requests: include Formation Requirements, Player Comparison table, Squad Upgrade breakdown, and Final Verdict.',
    '- For Player Build Optimization requests: include Current Build, Evaluation, Recommended Build table (exact verified 4-level band totals), and Final Verdict.',
    '',
    '=== CURRENT FORMATION & LIVE SQUAD ===',
    formatFormationContextForPrompt(ctx),
    '',
    '=== PERSISTENT CROSS-EXPERIMENT GAMEPLAY KNOWLEDGE ===',
    relevantBlocksText,
    evalText ? `\n${evalText}` : '',
    buildText ? `\n${buildText}` : '',
    missingWarning ? `\n${missingWarning}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function buildOfflineReply(params: {
  mode: FormationCoachMode;
  ctx: FormationContextSnapshot;
  knowledge: PersistentGameplayKnowledge;
  evaluations?: PlayerEvaluationResult[];
  buildReport?: BuildOptimizationResult;
  missingEfhubPlayers: string[];
  hasImages: boolean;
  reason?: string;
}): string {
  const { mode, ctx, knowledge, evaluations, buildReport, missingEfhubPlayers, hasImages, reason } =
    params;
  const note = reason ? `\n\n*(Deterministic offline mode: ${reason})*` : '';

  if (mode === 'build_optimize' && buildReport) {
    return [
      `### 1. Current Build\n- **${buildReport.playerName || 'Target Player'} (${buildReport.position}${buildReport.playstyle ? ` · ${buildReport.playstyle}` : ''})**\n- **Points Used:** ${buildReport.originalPointsUsed} / ${buildReport.budget} (${buildReport.originalValid ? 'Valid' : 'OVER BUDGET'})`,
      `### 2. Build Evaluation\n- **Verdict:** **${buildReport.verdict.toUpperCase()}** — ${buildReport.verdictReason}${buildReport.inefficiencies.length > 0 ? `\n- **Inefficiencies:** ${buildReport.inefficiencies.join(' ')}` : ''}`,
      `### 3. Recommended Build (Verified 4-Level Band Math)\n${buildReport.categoryRows
        .map(
          (r) =>
            `- **${r.label}:** ${r.originalLevel} → **${r.recommendedLevel}** (${r.originalCost} → ${r.recommendedCost} pts)`
        )
        .join('\n')}\n- **Verified Total:** **${buildReport.recommendedPointsUsed} / ${buildReport.budget} pts**`,
      `### 4. Final Verdict\n${buildReport.benefits.map((b) => `- ${b}`).join('\n')}${
        buildReport.tradeOffs.length > 0
          ? `\n\n**Trade-offs:**\n${buildReport.tradeOffs.map((t) => `- ${t}`).join('\n')}`
          : ''
      }${note}`,
    ].join('\n\n');
  }

  if ((mode === 'pack_eval' || mode === 'player_compare') && evaluations && evaluations.length > 0) {
    const top = evaluations[0];
    const alt = evaluations[1];
    const avoid = evaluations.filter((e) => e.verdict === 'avoid');
    return [
      `### 1. Formation Requirements\n- **Setup:** ${ctx.formationName} (${ctx.teamTactics.teamPlaystyle})\n- **Priority Weaknesses:** ${
        knowledge.priorityUpgradePositions.length > 0
          ? knowledge.priorityUpgradePositions.map((u) => `${u.code} (${u.reason})`).join(' · ')
          : ctx.missingRoleSignals.join(' · ') || 'No critical positional leak flagged yet.'
      }`,
      `### 2. Top Fit Evaluation\n- **Best Signing: ${top.candidate.name}** (${top.targetPosition}, Fit **${top.fitScore}/100**, Verdict: **${top.verdict.replace('_', ' ').toUpperCase()}**)\n- ${top.summary}\n- **Pros:** ${top.pros.join('; ')}${top.cons.length > 0 ? `\n- **Cons:** ${top.cons.join('; ')}` : ''}${top.missingDataWarnings.length > 0 ? `\n- **Data Gaps:** ${top.missingDataWarnings.join(' ')}` : ''}`,
      alt
        ? `### 3. Squad Comparison & Alternatives\n- **Alternative:** **${alt.candidate.name}** (${alt.targetPosition}, Fit **${alt.fitScore}/100** — ${alt.verdict.replace('_', ' ')})${
            avoid.length > 0 ? `\n- **Avoid for This Formation:** ${avoid.map((a) => `${a.candidate.name} (${a.targetPosition}, Fit ${a.fitScore}/100)`).join(', ')}` : ''
          }`
        : `### 3. Data Notice\nAttach more candidate player screenshots/JSON to rank an entire pack side-by-side.`,
      `### 4. Final Recommendation\nPrioritize **${top.candidate.name}** for your **${top.targetPosition}** role based on tactical fit rather than overall rating alone.${
        missingEfhubPlayers.length > 0
          ? ` *Note: Missing verified eFHUB attributes for ${missingEfhubPlayers.join(', ')}.*`
          : ''
      }${note}`,
    ].join('\n\n');
  }

  if (hasImages) {
    return `### Vision Extraction Unavailable\nI received your attached eFHUB image(s), but pixel-level extraction requires live Gemini Vision connectivity.${note}`;
  }

  const upgradeText =
    knowledge.priorityUpgradePositions.length > 0
      ? knowledge.priorityUpgradePositions
          .map(
            (u) =>
              `- **${u.code} (${u.severity.toUpperCase()}):** ${u.reason} → Target: *${u.recommendedPlaystyles.join(', ')}*`
          )
          .join('\n')
      : ctx.missingRoleSignals.length > 0
        ? ctx.missingRoleSignals.map((w) => `- ${w}`).join('\n')
        : '- No critical positional weakness flagged yet — log more 10-match experiments with individual player ratings.';

  const patternText =
    knowledge.patterns.length > 0
      ? knowledge.patterns
          .map((p) => `- **[${p.evidenceLevel.toUpperCase()}] ${p.title}:** ${p.detail}`)
          .join('\n')
      : '- No cross-experiment patterns logged yet.';

  return [
    `### 1. Formation & Gameplay Snapshot\n- **Active Setup:** ${ctx.formationName} (${ctx.teamTactics.teamPlaystyle}, Fluid: ${ctx.fluidFormationEnabled ? 'ON' : 'OFF'})\n- **Historical Knowledge:** ${knowledge.totalExperiments} experiment(s) (${knowledge.finalizedExperiments} finalized 10/10), ${knowledge.totalMatchesLogged} matches logged.`,
    `### 2. What Your Experiments Show\n${patternText}`,
    `### 3. Priority Positions & Role Needs\n${upgradeText}`,
    `### 4. Next Smart Decision\n${
      mode === 'pack_eval'
        ? 'Attach eFHUB player/pack screenshots (up to 8 images) or add pack players to your Player DB so I can score every card against these exact needs.'
        : mode === 'build_optimize'
          ? 'Attach an eFHUB reference build screenshot right here in chat so I can validate the 4-level band progression math and suggest the right build for your gameplay.'
          : 'Focus upgrades on your highest-severity gap above before chasing high-OVR cards that do not solve a real weakness.'
    }${note}`,
  ].join('\n\n');
}

export async function runFormationCoachTurn(params: {
  formationInput?: RawFormationContextInput;
  message: string;
  explicitMode?: FormationCoachMode;
  history?: FormationCoachMessage[];
  attachments?: EfhubAttachmentFile[];
  candidatePlayers?: CandidatePlayerProfile[];
  buildInput?: BuildAnalysisInput;
  attachmentPreviews?: Record<string, string>;
  blockRepo: BlockRepository;
  playerRepo: PlayerRepository;
  config: ServerConfig;
}): Promise<{
  reply: string;
  provider: 'gemini' | 'heuristic';
  modelUsed?: string;
  providerReason?: string;
  mode: FormationCoachMode;
  suggestedQuestions: string[];
  attachments: FormationCoachAttachmentMeta[];
  structuredPayload?: FormationCoachStructuredPayload;
  knowledge: PersistentGameplayKnowledge;
  formationContext: FormationContextSnapshot;
}> {
  const {
    formationInput,
    message,
    explicitMode,
    history = [],
    attachments = [],
    candidatePlayers = [],
    buildInput,
    attachmentPreviews = {},
    blockRepo,
    playerRepo,
    config,
  } = params;

  const [formationContext, allBlocks] = await Promise.all([
    buildFormationContext({ input: formationInput, playerRepo }),
    loadDetailedExperiments(blockRepo, 16),
  ]);

  const knowledge = buildPersistentGameplayKnowledge(allBlocks);
  const relevantBlocks = selectRelevantExperiments({
    blocks: allBlocks,
    formationName: formationContext.formationName,
    question: message,
    limit: 4,
  });

  // Extract candidates from attachments (eFHUB screenshots/JSON) + Player DB mentions
  const extracted = await extractEfhubPlayersFromAttachments({ attachments, config });
  const mentionedDbPlayers = await findCatalogPlayersMentioned({
    playerRepo,
    question: message,
  });

  const combinedCandidatesMap = new Map<string, CandidatePlayerProfile>();
  for (const c of candidatePlayers) {
    combinedCandidatesMap.set(c.name.toLowerCase(), c);
  }
  for (const c of extracted.players) {
    combinedCandidatesMap.set(c.name.toLowerCase(), c);
  }
  for (const dbP of mentionedDbPlayers) {
    if (!combinedCandidatesMap.has(dbP.name.toLowerCase())) {
      combinedCandidatesMap.set(dbP.name.toLowerCase(), catalogRecordToCandidate(dbP));
    }
  }
  const allCandidates = Array.from(combinedCandidatesMap.values());

  const effectiveMessage =
    message.trim() ||
    (attachments.length > 0
      ? 'Analyze the attached eFHUB player/pack/build image(s) against my formation and experiments.'
      : 'Audit my current formation and recommend the smartest next upgrade.');

  const mode = inferCoachMode({
    explicitMode,
    message: effectiveMessage,
    candidateCount: allCandidates.length,
    hasBuildInput: Boolean(buildInput),
  });

  const missingEfhubPlayers = allCandidates
    .filter((c) => !c.attributes || Object.keys(c.attributes).length === 0)
    .map((c) => c.name);

  let playerEvaluations: PlayerEvaluationResult[] | undefined;
  let buildReport: BuildOptimizationResult | undefined;

  if ((mode === 'pack_eval' || mode === 'player_compare') && allCandidates.length > 0) {
    playerEvaluations = evaluateCandidatePlayers({
      candidates: allCandidates,
      formationContext,
      knowledge,
    });
  }

  // Build optimization: explicit build input OR any uploaded eFHUB reference build image/JSON with progression levels!
  const effectiveBuildInput: BuildAnalysisInput | undefined =
    buildInput ??
    (() => {
      const withProg = allCandidates.find((c) => {
        const alloc = c.progression?.allocation;
        if (!alloc) return false;
        return Object.values(alloc).some((v) => typeof v === 'number' && v > 0);
      });
      if (!withProg) return undefined;
      return {
        playerName: withProg.name,
        position: withProg.naturalPosition,
        playstyle: withProg.attackingPlaystyle,
        budget: withProg.progression?.budget,
        allocation: withProg.progression?.allocation as ProgressionAllocation,
        baseAttributes: withProg.attributes,
        skills: withProg.skills,
      };
    })();

  if (effectiveBuildInput) {
    buildReport = analyzeAndOptimizeBuild({
      input: effectiveBuildInput,
      formationContext,
      knowledge,
    });
  }

  const structuredPayload: FormationCoachStructuredPayload | undefined =
    playerEvaluations || buildReport || extracted.players.length > 0
      ? {
          kind:
            buildReport
              ? 'build_optimize'
              : mode === 'player_compare'
                ? 'player_compare'
                : mode === 'formation_audit'
                  ? 'formation_audit'
                  : 'pack_eval',
          playerEvaluations,
          buildReport,
          extractedPlayers: extracted.players.length > 0 ? extracted.players : undefined,
          missingEfhubPlayers: missingEfhubPlayers.length > 0 ? missingEfhubPlayers : undefined,
          evidenceSourcesUsed: [
            `Formation: ${formationContext.formationName}`,
            `${knowledge.totalExperiments} experiment(s) (${knowledge.totalMatchesLogged} matches)`,
            ...(extracted.players.length > 0 ? [`${extracted.players.length} extracted eFHUB profile(s)`] : []),
            ...(mentionedDbPlayers.length > 0 ? [`${mentionedDbPlayers.length} saved Player DB profile(s)`] : []),
          ],
        }
      : undefined;

  const attachmentMetas: FormationCoachAttachmentMeta[] = attachments.map((att) => {
    const mime = normalizeMime(att.mimeType, att.originalFilename);
    const preview = attachmentPreviews[att.originalFilename];
    return {
      name: att.originalFilename,
      mimeType: mime,
      sizeBytes: att.buffer.byteLength,
      isImage: IMAGE_MIMES.has(mime),
      previewDataUrl: typeof preview === 'string' && preview.length <= 45000 ? preview : undefined,
    };
  });

  const suggestedQuestions = buildFormationCoachStarters(formationContext, knowledge);
  const relevantBlocksText = formatKnowledgeForPrompt(knowledge, relevantBlocks);

  if (!config.geminiApiKey) {
    return {
      reply: buildOfflineReply({
        mode,
        ctx: formationContext,
        knowledge,
        evaluations: playerEvaluations,
        buildReport,
        missingEfhubPlayers,
        hasImages: attachmentMetas.some((a) => a.isImage),
        reason: extracted.warning || 'GEMINI_API_KEY is not configured on backend.',
      }),
      provider: 'heuristic',
      providerReason: extracted.warning || 'GEMINI_API_KEY is not configured on backend.',
      mode,
      suggestedQuestions,
      attachments: attachmentMetas,
      structuredPayload,
      knowledge,
      formationContext,
    };
  }

  const systemInstruction = buildSystemInstruction({
    ctx: formationContext,
    relevantBlocksText,
    mode,
    evaluations: playerEvaluations,
    buildReport,
    missingEfhubPlayers,
  });

  const currentParts: Array<Record<string, unknown>> = [{ text: effectiveMessage }];
  for (const att of attachments) {
    const mime = normalizeMime(att.mimeType, att.originalFilename);
    if (IMAGE_MIMES.has(mime) || mime === 'application/pdf') {
      currentParts.push({
        inlineData: {
          mimeType: mime,
          data: att.buffer.toString('base64'),
        },
      });
    } else {
      currentParts.push({
        text: `=== ATTACHED FILE: ${att.originalFilename} ===\n${att.buffer.toString('utf-8').slice(0, 18000)}`,
      });
    }
  }

  const contents: GeminiContentTurn[] = [
    ...history.slice(-14).map((m) => ({
      role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
      parts: [{ text: m.content.slice(0, 4000) }],
    })),
    { role: 'user', parts: currentParts },
  ];

  const callRes = await callGeminiGenerateContent({
    apiKey: config.geminiApiKey,
    preferredModel: config.geminiModel,
    systemInstruction,
    contents,
    generationConfig: { temperature: 0.25 },
  });

  if (!callRes.ok) {
    return {
      reply: buildOfflineReply({
        mode,
        ctx: formationContext,
        knowledge,
        evaluations: playerEvaluations,
        buildReport,
        missingEfhubPlayers,
        hasImages: attachmentMetas.some((a) => a.isImage),
        reason: callRes.reason,
      }),
      provider: 'heuristic',
      providerReason: callRes.reason,
      mode,
      suggestedQuestions,
      attachments: attachmentMetas,
      structuredPayload,
      knowledge,
      formationContext,
    };
  }

  return {
    reply: callRes.text.trim(),
    provider: 'gemini',
    modelUsed: callRes.modelUsed,
    mode,
    suggestedQuestions,
    attachments: attachmentMetas,
    structuredPayload,
    knowledge,
    formationContext,
  };
}
