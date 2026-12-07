import type { ServerConfig } from '../config.js';
import { aiAnalysisResponseSchema } from '../domain/schemas.js';
import { computeZoneOccupancy } from '../domain/tactics.js';
import type {
  MatchBlockDetail,
  ZoneRecommendation,
} from '../domain/types.js';
import { getZoneById } from '../domain/zones.js';
import type { ScreenshotStorageService } from './screenshotStorageService.js';

export interface AnalysisGenerationResult {
  provider: 'gemini' | 'heuristic';
  summary: string;
  strengths: string[];
  weaknesses: string[];
  zoneRecommendations: ZoneRecommendation[];
}

interface ScreenshotFileRef {
  slotIndex: number;
  storagePath: string;
  mimeType: string;
  originalFilename: string;
}

function buildHeuristicAnalysis(
  block: MatchBlockDetail,
  screenshotCount: number,
  focus?: string
): AnalysisGenerationResult {
  const { summary, tacticalBreakdown, players, previousComparison, teamTactics } = block;
  const { countsByZone } = computeZoneOccupancy(players);

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const zoneRecommendations: ZoneRecommendation[] = [];

  const matchesPlayed = summary.matchesPlayed;
  const gfPerGame = matchesPlayed > 0 ? summary.goalsFor / matchesPlayed : 0;
  const gaPerGame = matchesPlayed > 0 ? summary.goalsAgainst / matchesPlayed : 0;

  if (summary.winRatePct >= 60) {
    strengths.push(
      `Strong ${summary.winRatePct}% win rate across ${matchesPlayed} matches (${summary.wins}W-${summary.draws}D-${summary.losses}L) using ${teamTactics.teamPlaystyle}.`
    );
  } else if (matchesPlayed > 0) {
    weaknesses.push(
      `Win rate is ${summary.winRatePct}% across ${matchesPlayed} matches (${summary.wins}W-${summary.draws}D-${summary.losses}L).`
    );
  }

  if (gfPerGame >= 2) {
    strengths.push(`High attacking output averaging ${gfPerGame.toFixed(2)} goals per match.`);
  } else if (matchesPlayed > 0 && gfPerGame < 1.3) {
    weaknesses.push(`Low scoring rate (${gfPerGame.toFixed(2)} goals/game); chance creation needs adjustment.`);
  }

  if (gaPerGame > 1.4) {
    weaknesses.push(`Conceding ${gaPerGame.toFixed(2)} goals per match indicates structural gaps in transition.`);
  } else if (matchesPlayed > 0) {
    strengths.push(`Controlled defensive record allowing ${gaPerGame.toFixed(2)} goals per match.`);
  }

  if (previousComparison) {
    const winSign = previousComparison.winRateDelta >= 0 ? '+' : '';
    const gaSign = previousComparison.goalsAgainstPerGameDelta >= 0 ? '+' : '';
    if (previousComparison.winRateDelta >= 0) {
      strengths.push(
        `Win rate improved by ${winSign}${previousComparison.winRateDelta}% vs "${previousComparison.previousBlockName}" (${previousComparison.previousFormationName}).`
      );
    } else {
      weaknesses.push(
        `Win rate dropped by ${previousComparison.winRateDelta}% compared to "${previousComparison.previousBlockName}" (${previousComparison.previousFormationName}).`
      );
    }
    if (previousComparison.goalsAgainstPerGameDelta > 0.2) {
      weaknesses.push(
        `Conceded ${gaSign}${previousComparison.goalsAgainstPerGameDelta} more goals/game than the previous block.`
      );
    }
  }

  const topConceded = summary.topConcededZones[0];
  if (topConceded) {
    const zone = getZoneById(topConceded.zoneId);
    weaknesses.push(
      `${topConceded.count} conceded goal(s) originated in Zone ${topConceded.zoneId} (${topConceded.zoneName}).`
    );
    if (zone) {
      zoneRecommendations.push({
        priority: 'high',
        targetZoneId: zone.id,
        targetZoneName: zone.name,
        currentIssue: `Repeated defensive concessions through ${zone.name} (${topConceded.count} goals conceded).`,
        suggestedAdjustment:
          zone.id === 7 || zone.id === 6 || zone.id === 8
            ? 'Position a dedicated DMF (Anchor Man) or inverted fullback to screen this corridor during transitions.'
            : `Assign tighter defensive cover or Interception/Blocker skills in ${zone.channel}.`,
        recommendedRoles: zone.id >= 6 && zone.id <= 8 ? ['DMF', 'CMF'] : [zone.position.code],
      });
    }
  }

  if (tacticalBreakdown.pivot === 0 && (countsByZone[7] ?? 0) === 0) {
    zoneRecommendations.push({
      priority: 'high',
      targetZoneId: 7,
      targetZoneName: 'Central Pivot Zone',
      currentIssue: 'No dedicated Pivot (DMF) occupies Zone 7 to shield the back line.',
      suggestedAdjustment:
        'Drop one central midfielder into Zone 7 as an Anchor Man or Orchestrator DMF for central rest defense.',
      recommendedRoles: ['DMF'],
    });
  }

  const halfSpaceCount = (countsByZone[13] ?? 0) + (countsByZone[15] ?? 0) + (countsByZone[14] ?? 0);
  if (halfSpaceCount === 0) {
    zoneRecommendations.push({
      priority: 'medium',
      targetZoneId: 14,
      targetZoneName: 'Central Attacking Zone (Zone 14)',
      currentIssue: 'Attacking half-spaces (Zones 13/15) and Zone 14 lack a dedicated playmaker.',
      suggestedAdjustment:
        'Move a midfielder or second striker into Zone 13, 14, or 15 (Hole Player / Creative Playmaker) to unlock central defenses.',
      recommendedRoles: ['AMF', 'CMF', 'SS'],
    });
  }

  if (tacticalBreakdown.wingers.total === 0 && (countsByZone[11] ?? 0) + (countsByZone[16] ?? 0) === 0) {
    zoneRecommendations.push({
      priority: 'medium',
      targetZoneId: 12,
      targetZoneName: 'Left Wing Channel',
      currentIssue: 'Wide attacking channels (Zones 12/17) are empty, compressing build-up centrally.',
      suggestedAdjustment:
        'Spread a forward or advancing fullback toward Zones 12/17 (Prolific Winger / Offensive Fullback) to stretch opponents.',
      recommendedRoles: ['LWF', 'RWF', 'LMF', 'RMF'],
    });
  }

  if (zoneRecommendations.length === 0) {
    const bestScored = summary.topScoredZones[0];
    const targetZoneId = bestScored ? bestScored.zoneId : 14;
    const targetZone = getZoneById(targetZoneId)!;
    zoneRecommendations.push({
      priority: 'low',
      targetZoneId: targetZone.id,
      targetZoneName: targetZone.name,
      currentIssue: `Squad shape is balanced (${tacticalBreakdown.defenders.total}-${tacticalBreakdown.pivot + tacticalBreakdown.midfielders.total}-${tacticalBreakdown.wingers.total + tacticalBreakdown.forwards.total}).`,
      suggestedAdjustment: `Continue overloading ${targetZone.name} with Through Passing and One-touch Pass midfielders.`,
      recommendedRoles: [targetZone.position.code],
    });
  }

  if (strengths.length === 0) {
    strengths.push(
      `Formation "${block.formationName}" (${teamTactics.teamPlaystyle}) tracks ${players.length} positioned roles across the 20-zone model.`
    );
  }
  if (weaknesses.length === 0) {
    weaknesses.push(
      matchesPlayed < block.targetMatches
        ? `Only ${matchesPlayed}/${block.targetMatches} matches logged so far; log the full 10-match sample for deeper trend certainty.`
        : 'No major statistical weaknesses detected; focus on fine-tuning player skills per zone.'
    );
  }

  const screenshotNote =
    screenshotCount > 0
      ? ` ${screenshotCount}/6 eFootball analysis screenshot(s) attached.`
      : '';
  const focusNote = focus ? ` Focus requested: "${focus}".` : '';

  return {
    provider: 'heuristic',
    summary: `Analyzed "${block.name}" (${block.formationName} · ${teamTactics.teamPlaystyle}) across ${matchesPlayed}/${block.targetMatches} match(es): ${summary.wins}W-${summary.draws}D-${summary.losses}L, ${summary.goalsFor} GF / ${summary.goalsAgainst} GA.${screenshotNote}${focusNote}`,
    strengths,
    weaknesses,
    zoneRecommendations,
  };
}

