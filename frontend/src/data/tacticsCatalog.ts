import type {
  BuildUpApproach,
  DefensiveApproach,
  InstructionDefinition,
  PassingStyle,
  TeamPlaystyle,
  TeamTacticsConfig,
  TempoLevel,
} from '../types/formation';

export const MAX_INSTRUCTIONS_PER_PLAYER = 3;

export const PLAYER_ATTACKING_PLAYSTYLES: readonly string[] = [
  'Goal Poacher',
  'Dummy Runner',
  'Fox in the Box',
  'Target Man',
  'Deep-Lying Forward',
  'Creative Playmaker',
  'Prolific Winger',
  'Roaming Flank',
  'Cross Specialist',
  'Classic No. 10',
  'Hole Player',
  'Box-to-Box',
  'Anchor Man',
  'Orchestrator',
  'Build Up',
  'Destroyer',
  'Extra Frontman',
  'Offensive Full-back',
  'Defensive Full-back',
  'Full-back Finisher',
  'Offensive Goalkeeper',
  'Defensive Goalkeeper',
  'Basic',
  'None',
];

export const PLAYER_DEFENDING_PLAYSTYLES: readonly string[] = [
  'Frontline Pressure',
  'All-out Defence',
  'Deep Defensive Line',
  'Aggressive Pressing',
  'Conservative Pressing',
  'Man Marking',
  'Tight Marking',
  'Covering',
  'Counter Target',
  'Track Back',
  'Basic',
  'None',
];

export const PLAYSTYLE_PRESETS: Record<TeamPlaystyle, TeamTacticsConfig> = {
  'Possession Game': {
    teamPlaystyle: 'Possession Game',
    attackingApproach: 'Half-Space Overloads',
    defensiveApproach: 'High Counter-Press',
    buildUpApproach: 'Short Passing',
    passingStyle: 'Short',
    tempo: 'Balanced',
    pressingIntensity: 7,
    defensiveLine: 7,
    width: 7,
  },
  'Quick Counter': {
    teamPlaystyle: 'Quick Counter',
    attackingApproach: 'Central Through-Balls',
    defensiveApproach: 'Aggressive Ball-Winning',
    buildUpApproach: 'Direct Vertical',
    passingStyle: 'Direct',
    tempo: 'Fast',
    pressingIntensity: 9,
    defensiveLine: 8,
    width: 6,
  },
  'Long Ball Counter': {
    teamPlaystyle: 'Long Ball Counter',
    attackingApproach: 'Direct Target Transition',
    defensiveApproach: 'Low Block',
    buildUpApproach: 'Direct Vertical',
    passingStyle: 'Direct',
    tempo: 'Fast',
    pressingIntensity: 4,
    defensiveLine: 3,
    width: 5,
  },
  'Out Wide': {
    teamPlaystyle: 'Out Wide',
    attackingApproach: 'Overlap & Cutback',
    defensiveApproach: 'Mid-Block Compact',
    buildUpApproach: 'Wing Progression',
    passingStyle: 'Balanced',
    tempo: 'Balanced',
    pressingIntensity: 6,
    defensiveLine: 6,
    width: 9,
  },
  'Long Ball': {
    teamPlaystyle: 'Long Ball',
    attackingApproach: 'Direct Target Transition',
    defensiveApproach: 'Mid-Block Compact',
    buildUpApproach: 'Direct Vertical',
    passingStyle: 'Direct',
    tempo: 'Balanced',
    pressingIntensity: 5,
    defensiveLine: 4,
    width: 6,
  },
};

export function applyPlaystylePreset(playstyle: TeamPlaystyle): TeamTacticsConfig {
  return { ...PLAYSTYLE_PRESETS[playstyle] };
}

export const DEFAULT_TEAM_TACTICS: TeamTacticsConfig = PLAYSTYLE_PRESETS['Possession Game'];

export const TEAM_PLAYSTYLES: readonly TeamPlaystyle[] = [
  'Possession Game',
  'Quick Counter',
  'Long Ball Counter',
  'Out Wide',
  'Long Ball',
];

export const ATTACKING_APPROACHES: readonly string[] = [
  'Half-Space Overloads',
  'Wide Wing Isolation',
  'Central Through-Balls',
  'Overlap & Cutback',
  'Direct Target Transition',
];

export const DEFENSIVE_APPROACHES: readonly DefensiveApproach[] = [
  'High Counter-Press',
  'Mid-Block Compact',
  'Low Block',
  'Aggressive Ball-Winning',
];

export const BUILD_UP_APPROACHES: readonly BuildUpApproach[] = [
  'Short Passing',
  'Mixed',
  'Direct Vertical',
  'Wing Progression',
];

export const PASSING_STYLES: readonly PassingStyle[] = ['Short', 'Balanced', 'Direct'];
export const TEMPO_LEVELS: readonly TempoLevel[] = ['Patient', 'Balanced', 'Fast'];

export const INDIVIDUAL_INSTRUCTIONS_CATALOG: readonly InstructionDefinition[] = [
  {
    name: 'Offensive',
    category: 'Attacking',
    desc: 'Pushes higher up the pitch when the team gains possession.',
  },
  {
    name: 'Anchored',
    category: 'Attacking',
    desc: 'Holds central/vertical lane without drifting too wide out of position.',
  },
  {
    name: 'Counter Target',
    category: 'Attacking',
    desc: 'Stays high upfield during defense to spearhead quick transitions.',
  },
  {
    name: 'Invert Inside',
    category: 'Attacking',
    desc: 'Tucks into the defensive or attacking half-space during build-up.',
  },
  {
    name: 'Overlap Wide',
    category: 'Attacking',
    desc: 'Sprints past the winger along the touchline to stretch the back line.',
  },
  {
    name: 'False 9 / Drop Deep',
    category: 'Attacking',
    desc: 'Drops from Zone 20 into Zone 14 to link play and drag centre-backs.',
  },
  {
    name: 'Defensive',
    category: 'Defensive',
    desc: 'Stays back during attacking phases to protect against counterattacks.',
  },
  {
    name: 'Deep Line',
    category: 'Defensive',
    desc: 'Drops behind the midfield line to form an extra defensive screen.',
  },
  {
    name: 'Tight Marking',
    category: 'Defensive',
    desc: 'Stays close to the nearest danger attacker in their zone.',
  },
  {
    name: 'Man Marking',
    category: 'Defensive',
    desc: 'Tracks a specific opponent creator tightly across transitions.',
  },
];
