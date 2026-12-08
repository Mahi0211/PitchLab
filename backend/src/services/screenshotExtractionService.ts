import { z } from 'zod';
import type { ServerConfig } from '../config.js';
import { screenshotScreenTypeSchema } from '../domain/schemas.js';
import type {
  ExtractedScreenshotEntry,
  MatchBlockDetail,
  ScreenshotScope,
  ScreenshotScreenType,
} from '../domain/types.js';
import type { ScreenshotStorageService } from './screenshotStorageService.js';

const visionEntrySchema = z.object({
  key: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(80),
  value: z.union([z.number(), z.string(), z.null()]),
  unit: z.string().trim().max(24).optional(),
  divisionComparison: z.string().trim().max(160).optional(),
  uncertain: z.boolean().optional(),
});

const visionExtractionSchema = z.object({
  screenType: screenshotScreenTypeSchema,
  screenTitle: z.string().trim().max(120).default(''),
  scope: z.enum(['last_10_matches', 'single_match', 'unknown']).default('last_10_matches'),
  matchNumber: z.number().int().min(1).max(20).nullable().optional(),
  confidence: z.enum(['high', 'medium', 'low']),
  entries: z.array(visionEntrySchema).max(32).default([]),
  divisionBenchmarks: z.array(z.string().trim().max(240)).max(12).default([]),
  clarificationQuestions: z.array(z.string().trim().min(1)).max(8).default([]),
});

export interface ScreenshotExtractionOutput {
  provider: 'gemini' | 'heuristic';
  screenType: ScreenshotScreenType;
  screenTitle: string;
  scope: ScreenshotScope;
  matchNumber: number | null;
  confidence: 'high' | 'medium' | 'low';
  entries: ExtractedScreenshotEntry[];
  divisionBenchmarks: string[];
  extractedMetrics: Record<string, unknown>;
  discrepancies: string[];
  clarificationQuestions: string[];
}

function inferScreenTypeFallback(
  filename: string
): { screenType: ScreenshotScreenType; screenTitle: string } {
  const lower = filename.toLowerCase();
  if (lower.includes('dribbl')) {
    return { screenType: 'dribbling', screenTitle: 'Dribbling Command Usage (Last 10 Matches)' };
  }
  if (lower.includes('special') || lower.includes('control') || lower.includes('cursor')) {
    return { screenType: 'special_controls', screenTitle: 'Special Controls Usage (Last 10 Matches)' };
  }
  if (lower.includes('conced') && lower.includes('type')) {
    return { screenType: 'conceded_goal_type', screenTitle: 'Goals Conceded Type Ratio' };
  }
  if (lower.includes('goal') || lower.includes('type')) {
    return { screenType: 'goal_type', screenTitle: 'Goal Type Ratio (Last 10 Matches)' };
  }
  if (lower.includes('record') || lower.includes('result') || lower.includes('history')) {
    return { screenType: 'match_record', screenTitle: 'Match Record Summary' };
  }
  if (lower.includes('pass') && !lower.includes('poss')) {
    return { screenType: 'passing', screenTitle: 'Passing Analysis' };
  }
  if (lower.includes('attack') || lower.includes('shot')) {
    return { screenType: 'attacking', screenTitle: 'Attacking & Shooting Analysis' };
  }
  if (lower.includes('poss')) {
    return { screenType: 'possession_passing', screenTitle: 'Possession & Passing Analysis' };
  }
  if (lower.includes('def') || lower.includes('tackle') || lower.includes('intercept')) {
    return { screenType: 'defensive', screenTitle: 'Defensive Actions Analysis' };
  }
  if (lower.includes('heat') || lower.includes('zone') || lower.includes('area')) {
    return { screenType: 'heatmap_zones', screenTitle: 'Attacking / Action Areas' };
  }
  if (lower.includes('rating') || lower.includes('player') || lower.includes('mvp')) {
    return { screenType: 'player_ratings', screenTitle: 'Player Ratings' };
  }
  return { screenType: 'unknown', screenTitle: 'Pending eFootball Screen Classification' };
}

function numericField(
  metrics: Record<string, unknown>,
  keys: readonly string[]
): number | null {
  for (const key of keys) {
    const val = metrics[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '' && Number.isFinite(Number(val))) {
      return Number(val);
    }
  }
  return null;
}

export function entriesToMetricsMap(
  entries: readonly ExtractedScreenshotEntry[]
): Record<string, unknown> {
  const map: Record<string, unknown> = {};
  for (const entry of entries) {
    if (entry.value !== undefined) {
      map[entry.key] = entry.value;
    }
  }
  return map;
}

