export const PROGRESSION_CATEGORIES = [
  'shooting',
  'passing',
  'dribbling',
  'dexterity',
  'lowerBody',
  'aerial',
  'defending',
  'gk1',
  'gk2',
  'gk3',
] as const;

export type ProgressionCategoryKey = (typeof PROGRESSION_CATEGORIES)[number];

export type ProgressionAllocation = Partial<Record<ProgressionCategoryKey, number>>;

export interface ProgressionCategoryMeta {
  key: ProgressionCategoryKey;
  label: string;
  shortLabel: string;
  attributes: readonly string[];
  gkOnly?: boolean;
}

export const PROGRESSION_CATEGORY_META: Record<ProgressionCategoryKey, ProgressionCategoryMeta> = {
  shooting: {
    key: 'shooting',
    label: 'Shooting',
    shortLabel: 'SHO',
    attributes: ['Finishing', 'Set Piece Taking', 'Curl'],
  },
  passing: {
    key: 'passing',
    label: 'Passing',
    shortLabel: 'PAS',
    attributes: ['Low Pass', 'Lofted Pass'],
  },
  dribbling: {
    key: 'dribbling',
    label: 'Dribbling',
    shortLabel: 'DRI',
    attributes: ['Ball Control', 'Dribbling', 'Tight Possession'],
  },
  dexterity: {
    key: 'dexterity',
    label: 'Dexterity',
    shortLabel: 'DEX',
    attributes: ['Offensive Awareness', 'Acceleration', 'Balance'],
  },
  lowerBody: {
    key: 'lowerBody',
    label: 'Lower Body Strength',
    shortLabel: 'LOW',
    attributes: ['Speed', 'Kicking Power', 'Stamina'],
  },
  aerial: {
    key: 'aerial',
    label: 'Aerial Strength',
    shortLabel: 'AER',
    attributes: ['Heading', 'Jumping', 'Physical Contact'],
  },
  defending: {
    key: 'defending',
    label: 'Defending',
    shortLabel: 'DEF',
    attributes: ['Defensive Awareness', 'Tackling', 'Defensive Engagement', 'Aggression'],
  },
  gk1: {
    key: 'gk1',
    label: 'GK 1 (Awareness)',
    shortLabel: 'GK1',
    attributes: ['GK Awareness'],
    gkOnly: true,
  },
  gk2: {
    key: 'gk2',
    label: 'GK 2 (Catch/Parry)',
    shortLabel: 'GK2',
    attributes: ['GK Catching', 'GK Parrying'],
    gkOnly: true,
  },
  gk3: {
    key: 'gk3',
    label: 'GK 3 (Reflex/Reach)',
    shortLabel: 'GK3',
    attributes: ['GK Reflexes', 'GK Reach'],
    gkOnly: true,
  },
};

/** Exact eFootball marginal cost for upgrading from level (L - 1) to level L. */
export function marginalCostForLevel(targetLevel: number): number {
  if (!Number.isFinite(targetLevel) || targetLevel <= 0) return 0;
  return Math.ceil(Math.floor(targetLevel) / 4);
}

/** Exact cumulative progression points spent to reach `levels` in one category (4-level bands: 1, 2, 3, 4...). */
export function calculateCategoryPointCost(levels: number): number {
  const clean = Math.max(0, Math.floor(Number.isFinite(levels) ? levels : 0));
  let total = 0;
  for (let l = 1; l <= clean; l += 1) {
    total += marginalCostForLevel(l);
  }
  return total;
}

export function normalizeAllocation(input?: ProgressionAllocation | null): Record<ProgressionCategoryKey, number> {
  const out = {} as Record<ProgressionCategoryKey, number>;
  for (const key of PROGRESSION_CATEGORIES) {
    const raw = input?.[key];
    out[key] =
      typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.min(28, Math.round(raw))) : 0;
  }
  return out;
}

export function calculateTotalPointsUsed(input?: ProgressionAllocation | null): number {
  const norm = normalizeAllocation(input);
  let sum = 0;
  for (const key of PROGRESSION_CATEGORIES) {
    sum += calculateCategoryPointCost(norm[key]);
  }
  return sum;
}

export interface ProgressionCategoryBreakdown {
  key: ProgressionCategoryKey;
  label: string;
  levels: number;
  pointsCost: number;
  nextLevelCost: number;
  highCostWarning: boolean;
}

export interface ProgressionValidationResult {
  valid: boolean;
  budget: number | null;
  pointsUsed: number;
  pointsRemaining: number | null;
  overflowPoints: number;
  inefficiencies: string[];
  breakdown: ProgressionCategoryBreakdown[];
}

