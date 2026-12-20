import { z } from 'zod';
import type { ServerConfig } from '../config.js';
import type {
  CandidatePlayerProfile,
  PlayerCatalogRecord,
  PlayerProgressionData,
} from '../domain/types.js';
import { normalizePlayerSearchText, type PlayerRepository } from '../repositories/playerRepo.js';
import { callGeminiGenerateContent, extractGeminiJson } from './geminiClient.js';

export interface EfhubAttachmentFile {
  originalFilename: string;
  mimeType: string;
  buffer: Buffer;
}

const extractedPlayerSchema = z.object({
  name: z.string().trim().min(1),
  cardType: z.string().trim().nullish(),
  club: z.string().trim().nullish(),
  naturalPosition: z.string().trim().nullish(),
  playablePositions: z.array(z.string().trim()).nullish(),
  overallRating: z.union([z.number(), z.string()]).nullish(),
  attackingPlaystyle: z.string().trim().nullish(),
  defendingPlaystyle: z.string().trim().nullish(),
  heightCm: z.union([z.number(), z.string()]).nullish(),
  weakFoot: z.string().trim().nullish(),
  booster: z.string().trim().nullish(),
  skills: z.array(z.string().trim()).nullish(),
  packName: z.string().trim().nullish(),
  attributes: z.record(z.union([z.number(), z.string(), z.null()])).nullish(),
  progression: z
    .object({
      budget: z.union([z.number(), z.string()]).nullish(),
      allocation: z.record(z.union([z.number(), z.string(), z.null()])).nullish(),
    })
    .nullish(),
  missingFields: z.array(z.string()).nullish(),
});

const extractResponseSchema = z.object({
  players: z.array(extractedPlayerSchema).default([]),
});

function toOptNumber(val: unknown, min: number, max: number): number | undefined {
  const n = typeof val === 'number' ? val : typeof val === 'string' ? Number(val) : NaN;
  if (!Number.isFinite(n)) return undefined;
  const rounded = Math.round(n);
  if (rounded < min || rounded > max) return undefined;
  return rounded;
}

function normalizeProgressionMap(
  raw?: Record<string, number | string | null> | null
): PlayerProgressionData['allocation'] {
  if (!raw || typeof raw !== 'object') return {};
  const mapKey = (k: string): keyof PlayerProgressionData['allocation'] | null => {
    const clean = k.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (clean === 'shooting' || clean === 'sho') return 'shooting';
    if (clean === 'passing' || clean === 'pas') return 'passing';
    if (clean === 'dribbling' || clean === 'dri') return 'dribbling';
    if (clean === 'dexterity' || clean === 'dex') return 'dexterity';
    if (clean === 'lowerbodystrength' || clean === 'lowerbody' || clean === 'low') return 'lowerBody';
    if (clean === 'aerialstrength' || clean === 'aerial' || clean === 'aer') return 'aerial';
    if (clean === 'defending' || clean === 'def') return 'defending';
    if (clean === 'gk1') return 'gk1';
    if (clean === 'gk2') return 'gk2';
    if (clean === 'gk3') return 'gk3';
    return null;
  };
  const out: PlayerProgressionData['allocation'] = {};
  for (const [k, v] of Object.entries(raw)) {
    const mapped = mapKey(k);
    const num = toOptNumber(v, 0, 28);
    if (mapped && num !== undefined) {
      out[mapped] = num;
    }
  }
  return out;
}

export function catalogRecordToCandidate(rec: PlayerCatalogRecord): CandidatePlayerProfile {
  const missingFields: string[] = [];
  if (!rec.attributes || Object.keys(rec.attributes).length === 0) missingFields.push('attributes');
  if (!rec.progression || Object.keys(rec.progression.allocation ?? {}).length === 0) {
    missingFields.push('progression');
  }
  if (!rec.skills || rec.skills.length === 0) missingFields.push('skills');
  if (!rec.weakFoot) missingFields.push('weakFoot');

  return {
    name: rec.name,
    cardType: rec.cardType,
    club: rec.club || undefined,
    naturalPosition: rec.naturalPosition,
    playablePositions: rec.playablePositions,
    overallRating: rec.overallRating,
    attackingPlaystyle: rec.attackingPlaystyle || undefined,
    defendingPlaystyle: rec.defendingPlaystyle || undefined,
    heightCm: rec.heightCm,
    weakFoot: rec.weakFoot || undefined,
    booster: rec.booster,
    skills: rec.skills,
    attributes: rec.attributes,
    progression: rec.progression,
    efhubUrl: rec.efhubUrl,
    packName: rec.packName,
    source: 'player_db',
    missingFields,
  };
}

