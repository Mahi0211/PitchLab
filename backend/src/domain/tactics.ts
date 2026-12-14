import type {
  FormationDiffSummary,
  PlayerChangeDiff,
  PlayerSlot,
  TacticChangeDiff,
  TacticalBreakdown,
  TeamTacticsConfig,
} from './types.js';
import { getZoneAtCoords, getZoneById } from './zones.js';

export const DEFAULT_TEAM_TACTICS: TeamTacticsConfig = {
  teamPlaystyle: 'Possession Game',
  attackingApproach: 'Half-Space Overloads',
  defensiveApproach: 'High Counter-Press',
  buildUpApproach: 'Short Passing',
  passingStyle: 'Short',
  tempo: 'Balanced',
  pressingIntensity: 7,
  defensiveLine: 7,
  width: 7,
};

export function normalizeTeamTactics(
  tactics?: Partial<TeamTacticsConfig> | null
): TeamTacticsConfig {
  return {
    ...DEFAULT_TEAM_TACTICS,
    ...(tactics ?? {}),
  };
}

export function normalizePlayers(players: readonly PlayerSlot[]): PlayerSlot[] {
  return players.map((player) => ({
    ...player,
    skills: [...(player.skills ?? [])],
    instructions: [...(player.instructions ?? [])],
    zoneId: getZoneAtCoords(player.x, player.y).id,
    ...(player.defensivePosition
      ? {
          defensivePosition: {
            ...player.defensivePosition,
            zoneId: getZoneAtCoords(player.defensivePosition.x, player.defensivePosition.y).id,
          },
        }
      : {}),
    ...(player.assignedPlayer
      ? {
          assignedPlayer: {
            ...player.assignedPlayer,
            ...(player.assignedPlayer.playablePositions
              ? { playablePositions: [...player.assignedPlayer.playablePositions] }
              : {}),
          },
        }
      : {}),
  }));
}

export function computeTacticalBreakdown(players: readonly PlayerSlot[]): TacticalBreakdown {
  let goalkeeper = 0;
  let pivot = 0;
  let cb = 0;
  let lrb = 0;
  let cmf = 0;
  let amf = 0;
  let lrmf = 0;
  let lwf = 0;
  let rwf = 0;
  let cf = 0;
  let ss = 0;

  for (const player of players) {
    const code = player.code.toUpperCase();
    switch (code) {
      case 'GK':
        goalkeeper += 1;
        break;
      case 'CDM':
      case 'DMF':
        pivot += 1;
        break;
      case 'CB':
        cb += 1;
        break;
      case 'LB':
      case 'RB':
        lrb += 1;
        break;
      case 'CM':
      case 'CMF':
        cmf += 1;
        break;
      case 'CAM':
      case 'AMF':
        amf += 1;
        break;
      case 'LM':
      case 'RM':
      case 'LMF':
      case 'RMF':
        lrmf += 1;
        break;
      case 'LW':
      case 'LWF':
        lwf += 1;
        break;
      case 'RW':
      case 'RWF':
        rwf += 1;
        break;
      case 'ST':
      case 'CF':
        cf += 1;
        break;
      case 'SS':
        ss += 1;
        break;
      default:
        if (player.cat === 'GK') goalkeeper += 1;
        else if (player.cat === 'DF') cb += 1;
        else if (player.cat === 'MF') cmf += 1;
        else cf += 1;
        break;
    }
  }

  return {
    goalkeeper,
    pivot,
    defenders: {
      total: cb + lrb,
      roles: [
        { label: 'CB', count: cb },
        { label: 'L-RB', count: lrb },
      ],
    },
    midfielders: {
      total: cmf + amf + lrmf,
      roles: [
        { label: 'CMF', count: cmf },
        { label: 'AMF', count: amf },
        { label: 'L-RMF', count: lrmf },
      ],
    },
    wingers: {
      total: lwf + rwf,
      roles: [
        { label: 'LWF', count: lwf },
        { label: 'RWF', count: rwf },
      ],
    },
    forwards: {
      total: cf + ss,
      roles: [
        { label: 'CF', count: cf },
        { label: 'SS', count: ss },
      ],
    },
  };
}

export interface ZoneOccupancyMap {
  countsByZone: Record<number, number>;
  playersByZone: Record<number, PlayerSlot[]>;
}

export function computeZoneOccupancy(players: readonly PlayerSlot[]): ZoneOccupancyMap {
  const countsByZone: Record<number, number> = {};
  const playersByZone: Record<number, PlayerSlot[]> = {};

  for (const player of players) {
    const zone = getZoneAtCoords(player.x, player.y);
    countsByZone[zone.id] = (countsByZone[zone.id] ?? 0) + 1;
    if (!playersByZone[zone.id]) {
      playersByZone[zone.id] = [];
    }
    playersByZone[zone.id].push(player);
  }

  return { countsByZone, playersByZone };
}

