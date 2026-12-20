import type {
  CandidatePlayerProfile,
  PersistentGameplayKnowledge,
  PlayerEvaluationResult,
} from '../domain/types.js';
import type { FormationContextSnapshot, HydratedStarterSlot } from './formationContextService.js';

const KEY_ATTRS_BY_POS: Record<string, string[]> = {
  GK: ['GK Awareness', 'GK Reflexes', 'GK Reach', 'GK Parrying', 'GK Catching'],
  CB: ['Defensive Awareness', 'Tackling', 'Physical Contact', 'Speed', 'Jumping', 'Defensive Engagement'],
  LB: ['Speed', 'Stamina', 'Acceleration', 'Defensive Awareness', 'Tackling', 'Low Pass', 'Lofted Pass'],
  RB: ['Speed', 'Stamina', 'Acceleration', 'Defensive Awareness', 'Tackling', 'Low Pass', 'Lofted Pass'],
  DMF: ['Defensive Awareness', 'Tackling', 'Defensive Engagement', 'Low Pass', 'Stamina', 'Physical Contact', 'Speed'],
  CMF: ['Low Pass', 'Ball Control', 'Tight Possession', 'Stamina', 'Speed', 'Tackling', 'Dribbling'],
  AMF: ['Low Pass', 'Ball Control', 'Dribbling', 'Tight Possession', 'Acceleration', 'Finishing', 'Offensive Awareness'],
  LMF: ['Speed', 'Acceleration', 'Dribbling', 'Lofted Pass', 'Low Pass', 'Stamina'],
  RMF: ['Speed', 'Acceleration', 'Dribbling', 'Lofted Pass', 'Low Pass', 'Stamina'],
  LWF: ['Acceleration', 'Speed', 'Dribbling', 'Ball Control', 'Finishing', 'Curl'],
  RWF: ['Acceleration', 'Speed', 'Dribbling', 'Ball Control', 'Finishing', 'Curl'],
  SS: ['Offensive Awareness', 'Finishing', 'Acceleration', 'Dribbling', 'Low Pass', 'Balance'],
  CF: ['Offensive Awareness', 'Finishing', 'Acceleration', 'Speed', 'Kicking Power', 'Physical Contact'],
};

