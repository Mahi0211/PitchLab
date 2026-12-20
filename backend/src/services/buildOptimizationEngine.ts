import {
  PROGRESSION_CATEGORY_META,
  calculateTotalPointsUsed,
  computeBuildDiff,
  normalizeAllocation,
  optimizeProgressionAllocation,
  repairAllocationToBudget,
  validateProgressionBuild,
  type ProgressionAllocation,
} from '../domain/efootballProgression.js';
import type { BuildOptimizationResult, PersistentGameplayKnowledge } from '../domain/types.js';
import type { FormationContextSnapshot } from './formationContextService.js';

export interface BuildAnalysisInput {
  playerName?: string;
  position: string;
  playstyle?: string;
  budget?: number;
  allocation: ProgressionAllocation;
  baseAttributes?: Record<string, number>;
  skills?: string[];
}

export function deriveWeakAreasForPosition(
  position: string,
  knowledge: PersistentGameplayKnowledge
): string[] {
  const posUpper = position.trim().toUpperCase();
  const weakAreas: string[] = [];

  for (const c of knowledge.recurringConcedeCauses.slice(0, 2)) {
    weakAreas.push(c.cause);
  }
  const posWeak = knowledge.priorityUpgradePositions.find(
    (p) => p.code.toUpperCase() === posUpper
  );
  if (posWeak) {
    weakAreas.push(posWeak.reason);
  }
  if (
    knowledge.bestExperiment &&
    knowledge.bestExperiment.gfPerGame < 1.5 &&
    ['CF', 'SS', 'AMF', 'LWF', 'RWF'].includes(posUpper)
  ) {
    weakAreas.push('scoring');
  }
  if (knowledge.bestExperiment && knowledge.bestExperiment.gaPerGame >= 1.6) {
    weakAreas.push('defending transition');
  }

  return Array.from(new Set(weakAreas));
}

export function analyzeAndOptimizeBuild(params: {
  input: BuildAnalysisInput;
  formationContext: FormationContextSnapshot;
  knowledge: PersistentGameplayKnowledge;
  aiProposedAllocation?: ProgressionAllocation;
}): BuildOptimizationResult {
  const { input, formationContext, knowledge, aiProposedAllocation } = params;
  const origNorm = normalizeAllocation(input.allocation);
  const origPoints = calculateTotalPointsUsed(origNorm);
  const effectiveBudget =
    typeof input.budget === 'number' && Number.isFinite(input.budget) && input.budget >= 0
      ? Math.round(input.budget)
      : Math.max(origPoints, 56);

  const origValidation = validateProgressionBuild(origNorm, effectiveBudget);
  const weakAreas = deriveWeakAreasForPosition(input.position, knowledge);
  const isGk = input.position.trim().toUpperCase() === 'GK';

  let recommendedAlloc: ProgressionAllocation;
  let adjustedFromAi = false;

  if (aiProposedAllocation && Object.keys(aiProposedAllocation).length > 0) {
    const repaired = repairAllocationToBudget(aiProposedAllocation, effectiveBudget, isGk);
    recommendedAlloc = repaired.allocation;
    adjustedFromAi = repaired.trimmedCategories.length > 0;
  } else {
    recommendedAlloc = optimizeProgressionAllocation({
      position: input.position,
      playstyle: input.playstyle,
      teamPlaystyle: formationContext.teamTactics.teamPlaystyle,
      budget: effectiveBudget,
      weakAreas,
    });
  }

  const recValidation = validateProgressionBuild(recommendedAlloc, effectiveBudget);
  const diff = computeBuildDiff({
    original: origNorm,
    recommended: recommendedAlloc,
    baseAttributes: input.baseAttributes,
  });

  const changedRows = diff.categoryRows.filter((r) => r.levelDelta !== 0);
  const totalAbsDelta = changedRows.reduce((s, r) => s + Math.abs(r.levelDelta), 0);

  const benefits: string[] = [];
  const tradeOffs: string[] = [];

  for (const row of changedRows) {
    if (row.levelDelta > 0) {
      benefits.push(
        `+${row.levelDelta} ${row.label} (${row.originalLevel}→${row.recommendedLevel}) boosts ${row.attributes.join(', ')}.`
      );
    } else if (row.levelDelta < 0) {
      tradeOffs.push(
        `${row.levelDelta} ${row.label} (${row.originalLevel}→${row.recommendedLevel}) saves ${Math.abs(
          row.costDelta
        )} pt(s) from lower-priority or expensive bands.`
      );
    }
  }

  if (origValidation.inefficiencies.length > 0) {
    benefits.unshift(
      `Reclaims wasted progression cost from level 13+ bands (4+ pts/level) to spread stronger gameplay stats.`
    );
  }
  if (!origValidation.valid) {
    benefits.unshift(
      `Brings the build back inside your verified ${effectiveBudget}-pt budget (was ${origValidation.pointsUsed} pts, ${origValidation.overflowPoints} over).`
    );
  }
  if (adjustedFromAi) {
    tradeOffs.unshift(
      'AI-suggested allocation exceeded the budget and was deterministically trimmed to match exact eFootball 4-level band math.'
    );
  }

  let verdict: BuildOptimizationResult['verdict'] = 'keep';
  let verdictReason = `Current distribution (${origPoints}/${effectiveBudget} pts) aligns well with ${input.position} duties in ${formationContext.teamTactics.teamPlaystyle}.`;
  if (!origValidation.valid || origValidation.inefficiencies.length >= 2 || totalAbsDelta >= 8) {
    verdict = 'rebuild';
    verdictReason = !origValidation.valid
      ? `Submitted build exceeds budget (${origPoints}/${effectiveBudget} pts). Rebuild using verified 4-level band costs.`
      : `Multiple expensive/misaligned allocations detected for ${input.position} in ${formationContext.teamTactics.teamPlaystyle}. Reallocating unlocks cleaner gameplay balance.`;
  } else if (totalAbsDelta >= 2 || origValidation.inefficiencies.length === 1) {
    verdict = 'adjust';
    verdictReason = `Solid base, but small tweaks to ${changedRows
      .slice(0, 2)
      .map((r) => PROGRESSION_CATEGORY_META[r.key].shortLabel)
      .join(' / ')} better match your actual match demands.`;
  }

  return {
    playerName: input.playerName,
    position: input.position.toUpperCase(),
    playstyle: input.playstyle,
    teamPlaystyle: formationContext.teamTactics.teamPlaystyle,
    budget: effectiveBudget,
    originalPointsUsed: origValidation.pointsUsed,
    recommendedPointsUsed: recValidation.pointsUsed,
    originalValid: origValidation.valid,
    recommendedValid: recValidation.valid,
    inefficiencies: origValidation.inefficiencies,
    targetedWeakAreas: weakAreas,
    verdict,
    verdictReason,
    categoryRows: diff.categoryRows,
    attributeDeltas: diff.attributeDeltas,
    benefits: benefits.slice(0, 5),
    tradeOffs: tradeOffs.slice(0, 4),
    adjustedFromAi,
  };
}
