import {
  GuideSurfaceClass,
  LandingGrade,
  MovementSentenceWord,
  VerticalLayer,
} from './traversalTuning';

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

export type TrickTier = 1 | 2 | 3 | 4;

export function getTrickTier(comboMultiplier: number): TrickTier {
  if (comboMultiplier >= 7) return 4;
  if (comboMultiplier >= 5) return 3;
  if (comboMultiplier >= 3) return 2;
  return 1;
}

export function getTrickTierLabel(tier: TrickTier): string {
  switch (tier) {
    case 4:
      return 'APEX 720';
    case 3:
      return 'OVERDRIVE 540';
    case 2:
      return 'ACROBATIC 360';
    default:
      return 'KINETIC';
  }
}

/**
 * Moderate tier-stepped combat damage multiplier tied directly to comboTier & comboMultiplier:
 * - Tier 1 (Kinetic):       x1 -> 1.00x, x2 -> 1.15x
 * - Tier 2 (Acrobatic 360): x3 -> 1.45x, x4 -> 1.65x
 * - Tier 3 (Overdrive 540): x5 -> 1.95x, x6 -> 2.15x
 * - Tier 4 (Apex 720):      x7 -> 2.35x, x8 -> 2.50x
 */
const COMBO_TIER_DAMAGE_TABLE = [1.0, 1.15, 1.45, 1.65, 1.95, 2.15, 2.35, 2.5] as const;

export function comboDamageMultiplier(comboMultiplier: number): number {
  const idx = Math.max(0, Math.min(COMBO_TIER_DAMAGE_TABLE.length - 1, Math.floor(comboMultiplier) - 1));
  return COMBO_TIER_DAMAGE_TABLE[idx];
}

export function getTrickTierAccentHex(tier: TrickTier, baseHex: string): string {
  switch (tier) {
    case 4:
      return '#ffe08a';
    case 3:
      return '#ff9f43';
    case 2:
      return '#67e8f9';
    default:
      return baseHex;
  }
}

export type SquadMemberId =
  | 'wai'
  | 'keyholder_son'
  | 'calex'
  | 'water_veteran';

export interface SquadMemberHudInfo {
  id: SquadMemberId;
  name: string;
  role: string;
  element: ElementStanceId;
  colorHex: string;
  statusLabel: string;
  activeFlash: boolean;
  onBike?: boolean;
}

export type TeamComboId =
  | 'steam_fold'
  | 'molten_ledger'
  | 'origami_bastion'
  | 'cyclone_chain'
  | 'quantum_monsoon'
  | 'tri_convergence';

export type TeamComboBonusEffect =
  | 'slow_aoe'
  | 'stagger_shatter'
  | 'heal_shield'
  | 'vortex_pull'
  | 'cooldown_surge'
  | 'tri_prism';

export interface TeamComboSpec {
  id: TeamComboId;
  name: string;
  shortTag: string;
  multiplier: number;
  primaryHex: string;
  secondaryHex: string;
  tertiaryHex?: string;
  bonusEffect: TeamComboBonusEffect;
  bonusLabel: string;
}