/**
 * Compliant EFHub Player Data Layer:
 * Searches PitchLab's saved Player DB (`player_catalog`) — NEVER scrapes eFHUB servers,
 * respecting Nova Software Studio's Terms of Use. Users bring real eFHUB data via screenshots,
 * pasted JSON/text, or manual entry in the Player DB.
 */
export async function findCatalogPlayersMentioned(params: {
  playerRepo: PlayerRepository;
  question: string;
  packNameHint?: string;
}): Promise<PlayerCatalogRecord[]> {
  const all = await params.playerRepo.search({ limit: 200 });
  const qNorm = normalizePlayerSearchText(params.question);
  const packNorm = params.packNameHint ? normalizePlayerSearchText(params.packNameHint) : '';

  return all.filter((p) => {
    const nameNorm = normalizePlayerSearchText(p.name);
    if (packNorm && p.packName && normalizePlayerSearchText(p.packName).includes(packNorm)) {
      return true;
    }
    if (nameNorm && qNorm.includes(nameNorm)) return true;
    const tokens = nameNorm.split(/\s+/).filter((t) => t.length >= 4);
    return tokens.some((tok) => qNorm.includes(tok));
  });
}

export async function extractEfhubPlayersFromAttachments(params: {
  attachments: readonly EfhubAttachmentFile[];
  config: ServerConfig;
}): Promise<{
  players: CandidatePlayerProfile[];
  warning?: string;
}> {
  const { attachments, config } = params;
  if (attachments.length === 0) return { players: [] };

  const jsonOrTextPlayers: CandidatePlayerProfile[] = [];
  const visionParts: Array<Record<string, unknown>> = [];

  for (const att of attachments) {
    const mime = att.mimeType.toLowerCase();
    if (mime.startsWith('image/') || mime === 'application/pdf') {
      visionParts.push({
        inlineData: {
          mimeType: mime,
          data: att.buffer.toString('base64'),
        },
      });
    } else if (mime.includes('json') || att.originalFilename.toLowerCase().endsWith('.json')) {
      try {
        const parsed = JSON.parse(att.buffer.toString('utf-8')) as unknown;
        const arr = Array.isArray(parsed)
          ? parsed
          : parsed && typeof parsed === 'object' && Array.isArray((parsed as { players?: unknown[] }).players)
            ? (parsed as { players: unknown[] }).players
            : [parsed];
        for (const item of arr) {
          const ok = extractedPlayerSchema.safeParse(item);
          if (ok.success) {
            const p = ok.data;
            const cleanAttrs: Record<string, number> = {};
            if (p.attributes) {
              for (const [k, v] of Object.entries(p.attributes)) {
                const n = toOptNumber(v, 1, 120);
                if (n !== undefined) cleanAttrs[k] = n;
              }
            }
            jsonOrTextPlayers.push({
              name: p.name,
              cardType: p.cardType ?? undefined,
              club: p.club ?? undefined,
              naturalPosition: (p.naturalPosition || 'CF').toUpperCase(),
              playablePositions: p.playablePositions?.map((x) => x.toUpperCase()),
              overallRating: toOptNumber(p.overallRating, 40, 120),
              attackingPlaystyle: p.attackingPlaystyle ?? undefined,
              defendingPlaystyle: p.defendingPlaystyle ?? undefined,
              heightCm: toOptNumber(p.heightCm, 140, 220),
              weakFoot: p.weakFoot ?? undefined,
              booster: p.booster ?? undefined,
              skills: p.skills ?? undefined,
              packName: p.packName ?? undefined,
              attributes: Object.keys(cleanAttrs).length > 0 ? cleanAttrs : undefined,
              progression: p.progression?.allocation
                ? {
                    budget: toOptNumber(p.progression.budget, 0, 200),
                    allocation: normalizeProgressionMap(p.progression.allocation),
                  }
                : undefined,
              source: 'manual_input',
              missingFields: p.missingFields ?? [],
            });
          }
        }
      } catch {
        // Leave text parsing to main Gemini call
      }
    } else if (mime.startsWith('text/')) {
      visionParts.push({
        text: `=== FILE ${att.originalFilename} ===\n${att.buffer.toString('utf-8').slice(0, 12000)}`,
      });
    }
  }

  if (visionParts.length === 0) {
    return { players: jsonOrTextPlayers };
  }

  if (!config.geminiApiKey) {
    return {
      players: jsonOrTextPlayers,
      warning: 'GEMINI_API_KEY is not configured — cannot run Vision extraction on uploaded eFHUB screenshots.',
    };
  }

  const extractionPrompt = [
    'Extract ALL visible eFootball / eFHUB player card(s), pack player(s), or player progression build(s) from the attached image(s)/text.',
    'STRICT ACCURACY RULES:',
    '- Extract ONLY numbers, labels, positions, playstyles, skills, boosters, height, and progression allocations that are clearly readable.',
    '- NEVER guess, infer, or fabricate missing/blurred stats — omit unreadable fields and record them in missingFields.',
    '- If multiple players appear (e.g. a 7-player Festive Season pack), return every clearly visible player in the `players` array.',
    'Return strict JSON matching this schema:',
    '{"players":[{"name":"string","cardType":"string|null","club":"string|null","naturalPosition":"string|null","playablePositions":["CF"],"overallRating":number|null,"attackingPlaystyle":"string|null","defendingPlaystyle":"string|null","heightCm":number|null,"weakFoot":"string|null","booster":"string|null","skills":["string"],"packName":"string|null","attributes":{"Finishing":90,"Low Pass":82,"Speed":88},"progression":{"budget":number|null,"allocation":{"shooting":8,"passing":4,"dribbling":8,"dexterity":10,"lowerBody":8,"aerial":4,"defending":0,"gk1":0,"gk2":0,"gk3":0}},"missingFields":["attributes"]}]}',
  ].join('\n');

  const callRes = await callGeminiGenerateContent({
    apiKey: config.geminiApiKey,
    preferredModel: config.geminiModel,
    parts: [{ text: extractionPrompt }, ...visionParts],
    generationConfig: {
      temperature: 0.05,
      responseMimeType: 'application/json',
    },
  });

  if (!callRes.ok) {
    return {
      players: jsonOrTextPlayers,
      warning: `Could not extract eFHUB screenshot data: ${callRes.reason}`,
    };
  }

  try {
    const rawJson = extractGeminiJson(callRes.text);
    const parsed = extractResponseSchema.safeParse(rawJson);
    if (!parsed.success) {
      return { players: jsonOrTextPlayers, warning: 'eFHUB Vision extraction returned unexpected structure.' };
    }

    const visionPlayers: CandidatePlayerProfile[] = parsed.data.players.map((p) => {
      const cleanAttrs: Record<string, number> = {};
      if (p.attributes) {
        for (const [k, v] of Object.entries(p.attributes)) {
          const n = toOptNumber(v, 1, 120);
          if (n !== undefined) cleanAttrs[k] = n;
        }
      }
      const progAlloc = p.progression?.allocation
        ? normalizeProgressionMap(p.progression.allocation)
        : {};
      const missing: string[] = [...(p.missingFields ?? [])];
      if (Object.keys(cleanAttrs).length === 0 && !missing.includes('attributes')) {
        missing.push('attributes');
      }
      if (!p.attackingPlaystyle && !p.defendingPlaystyle && !missing.includes('playstyle')) {
        missing.push('playstyle');
      }

      return {
        name: p.name,
        cardType: p.cardType ?? undefined,
        club: p.club ?? undefined,
        naturalPosition: (p.naturalPosition || 'CF').toUpperCase(),
        playablePositions: p.playablePositions?.map((x) => x.toUpperCase()).filter(Boolean),
        overallRating: toOptNumber(p.overallRating, 40, 120),
        attackingPlaystyle: p.attackingPlaystyle ?? undefined,
        defendingPlaystyle: p.defendingPlaystyle ?? undefined,
        heightCm: toOptNumber(p.heightCm, 140, 220),
        weakFoot: p.weakFoot ?? undefined,
        booster: p.booster ?? undefined,
        skills: p.skills?.filter(Boolean),
        packName: p.packName ?? undefined,
        attributes: Object.keys(cleanAttrs).length > 0 ? cleanAttrs : undefined,
        progression:
          Object.keys(progAlloc).length > 0 || p.progression?.budget !== undefined
            ? {
                budget: toOptNumber(p.progression?.budget, 0, 200),
                allocation: progAlloc,
              }
            : undefined,
        source: 'vision_extract',
        missingFields: missing,
      };
    });

    return { players: [...jsonOrTextPlayers, ...visionPlayers] };
  } catch {
    return {
      players: jsonOrTextPlayers,
      warning: 'Failed to parse JSON from eFHUB screenshot extraction.',
    };
  }
}
