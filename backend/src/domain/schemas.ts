import { z } from 'zod';

export const positionCategorySchema = z.enum(['GK', 'DF', 'MF', 'FW']);

export const playerSlotSchema = z.object({
  id: z.number().int().min(1).max(11),
  code: z.string().trim().min(1).max(8),
  role: z.string().trim().min(1).max(48),
  cat: positionCategorySchema,
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  skills: z.array(z.string().trim().min(1).max(40)).max(5),
});

export const createFormationSchema = z.object({
  name: z.string().trim().min(1).max(32),
  players: z.array(playerSlotSchema).length(11),
});

export const updateFormationSchema = z.object({
  name: z.string().trim().min(1).max(32).optional(),
  players: z.array(playerSlotSchema).length(11),
});

export const goalEventSchema = z.object({
  minute: z.number().int().min(1).max(125).optional(),
  zoneId: z.number().int().min(1).max(20),
  method: z.string().trim().min(1).max(60),
  scorerRole: z.string().trim().min(1).max(16).optional(),
  notes: z.string().trim().max(240).optional(),
});

export const playerRatingSchema = z.object({
  slotId: z.number().int().min(1).max(11),
  code: z.string().trim().min(1).max(8),
  rating: z.number().min(1).max(10),
});

export const createBlockSchema = z.object({
  formationId: z.string().trim().min(1).optional(),
  formationName: z.string().trim().min(1).max(48),
  name: z.string().trim().min(1).max(64),
  targetMatches: z.number().int().min(1).max(20).optional(),
  notes: z.string().trim().max(500).optional(),
  players: z.array(playerSlotSchema).length(11),
});

export const createMatchLogSchema = z.object({
  opponent: z.string().trim().min(1).max(64),
  result: z.enum(['W', 'D', 'L']),
  goalsFor: z.number().int().min(0).max(30),
  goalsAgainst: z.number().int().min(0).max(30),
  possessionPct: z.number().min(0).max(100).optional(),
  shots: z.number().int().min(0).max(60).optional(),
  shotsOnTarget: z.number().int().min(0).max(60).optional(),
  xgFor: z.number().min(0).max(20).optional(),
  xgAgainst: z.number().min(0).max(20).optional(),
  passAccuracyPct: z.number().min(0).max(100).optional(),
  avgRating: z.number().min(1).max(10).optional(),
  playerRatings: z.array(playerRatingSchema).max(11).optional(),
  scoredGoals: z.array(goalEventSchema).max(30).optional(),
  concededGoals: z.array(goalEventSchema).max(30).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const analyzeBlockSchema = z.object({
  previousBlockId: z.string().trim().min(1).optional(),
  focus: z.string().trim().max(240).optional(),
});

export const aiZoneRecommendationSchema = z.object({
  priority: z.enum(['high', 'medium', 'low']),
  targetZoneId: z.number().int().min(1).max(20),
  targetZoneName: z.string().trim().min(1),
  currentIssue: z.string().trim().min(1),
  suggestedAdjustment: z.string().trim().min(1),
  recommendedRoles: z.array(z.string().trim().min(1)).min(1).max(4),
});

export const aiAnalysisResponseSchema = z.object({
  summary: z.string().trim().min(1),
  strengths: z.array(z.string().trim().min(1)).min(1).max(6),
  weaknesses: z.array(z.string().trim().min(1)).min(1).max(6),
  zoneRecommendations: z.array(aiZoneRecommendationSchema).min(1).max(5),
});