export function validateProgressionBuild(
  input: ProgressionAllocation | null | undefined,
  budget?: number | null
): ProgressionValidationResult {
  const norm = normalizeAllocation(input);
  const breakdown: ProgressionCategoryBreakdown[] = [];
  const inefficiencies: string[] = [];
  let pointsUsed = 0;

  for (const key of PROGRESSION_CATEGORIES) {
    const levels = norm[key];
    const pointsCost = calculateCategoryPointCost(levels);
    pointsUsed += pointsCost;
    const highCostWarning = levels >= 13;
    if (highCostWarning) {
      inefficiencies.push(
        `${PROGRESSION_CATEGORY_META[key].label} is at level ${levels} (${pointsCost} pts; levels 13+ cost 4+ pts each).`
      );
    }
    breakdown.push({
      key,
      label: PROGRESSION_CATEGORY_META[key].label,
      levels,
      pointsCost,
      nextLevelCost: marginalCostForLevel(levels + 1),
      highCostWarning,
    });
  }

  const cleanBudget =
    typeof budget === 'number' && Number.isFinite(budget) && budget >= 0
      ? Math.round(budget)
      : null;
  const pointsRemaining = cleanBudget !== null ? cleanBudget - pointsUsed : null;
  const overflowPoints = pointsRemaining !== null && pointsRemaining < 0 ? Math.abs(pointsRemaining) : 0;

  return {
    valid: cleanBudget === null ? true : pointsUsed <= cleanBudget,
    budget: cleanBudget,
    pointsUsed,
    pointsRemaining,
    overflowPoints,
    inefficiencies,
    breakdown,
  };
}

export function repairAllocationToBudget(
  input: ProgressionAllocation,
  budget: number,
  isGk = false
): { allocation: Record<ProgressionCategoryKey, number>; trimmedCategories: string[] } {
  const cleanBudget = Math.max(0, Math.round(budget));
  const alloc = normalizeAllocation(input);
  if (!isGk) {
    alloc.gk1 = 0;
    alloc.gk2 = 0;
    alloc.gk3 = 0;
  }

  const trimmedSet = new Set<string>();
  let used = calculateTotalPointsUsed(alloc);
  while (used > cleanBudget) {
    // Drop 1 level from the category with the highest marginal cost (tie-break by highest level)
    let bestKey: ProgressionCategoryKey | null = null;
    let bestCost = -1;
    let bestLevel = -1;
    for (const key of PROGRESSION_CATEGORIES) {
      const lvl = alloc[key];
      if (lvl <= 0) continue;
      const mc = marginalCostForLevel(lvl);
      if (mc > bestCost || (mc === bestCost && lvl > bestLevel)) {
        bestCost = mc;
        bestLevel = lvl;
        bestKey = key;
      }
    }
    if (!bestKey) break;
    alloc[bestKey] -= 1;
    used -= bestCost;
    trimmedSet.add(PROGRESSION_CATEGORY_META[bestKey].label);
  }

  return {
    allocation: alloc,
    trimmedCategories: Array.from(trimmedSet),
  };
}

const ROLE_WEIGHT_TEMPLATES: Record<string, Partial<Record<ProgressionCategoryKey, number>>> = {
  GK: { gk1: 1.5, gk2: 1.15, gk3: 1.55, aerial: 0.25 },
  CB: { defending: 1.65, aerial: 1.35, lowerBody: 1.1, dexterity: 0.75, passing: 0.45 },
  LB: { defending: 1.15, lowerBody: 1.45, dexterity: 1.1, passing: 0.9, dribbling: 0.75, aerial: 0.45 },
  RB: { defending: 1.15, lowerBody: 1.45, dexterity: 1.1, passing: 0.9, dribbling: 0.75, aerial: 0.45 },
  DMF: { defending: 1.5, lowerBody: 1.25, passing: 1.15, dexterity: 0.85, aerial: 0.8, dribbling: 0.65 },
  CMF: { passing: 1.35, lowerBody: 1.25, dexterity: 1.15, dribbling: 1.15, defending: 0.95, shooting: 0.55, aerial: 0.4 },
  AMF: { dexterity: 1.4, dribbling: 1.4, passing: 1.3, lowerBody: 1.15, shooting: 1.0, aerial: 0.25, defending: 0.2 },
  LMF: { lowerBody: 1.35, dribbling: 1.3, dexterity: 1.25, passing: 1.15, shooting: 0.75, defending: 0.45 },
  RMF: { lowerBody: 1.35, dribbling: 1.3, dexterity: 1.25, passing: 1.15, shooting: 0.75, defending: 0.45 },
  LWF: { dexterity: 1.45, dribbling: 1.4, lowerBody: 1.35, shooting: 1.1, passing: 0.85, aerial: 0.2 },
  RWF: { dexterity: 1.45, dribbling: 1.4, lowerBody: 1.35, shooting: 1.1, passing: 0.85, aerial: 0.2 },
  SS: { dexterity: 1.45, dribbling: 1.3, shooting: 1.35, lowerBody: 1.15, passing: 1.0, aerial: 0.45 },
  CF: { dexterity: 1.5, shooting: 1.45, lowerBody: 1.25, dribbling: 0.95, aerial: 0.8, passing: 0.35 },
};