export const TEAM_COMBO_SPECS: Record<TeamComboId, TeamComboSpec> = {
  steam_fold: {
    id: 'steam_fold',
    name: 'STEAM-FOLD DETONATION',
    shortTag: 'STEAM-FOLD',
    multiplier: 1.45,
    primaryHex: '#ff5a2c',
    secondaryHex: '#2dd4e8',
    bonusEffect: 'slow_aoe',
    bonusLabel: 'SUPERHEATED VAPOR · AOE SLOW',
  },
  molten_ledger: {
    id: 'molten_ledger',
    name: 'MOLTEN LEDGER SHATTER',
    shortTag: 'MOLTEN LEDGER',
    multiplier: 1.5,
    primaryHex: '#ff6b35',
    secondaryHex: '#78c86e',
    bonusEffect: 'stagger_shatter',
    bonusLabel: 'MAGMA-STONE BREAK · +36 STAGGER',
  },
  origami_bastion: {
    id: 'origami_bastion',
    name: 'ORIGAMI BASTION CRUSH',
    shortTag: 'BASTION CRUSH',
    multiplier: 1.4,
    primaryHex: '#2dd4e8',
    secondaryHex: '#e8b84b',
    bonusEffect: 'heal_shield',
    bonusLabel: 'LIQUID-STONE MEND · +12 HP & GUARD',
  },
  cyclone_chain: {
    id: 'cyclone_chain',
    name: 'CYCLONE CHAIN VORTEX',
    shortTag: 'CYCLONE CHAIN',
    multiplier: 1.48,
    primaryHex: '#8e9cff',
    secondaryHex: '#e8b84b',
    bonusEffect: 'vortex_pull',
    bonusLabel: 'VACUUM RING · PULLS RIVALS INWARD',
  },
  quantum_monsoon: {
    id: 'quantum_monsoon',
    name: 'QUANTUM MONSOON SURGE',
    shortTag: 'MONSOON SURGE',
    multiplier: 1.42,
    primaryHex: '#8e9cff',
    secondaryHex: '#38bdf8',
    bonusEffect: 'cooldown_surge',
    bonusLabel: 'STORM-MIST · COOLDOWN SHAVE + BINDING',
  },
  tri_convergence: {
    id: 'tri_convergence',
    name: 'TRI-CONVERGENCE FINISHER',
    shortTag: 'TRI-CONVERGENCE',
    multiplier: 2.15,
    primaryHex: '#ffe08a',
    secondaryHex: '#ff6b35',
    tertiaryHex: '#38bdf8',
    bonusEffect: 'tri_prism',
    bonusLabel: '3-PERSON PRISM BLAST · GUARD SHATTER',
  },
};

export function resolveTeamCombo(
  playerElement: ElementStanceId,
  squadElements: ElementStanceId[],
): TeamComboSpec {
  if (squadElements.length >= 2) {
    return TEAM_COMBO_SPECS.tri_convergence;
  }
  const allyEl = squadElements[0] ?? 'water_nano';
  const pair = new Set<ElementStanceId>([playerElement, allyEl]);
  if (pair.has('fire_ai') && pair.has('water_nano')) return TEAM_COMBO_SPECS.steam_fold;
  if (pair.has('fire_ai') && pair.has('earth_chain')) return TEAM_COMBO_SPECS.molten_ledger;
  if (pair.has('air_quantum') && pair.has('earth_chain')) return TEAM_COMBO_SPECS.cyclone_chain;
  if (pair.has('air_quantum') && pair.has('water_nano')) return TEAM_COMBO_SPECS.quantum_monsoon;
  if (pair.has('water_nano') && pair.has('earth_chain')) return TEAM_COMBO_SPECS.origami_bastion;
  // Same-element resonance fallback
  if (playerElement === 'water_nano') return TEAM_COMBO_SPECS.quantum_monsoon;
  if (playerElement === 'earth_chain') return TEAM_COMBO_SPECS.molten_ledger;
  if (playerElement === 'air_quantum') return TEAM_COMBO_SPECS.cyclone_chain;
  return TEAM_COMBO_SPECS.steam_fold;
}

export interface TeamComboCallout {
  id: TeamComboId;
  name: string;
  multiplier: number;
  participants: string;
  bonusLabel: string;
  primaryHex: string;
  secondaryHex: string;
  tertiaryHex?: string;
}

export type RivalCrewKind = 'biker_gang' | 'urban_squad';
export type RivalCrewTier = 1 | 2 | 3 | 4;

export interface RivalMemberHudInfo {
  id: number;
  name: string;
  role: string;
  element: ElementStanceId;
  colorHex: string;
  hp: number;
  maxHp: number;
  stagger: number;
  maxStagger: number;
  staggered: boolean;
  dead: boolean;
  isCaptain: boolean;
  mounted: boolean;
  telegraphing: boolean;
}

export interface RivalEncounterHudInfo {
  crewId: string;
  crewName: string;
  subtitle: string;
  kind: RivalCrewKind;
  tier: RivalCrewTier;
  tierLabel: string;
  accentHex: string;
  members: RivalMemberHudInfo[];
  linkAttackTelegraph: boolean;
  linkAttackLabel: string;
  distanceM: number;
  bearingDeg: number;
  rangeBand: 'melee' | 'mid' | 'rail';
  bikeFightAllowed: boolean;
}

