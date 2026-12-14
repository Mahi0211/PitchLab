import type { FormationMap, PlayerSlot } from '../types/formation';

export const DEFAULT_FORMATION_KEY = '4-1-2-3';
export const DEFAULT_SELECTED_PLAYER_ID = 10;
export const MAX_SKILLS_PER_PLAYER = 5;

export const PITCH_BOUNDS = {
  minX: 6,
  maxX: 94,
  minY: 8,
  maxY: 92,
} as const;

export const STANDARD_FORMATIONS: FormationMap = {
  '4-1-2-3': {
    name: '4-1-2-3 (Standard)',
    players: [
      { id: 1, code: 'GK', role: 'Goalkeeper', cat: 'GK', x: 50, y: 84, skills: ['Offensive Goalkeeper'] },
      { id: 2, code: 'LB', role: 'Left Back', cat: 'DF', x: 21, y: 65, skills: ['Offensive Fullback'] },
      { id: 3, code: 'CB', role: 'Center Back', cat: 'DF', x: 41, y: 65, skills: ['Build Up'] },
      { id: 4, code: 'CB', role: 'Center Back', cat: 'DF', x: 59, y: 65, skills: ['The Destroyer'] },
      { id: 5, code: 'RB', role: 'Right Back', cat: 'DF', x: 79, y: 65, skills: ['Offensive Fullback'] },
      { id: 6, code: 'CDM', role: 'Defensive Midfielder', cat: 'MF', x: 50, y: 45, skills: ['Anchor Man'] },
      { id: 7, code: 'CM', role: 'Center Midfielder', cat: 'MF', x: 40, y: 38, skills: ['Box-to-Box'] },
      { id: 8, code: 'CM', role: 'Center Midfielder', cat: 'MF', x: 60, y: 38, skills: ['Orchestrator'] },
      { id: 9, code: 'LW', role: 'Left Winger', cat: 'FW', x: 31, y: 20, skills: ['Prolific Winger'] },
      { id: 10, code: 'ST', role: 'Center Forward', cat: 'FW', x: 50, y: 14, skills: ['Goal Poacher'] },
      { id: 11, code: 'RW', role: 'Right Winger', cat: 'FW', x: 69, y: 20, skills: ['Roaming Flank'] },
    ],
  },
  '4-4-2': {
    name: '4-4-2 (Classic)',
    players: [
      { id: 1, code: 'GK', role: 'Goalkeeper', cat: 'GK', x: 50, y: 84, skills: [] },
      { id: 2, code: 'LB', role: 'Left Back', cat: 'DF', x: 20, y: 66, skills: [] },
      { id: 3, code: 'CB', role: 'Center Back', cat: 'DF', x: 40, y: 68, skills: [] },
      { id: 4, code: 'CB', role: 'Center Back', cat: 'DF', x: 60, y: 68, skills: [] },
      { id: 5, code: 'RB', role: 'Right Back', cat: 'DF', x: 80, y: 66, skills: [] },
      { id: 6, code: 'LM', role: 'Left Midfielder', cat: 'MF', x: 20, y: 42, skills: [] },
      { id: 7, code: 'CM', role: 'Center Midfielder', cat: 'MF', x: 40, y: 45, skills: [] },
      { id: 8, code: 'CM', role: 'Center Midfielder', cat: 'MF', x: 60, y: 45, skills: [] },
      { id: 9, code: 'RM', role: 'Right Midfielder', cat: 'MF', x: 80, y: 42, skills: [] },
      { id: 10, code: 'ST', role: 'Striker', cat: 'FW', x: 40, y: 17, skills: [] },
      { id: 11, code: 'ST', role: 'Striker', cat: 'FW', x: 60, y: 17, skills: [] },
    ],
  },
  '4-3-3': {
    name: '4-3-3 (Attack)',
    players: [
      { id: 1, code: 'GK', role: 'Goalkeeper', cat: 'GK', x: 50, y: 84, skills: [] },
      { id: 2, code: 'LB', role: 'Left Back', cat: 'DF', x: 18, y: 65, skills: [] },
      { id: 3, code: 'CB', role: 'Center Back', cat: 'DF', x: 39, y: 67, skills: [] },
      { id: 4, code: 'CB', role: 'Center Back', cat: 'DF', x: 61, y: 67, skills: [] },
      { id: 5, code: 'RB', role: 'Right Back', cat: 'DF', x: 82, y: 65, skills: [] },
      { id: 6, code: 'CM', role: 'Center Midfielder', cat: 'MF', x: 33, y: 44, skills: [] },
      { id: 7, code: 'CDM', role: 'Defensive Midfielder', cat: 'MF', x: 50, y: 50, skills: [] },
      { id: 8, code: 'CM', role: 'Center Midfielder', cat: 'MF', x: 67, y: 44, skills: [] },
      { id: 9, code: 'LW', role: 'Left Winger', cat: 'FW', x: 24, y: 20, skills: [] },
      { id: 10, code: 'ST', role: 'Center Forward', cat: 'FW', x: 50, y: 14, skills: [] },
      { id: 11, code: 'RW', role: 'Right Winger', cat: 'FW', x: 76, y: 20, skills: [] },
    ],
  },
  '3-5-2': {
    name: '3-5-2 (Wingbacks)',
    players: [
      { id: 1, code: 'GK', role: 'Goalkeeper', cat: 'GK', x: 50, y: 84, skills: [] },
      { id: 2, code: 'CB', role: 'Center Back', cat: 'DF', x: 30, y: 68, skills: [] },
      { id: 3, code: 'CB', role: 'Center Back', cat: 'DF', x: 50, y: 70, skills: [] },
      { id: 4, code: 'CB', role: 'Center Back', cat: 'DF', x: 70, y: 68, skills: [] },
      { id: 5, code: 'LM', role: 'Left Wingback', cat: 'MF', x: 16, y: 43, skills: [] },
      { id: 6, code: 'CDM', role: 'Defensive Midfielder', cat: 'MF', x: 38, y: 50, skills: [] },
      { id: 7, code: 'CAM', role: 'Attacking Midfielder', cat: 'MF', x: 50, y: 34, skills: [] },
      { id: 8, code: 'CDM', role: 'Defensive Midfielder', cat: 'MF', x: 62, y: 50, skills: [] },
      { id: 9, code: 'RM', role: 'Right Wingback', cat: 'MF', x: 84, y: 43, skills: [] },
      { id: 10, code: 'ST', role: 'Striker', cat: 'FW', x: 39, y: 16, skills: [] },
      { id: 11, code: 'ST', role: 'Striker', cat: 'FW', x: 61, y: 16, skills: [] },
    ],
  },
  '4-2-3-1': {
    name: '4-2-3-1 (Control)',
    players: [
      { id: 1, code: 'GK', role: 'Goalkeeper', cat: 'GK', x: 50, y: 84, skills: [] },
      { id: 2, code: 'LB', role: 'Left Back', cat: 'DF', x: 20, y: 66, skills: [] },
      { id: 3, code: 'CB', role: 'Center Back', cat: 'DF', x: 40, y: 68, skills: [] },
      { id: 4, code: 'CB', role: 'Center Back', cat: 'DF', x: 60, y: 68, skills: [] },
      { id: 5, code: 'RB', role: 'Right Back', cat: 'DF', x: 80, y: 66, skills: [] },
      { id: 6, code: 'CDM', role: 'Defensive Midfielder', cat: 'MF', x: 39, y: 50, skills: [] },
      { id: 7, code: 'CDM', role: 'Defensive Midfielder', cat: 'MF', x: 61, y: 50, skills: [] },
      { id: 8, code: 'LM', role: 'Left Attacking Mid', cat: 'MF', x: 24, y: 32, skills: [] },
      { id: 9, code: 'CAM', role: 'Attacking Midfielder', cat: 'MF', x: 50, y: 32, skills: [] },
      { id: 10, code: 'RM', role: 'Right Attacking Mid', cat: 'MF', x: 76, y: 32, skills: [] },
      { id: 11, code: 'ST', role: 'Lone Striker', cat: 'FW', x: 50, y: 14, skills: [] },
    ],
  },
};

export function clonePlayers(players: readonly PlayerSlot[]): PlayerSlot[] {
  return players.map((player) => ({
    ...player,
    defensivePosition: player.defensivePosition
      ? { ...player.defensivePosition }
      : undefined,
    assignedPlayer: player.assignedPlayer
      ? {
          ...player.assignedPlayer,
          playablePositions: player.assignedPlayer.playablePositions
            ? [...player.assignedPlayer.playablePositions]
            : undefined,
        }
      : undefined,
    skills: [...player.skills],
    instructions: [...(player.instructions ?? [])],
  }));
}