function applyPlaystyleWeightAdjustments(
  weights: Record<ProgressionCategoryKey, number>,
  playstyle: string,
  teamPlaystyle: string,
  weakAreas: readonly string[],
  isGk: boolean
): void {
  if (isGk) return;
  const ps = playstyle.toLowerCase();
  const tp = teamPlaystyle.toLowerCase();

  if (ps.includes('anchor man')) {
    weights.defending += 0.35;
    weights.aerial += 0.25;
    weights.passing += 0.1;
  } else if (ps.includes('destroyer')) {
    weights.defending += 0.25;
    weights.aerial += 0.25;
    weights.lowerBody += 0.15;
  } else if (ps.includes('build up')) {
    weights.passing += 0.35;
    weights.defending += 0.15;
  } else if (ps.includes('orchestrator')) {
    weights.passing += 0.35;
    weights.dribbling += 0.15;
  } else if (ps.includes('box-to-box')) {
    weights.lowerBody += 0.25;
    weights.defending += 0.2;
    weights.passing += 0.15;
  } else if (ps.includes('hole player')) {
    weights.dexterity += 0.25;
    weights.shooting += 0.25;
    weights.lowerBody += 0.15;
  } else if (ps.includes('creative playmaker') || ps.includes('classic no. 10')) {
    weights.dribbling += 0.25;
    weights.passing += 0.3;
    weights.dexterity += 0.1;
  } else if (ps.includes('goal poacher')) {
    weights.dexterity += 0.25;
    weights.lowerBody += 0.2;
    weights.shooting += 0.2;
  } else if (ps.includes('target man') || ps.includes('fox in the box')) {
    weights.aerial += 0.35;
    weights.shooting += 0.25;
  } else if (ps.includes('deep-lying forward')) {
    weights.passing += 0.3;
    weights.dribbling += 0.2;
  } else if (ps.includes('defensive full-back')) {
    weights.defending += 0.4;
    weights.aerial += 0.2;
    weights.passing -= 0.15;
  } else if (ps.includes('offensive full-back') || ps.includes('full-back finisher')) {
    weights.lowerBody += 0.25;
    weights.passing += 0.2;
    weights.dribbling += 0.15;
  } else if (ps.includes('cross specialist')) {
    weights.passing += 0.4;
    weights.lowerBody += 0.2;
  }

  if (tp.includes('quick counter') || tp.includes('long ball counter')) {
    weights.lowerBody += 0.2;
    weights.dexterity += 0.15;
    weights.defending += 0.1;
  } else if (tp.includes('possession')) {
    weights.passing += 0.25;
    weights.dribbling += 0.2;
  } else if (tp.includes('out wide')) {
    weights.passing += 0.2;
    weights.aerial += 0.15;
    weights.lowerBody += 0.15;
  }

  for (const area of weakAreas) {
    const a = area.toLowerCase();
    if (a.includes('transition') || a.includes('through') || a.includes('defen') || a.includes('conced')) {
      weights.defending += 0.2;
      weights.lowerBody += 0.15;
    }
    if (a.includes('pass') || a.includes('creativ') || a.includes('build')) {
      weights.passing += 0.2;
      weights.dribbling += 0.1;
    }
    if (a.includes('finish') || a.includes('scor') || a.includes('shot')) {
      weights.shooting += 0.2;
      weights.dexterity += 0.1;
    }
    if (a.includes('aerial') || a.includes('cross') || a.includes('header')) {
      weights.aerial += 0.25;
    }
  }
}

