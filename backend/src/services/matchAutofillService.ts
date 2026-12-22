import type { ServerConfig } from '../config.js';
import { callGeminiGenerateContent, extractGeminiJson } from './geminiClient.js';

export interface AutofilledMatchStats {
  opponent: string | null;
  opponentFormation: string | null;
  goalsFor: number | null;
  goalsAgainst: number | null;
  possessionPct: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  fouls: number | null;
  offsides: number | null;
  corners: number | null;
  freeKicks: number | null;
  totalPasses: number | null;
  successfulPasses: number | null;
  crosses: number | null;
  interceptions: number | null;
  tackles: number | null;
  saves: number | null;
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
  modelUsed: string;
}

function asNullableInt(val: unknown, min: number, max: number): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(min, Math.min(max, Math.round(val)));
  }
  if (typeof val === 'string' && val.trim() !== '') {
    const cleaned = val.replace(/[^0-9.-]/g, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) {
      return Math.max(min, Math.min(max, Math.round(parsed)));
    }
  }
  return null;
}

function asNullableFloat(val: unknown, min: number, max: number): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(min, Math.min(max, Math.round(val * 10) / 10));
  }
  if (typeof val === 'string' && val.trim() !== '') {
    const cleaned = val.replace(/[^0-9.-]/g, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) {
      return Math.max(min, Math.min(max, Math.round(parsed * 10) / 10));
    }
  }
  return null;
}

function asNullableText(val: unknown, maxLen: number): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

export async function extractMatchStatsFromScreenshot(params: {
  buffer: Buffer;
  mimeType: string;
  config: ServerConfig;
}): Promise<{ ok: true; stats: AutofilledMatchStats } | { ok: false; statusCode: number; error: string }> {
  const { buffer, mimeType, config } = params;

  if (!config.geminiApiKey) {
    return {
      ok: false,
      statusCode: 503,
      error: 'GEMINI_API_KEY is not configured on the backend, so screenshot autofill is unavailable.',
    };
  }

  const prompt = [
    'Extract eFootball full-time match statistics from this screenshot for the USER team.',
    'In eFootball Match Stats screens, the LEFT column (usually home/player side) is typically the user team unless clearly highlighted otherwise. If unsure which side is the user, state it in warnings and lower confidence.',
    'Return STRICT JSON ONLY with these exact keys (use null whenever a value is missing, unreadable, or absent — NEVER guess or fabricate numbers):',
    JSON.stringify({
      opponent: 'string or null',
      opponentFormation: 'string like 4-2-1-3 or null',
      goalsFor: 'integer or null',
      goalsAgainst: 'integer or null',
      possessionPct: 'number 0-100 or null',
      shots: 'integer or null',
      shotsOnTarget: 'integer or null',
      fouls: 'integer or null',
      offsides: 'integer or null',
      corners: 'integer or null',
      freeKicks: 'integer or null',
      totalPasses: 'integer or null',
      successfulPasses: 'integer or null',
      crosses: 'integer or null',
      interceptions: 'integer or null',
      tackles: 'integer or null',
      saves: 'integer or null',
      confidence: 'high | medium | low',
      warnings: ['short warning strings for any ambiguous or missing fields'],
    }),
  ].join('\n');

  const geminiRes = await callGeminiGenerateContent({
    apiKey: config.geminiApiKey,
    preferredModel: config.geminiModel,
    parts: [
      { text: prompt },
      {
        inlineData: {
          mimeType,
          data: buffer.toString('base64'),
        },
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
    },
  });

  if (!geminiRes.ok) {
    return {
      ok: false,
      statusCode: 502,
      error: `Vision autofill failed: ${geminiRes.reason}`,
    };
  }

  let parsed: Record<string, unknown>;
  try {
    const raw = extractGeminiJson(geminiRes.text);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('Expected JSON object');
    }
    parsed = raw as Record<string, unknown>;
  } catch {
    return {
      ok: false,
      statusCode: 422,
      error: 'Could not parse clear match stats from this screenshot. Try a sharper full-time stats screen.',
    };
  }

  const confRaw = typeof parsed.confidence === 'string' ? parsed.confidence.toLowerCase() : 'medium';
  const confidence: 'high' | 'medium' | 'low' =
    confRaw === 'high' || confRaw === 'low' ? confRaw : 'medium';

  const warnings = Array.isArray(parsed.warnings)
    ? parsed.warnings
        .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
        .slice(0, 6)
    : [];

  return {
    ok: true,
    stats: {
      opponent: asNullableText(parsed.opponent, 120),
      opponentFormation: asNullableText(parsed.opponentFormation, 40),
      goalsFor: asNullableInt(parsed.goalsFor, 0, 50),
      goalsAgainst: asNullableInt(parsed.goalsAgainst, 0, 50),
      possessionPct: asNullableFloat(parsed.possessionPct, 0, 100),
      shots: asNullableInt(parsed.shots, 0, 200),
      shotsOnTarget: asNullableInt(parsed.shotsOnTarget, 0, 200),
      fouls: asNullableInt(parsed.fouls, 0, 100),
      offsides: asNullableInt(parsed.offsides, 0, 100),
      corners: asNullableInt(parsed.corners, 0, 100),
      freeKicks: asNullableInt(parsed.freeKicks, 0, 100),
      totalPasses: asNullableInt(parsed.totalPasses, 0, 2000),
      successfulPasses: asNullableInt(parsed.successfulPasses, 0, 2000),
      crosses: asNullableInt(parsed.crosses, 0, 200),
      interceptions: asNullableInt(parsed.interceptions, 0, 300),
      tackles: asNullableInt(parsed.tackles, 0, 300),
      saves: asNullableInt(parsed.saves, 0, 100),
      confidence,
      warnings,
      modelUsed: geminiRes.modelUsed,
    },
  };
}
