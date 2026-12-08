import { z } from 'zod';
import type { ServerConfig } from '../config.js';
import { screenshotScreenTypeSchema } from '../domain/schemas.js';
import type { MatchBlockDetail, ScreenshotScreenType } from '../domain/types.js';
import type { ScreenshotStorageService } from './screenshotStorageService.js';

const visionExtractionSchema = z.object({
  screenType: screenshotScreenTypeSchema,
  confidence: z.enum(['high', 'medium', 'low']),
  extractedMetrics: z.record(z.union([z.number(), z.string(), z.boolean(), z.null()])),
  clarificationQuestions: z.array(z.string().trim().min(1)).max(8).default([]),
});

export interface ScreenshotExtractionOutput {
  provider: 'gemini' | 'heuristic';
  screenType: ScreenshotScreenType;
  confidence: 'high' | 'medium' | 'low';
  extractedMetrics: Record<string, unknown>;
  discrepancies: string[];
  clarificationQuestions: string[];
}

function inferScreenTypeFallback(filename: string, slotIndex: number): ScreenshotScreenType {
  const lower = filename.toLowerCase();
  if (lower.includes('record') || lower.includes('result') || lower.includes('history')) {
    return 'match_record';
  }
  if (lower.includes('attack') || lower.includes('shot') || lower.includes('goal')) {
    return 'attacking';
  }
  if (lower.includes('poss') || lower.includes('pass')) {
    return 'possession_passing';
  }
  if (lower.includes('def') || lower.includes('tackle') || lower.includes('intercept')) {
    return 'defensive';
  }
  if (lower.includes('heat') || lower.includes('zone') || lower.includes('map')) {
    return 'heatmap_zones';
  }
  if (lower.includes('rating') || lower.includes('player') || lower.includes('mvp')) {
    return 'player_ratings';
  }

  const slotFallback: Record<number, ScreenshotScreenType> = {
    1: 'match_record',
    2: 'attacking',
    3: 'possession_passing',
    4: 'defensive',
    5: 'heatmap_zones',
    6: 'player_ratings',
  };
  return slotFallback[slotIndex] ?? 'unknown';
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
  const fallbackScreenType = inferScreenTypeFallback(
    screenshotFile.originalFilename,
    screenshotFile.slotIndex
  );

  if (!config.geminiApiKey) {
    const metrics: Record<string, unknown> = {
      screenHint: fallbackScreenType,
      possessionPct: null,
      shots: null,
      passAccuracyPct: null,
      tackles: null,
      avgRating: null,
    };
    return {
      provider: 'heuristic',
      screenType: fallbackScreenType,
      confidence: 'low',
      extractedMetrics: metrics,
      discrepancies: [],
      clarificationQuestions: [
        'Gemini Vision API key is not configured locally. Review the detected screen category and enter/confirm any visible numbers manually.',
      ],
    };
  }

  try {
    const bytes = await storageService.readScreenshot(screenshotFile.storagePath);
    const prompt = [
      'You are an eFootball statistics OCR & verification assistant.',
      'Perform a strict TWO-STAGE inspection of this uploaded eFootball screenshot:',
      'Stage 1 (Classify): Determine what screen type it shows from:',
      '  - match_record (last 10 matches W/D/L results, scorelines)',
      '  - attacking (shots, shots on target, goals, xG, attacking zones)',
      '  - possession_passing (possession %, passes attempted/completed, pass accuracy %)',
      '  - defensive (tackles, interceptions, clearances, goals conceded)',
      '  - heatmap_zones (pitch heatmap, action zones, left/center/right wing shares)',
      '  - player_ratings (individual player match ratings, MVP, assists)',
      '  - unknown (cannot classify clearly)',
      'Stage 2 (Extract Without Guessing): Extract ONLY clearly legible numbers using standard keys where visible:',
      '  possessionPct, shots, shotsOnTarget, goalsFor, goalsAgainst, totalPasses, passAccuracyPct, tackles, interceptions, clearances, avgRating, wins, draws, losses, dominantChannel.',
      'CRITICAL RULE: NEVER guess or fabricate blurry or cropped values. Omit unreadable metrics or set them to null, and ask concrete questions in clarificationQuestions.',
      `Context: Block "${block.name}", Formation "${block.formationName}", ${block.summary.matchesPlayed} logged matches.`,
      'Return strict JSON: { "screenType": string, "confidence": "high"|"medium"|"low", "extractedMetrics": { ... }, "clarificationQuestions": string[] }',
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

    const discrepancies = detectScreenshotDiscrepancies(block, parsed.data.extractedMetrics);
    return {
      provider: 'gemini',
      screenType: parsed.data.screenType,
      confidence: parsed.data.confidence,
      extractedMetrics: parsed.data.extractedMetrics,
      discrepancies,
      clarificationQuestions: parsed.data.clarificationQuestions,
    };
  } catch {
    return {
      provider: 'heuristic',
      screenType: fallbackScreenType,
      confidence: 'low',
      extractedMetrics: {
        screenHint: fallbackScreenType,
      },
      discrepancies: [],
      clarificationQuestions: [
        'Automatic vision extraction could not parse clear figures from this image. Verify screen type and enter values manually.',
      ],
    };
  }
}