export function optimizeProgressionAllocation(params: {
  position: string;
  playstyle?: string;
  teamPlaystyle?: string;
  budget: number;
  weakAreas?: readonly string[];
}): Record<ProgressionCategoryKey, number> {
  const pos = params.position.trim().toUpperCase();
  const isGk = pos === 'GK';
  const baseTemplate = ROLE_WEIGHT_TEMPLATES[pos] ?? ROLE_WEIGHT_TEMPLATES.CMF;
  const weights = {} as Record<ProgressionCategoryKey, number>;

  for (const key of PROGRESSION_CATEGORIES) {
    const meta = PROGRESSION_CATEGORY_META[key];
    if (isGk && !meta.gkOnly && key !== 'aerial') {
      weights[key] = 0;
    } else if (!isGk && meta.gkOnly) {
      weights[key] = 0;
    } else {
      weights[key] = baseTemplate[key] ?? 0;
    }
  }

  applyPlaystyleWeightAdjustments(
    weights,
    params.playstyle ?? '',
    params.teamPlaystyle ?? '',
    params.weakAreas ?? [],
    isGk
  );

  const alloc = normalizeAllocation({});
  let remaining = Math.max(0, Math.round(params.budget));
  const softCap = isGk ? 14 : 12;

  while (remaining > 0) {
    let bestKey: ProgressionCategoryKey | null = null;
    let bestScore = 0;

    for (const key of PROGRESSION_CATEGORIES) {
      const w = weights[key];
      if (w <= 0) continue;
      const curLvl = alloc[key];
      if (curLvl >= 20) continue;
      const cost = marginalCostForLevel(curLvl + 1);
      if (cost > remaining) continue;
      // Diminishing utility penalty above level 12 (or soft cap) to avoid inefficient 4pt/level dumps
      const levelPenalty = curLvl >= softCap ? 0.62 : 1;
      const score = (w * levelPenalty) / cost;
      if (score > bestScore) {
        bestScore = score;
        bestKey = key;
      }
    }

    if (!bestKey) break;
    const cost = marginalCostForLevel(alloc[bestKey] + 1);
    alloc[bestKey] += 1;
    remaining -= cost;
  }

  return alloc;
}

export interface CategoryDiffRow {
  key: ProgressionCategoryKey;
  label: string;
  shortLabel: string;
  attributes: readonly string[];
  originalLevel: number;
  recommendedLevel: number;
  levelDelta: number;
  originalCost: number;
  recommendedCost: number;
  costDelta: number;
}

export interface AttributeDeltaRow {
  attribute: string;
  baseValue: number;
  originalValue: number;
  recommendedValue: number;
  delta: number;
}

export function computeBuildDiff(params: {
  original: ProgressionAllocation;
  recommended: ProgressionAllocation;
  baseAttributes?: Record<string, number>;
}): {
  categoryRows: CategoryDiffRow[];
  attributeDeltas: AttributeDeltaRow[];
  originalTotalCost: number;
  recommendedTotalCost: number;
} {
  const orig = normalizeAllocation(params.original);
  const rec = normalizeAllocation(params.recommended);
  const categoryRows: CategoryDiffRow[] = [];
  const attributeDeltas: AttributeDeltaRow[] = [];

  let originalTotalCost = 0;
  let recommendedTotalCost = 0;

  for (const key of PROGRESSION_CATEGORIES) {
    const meta = PROGRESSION_CATEGORY_META[key];
    const origLvl = orig[key];
    const recLvl = rec[key];
    if (origLvl === 0 && recLvl === 0) continue;
    const origCost = calculateCategoryPointCost(origLvl);
    const recCost = calculateCategoryPointCost(recLvl);
    originalTotalCost += origCost;
    recommendedTotalCost += recCost;

    categoryRows.push({
      key,
      label: meta.label,
      shortLabel: meta.shortLabel,
      attributes: meta.attributes,
      originalLevel: origLvl,
      recommendedLevel: recLvl,
      levelDelta: recLvl - origLvl,
      originalCost: origCost,
      recommendedCost: recCost,
      costDelta: recCost - origCost,
    });

    if (params.baseAttributes) {
      for (const attr of meta.attributes) {
        const baseVal = params.baseAttributes[attr];
        if (typeof baseVal === 'number' && Number.isFinite(baseVal)) {
          const origVal = Math.min(99, Math.round(baseVal + origLvl));
          const recVal = Math.min(99, Math.round(baseVal + recLvl));
          if (origVal !== recVal || origLvl !== recLvl) {
            attributeDeltas.push({
              attribute: attr,
              baseValue: Math.round(baseVal),
              originalValue: origVal,
              recommendedValue: recVal,
              delta: recVal - origVal,
            });
          }
        }
      }
    }
  }

  return {
    categoryRows,
    attributeDeltas,
    originalTotalCost,
    recommendedTotalCost,
  };
}