export interface RivalCrewMinimapMarker {
  id: string;
  name: string;
  kind: RivalCrewKind;
  tier: RivalCrewTier;
  x: number;
  z: number;
  accentHex: string;
  defeated: boolean;
  active: boolean;
}

export interface NearbyRivalPrompt {
  crewId: string;
  crewName: string;
  kind: RivalCrewKind;
  tier: RivalCrewTier;
  accentHex: string;
  distanceM: number;
}

export interface RivalTrackerEntry {
  crewId: string;
  crewName: string;
  subtitle: string;
  kind: RivalCrewKind;
  tier: RivalCrewTier;
  tierLabel: string;
  accentHex: string;
  squadSize: number;
  aliveCount: number;
  distanceM: number;
  bearingDeg: number; // -180..180 relative to player facing (0 = ahead)
  cardinalDir: string; // N, NE, E, SE, S, SW, W, NW
  patrolling: boolean;
  mountedOnBikes: boolean;
  engaged: boolean;
  defeated: boolean;
  inPullUpRange: boolean;
}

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

export interface LockedTargetHudInfo {
  enemyId: number;
  name: string;
  hp: number;
  maxHp: number;
  distanceM: number;
  element: ElementStanceId;
  colorHex: string;
  screenX: number; // 0..1 normalized viewport X
  screenY: number; // 0..1 normalized viewport Y
  inFront: boolean;
  motionTag: 'GRINDING' | 'WALL-RIDING' | 'BIKE' | '';
}

export interface CombatHudSnapshot {
  shellMode: GameShellMode;
  activeCharacter: CharacterId;
  activeElement: ElementStanceId;
  rideState: RideState;
  hp: number;
  maxHp: number;
  bindingCharge: number; // 0-100
  squadSyncCharge: number; // 0-100 (G manual Tri-Convergence Finisher)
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
  comboTier: TrickTier;
  comboDamageMult: number;
  comboGraceRatio: number; // 0..1 remaining grace meter
  comboSource: 'gear' | 'bike';
  currentTrickLabel: string;
  trickFeed: string[];
  comboBankedFlash: number;
  // Space-Hold Trick Mode, Rotation & Bail telemetry
  trickModeActive: boolean;
  trickModeContext: 'none' | 'air' | 'rail';
  activeRotationLabel: string;
  lastTrickInput: string;
  bailFlash: number;
  bailMessage: string;
  incomingProjectile: {
    distanceM: number;
    parryReady: boolean;
  } | null;
  // Traversal City Dev Spec: L0-L4 Layering, Movement Sentence, Landings & God Flow
  currentLayer: VerticalLayer;
  currentLayerLabel: string;
  sentenceSteps: Record<MovementSentenceWord, boolean>;
  sentenceCompletedCount: number;
  sentenceFlashBanner: string;
  lastLandingGrade: LandingGrade | null;
  landingGradeTimer: number;
  transferChainCount: number;
  activeSurfaceClass: GuideSurfaceClass | null;
  godFlowActive: boolean;
  // Canon 3-person squad & Team Combo Pulse state
  squadName: string;
  squadMembers: SquadMemberHudInfo[];
  teamComboCallout: TeamComboCallout | null;
  // Colosseum Trial, Boss Arena Mode & 3v3 Rival Squad Arena state
  trialActive: boolean;
  bossArenaActive: boolean;
  bossLockOn: boolean;
  enemyLockOn: boolean;
  lockedTarget: LockedTargetHudInfo | null;
  inColosseumZone: boolean;
  waveIndex: number; // 1..5
  totalWaves: number;
  enemiesRemaining: number;
  trialElapsedSec: number;
  enemiesDefeated: number;
  waveBanner: string;
  stageBanner: string;
  boss: BossHudInfo | null;
  rivalEncounter: RivalEncounterHudInfo | null;
  rivalCrewsDefeated: number;
  rivalCrewsTotal: number;
  nearbyRivalPrompt: NearbyRivalPrompt | null;
  rivalTracker: RivalTrackerEntry[];
  stageMarkers: BossStageMarker[];
  sfxMuted: boolean;
}