const TACTIC_LABELS: Record<keyof TeamTacticsConfig, string> = {
  teamPlaystyle: 'Team Playstyle',
  attackingApproach: 'Attacking Approach',
  defensiveApproach: 'Defensive Approach',
  buildUpApproach: 'Build-Up Approach',
  passingStyle: 'Passing Style',
  tempo: 'Tempo',
  pressingIntensity: 'Pressing Intensity',
  defensiveLine: 'Defensive Line',
  width: 'Team Width',
};

export function computeFormationDiff(params: {
  from: { id: string; name: string; players: readonly PlayerSlot[]; teamTactics: TeamTacticsConfig };
  to: { id: string; name: string; players: readonly PlayerSlot[]; teamTactics: TeamTacticsConfig };
}): FormationDiffSummary {
  const { from, to } = params;
  const fromById = new Map(from.players.map((p) => [p.id, p]));
  const playerChanges: PlayerChangeDiff[] = [];
  const summaryLines: string[] = [];

  for (const toPlayer of to.players) {
    const fromPlayer = fromById.get(toPlayer.id);
    if (!fromPlayer) continue;

    const fromZone = getZoneAtCoords(fromPlayer.x, fromPlayer.y);
    const toZone = getZoneAtCoords(toPlayer.x, toPlayer.y);
    const movedDistance = Math.round(Math.hypot(toPlayer.x - fromPlayer.x, toPlayer.y - fromPlayer.y) * 10) / 10;

    const fromSkills = new Set(fromPlayer.skills ?? []);
    const toSkills = new Set(toPlayer.skills ?? []);
    const addedSkills = [...toSkills].filter((s) => !fromSkills.has(s));
    const removedSkills = [...fromSkills].filter((s) => !toSkills.has(s));

    const fromInst = new Set(fromPlayer.instructions ?? []);
    const toInst = new Set(toPlayer.instructions ?? []);
    const addedInstructions = [...toInst].filter((i) => !fromInst.has(i));
    const removedInstructions = [...fromInst].filter((i) => !toInst.has(i));

    const playerChanged =
      (fromPlayer.assignedPlayer?.name ?? '') !== (toPlayer.assignedPlayer?.name ?? '');

    const hasChange =
      fromPlayer.code !== toPlayer.code ||
      fromZone.id !== toZone.id ||
      movedDistance >= 2 ||
      playerChanged ||
      addedSkills.length > 0 ||
      removedSkills.length > 0 ||
      addedInstructions.length > 0 ||
      removedInstructions.length > 0;

    if (hasChange) {
      playerChanges.push({
        slotId: toPlayer.id,
        fromCode: fromPlayer.code,
        toCode: toPlayer.code,
        fromZoneId: fromZone.id,
        toZoneId: toZone.id,
        movedDistance,
        addedSkills,
        removedSkills,
        addedInstructions,
        removedInstructions,
      });

      const parts: string[] = [];
      if (fromZone.id !== toZone.id || fromPlayer.code !== toPlayer.code) {
        const toZoneName = getZoneById(toZone.id)?.name ?? `Zone ${toZone.id}`;
        parts.push(
          `moved Z${fromZone.id} (${fromPlayer.code}) → Z${toZone.id} ${toZoneName} (${toPlayer.code})`
        );
      } else if (movedDistance >= 2) {
        parts.push(`shifted ${movedDistance}% inside Z${toZone.id}`);
      }
      if (playerChanged) {
        parts.push(
          `player: ${fromPlayer.assignedPlayer?.name ?? 'Unassigned'} → ${toPlayer.assignedPlayer?.name ?? 'Unassigned'}`
        );
      }
      if (addedInstructions.length > 0) parts.push(`+instructions: ${addedInstructions.join(', ')}`);
      if (removedInstructions.length > 0) parts.push(`-instructions: ${removedInstructions.join(', ')}`);
      if (addedSkills.length > 0) parts.push(`+skills: ${addedSkills.join(', ')}`);
      if (removedSkills.length > 0) parts.push(`-skills: ${removedSkills.join(', ')}`);

      summaryLines.push(`Slot #${toPlayer.id}: ${parts.join(' · ')}`);
    }
  }

  const tacticChanges: TacticChangeDiff[] = [];
  (Object.keys(TACTIC_LABELS) as Array<keyof TeamTacticsConfig>).forEach((key) => {
    if (from.teamTactics[key] !== to.teamTactics[key]) {
      tacticChanges.push({
        field: key,
        label: TACTIC_LABELS[key],
        from: from.teamTactics[key],
        to: to.teamTactics[key],
      });
      summaryLines.push(`${TACTIC_LABELS[key]}: ${from.teamTactics[key]} → ${to.teamTactics[key]}`);
    }
  });

  return {
    fromId: from.id,
    fromName: from.name,
    toId: to.id,
    toName: to.name,
    playerChanges,
    tacticChanges,
    summaryLines,
  };
}
