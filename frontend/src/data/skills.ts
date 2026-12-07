import type { SkillDefinition, SkillFilter } from '../types/formation';

export const POSITION_FILTERS: readonly { value: SkillFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'GK', label: 'GK' },
  { value: 'DF', label: 'DF' },
  { value: 'MF', label: 'MF' },
  { value: 'FW', label: 'FW' },
];

export const SKILLS_CATALOG: readonly SkillDefinition[] = [
  // GK
  { name: 'Offensive Goalkeeper', cat: 'GK', desc: 'Rushes out quickly to sweep through-balls behind the defense.' },
  { name: 'Defensive Goalkeeper', cat: 'GK', desc: 'Stays close to the goal line for maximum shot-stopping coverage.' },
  { name: 'GK Long Throw', cat: 'GK', desc: 'Launches accurate long-range throws to spark counterattacks.' },
  { name: 'Penalty Saver', cat: 'GK', desc: 'Improves reaction speed during penalty kicks.' },
  { name: 'GK High Punt', cat: 'GK', desc: 'High-arcing punts aimed toward target forwards.' },
  // DF
  { name: 'Build Up', cat: 'DF', desc: 'Drops back to receive passes and initiate attacks from the back.' },
  { name: 'The Destroyer', cat: 'DF', desc: 'Aggressively presses ball carriers to win possession.' },
  { name: 'Offensive Fullback', cat: 'DF', desc: 'Overlaps down the flank to support attacking play.' },
  { name: 'Defensive Fullback', cat: 'DF', desc: 'Holds defensive shape and locks down wide channels.' },
  { name: 'Interception', cat: 'DF', desc: 'Superior reading of passing lanes to cut out passes.' },
  { name: 'Blocker', cat: 'DF', desc: 'Extends reach to block shots and low crosses.' },
  { name: 'Aerial Superiority', cat: 'DF', desc: 'Dominates defensive and set-piece aerial duels.' },
  // MF
  { name: 'Anchor Man', cat: 'MF', desc: 'Sits deep in front of the back line to shield against counters.' },
  { name: 'Orchestrator', cat: 'MF', desc: 'Dictates tempo from deep midfield with vision and range.' },
  { name: 'Box-to-Box', cat: 'MF', desc: 'Covers the entire pitch, contributing in both boxes.' },
  { name: 'Hole Player', cat: 'MF', desc: 'Makes late, decisive runs into the penalty area.' },
  { name: 'Creative Playmaker', cat: 'MF', desc: 'Finds pockets between lines to unlock compact defenses.' },
  { name: 'Ball Winner', cat: 'MF', desc: 'Relentless pressing and clean tackling in midfield.' },
  { name: 'Through Passing', cat: 'MF', desc: 'Adds spin and precision to defense-splitting passes.' },
  { name: 'One-touch Pass', cat: 'MF', desc: 'Maintains high accuracy on first-time link-up passes.' },
  // FW
  { name: 'Goal Poacher', cat: 'FW', desc: 'Times runs on the shoulder of the last defender.' },
  { name: 'Fox in the Box', cat: 'FW', desc: 'Lurks inside the 18-yard box for clinical finishes.' },
  { name: 'Prolific Winger', cat: 'FW', desc: 'Cuts inside from the flank to create shooting angles.' },
  { name: 'Roaming Flank', cat: 'FW', desc: 'Drifts centrally into half-spaces to overload midfield.' },
  { name: 'Deep-lying Forward', cat: 'FW', desc: 'Drops into midfield to link play and drag center backs.' },
  { name: 'First-time Shot', cat: 'FW', desc: 'Executes accurate volleys and first-time finishes.' },
  { name: 'Super-sub', cat: 'FW', desc: 'Boosts offensive output when introduced in the second half.' },
];