export function detectScreenshotDiscrepancies(
  block: MatchBlockDetail,
  metrics: Record<string, unknown> | null
): string[] {
  if (!metrics || block.summary.matchesPlayed === 0) return [];

  const discrepancies: string[] = [];

  const goalsFor = numericField(metrics, ['goalsFor', 'goals_for']);
  if (goalsFor !== null && Math.abs(goalsFor - block.summary.goalsFor) >= 1) {
    discrepancies.push(
      `Screenshot goals scored (${goalsFor}) differs from logged matches total (${block.summary.goalsFor}).`
    );
  }

  const goalsAgainst = numericField(metrics, ['goalsAgainst', 'goals_against']);
  if (goalsAgainst !== null && Math.abs(goalsAgainst - block.summary.goalsAgainst) >= 1) {
    discrepancies.push(
      `Screenshot goals conceded (${goalsAgainst}) differs from logged matches total (${block.summary.goalsAgainst}).`
    );
  }

  const possession = numericField(metrics, ['avgPossessionPct', 'possessionPct', 'possession']);
  if (
    possession !== null &&
    block.summary.avgPossessionPct !== null &&
    Math.abs(possession - block.summary.avgPossessionPct) > 5
  ) {
    discrepancies.push(
      `Screenshot possession (${possession}%) differs from logged average (${block.summary.avgPossessionPct}%).`
    );
  }

  const passAcc = numericField(metrics, ['avgPassAccuracyPct', 'passAccuracyPct', 'passAccuracy']);
  if (
    passAcc !== null &&
    block.summary.avgPassAccuracyPct !== null &&
    Math.abs(passAcc - block.summary.avgPassAccuracyPct) > 5
  ) {
    discrepancies.push(
      `Screenshot pass accuracy (${passAcc}%) differs from logged average (${block.summary.avgPassAccuracyPct}%).`
    );
  }

  const shots = numericField(metrics, ['avgShots', 'shotsPerMatch', 'shots']);
  if (shots !== null && block.summary.avgShots !== null) {
    const matchesPlayed = block.summary.matchesPlayed;
    const perMatchValue = shots > 25 && matchesPlayed > 1 ? shots / matchesPlayed : shots;
    if (Math.abs(perMatchValue - block.summary.avgShots) > 2.5) {
      discrepancies.push(
        `Screenshot shots/match (${perMatchValue.toFixed(1)}) differs from logged average (${block.summary.avgShots}).`
      );
    }
  }

  const rating = numericField(metrics, ['avgRating', 'rating']);
  if (
    rating !== null &&
    block.summary.avgRating !== null &&
    Math.abs(rating - block.summary.avgRating) > 0.35
  ) {
    discrepancies.push(
      `Screenshot average player rating (${rating}) differs from logged average (${block.summary.avgRating}).`
    );
  }

  return discrepancies;
}

