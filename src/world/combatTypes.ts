export type CharacterId = 'dante' | 'zeferra';

export type DanteElementId = 'fire_ai' | 'water_nano';
export type ZeferraElementId = 'air_quantum' | 'earth_chain';
export type ElementStanceId = DanteElementId | ZeferraElementId;

export type GameShellMode = 'title' | 'playing' | 'paused' | 'victory' | 'defeat';

export type RideState =
  | 'skating'
  | 'airborne'
  | 'grinding'
  | 'wallriding'
  | 'hoverbike'
  | 'dancing';

export interface ElementConfig {
  id: ElementStanceId;
  owner: CharacterId;
  shortLabel: string;
  elementName: string;
  techName: string;
  skillName: string;
  colorHex: string;
  secondaryHex: string;
  eyeHex: string;
  emissiveHex: string;
  description: string;
}

export interface CharacterConfig {
  id: CharacterId;
  name: string;
  title: string;
  gearName: string;
  gearStyle: string;
  elements: [ElementStanceId, ElementStanceId];
  defaultElement: ElementStanceId;
  accentHex: string;
}

export const CHARACTER_CONFIGS: Record<CharacterId, CharacterConfig> = {
  dante: {
    id: 'dante',
    name: 'Dante',
    title: 'Low Ward Flame · Atomic Half',
    gearName: 'Energy Skateboard',
    gearStyle: 'Skate 3 Pop & Flip',
    elements: ['fire_ai', 'water_nano'],
    defaultElement: 'fire_ai',
    accentHex: '#ff6b35',
  },
  zeferra: {
    id: 'zeferra',
    name: 'Zeferra',
    title: 'Air Heiress · Atomic Half',
    gearName: 'Kinetic Inline Skates',
    gearStyle: 'JSRF Carve & Grind',
    elements: ['air_quantum', 'earth_chain'],
    defaultElement: 'air_quantum',
    accentHex: '#7eeeff',
  },
};

export const ELEMENT_CONFIGS: Record<ElementStanceId, ElementConfig> = {
  fire_ai: {
    id: 'fire_ai',
    owner: 'dante',
    shortLabel: 'Fire / AI',
    elementName: 'Fire',
    techName: 'AI',
    skillName: 'Reasoning Flame Salvo',
    colorHex: '#ff5a2c',
    secondaryHex: '#ffba42',
    eyeHex: '#ffaa2b',
    emissiveHex: '#e63e12',
    description: 'Branching reasoning plasma slashes and thermal neural seeker bolts.',
  },
  water_nano: {
    id: 'water_nano',
    owner: 'dante',
    shortLabel: 'Water / Nano',
    elementName: 'Water',
    techName: 'Nanotech',
    skillName: 'Nanite Origami Wave',
    colorHex: '#2dd4e8',
    secondaryHex: '#d8f6ff',
    eyeHex: '#38bdf8',
    emissiveHex: '#0ea5c6',
    description: 'Silver nanomachine living mist whips and slowing matter-fold rings.',
  },
  air_quantum: {
    id: 'air_quantum',
    owner: 'zeferra',
    shortLabel: 'Air / Quantum',
    elementName: 'Air',
    techName: 'Quantum',
    skillName: 'Phase Collapse Vortex',
    colorHex: '#8e9cff',
    secondaryHex: '#e0f2fe',
    eyeHex: '#e2f4ff',
    emissiveHex: '#6366f1',
    description: 'Superposed vacuum blades and entangled vortex pulls.',
  },
  earth_chain: {
    id: 'earth_chain',
    owner: 'zeferra',
    shortLabel: 'Earth / Chain',
    elementName: 'Earth',
    techName: 'Blockchain',
    skillName: 'Ledger Pillar Slam',
    colorHex: '#78c86e',
    secondaryHex: '#e8b84b',
    eyeHex: '#4ade80',
    emissiveHex: '#2e9e4f',
    description: 'Humming stone-block slams, stamped ledger shockwaves, and bastion guard.',
  },
};

export type BossStageMarkerKind = 'rail' | 'wall' | 'surge';

export interface BossStageMarker {
  id: string;
  kind: BossStageMarkerKind;
  label: string;
  sublabel: string;
  colorHex: string;
  element?: ElementStanceId;
  distanceM: number;
  screenX: number; // 0..1 normalized viewport X
  screenY: number; // 0..1 normalized viewport Y
  inFront: boolean;
  active: boolean;
}

export interface BossHudInfo {
  name: string;
  subtitle: string;
  hp: number;
  maxHp: number;
  stagger: number;
  maxStagger: number;
  staggered: boolean;
  phaseIndex: 1 | 2 | 3;
  phaseElement: ElementStanceId;
  telegraphing: boolean;
  telegraphLabel: string;
  distanceM: number;
  bearingDeg: number;
  rangeBand: 'melee' | 'mid' | 'rail';
}

export interface CombatHudSnapshot {
  shellMode: GameShellMode;
  activeCharacter: CharacterId;
  activeElement: ElementStanceId;
  rideState: RideState;
  hp: number;
  maxHp: number;
  bindingCharge: number; // 0-100
  skillCooldown: number; // seconds remaining
  skillMaxCooldown: number;
  heavyCooldown: number;
  heavyMaxCooldown: number;
  dodgeCooldown: number;
  dodgeMaxCooldown: number;
  shieldActive: boolean;
  railBoostActive: boolean;
  parryFlash: number;
  // Trick & Score state
  totalScore: number;
  bestCombo: number;
  pendingComboPoints: number;
  comboMultiplier: number;
  currentTrickLabel: string;
  trickFeed: string[];
  comboBankedFlash: number;
  // Colosseum Trial & Confined Boss Arena Mode state
  trialActive: boolean;
  bossArenaActive: boolean;
  bossLockOn: boolean;
  inColosseumZone: boolean;
  waveIndex: number; // 1..5
  totalWaves: number;
  enemiesRemaining: number;
  trialElapsedSec: number;
  enemiesDefeated: number;
  waveBanner: string;
  stageBanner: string;
  boss: BossHudInfo | null;
  stageMarkers: BossStageMarker[];
  sfxMuted: boolean;
}
