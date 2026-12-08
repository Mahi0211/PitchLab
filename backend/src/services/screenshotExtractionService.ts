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

const nullableString = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((v) => (typeof v === 'string' ? v.trim() : undefined));

const visionEntrySchema = z.object({
  key: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(120),
  value: z.union([z.number(), z.string(), z.boolean(), z.null()]).transform((v) => {
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'string') {
      const stripped = v.replace(/%$/, '').trim();
      if (stripped !== '' && Number.isFinite(Number(stripped))) {
        return Number(stripped);
      }
      return v.trim();
    }
    return v;
  }),
  unit: nullableString,
  divisionComparison: nullableString,
  uncertain: z
    .union([z.boolean(), z.null(), z.undefined()])
    .transform((v) => Boolean(v)),
});

const rawVisionExtractionSchema = z.object({
  screenType: z.string().trim().default('unknown'),
  screenTitle: nullableString,
  scope: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((v): ScreenshotScope => {
      if (v === 'single_match' || v === 'unknown' || v === 'last_10_matches') return v;
      return 'last_10_matches';
    }),
  matchNumber: z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((v) => {
      const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
      return Number.isInteger(n) && n >= 1 && n <= 20 ? n : null;
    }),
  confidence: z
    .union([z.enum(['high', 'medium', 'low']), z.string(), z.null(), z.undefined()])
    .transform((v): 'high' | 'medium' | 'low' => {
      if (v === 'high' || v === 'medium' || v === 'low') return v;
      return 'medium';
    }),
  entries: z
    .union([z.array(visionEntrySchema), z.null(), z.undefined()])
    .transform((arr) => arr ?? []),
  divisionBenchmarks: z
    .union([z.array(z.string()), z.null(), z.undefined()])
    .transform((arr) => (arr ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 12)),
  clarificationQuestions: z
    .union([z.array(z.string()), z.null(), z.undefined()])
    .transform((arr) => (arr ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 12)),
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

function normalizeScreenType(raw: string): ScreenshotScreenType {
  const clean = raw.toLowerCase().trim().replace(/[\s-]+/g, '_');
  const direct = screenshotScreenTypeSchema.safeParse(clean);
  if (direct.success) return direct.data;

  if (clean.includes('dribbl')) return 'dribbling';
  if (clean.includes('defend')) return 'defending';
  if (clean.includes('shoot')) return 'shooting';
  if (clean.includes('conced') && clean.includes('type')) return 'conceded_goal_type';
  if (clean.includes('goal') && clean.includes('type')) return 'goal_type';
  if (clean.includes('special') || clean.includes('control')) return 'special_controls';
  if (clean.includes('pass') && clean.includes('poss')) return 'possession_passing';
  if (clean.includes('pass')) return 'passing';
  if (clean.includes('attack')) return 'attacking';
  if (clean.includes('heat') || clean.includes('area') || clean.includes('zone')) return 'heatmap_zones';
  if (clean.includes('record') || clean.includes('result')) return 'match_record';
  if (clean.includes('rating') || clean.includes('player')) return 'player_ratings';
  return 'unknown';
}

function defaultTitleForScreen(screenType: ScreenshotScreenType): string {
  const titles: Record<ScreenshotScreenType, string> = {
    dribbling: 'Dribbling — Command Usage (Last 10 Matches)',
    defending: 'Defending — Defensive Command Usage (Last 10 Matches)',
    shooting: 'Shooting — Command Usage (Last 10 Matches)',
    goal_type: 'Goal Type — Scoring Ratio (Last 10 Matches)',
    passing: 'Passing — Command Usage (Last 10 Matches)',
    special_controls: 'Special Controls — Avg Usage (Last 10 Matches)',
    conceded_goal_type: 'Goals Conceded Type Ratio',
    attacking: 'Attacking & Shots Summary',
    possession_passing: 'Possession & Passing Summary',
    defensive: 'Defensive Actions Summary',
    heatmap_zones: 'Attacking & Action Areas',
    match_record: 'Match Record Summary',
    player_ratings: 'Player Ratings',
    unknown: 'Pending eFootball Screen Classification',
  };
  return titles[screenType];
}

function inferScreenTypeFallback(
  filename: string
): { screenType: ScreenshotScreenType; screenTitle: string } {
  const lower = filename.toLowerCase();
  if (lower.includes('dribbl')) {
    return { screenType: 'dribbling', screenTitle: defaultTitleForScreen('dribbling') };
  }
  if (lower.includes('defend')) {
    return { screenType: 'defending', screenTitle: defaultTitleForScreen('defending') };
  }
  if (lower.includes('shoot')) {
    return { screenType: 'shooting', screenTitle: defaultTitleForScreen('shooting') };
  }
  if (lower.includes('special') || lower.includes('control') || lower.includes('cursor')) {
    return {
      screenType: 'special_controls',
      screenTitle: defaultTitleForScreen('special_controls'),
    };
  }
  if (lower.includes('conced') && lower.includes('type')) {
    return {
      screenType: 'conceded_goal_type',
      screenTitle: defaultTitleForScreen('conceded_goal_type'),
    };
  }
  if (lower.includes('goal') || lower.includes('type')) {
    return { screenType: 'goal_type', screenTitle: defaultTitleForScreen('goal_type') };
  }
  if (lower.includes('record') || lower.includes('result') || lower.includes('history')) {
    return { screenType: 'match_record', screenTitle: defaultTitleForScreen('match_record') };
  }
  if (lower.includes('pass') && !lower.includes('poss')) {
    return { screenType: 'passing', screenTitle: defaultTitleForScreen('passing') };
  }
  if (lower.includes('attack')) {
    return { screenType: 'attacking', screenTitle: defaultTitleForScreen('attacking') };
  }
  if (lower.includes('poss')) {
    return {
      screenType: 'possession_passing',
      screenTitle: defaultTitleForScreen('possession_passing'),
    };
  }
  if (lower.includes('def') || lower.includes('tackle') || lower.includes('intercept')) {
    return { screenType: 'defensive', screenTitle: defaultTitleForScreen('defensive') };
  }
  if (lower.includes('heat') || lower.includes('zone') || lower.includes('area')) {
    return { screenType: 'heatmap_zones', screenTitle: defaultTitleForScreen('heatmap_zones') };
  }
  if (lower.includes('rating') || lower.includes('player') || lower.includes('mvp')) {
    return { screenType: 'player_ratings', screenTitle: defaultTitleForScreen('player_ratings') };
  }
  return { screenType: 'unknown', screenTitle: defaultTitleForScreen('unknown') };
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

function extractJsonText(rawText: string): unknown {
  const stripped = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(stripped);
  } catch {
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(stripped.slice(start, end + 1));
    }
    throw new Error('Malformed JSON returned by Gemini');
  }
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGeminiVisionWithRetry(
  endpoint: string,
  requestBody: Record<string, unknown>
): Promise<{ ok: true; text: string } | { ok: false; reason: string }> {
  const retryDelays = [1200, 2600];

  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    if (response.ok) {
      const payload = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        return { ok: false, reason: 'Gemini returned an empty response payload.' };
      }
      return { ok: true, text };
    }

    const errText = await response.text().catch(() => '');
    let shortDetail = errText;
    try {
      const parsedErr = JSON.parse(errText) as { error?: { message?: string } };
      if (parsedErr.error?.message) shortDetail = parsedErr.error.message;
    } catch {
      // keep raw snippet
    }

    if ((response.status === 429 || response.status === 503) && attempt < retryDelays.length) {
      await sleep(retryDelays[attempt]);
      continue;
    }

    return {
      ok: false,
      reason: `Gemini Vision HTTP ${response.status}: ${shortDetail.slice(0, 140) || response.statusText}`,
    };
  }

  return { ok: false, reason: 'Gemini Vision request failed after retries.' };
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
        'GEMINI_API_KEY is not configured on the backend server. Select the matching eFootball screen category and enter or confirm your values below.',
      ],
    };
  }

  try {
    const bytes = await storageService.readScreenshot(screenshotFile.storagePath);
    const prompt = [
      'You are an expert eFootball screenshot OCR & tactical data extraction assistant.',
      'Identify WHICH eFootball Analysis screen is shown and extract ALL visible "You" metrics.',
      '',
      'STAGE 1 — EXACT SCREEN CLASSIFICATION:',
      'Use one of these exact `screenType` strings matching the magenta subtitle in the screenshot:',
      '  1. "dribbling" — Title "Dribbling" ("Dribbling command usage in the last 10 matches"): Normal (%), Dash (%), Finesse Dribble (%), Neutral (%).',
      '  2. "defending" — Title "Defending" ("Defensive command usage in the last 10 matches"): Pressure (%), Match-up (%), Move (%).',
      '  3. "shooting" — Title "Shooting" ("Shooting command usage in the last 10 matches"): Normal (%), Controlled Shot (%), Chip Shot (%), Stunning Shot (%).',
      '  4. "goal_type" — Title "Goal Type" ("Goal type ratio in last 10 matches"): Low Through Ball (%), Chipped Through Ball (%), Cross (%), Low Cross (%), Low Pass (%), Dribbling (%), Set Piece (%), Right After Stealing (%), Rebound (%), Others (%).',
      '  5. "passing" — Title "Passing" ("Passing command usage in the last 10 matches"): Low Pass (%), Lofted Pass (%), Low Through Ball (%), Chipped Through Ball (%), Low Cross (%), Cross (%).',
      '  6. "special_controls" — Title "Special Controls" ("Average command usage in last 10 matches"): Call for Pressure (count), Cursor Change (count), 1-2 Pass (Forwards) (count), Bring Out the GK (count).',
      '  Other optional screens if uploaded: "conceded_goal_type", "heatmap_zones", "match_record", "player_ratings", "attacking", "possession_passing", "defensive", or "unknown".',
      '',
      'STAGE 2 — STRICT DATA RULES:',
      '- In eFootball grouped bar charts: the WHITE bar with the number printed above it is `"You"`.',
      '- Colored bars (Blue = Div. 4, Green = Div. 3, Orange = Div. 2, Red = Div. 1) are comparison averages.',
      '- Put ONLY YOUR ("You") number inside `entry.value` as a plain number (e.g. 47, 59, 8, 26). NEVER copy Div. 4/3/2/1 bar heights into `entry.value`.',
      '- Summarize how your white bar compares vs Div. 4/3/2/1 in `entry.divisionComparison` (e.g., "Higher than Div. 1-4 averages") and in `divisionBenchmarks[]`.',
      '- On the Goal Type ratio screen, extract every visible percentage from the two-column colored legend (even 0%).',
      '- NEVER fabricate missing values. If a metric is blurry/unreadable, set `value: null`, `uncertain: true`.',
      '',
      `Experiment Context: "${block.name}" (${block.formationName}, ${block.summary.matchesPlayed}/${block.targetMatches} matches).`,
      '',
      'Respond ONLY with a single JSON object matching:',
      '{',
      '  "screenType": "dribbling|defending|shooting|goal_type|passing|special_controls|...",',
      '  "screenTitle": "Exact visible heading + subtitle",',
      '  "scope": "last_10_matches",',
      '  "matchNumber": null,',
      '  "confidence": "high" | "medium" | "low",',
      '  "entries": [',
      '    { "key": "camelCaseKey", "label": "Visible Label", "value": 47, "unit": "%", "divisionComparison": "Higher than Div. 4-1", "uncertain": false }',
      '  ],',
      '  "divisionBenchmarks": ["1-2 concise comparison takeaways vs Div 4/3/2/1"],',
      '  "clarificationQuestions": []',
      '}',
    ].join('\n');

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.geminiModel
    )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

    const callResult = await callGeminiVisionWithRetry(endpoint, {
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
        maxOutputTokens: 2048,
      },
    });

    if (!callResult.ok) {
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
          `${callResult.reason} — Select the screen category manually or try Re-Scan AI individually.`,
        ],
      };
    }

    const rawJson = extractJsonText(callResult.text);
    const parsed = rawVisionExtractionSchema.safeParse(rawJson);
    if (!parsed.success) {
      const issueMsg = parsed.error.issues
        .slice(0, 2)
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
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
          `Vision JSON schema mismatch (${issueMsg}). Select the screen category on the left or re-scan.`,
        ],
      };
    }

    const normalizedType = normalizeScreenType(parsed.data.screenType);
    const cleanEntries: ExtractedScreenshotEntry[] = parsed.data.entries.map((e) => ({
      key: e.key,
      label: e.label,
      value: e.value,
      ...(e.unit ? { unit: e.unit } : {}),
      ...(e.divisionComparison ? { divisionComparison: e.divisionComparison } : {}),
      ...(e.uncertain ? { uncertain: true } : {}),
    }));
    const extractedMetrics = entriesToMetricsMap(cleanEntries);
    const discrepancies = detectScreenshotDiscrepancies(block, extractedMetrics);

    return {
      provider: 'gemini',
      screenType: normalizedType,
      screenTitle: parsed.data.screenTitle || defaultTitleForScreen(normalizedType),
      scope: parsed.data.scope,
      matchNumber: parsed.data.matchNumber,
      confidence: parsed.data.confidence,
      entries: cleanEntries,
      divisionBenchmarks: parsed.data.divisionBenchmarks,
      extractedMetrics,
      discrepancies,
      clarificationQuestions: parsed.data.clarificationQuestions,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected extraction error';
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
        `Automatic extraction error: ${message.slice(0, 160)}. Select screen category manually or click Re-Scan AI.`,
      ],
    };
  }
}