function clamp100(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

function findBestTargetSlot(
  candidate: CandidatePlayerProfile,
  ctx: FormationContextSnapshot,
  knowledge: PersistentGameplayKnowledge
): {
  slot: HydratedStarterSlot | null;
  posCode: string;
  positionFitScore: number;
  upgradeNeedScore: number;
  upgradeReason?: string;
} {
  const nat = candidate.naturalPosition.trim().toUpperCase();
  const compatible = new Set([
    nat,
    ...(candidate.playablePositions ?? []).map((p) => p.trim().toUpperCase()),
  ]);

  const upgradeMap = new Map(
    knowledge.priorityUpgradePositions.map((u) => [u.code.toUpperCase(), u])
  );
  const posInsightMap = new Map(
    knowledge.positionInsights.map((pi) => [pi.code.toUpperCase(), pi])
  );

  let bestSlot: HydratedStarterSlot | null = null;
  let bestScore = -1;
  let bestPosFit = 35;
  let bestUpgradeNeed = 35;
  let bestReason: string | undefined;

  for (const starter of ctx.starters) {
    const sc = starter.code.toUpperCase();
    const isNat = sc === nat;
    const isPlayable = compatible.has(sc);
    if (!isNat && !isPlayable) continue;

    const posFit = isNat ? 94 : 74;
    const upInfo = upgradeMap.get(sc);
    const insight = posInsightMap.get(sc);

    let need = 45;
    let reason: string | undefined;
    if (!starter.assignedName) {
      need = 92;
      reason = `Starter slot #${starter.slotId} (${sc}) is currently unassigned.`;
    } else if (upInfo) {
      need = upInfo.severity === 'high' ? 90 : 76;
      reason = `${sc} is a flagged priority weakness (${upInfo.reason}).`;
    } else if (insight?.avgRating !== null && insight?.avgRating !== undefined) {
      need = insight.avgRating < 6.3 ? 80 : insight.avgRating < 6.8 ? 60 : 42;
    } else if (starter.outOfPosition) {
      need = 75;
      reason = `Current starter ${starter.assignedName} is playing out of position (${starter.naturalPosition} → ${sc}).`;
    }

    const total = posFit * 0.52 + need * 0.48;
    if (total > bestScore) {
      bestScore = total;
      bestSlot = starter;
      bestPosFit = posFit;
      bestUpgradeNeed = need;
      bestReason = reason;
    }
  }

  return {
    slot: bestSlot,
    posCode: bestSlot?.code ?? nat,
    positionFitScore: bestPosFit,
    upgradeNeedScore: bestUpgradeNeed,
    upgradeReason: bestReason,
  };
}

function evaluatePlaystyleFit(
  candidate: CandidatePlayerProfile,
  targetPos: string,
  ctx: FormationContextSnapshot,
  knowledge: PersistentGameplayKnowledge
): { score: number; pros: string[]; cons: string[] } {
  const pros: string[] = [];
  const cons: string[] = [];
  const atk = (candidate.attackingPlaystyle ?? '').toLowerCase();
  const def = (candidate.defendingPlaystyle ?? '').toLowerCase();
  const tp = ctx.teamTactics.teamPlaystyle.toLowerCase();
  const upInfo = knowledge.priorityUpgradePositions.find(
    (u) => u.code.toUpperCase() === targetPos.toUpperCase()
  );

  if (!atk && !def) {
    cons.push('Player playstyle was not supplied — tactical role synergy cannot be verified.');
    return { score: 52, pros, cons };
  }

  let score = 64;

  // Match against priority upgrade recommended playstyles from experiments
  if (
    upInfo &&
    upInfo.recommendedPlaystyles.some((rp) => atk.includes(rp.toLowerCase().split(' ')[0]))
  ) {
    score += 20;
    pros.push(`Playstyle (${candidate.attackingPlaystyle}) matches your priority need at ${targetPos}.`);
  }

  // Synergy with formation warnings
  const loneDmf = ctx.starters.filter((s) => s.code === 'DMF').length <= 1;
  if (targetPos === 'DMF') {
    if (atk.includes('anchor man')) {
      score += loneDmf ? 22 : 12;
      pros.push('Anchor Man provides disciplined rest-defense shielding in front of the CBs.');
    } else if (atk.includes('destroyer') && loneDmf) {
      score -= 6;
      cons.push('Destroyer as a lone DMF can step out aggressively and expose Z7 through-balls.');
    } else if (atk.includes('orchestrator')) {
      score += tp.includes('possession') ? 16 : 6;
      pros.push('Orchestrator sharpens deep progression and first-phase passing.');
    }
  }

  if (targetPos === 'CB') {
    const otherCbs = ctx.starters.filter((s) => s.code === 'CB');
    const hasBuildUp = otherCbs.some((s) => (s.attackingPlaystyle ?? '').toLowerCase().includes('build up'));
    const hasDestroyer = otherCbs.some((s) => (s.attackingPlaystyle ?? '').toLowerCase().includes('destroyer'));
    if (atk.includes('build up') && hasDestroyer) {
      score += 18;
      pros.push('Pairs naturally with your Destroyer CB for balanced covering + aggression.');
    } else if (atk.includes('destroyer') && hasBuildUp) {
      score += 16;
      pros.push('Complements your Build Up CB with assertive ball-winning.');
    } else if (atk.includes('destroyer') && !hasBuildUp && otherCbs.length >= 2) {
      score -= 10;
      cons.push('Another Destroyer CB raises the risk of stepping out together against through-balls.');
    }
  }

  if (targetPos === 'CF' || targetPos === 'SS') {
    if (atk.includes('goal poacher') && (tp.includes('counter') || tp.includes('quick'))) {
      score += 18;
      pros.push(`Goal Poacher attacks vertical lanes ideally in ${ctx.teamTactics.teamPlaystyle}.`);
    } else if (atk.includes('deep-lying forward') && tp.includes('possession')) {
      score += 16;
      pros.push('Deep-Lying Forward links midfield and wing runners in Possession Game.');
    } else if (atk.includes('target man') && tp.includes('out wide')) {
      score += 16;
      pros.push('Target Man maximizes aerial finishes in Out Wide crossing patterns.');
    }
  }

  if (targetPos === 'AMF') {
    if (atk.includes('hole player')) {
      score += 16;
      pros.push('Hole Player attacks spaces behind the opposition line alongside your striker.');
    } else if (atk.includes('creative playmaker')) {
      score += 15;
      pros.push('Creative Playmaker unlocks central combination passes and through-balls.');
    }
  }

  if ((targetPos === 'LB' || targetPos === 'RB') && atk.includes('defensive full-back')) {
    const concedeCounter = knowledge.recurringConcedeCauses.some(
      (c) => c.cause === 'wing_overload' || c.cause === 'counterattack' || c.cause === 'transition'
    );
    if (concedeCounter) {
      score += 20;
      pros.push('Defensive Full-back directly plugs recurring transition/wing vulnerabilities.');
    } else {
      score += 10;
    }
  }

  if (def.includes('track back')) {
    score += 6;
    pros.push('Track Back supports defensive transitions.');
  }

  return { score: clamp100(score), pros, cons };
}

function evaluateAttributesFit(
  candidate: CandidatePlayerProfile,
  targetPos: string
): { score: number | null; pros: string[]; cons: string[] } {
  const attrs = candidate.attributes;
  if (!attrs || Object.keys(attrs).length === 0) {
    return { score: null, pros: [], cons: [] };
  }
  const keyNames = KEY_ATTRS_BY_POS[targetPos.toUpperCase()] ?? KEY_ATTRS_BY_POS.CMF;
  const matchedValues: Array<{ name: string; val: number }> = [];

  for (const key of keyNames) {
    const direct = attrs[key];
    if (typeof direct === 'number' && Number.isFinite(direct)) {
      matchedValues.push({ name: key, val: direct });
      continue;
    }
    const foundKey = Object.keys(attrs).find((k) => k.toLowerCase() === key.toLowerCase());
    if (foundKey && typeof attrs[foundKey] === 'number') {
      matchedValues.push({ name: key, val: attrs[foundKey] });
    }
  }

  if (matchedValues.length === 0) {
    return { score: null, pros: [], cons: [] };
  }

  const avg = matchedValues.reduce((s, v) => s + v.val, 0) / matchedValues.length;
  const score = clamp100(((avg - 60) / 36) * 100);
  const pros: string[] = [];
  const cons: string[] = [];

  const bestStat = [...matchedValues].sort((a, b) => b.val - a.val)[0];
  const lowestStat = [...matchedValues].sort((a, b) => a.val - b.val)[0];
  if (bestStat && bestStat.val >= 88) {
    pros.push(`Strong key stat: ${bestStat.name} (${bestStat.val}).`);
  }
  if (lowestStat && lowestStat.val < 74) {
    cons.push(`Relative attribute gap: ${lowestStat.name} (${lowestStat.val}).`);
  }

  return { score, pros, cons };
}

export function evaluateCandidatePlayers(params: {
  candidates: readonly CandidatePlayerProfile[];
  formationContext: FormationContextSnapshot;
  knowledge: PersistentGameplayKnowledge;
}): PlayerEvaluationResult[] {
  const { candidates, formationContext, knowledge } = params;
  if (candidates.length === 0) return [];

  const results: PlayerEvaluationResult[] = candidates.map((candidate) => {
    const slotMatch = findBestTargetSlot(candidate, formationContext, knowledge);
    const styleMatch = evaluatePlaystyleFit(
      candidate,
      slotMatch.posCode,
      formationContext,
      knowledge
    );
    const attrMatch = evaluateAttributesFit(candidate, slotMatch.posCode);

    const missingDataWarnings: string[] = [];
    if (attrMatch.score === null) {
      missingDataWarnings.push('Actual attribute stats not provided — fit excludes stat scoring.');
    }
    if (!candidate.attackingPlaystyle && !candidate.defendingPlaystyle) {
      missingDataWarnings.push('Playstyle missing.');
    }
    if (!candidate.skills || candidate.skills.length === 0) {
      missingDataWarnings.push('Player skills list not provided.');
    }

    // IMPORTANT: Never rank by overall rating alone!
    const fitScore =
      attrMatch.score !== null
        ? clamp100(
            slotMatch.positionFitScore * 0.24 +
              slotMatch.upgradeNeedScore * 0.28 +
              styleMatch.score * 0.28 +
              attrMatch.score * 0.2
          )
        : clamp100(
            slotMatch.positionFitScore * 0.3 +
              slotMatch.upgradeNeedScore * 0.36 +
              styleMatch.score * 0.34
          );

    const starterInsight = knowledge.positionInsights.find(
      (pi) => pi.code.toUpperCase() === slotMatch.posCode.toUpperCase()
    );

    const pros: string[] = [];
    const cons: string[] = [];

    if (slotMatch.upgradeReason) pros.push(slotMatch.upgradeReason);
    else if (slotMatch.slot) {
      pros.push(
        `Compatible with ${slotMatch.posCode} slot (${slotMatch.slot.assignedName ?? 'empty'}).`
      );
    } else {
      cons.push(
        `No natural ${candidate.naturalPosition} slot exists in your current ${formationContext.formationName} — would require a shape change or out-of-position role.`
      );
    }
    pros.push(...styleMatch.pros, ...attrMatch.pros);
    cons.push(...styleMatch.cons, ...attrMatch.cons);

    // Note duplicate playstyle/role crowding
    if (slotMatch.slot?.assignedName && slotMatch.slot.overallRating) {
      if (
        starterInsight?.status === 'strong' &&
        starterInsight.avgRating !== null &&
        starterInsight.avgRating >= 7.0
      ) {
        cons.push(
          `Existing ${slotMatch.posCode} starter (${slotMatch.slot.assignedName}) is already performing strongly (${starterInsight.avgRating.toFixed(2)} avg).`
        );
      }
    }

    const verdict: PlayerEvaluationResult['verdict'] =
      !slotMatch.slot || fitScore < 50
        ? 'avoid'
        : fitScore >= 76
          ? 'top_pick'
          : fitScore >= 63
            ? 'strong_alt'
            : 'situational';

    const summary = slotMatch.slot
      ? `Targets ${slotMatch.posCode} (Slot #${slotMatch.slot.slotId}${
          slotMatch.slot.assignedName ? `, competing with ${slotMatch.slot.assignedName}` : ''
        }). Fit ${fitScore}/100 based on tactical need, playstyle synergy${
          attrMatch.score !== null ? ', and verified attributes' : ''
        } (not OVR alone).`
      : `Does not fit cleanly inside ${formationContext.formationName} without adjusting a position slot.`;

    return {
      candidate,
      fitScore,
      verdict,
      positionFitScore: slotMatch.positionFitScore,
      playstyleFitScore: styleMatch.score,
      attributeFitScore: attrMatch.score,
      upgradeNeedScore: slotMatch.upgradeNeedScore,
      targetSlotId: slotMatch.slot?.slotId,
      targetPosition: slotMatch.posCode,
      replacesPlayerName: slotMatch.slot?.assignedName,
      replacesPlayerRating: starterInsight?.avgRating ?? null,
      summary,
      pros: pros.slice(0, 4),
      cons: cons.slice(0, 4),
      missingDataWarnings,
    };
  });

  // Sort strictly by fitScore (NOT overallRating!)
  return results.sort((a, b) => b.fitScore - a.fitScore || b.upgradeNeedScore - a.upgradeNeedScore);
}
