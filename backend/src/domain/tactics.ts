import type { PlayerSlot, TacticalBreakdown } from './types.js';
import { getZoneAtCoords } from './zones.js';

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