export async function extractScreenshotInsights(params: {
  block: MatchBlockDetail;
  screenshotFile: {
    slotIndex: number;
    storagePath: string;
    mimeType: string;
    originalFilename: string;
  };
  storageService: ScreenshotStorageService;
  config: ServerConfig;
}): Promise<ScreenshotExtractionOutput> {
  const { block, screenshotFile, storageService, config } = params;
  const fallback = inferScreenTypeFallback(screenshotFile.originalFilename);

  if (!config.geminiApiKey) {
    return {
      provider: 'heuristic',
      screenType: fallback.screenType,
      screenTitle: fallback.screenTitle,
      scope: 'last_10_matches',
      matchNumber: null,
      confidence: 'low',
      entries: [],
      divisionBenchmarks: [],
      extractedMetrics: {},
      discrepancies: [],
      clarificationQuestions: [
        'Gemini Vision API key is not configured in this environment. Select the eFootball screen category and enter the visible metrics below.',
      ],
    };
  }

  try {
    const bytes = await storageService.readScreenshot(screenshotFile.storagePath);
    const prompt = [
      'You are an expert eFootball screenshot OCR & data extraction analyst.',
      'Perform TWO STAGES on this uploaded eFootball Analysis screenshot:',
      '',
      'STAGE 1 — CLASSIFY THE SCREEN:',
      'Pick the exact screenType from:',
      '  - dribbling (Dribbling command usage: Normal, Dash, Finesse Dribble, Neutral)',
      '  - special_controls (Special Controls: Call for Pressure, Cursor Change, 1-2 Pass (Forwards), Bring Out the GK)',
      '  - goal_type (Goal Type ratio in last 10 matches: Low Through Ball, Chipped Through Ball, Cross, Low Cross, Low Pass, Dribbling, Set Piece, Right After Stealing, Rebound, Others)',
      '  - conceded_goal_type (Goal Type Conceded ratio)',
      '  - passing (Passing command usage / pass types / pass completion)',
      '  - attacking (Attacking / Shooting stats / shots / conversion)',
      '  - possession_passing (Possession & passing summary)',
      '  - defensive (Defensive stats / tackles / interceptions / clearances)',
      '  - heatmap_zones (Attacking areas / pitch zones)',
      '  - match_record (Last 10 matches W/D/L results)',
      '  - player_ratings (Individual player ratings)',
      '  - unknown (Cannot classify clearly)',
      '',
      'STAGE 2 — DYNAMIC METRIC EXTRACTION (ZERO HALLUCINATION):',
      'CRITICAL RULES:',
      '1. Extract ONLY the metrics that actually appear on THIS screenshot. Do NOT force unrelated stats like goals/possession/shots if the screenshot shows Dribbling, Special Controls, or Goal Type.',
      '2. In eFootball comparison bar charts: the WHITE bar is "You" (with your exact number/percentage above it). Colored bars (Blue = Div. 4, Green = Div. 3, Orange = Div. 2, Red = Div. 1) are DIVISION AVERAGES.',
      '3. NEVER output a colored Division bar height/value inside "value"! Put ONLY YOUR ("You") value in `entry.value`, and describe how your bar compares against Div. 4/3/2/1 bars in `entry.divisionComparison` (e.g., "Higher than Div. 4 & Div. 3, below Div. 2 & Div. 1") + summarize key Division bar takeaways in `divisionBenchmarks[]`.',
      '4. In stacked ratio legends (e.g., Goal Type), extract EVERY listed item with its exact printed percentage (`Low Through Ball` -> 26, `Low Pass` -> 33, `Set Piece` -> 20, `Dribbling` -> 13, `Rebound` -> 6, `Cross` -> 0, etc.).',
      '5. If any value is cropped, blurry, or lacks a printed number, set `value: null`, `uncertain: true`, and add a question in `clarificationQuestions[]`.',
      '',
      `Experiment Context: "${block.name}", Formation "${block.formationName}" (${block.teamTactics.teamPlaystyle}), ${block.summary.matchesPlayed}/${block.targetMatches} logged matches.`,
      '',
      'Return STRICT JSON matching:',
      '{',
      '  "screenType": string,',
      '  "screenTitle": string,',
      '  "scope": "last_10_matches" | "single_match" | "unknown",',
      '  "matchNumber": number | null,',
      '  "confidence": "high" | "medium" | "low",',
      '  "entries": [',
      '    { "key": "camelCaseKey", "label": "Visible Label", "value": number|string|null, "unit": "%|count|avg", "divisionComparison": "optional string", "uncertain": boolean }',
      '  ],',
      '  "divisionBenchmarks": ["short comparison sentence vs Div 4/3/2/1 bars if shown"],',
      '  "clarificationQuestions": ["only if blurry/unreadable"]',
      '}',
    ].join('\n');

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.geminiModel
    )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: screenshotFile.mimeType,
                  data: bytes.toString('base64'),
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini HTTP ${response.status}`);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Empty Gemini vision response');
    }

    const parsed = visionExtractionSchema.safeParse(JSON.parse(rawText));
    if (!parsed.success) {
      throw new Error('Invalid vision extraction JSON');
    }

    const extractedMetrics = entriesToMetricsMap(parsed.data.entries);
    const discrepancies = detectScreenshotDiscrepancies(block, extractedMetrics);

    return {
      provider: 'gemini',
      screenType: parsed.data.screenType,
      screenTitle: parsed.data.screenTitle || fallback.screenTitle,
      scope: parsed.data.scope,
      matchNumber: parsed.data.matchNumber ?? null,
      confidence: parsed.data.confidence,
      entries: parsed.data.entries,
      divisionBenchmarks: parsed.data.divisionBenchmarks,
      extractedMetrics,
      discrepancies,
      clarificationQuestions: parsed.data.clarificationQuestions,
    };
  } catch {
    return {
      provider: 'heuristic',
      screenType: fallback.screenType,
      screenTitle: fallback.screenTitle,
      scope: 'last_10_matches',
      matchNumber: null,
      confidence: 'low',
      entries: [],
      divisionBenchmarks: [],
      extractedMetrics: {},
      discrepancies: [],
      clarificationQuestions: [
        'Automatic Vision extraction could not read clear metrics from this screenshot. Verify screen type and enter values manually below.',
      ],
    };
  }
}