export async function generateTacticalAnalysis(params: {
  block: MatchBlockDetail;
  screenshotFiles: ScreenshotFileRef[];
  storageService: ScreenshotStorageService;
  config: ServerConfig;
  focus?: string;
}): Promise<AnalysisGenerationResult> {
  const { block, screenshotFiles, storageService, config, focus } = params;

  if (!config.geminiApiKey) {
    return buildHeuristicAnalysis(block, screenshotFiles.length, focus);
  }

  try {
    const parts: Array<Record<string, unknown>> = [];
    const { countsByZone } = computeZoneOccupancy(block.players);

    const prompt = [
      'You are PitchLab AI, an elite eFootball positional-play tactical analyst.',
      'Analyze this 10-match campaign block, compare against the previous 10-match block if available, correlate goals scored/conceded with the 20-zone pitch model, and inspect any attached eFootball Last-10-Matches screenshots.',
      '',
      `Block: ${block.name} (${block.summary.matchesPlayed}/${block.targetMatches} matches)`,
      `Formation: ${block.formationName}`,
      `Team Tactics: ${JSON.stringify(block.teamTactics)}`,
      `Players & Individual Instructions: ${JSON.stringify(block.players)}`,
      `Squad Breakdown: ${JSON.stringify(block.tacticalBreakdown)}`,
      `20-Zone Occupancy Counts: ${JSON.stringify(countsByZone)}`,
      `Block Summary: ${JSON.stringify(block.summary)}`,
      `Previous Block Comparison: ${JSON.stringify(block.previousComparison)}`,
      `Logged Matches: ${JSON.stringify(block.matches)}`,
      focus ? `User Focus: ${focus}` : '',
      '',
      'Respond with strict JSON matching: { summary: string, strengths: string[], weaknesses: string[], zoneRecommendations: [{ priority: "high"|"medium"|"low", targetZoneId: 1..20, targetZoneName: string, currentIssue: string, suggestedAdjustment: string, recommendedRoles: string[] }] }.',
    ]
      .filter(Boolean)
      .join('\n');

    parts.push({ text: prompt });

    for (const file of screenshotFiles.slice(0, 6)) {
      const bytes = await storageService.readScreenshot(file.storagePath);
      parts.push({
        inlineData: {
          mimeType: file.mimeType,
          data: bytes.toString('base64'),
        },
      });
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.geminiModel
    )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.3,
        },
      }),
    });

    if (!response.ok) {
      return buildHeuristicAnalysis(block, screenshotFiles.length, focus);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return buildHeuristicAnalysis(block, screenshotFiles.length, focus);
    }

    const parsed = aiAnalysisResponseSchema.safeParse(JSON.parse(rawText));
    if (!parsed.success) {
      return buildHeuristicAnalysis(block, screenshotFiles.length, focus);
    }

    return {
      provider: 'gemini',
      ...parsed.data,
    };
  } catch {
    return buildHeuristicAnalysis(block, screenshotFiles.length, focus);
  }
}
