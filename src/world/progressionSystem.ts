import { CharacterId, SquadMemberId } from './combatTypes';

export type ProgressionUnitId = CharacterId | SquadMemberId;

export type SkillBranchId = 'combat' | 'flow' | 'resilience' | 'support' | 'synergy';

export interface SkillNodeDef {
  id: string;
  unitId: ProgressionUnitId;
  branch: SkillBranchId;
  branchLabel: string;
  tier: 1 | 2 | 3;
  name: string;
  effectSummary: string;
  description: string;
  cost: number;
  requires?: string;
  stats: {
    damagePct?: number; // +0.15 = +15% outgoing damage
    cooldownPct?: number; // +0.15 = 15% faster cooldowns
    maxHpFlat?: number; // +25 max HP
    damageTakenPct?: number; // +0.15 = 15% less incoming damage
    trickScorePct?: number; // +0.20 = +20% trick points
    bonusComboMult?: number; // +0.25 added to comboDamageMult
    fusionDamagePct?: number; // +0.25 Fusion & Team Finisher damage
    railChargePct?: number; // +0.35 rail/wall energy & cooldown recharge
    parryHealFlat?: number; // +15 HP on perfect parry
    squadDamagePct?: number; // +0.22 squadmate attack damage
    squadCooldownPct?: number; // +0.20 faster squadmate attacks
    squadSyncGainPct?: number; // +0.30 squad sync charge gain
    squadHealFlat?: number; // +6 bonus heal on Wai mend
  };
}

export interface UnitProgressionState {
  unitId: ProgressionUnitId;
  name: string;
  role: string;
  owner: CharacterId;
  isLeader: boolean;
  accentHex: string;
  level: number;
  xp: number;
  xpToNext: number;
  skillPoints: number;
  unlockedSkills: string[];
}

export interface EffectiveCombatBonuses {
  maxHp: number;
  playerDamageMult: number;
  cooldownScale: number; // < 1 means shorter cooldowns
  damageTakenScale: number; // < 1 means less damage taken
  trickScoreMult: number;
  bonusComboMult: number;
  fusionDamageMult: number;
  railChargeMult: number;
  parryHealFlat: number;
  squadSyncGainMult: number;
  squadMemberDamageMult: Record<SquadMemberId, number>;
  squadMemberCooldownScale: Record<SquadMemberId, number>;
  waiBonusHeal: number;
}

export interface ProgressionHudSnapshot {
  units: UnitProgressionState[];
  activeLeaderLevel: number;
  activeLeaderXp: number;
  activeLeaderXpToNext: number;
  totalUnspentPoints: number;
  levelUpBanner: string;
}

export const SKILL_TREE_CATALOG: SkillNodeDef[] = [
  // ================= DANTE (PLAYABLE LEADER) =================
  {
    id: 'dante_combat_1',
    unitId: 'dante',
    branch: 'combat',
    branchLabel: 'Thermal Blade',
    tier: 1,
    name: 'Ember Edge',
    effectSummary: '+16% Strike & Skill Damage',
    description: 'Superheats Dante’s Low Ward kinetic blade arcs for heavier Fire/AI and Water/Nano strikes.',
    cost: 1,
    stats: { damagePct: 0.16 },
  },
  {
    id: 'dante_combat_2',
    unitId: 'dante',
    branch: 'combat',
    branchLabel: 'Thermal Blade',
    tier: 2,
    name: 'Neural Overclock',
    effectSummary: '-18% Skill & Heavy Cooldown',
    description: 'Routes AI reasoning telemetry straight into weapon recovery cycles.',
    cost: 1,
    requires: 'dante_combat_1',
    stats: { cooldownPct: 0.18 },
  },
  {
    id: 'dante_combat_3',
    unitId: 'dante',
    branch: 'combat',
    branchLabel: 'Thermal Blade',
    tier: 3,
    name: 'Hydrogen Ignition',
    effectSummary: '+30% Fusion & Finisher Damage',
    description: 'Amplifies Fifth-Element Fusion detonations and Tri-Convergence finishers.',
    cost: 1,
    requires: 'dante_combat_2',
    stats: { fusionDamagePct: 0.3, damagePct: 0.1 },
  },
  {
    id: 'dante_flow_1',
    unitId: 'dante',
    branch: 'flow',
    branchLabel: 'Skate Flow',
    tier: 1,
    name: 'Deck Pop Mastery',
    effectSummary: '+22% Trick Points',
    description: 'Tighter energy-board snaps award higher trick scores on kickflips, rails, and hover-bike crests.',
    cost: 1,
    stats: { trickScorePct: 0.22 },
  },
  {
    id: 'dante_flow_2',
    unitId: 'dante',
    branch: 'flow',
    branchLabel: 'Skate Flow',
    tier: 2,
    name: 'Rail Capacitor',
    effectSummary: '+35% Rail Charge & Cooldown Shave',
    description: 'Harvests extra kinetic energy from street and rooftop grind rails.',
    cost: 1,
    requires: 'dante_flow_1',
    stats: { railChargePct: 0.35 },
  },
  {
    id: 'dante_flow_3',
    unitId: 'dante',
    branch: 'flow',
    branchLabel: 'Skate Flow',
    tier: 3,
    name: 'Apex Board Synergy',
    effectSummary: '+0.30× Bonus Combo Damage Mult',
    description: 'Pushes every trick combo tier higher, turning aerial chains into devastating finishers.',
    cost: 1,
    requires: 'dante_flow_2',
    stats: { bonusComboMult: 0.3 },
  },
  {
    id: 'dante_res_1',
    unitId: 'dante',
    branch: 'resilience',
    branchLabel: 'Low Ward Grit',
    tier: 1,
    name: 'Caldera Endurance',
    effectSummary: '+25 Max HP',
    description: 'Hardens Dante for prolonged 3v3 highway biker showdowns and Arena trials.',
    cost: 1,
    stats: { maxHpFlat: 25 },
  },
  {
    id: 'dante_res_2',
    unitId: 'dante',
    branch: 'resilience',
    branchLabel: 'Low Ward Grit',
    tier: 2,
    name: 'Parry Siphon',
    effectSummary: '+15 HP Restored on Perfect Parry',
    description: 'Timing a clean parry (X) channels kinetic recoil directly back into health.',
    cost: 1,
    requires: 'dante_res_1',
    stats: { parryHealFlat: 15 },
  },
  {
    id: 'dante_res_3',
    unitId: 'dante',
    branch: 'resilience',
    branchLabel: 'Low Ward Grit',
    tier: 3,
    name: 'Atomic Resilience',
    effectSummary: '-18% Incoming Damage & +20 HP',
    description: 'Binding-energy bracing dampens heavy boss shockwaves and rival link blasts.',
    cost: 1,
    requires: 'dante_res_2',
    stats: { damageTakenPct: 0.18, maxHpFlat: 20 },
  },

  // ================= ZEFERRA (PLAYABLE LEADER) =================
  {
    id: 'zeferra_combat_1',
    unitId: 'zeferra',
    branch: 'combat',
    branchLabel: 'Quantum Edge',
    tier: 1,
    name: 'Phase Shear',
    effectSummary: '+16% Strike & Skill Damage',
    description: 'Sharpens Zeferra’s superposed Air/Quantum and Earth/Chain attacks.',
    cost: 1,
    stats: { damagePct: 0.16 },
  },
  {
    id: 'zeferra_combat_2',
    unitId: 'zeferra',
    branch: 'combat',
    branchLabel: 'Quantum Edge',
    tier: 2,
    name: 'Entangled Cadence',
    effectSummary: '-18% Skill & Heavy Cooldown',
    description: 'Collapses cooldown lag between vortex pulls and ledger pillar slams.',
    cost: 1,
    requires: 'zeferra_combat_1',
    stats: { cooldownPct: 0.18 },
  },
  {
    id: 'zeferra_combat_3',
    unitId: 'zeferra',
    branch: 'combat',
    branchLabel: 'Quantum Edge',
    tier: 3,
    name: 'Twin Resonance',
    effectSummary: '+30% Fusion & Finisher Damage',
    description: 'Maximizes atomic harmonic release during Hydrogen Fusion and Tri-Convergence.',
    cost: 1,
    requires: 'zeferra_combat_2',
    stats: { fusionDamagePct: 0.3, damagePct: 0.1 },
  },
  {
    id: 'zeferra_flow_1',
    unitId: 'zeferra',
    branch: 'flow',
    branchLabel: 'Inline Velocity',
    tier: 1,
    name: 'Wind-Carve Stride',
    effectSummary: '+22% Trick Points',
    description: 'Boosts score yield across JSRF rail grinds, wall-rides, and alpine air spins.',
    cost: 1,
    stats: { trickScorePct: 0.22 },
  },
  {
    id: 'zeferra_flow_2',
    unitId: 'zeferra',
    branch: 'flow',
    branchLabel: 'Inline Velocity',
    tier: 2,
    name: 'Wall-Ride Dynamo',
    effectSummary: '+35% Rail & Wall Charge',
    description: 'Sustained wall-rides and grinds flood Binding and Squad Sync meters rapidly.',
    cost: 1,
    requires: 'zeferra_flow_1',
    stats: { railChargePct: 0.35 },
  },
  {
    id: 'zeferra_flow_3',
    unitId: 'zeferra',
    branch: 'flow',
    branchLabel: 'Inline Velocity',
    tier: 3,
    name: 'Superposition Apex',
    effectSummary: '+0.30× Bonus Combo Damage Mult',
    description: 'Raises combo power across all tiers so Zeferra melts high-tier rival crews.',
    cost: 1,
    requires: 'zeferra_flow_2',
    stats: { bonusComboMult: 0.3 },
  },
  {
    id: 'zeferra_res_1',
    unitId: 'zeferra',
    branch: 'resilience',
    branchLabel: 'Noble Poise',
    tier: 1,
    name: 'Alabaster Ward',
    effectSummary: '+25 Max HP',
    description: 'Expands Zeferra’s endurance across high-altitude skirmishes.',
    cost: 1,
    stats: { maxHpFlat: 25 },
  },
  {
    id: 'zeferra_res_2',
    unitId: 'zeferra',
    branch: 'resilience',
    branchLabel: 'Noble Poise',
    tier: 2,
    name: 'Harmonic Deflect',
    effectSummary: '+15 HP Restored on Perfect Parry',
    description: 'Turns clean parry timings into instant vitality recovery.',
    cost: 1,
    requires: 'zeferra_res_1',
    stats: { parryHealFlat: 15 },
  },
  {
    id: 'zeferra_res_3',
    unitId: 'zeferra',
    branch: 'resilience',
    branchLabel: 'Noble Poise',
    tier: 3,
    name: 'Phase Aegis',
    effectSummary: '-18% Incoming Damage & +20 HP',
    description: 'Distributes impact force through quantum air-streams.',
    cost: 1,
    requires: 'zeferra_res_2',
    stats: { damageTakenPct: 0.18, maxHpFlat: 20 },
  },

  // ================= WAI (DANTE'S SQUAD · WATER/NANO) =================
  {
    id: 'wai_sup_1',
    unitId: 'wai',
    branch: 'support',
    branchLabel: 'Nano Volley',
    tier: 1,
    name: 'Condensed Nano Orbs',
    effectSummary: '+22% Wai Attack Damage',
    description: 'Increases the impact of Wai’s inline-skate orbs and hover-bike bolts.',
    cost: 1,
    stats: { squadDamagePct: 0.22 },
  },
  {
    id: 'wai_sup_2',
    unitId: 'wai',
    branch: 'support',
    branchLabel: 'Nano Volley',
    tier: 2,
    name: 'Rapid Swarm Cycle',
    effectSummary: '-20% Wai Attack Cooldown',
    description: 'Wai fires slowing nano-orbs more frequently to open Team Combo windows.',
    cost: 1,
    requires: 'wai_sup_1',
    stats: { squadCooldownPct: 0.2 },
  },
  {
    id: 'wai_sup_3',
    unitId: 'wai',
    branch: 'support',
    branchLabel: 'Nano Volley',
    tier: 3,
    name: 'Swarm Sync Lock',
    effectSummary: '+25% Squad Sync Charge & +18% Dmg',
    description: 'Synchronizes Wai’s targeting telemetry with Dante for rapid Tri-Convergence.',
    cost: 1,
    requires: 'wai_sup_2',
    stats: { squadSyncGainPct: 0.25, squadDamagePct: 0.18 },
  },
  {
    id: 'wai_syn_1',
    unitId: 'wai',
    branch: 'synergy',
    branchLabel: 'Medical Bay',
    tier: 1,
    name: 'Nanite Triage',
    effectSummary: '+6 Bonus HP per Wai Mend',
    description: 'Upgrades Wai’s periodic healing mist during open-world and 3v3 battles.',
    cost: 1,
    stats: { squadHealFlat: 6 },
  },
  {
    id: 'wai_syn_2',
    unitId: 'wai',
    branch: 'synergy',
    branchLabel: 'Medical Bay',
    tier: 2,
    name: 'Bio-Mesh Shielding',
    effectSummary: '+15 Leader Max HP (Dante)',
    description: 'Reinforces Dante’s suit with nanite weaving whenever Wai is in squad.',
    cost: 1,
    requires: 'wai_syn_1',
    stats: { maxHpFlat: 15 },
  },
  {
    id: 'wai_syn_3',
    unitId: 'wai',
    branch: 'synergy',
    branchLabel: 'Medical Bay',
    tier: 3,
    name: 'Hospital Overclock',
    effectSummary: '+8 Bonus Mend HP & -10% Cooldowns',
    description: 'Full Water Hospital scan-bay protocol keeps the West Tunnel Squad fresh.',
    cost: 1,
    requires: 'wai_syn_2',
    stats: { squadHealFlat: 8, cooldownPct: 0.1 },
  },

  // ================= KEYHOLDER'S SON (DANTE'S SQUAD · EARTH/CHAIN) =================
  {
    id: 'kson_sup_1',
    unitId: 'keyholder_son',
    branch: 'support',
    branchLabel: 'Ledger Vanguard',
    tier: 1,
    name: 'Heavy Block Slam',
    effectSummary: '+24% Slam Damage',
    description: 'Empowers Earth-Chain ledger slams on foot and hover-bike strafing runs.',
    cost: 1,
    stats: { squadDamagePct: 0.24 },
  },
  {
    id: 'kson_sup_2',
    unitId: 'keyholder_son',
    branch: 'support',
    branchLabel: 'Ledger Vanguard',
    tier: 2,
    name: 'Chain Tempo',
    effectSummary: '-20% Attack Cooldown',
    description: 'Faster recovery between flanking stone-board slams.',
    cost: 1,
    requires: 'kson_sup_1',
    stats: { squadCooldownPct: 0.2 },
  },
  {
    id: 'kson_sup_3',
    unitId: 'keyholder_son',
    branch: 'support',
    branchLabel: 'Ledger Vanguard',
    tier: 3,
    name: 'Merkle Shockwave',
    effectSummary: '+25% Team Finisher & +20% Slam Dmg',
    description: 'Crushes rival link formations during synchronized team combos.',
    cost: 1,
    requires: 'kson_sup_2',
    stats: { fusionDamagePct: 0.25, squadDamagePct: 0.2 },
  },
  {
    id: 'kson_syn_1',
    unitId: 'keyholder_son',
    branch: 'synergy',
    branchLabel: 'Bastion Aura',
    tier: 1,
    name: 'Citadel Footing',
    effectSummary: '+20 Leader Max HP (Dante)',
    description: 'Grounds the West Tunnel Squad with stone-consensus defense.',
    cost: 1,
    stats: { maxHpFlat: 20 },
  },
  {
    id: 'kson_syn_2',
    unitId: 'keyholder_son',
    branch: 'synergy',
    branchLabel: 'Bastion Aura',
    tier: 2,
    name: 'Rail Anchor Sync',
    effectSummary: '+20% Squad Sync Charge',
    description: 'Shared rail grinds build Team Finisher meter significantly faster.',
    cost: 1,
    requires: 'kson_syn_1',
    stats: { squadSyncGainPct: 0.2 },
  },
  {
    id: 'kson_syn_3',
    unitId: 'keyholder_son',
    branch: 'synergy',
    branchLabel: 'Bastion Aura',
    tier: 3,
    name: 'Unbreakable Ledger',
    effectSummary: '-12% Leader Incoming Damage',
    description: 'Absorbs shockwave impact for Dante throughout intense 3v3 clashes.',
    cost: 1,
    requires: 'kson_syn_2',
    stats: { damageTakenPct: 0.12 },
  },

  // ================= CALEX (ZEFERRA'S SQUAD · EARTH/CHAIN) =================
  {
    id: 'calex_sup_1',
    unitId: 'calex',
    branch: 'support',
    branchLabel: 'Flank Breaker',
    tier: 1,
    name: 'West Wing Strike',
    effectSummary: '+24% Calex Flank Damage',
    description: 'Sharpens Calex’s agile board-flank strikes and hover-bike bursts.',
    cost: 1,
    stats: { squadDamagePct: 0.24 },
  },
  {
    id: 'calex_sup_2',
    unitId: 'calex',
    branch: 'support',
    branchLabel: 'Flank Breaker',
    tier: 2,
    name: 'Relentless Pace',
    effectSummary: '-22% Calex Attack Cooldown',
    description: 'Calex weaves tighter attack intervals to proc synced Team Combos.',
    cost: 1,
    requires: 'calex_sup_1',
    stats: { squadCooldownPct: 0.22 },
  },
  {
    id: 'calex_sup_3',
    unitId: 'calex',
    branch: 'support',
    branchLabel: 'Flank Breaker',
    tier: 3,
    name: 'Palace Convergence',
    effectSummary: '+25% Team Finisher & +20% Dmg',
    description: 'Amplifies East Tunnel Tri-Convergence damage against Tier III–IV crews.',
    cost: 1,
    requires: 'calex_sup_2',
    stats: { fusionDamagePct: 0.25, squadDamagePct: 0.2 },
  },
  {
    id: 'calex_syn_1',
    unitId: 'calex',
    branch: 'synergy',
    branchLabel: 'Street Circuit',
    tier: 1,
    name: 'Board Rhythm',
    effectSummary: '+18% Trick Points (Zeferra)',
    description: 'Tandem street lines with Calex multiply aerial and rail score gains.',
    cost: 1,
    stats: { trickScorePct: 0.18 },
  },
  {
    id: 'calex_syn_2',
    unitId: 'calex',
    branch: 'synergy',
    branchLabel: 'Street Circuit',
    tier: 2,
    name: 'Tactical Sync',
    effectSummary: '+25% Squad Sync Charge',
    description: 'Feeds East Tunnel Squad sync meter on every synced strike and trick.',
    cost: 1,
    requires: 'calex_syn_1',
    stats: { squadSyncGainPct: 0.25 },
  },
  {
    id: 'calex_syn_3',
    unitId: 'calex',
    branch: 'synergy',
    branchLabel: 'Street Circuit',
    tier: 3,
    name: 'Keyring Bastion',
    effectSummary: '+20 Max HP & -10% Damage Taken',
    description: 'Calex covers Zeferra’s blind side with Earth-Chain warding.',
    cost: 1,
    requires: 'calex_syn_2',
    stats: { maxHpFlat: 20, damageTakenPct: 0.1 },
  },

  // ================= WATER VETERAN (ZEFERRA'S SQUAD · WATER/NANO) =================
  {
    id: 'wvet_sup_1',
    unitId: 'water_veteran',
    branch: 'support',
    branchLabel: 'Tidal Control',
    tier: 1,
    name: 'High-Pressure Pulse',
    effectSummary: '+22% Tidal Pulse Damage',
    description: 'Boosts Water Veteran’s wide hydro-pulse shockwaves and bike bolts.',
    cost: 1,
    stats: { squadDamagePct: 0.22 },
  },
  {
    id: 'wvet_sup_2',
    unitId: 'water_veteran',
    branch: 'support',
    branchLabel: 'Tidal Control',
    tier: 2,
    name: 'Current Flow',
    effectSummary: '-20% Attack Cooldown',
    description: 'Shorter recovery lets Tidal Pulses keep rival squads slowed continuously.',
    cost: 1,
    requires: 'wvet_sup_1',
    stats: { squadCooldownPct: 0.2 },
  },
  {
    id: 'wvet_sup_3',
    unitId: 'water_veteran',
    branch: 'support',
    branchLabel: 'Tidal Control',
    tier: 3,
    name: 'Swarm Surge',
    effectSummary: '+0.20× Combo Mult & +20% Pulse Dmg',
    description: 'Adds a permanent damage multiplier uplift whenever Zeferra builds combos.',
    cost: 1,
    requires: 'wvet_sup_2',
    stats: { bonusComboMult: 0.2, squadDamagePct: 0.2 },
  },
  {
    id: 'wvet_syn_1',
    unitId: 'water_veteran',
    branch: 'synergy',
    branchLabel: 'Cadet Discipline',
    tier: 1,
    name: 'Drill Stamina',
    effectSummary: '+15 Leader Max HP (Zeferra)',
    description: 'Veteran conditioning increases Zeferra’s total health pool.',
    cost: 1,
    stats: { maxHpFlat: 15 },
  },
  {
    id: 'wvet_syn_2',
    unitId: 'water_veteran',
    branch: 'synergy',
    branchLabel: 'Cadet Discipline',
    tier: 2,
    name: 'Mist Tempo',
    effectSummary: '-12% Leader Skill Cooldowns',
    description: 'Cooling hydro-mist shaves downtime off Zeferra’s active abilities.',
    cost: 1,
    requires: 'wvet_syn_1',
    stats: { cooldownPct: 0.12 },
  },
  {
    id: 'wvet_syn_3',
    unitId: 'water_veteran',
    branch: 'synergy',
    branchLabel: 'Cadet Discipline',
    tier: 3,
    name: 'Abyssal Cohesion',
    effectSummary: '+25% Squad Sync Charge',
    description: 'Locks the East Tunnel Squad into seamless three-way sync combos.',
    cost: 1,
    requires: 'wvet_syn_2',
    stats: { squadSyncGainPct: 0.25 },
  },
];

const STORAGE_KEY = 'banq_rpg_progression_v1';

function xpRequiredForLevel(level: number): number {
  return Math.round(180 * Math.pow(level, 1.35));
}

function createInitialUnits(): UnitProgressionState[] {
  return [
    {
      unitId: 'dante',
      name: 'Dante',
      role: 'Leader · Fire/AI & Water/Nano',
      owner: 'dante',
      isLeader: true,
      accentHex: '#ff6b35',
      level: 1,
      xp: 0,
      xpToNext: xpRequiredForLevel(1),
      skillPoints: 1,
      unlockedSkills: [],
    },
    {
      unitId: 'zeferra',
      name: 'Zeferra',
      role: 'Leader · Air/Quantum & Earth/Chain',
      owner: 'zeferra',
      isLeader: true,
      accentHex: '#7eeeff',
      level: 1,
      xp: 0,
      xpToNext: xpRequiredForLevel(1),
      skillPoints: 1,
      unlockedSkills: [],
    },
    {
      unitId: 'wai',
      name: 'Wai',
      role: "Dante's Squad · Water/Nano Support",
      owner: 'dante',
      isLeader: false,
      accentHex: '#2dd4e8',
      level: 1,
      xp: 0,
      xpToNext: xpRequiredForLevel(1),
      skillPoints: 1,
      unlockedSkills: [],
    },
    {
      unitId: 'keyholder_son',
      name: "Keyholder's Son",
      role: "Dante's Squad · Earth/Chain Vanguard",
      owner: 'dante',
      isLeader: false,
      accentHex: '#78c86e',
      level: 1,
      xp: 0,
      xpToNext: xpRequiredForLevel(1),
      skillPoints: 1,
      unlockedSkills: [],
    },
    {
      unitId: 'calex',
      name: 'Calex',
      role: "Zeferra's Squad · Earth/Chain Flanker",
      owner: 'zeferra',
      isLeader: false,
      accentHex: '#e8b84b',
      level: 1,
      xp: 0,
      xpToNext: xpRequiredForLevel(1),
      skillPoints: 1,
      unlockedSkills: [],
    },
    {
      unitId: 'water_veteran',
      name: 'Water Veteran',
      role: "Zeferra's Squad · Water/Nano Tactician",
      owner: 'zeferra',
      isLeader: false,
      accentHex: '#38bdf8',
      level: 1,
      xp: 0,
      xpToNext: xpRequiredForLevel(1),
      skillPoints: 1,
      unlockedSkills: [],
    },
  ];
}

export class BanqProgressionSystem {
  private units: UnitProgressionState[];
  public levelUpBanner = '';
  public levelUpBannerTimer = 0;

  constructor() {
    this.units = this.loadFromStorage();
  }

  private loadFromStorage(): UnitProgressionState[] {
    const defaults = createInitialUnits();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<UnitProgressionState>[];
      if (!Array.isArray(parsed)) return defaults;
      return defaults.map((def) => {
        const saved = parsed.find((u) => u.unitId === def.unitId);
        if (!saved) return def;
        const level = Math.max(1, Math.min(30, Number(saved.level) || 1));
        const unlocked = Array.isArray(saved.unlockedSkills)
          ? saved.unlockedSkills.filter((id) =>
              SKILL_TREE_CATALOG.some((n) => n.id === id && n.unitId === def.unitId),
            )
          : [];
        return {
          ...def,
          level,
          xp: Math.max(0, Number(saved.xp) || 0),
          xpToNext: xpRequiredForLevel(level),
          skillPoints: Math.max(0, Number(saved.skillPoints) || 0),
          unlockedSkills: unlocked,
        };
      });
    } catch {
      return defaults;
    }
  }

  private saveToStorage(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.units));
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }

  public tick(dt: number): void {
    if (this.levelUpBannerTimer > 0) {
      this.levelUpBannerTimer = Math.max(0, this.levelUpBannerTimer - dt);
      if (this.levelUpBannerTimer === 0) {
        this.levelUpBanner = '';
      }
    }
  }

  /**
   * Grants XP to the active leader AND shared squad XP (85%) to their two active squadmates,
   * plus 35% bench XP to the other leader's squad so switching characters feels rewarding!
   */
  public grantSquadXp(activeLeader: CharacterId, baseXp: number): boolean {
    if (baseXp <= 0) return false;
    let leveledUpNames: string[] = [];

    for (const u of this.units) {
      let gain = 0;
      if (u.unitId === activeLeader) {
        gain = Math.round(baseXp);
      } else if (u.owner === activeLeader) {
        gain = Math.max(1, Math.round(baseXp * 0.85));
      } else {
        gain = Math.max(1, Math.round(baseXp * 0.35));
      }

      u.xp += gain;
      while (u.xp >= u.xpToNext && u.level < 30) {
        u.xp -= u.xpToNext;
        u.level += 1;
        u.skillPoints += 1;
        u.xpToNext = xpRequiredForLevel(u.level);
        if (u.owner === activeLeader) {
          leveledUpNames.push(`${u.name} Lv.${u.level}`);
        }
      }
    }

    if (leveledUpNames.length > 0) {
      this.levelUpBanner = `LEVEL UP · ${leveledUpNames.slice(0, 3).join(' · ')} (+SP)`;
      this.levelUpBannerTimer = 3.6;
    }

    this.saveToStorage();
    return leveledUpNames.length > 0;
  }

  public unlockSkill(skillId: string): boolean {
    const node = SKILL_TREE_CATALOG.find((s) => s.id === skillId);
    if (!node) return false;
    const unit = this.units.find((u) => u.unitId === node.unitId);
    if (!unit) return false;
    if (unit.unlockedSkills.includes(skillId)) return false;
    if (unit.skillPoints < node.cost) return false;
    if (node.requires && !unit.unlockedSkills.includes(node.requires)) return false;

    unit.skillPoints -= node.cost;
    unit.unlockedSkills.push(skillId);
    this.saveToStorage();
    return true;
  }

  public respecUnit(unitId: ProgressionUnitId): boolean {
    const unit = this.units.find((u) => u.unitId === unitId);
    if (!unit || unit.unlockedSkills.length === 0) return false;
    let refunded = 0;
    for (const id of unit.unlockedSkills) {
      const node = SKILL_TREE_CATALOG.find((s) => s.id === id);
      refunded += node?.cost ?? 1;
    }
    unit.unlockedSkills = [];
    unit.skillPoints += refunded;
    this.saveToStorage();
    return true;
  }

  public getEffectiveBonuses(activeLeader: CharacterId): EffectiveCombatBonuses {
    const leaderUnit = this.units.find((u) => u.unitId === activeLeader)!;
    const activeSquadUnits = this.units.filter((u) => !u.isLeader && u.owner === activeLeader);

    // Base level scaling: every level grants +5 Max HP and +4% damage naturally
    let maxHp = 100 + (leaderUnit.level - 1) * 5;
    let damagePct = (leaderUnit.level - 1) * 0.04;
    let cooldownPct = 0;
    let damageTakenPct = 0;
    let trickScorePct = 0;
    let bonusComboMult = 0;
    let fusionDamagePct = 0;
    let railChargePct = 0;
    let parryHealFlat = 0;
    let squadSyncGainPct = 0;
    let waiBonusHeal = 0;

    const squadMemberDamageMult: Record<SquadMemberId, number> = {
      wai: 1,
      keyholder_son: 1,
      calex: 1,
      water_veteran: 1,
    };
    const squadMemberCooldownScale: Record<SquadMemberId, number> = {
      wai: 1,
      keyholder_son: 1,
      calex: 1,
      water_veteran: 1,
    };

    const applyNode = (node: SkillNodeDef) => {
      const st = node.stats;
      if (st.maxHpFlat) maxHp += st.maxHpFlat;
      if (st.damagePct) damagePct += st.damagePct;
      if (st.cooldownPct) cooldownPct += st.cooldownPct;
      if (st.damageTakenPct) damageTakenPct += st.damageTakenPct;
      if (st.trickScorePct) trickScorePct += st.trickScorePct;
      if (st.bonusComboMult) bonusComboMult += st.bonusComboMult;
      if (st.fusionDamagePct) fusionDamagePct += st.fusionDamagePct;
      if (st.railChargePct) railChargePct += st.railChargePct;
      if (st.parryHealFlat) parryHealFlat += st.parryHealFlat;
      if (st.squadSyncGainPct) squadSyncGainPct += st.squadSyncGainPct;
      if (st.squadHealFlat) waiBonusHeal += st.squadHealFlat;
    };

    // Apply Leader skills
    for (const id of leaderUnit.unlockedSkills) {
      const node = SKILL_TREE_CATALOG.find((n) => n.id === id);
      if (node) applyNode(node);
    }

    // Apply active Squadmate levels & skills (both personal & leader synergy buffs)
    for (const mate of activeSquadUnits) {
      const mId = mate.unitId as SquadMemberId;
      let mDmgPct = (mate.level - 1) * 0.05;
      let mCdPct = 0;
      for (const id of mate.unlockedSkills) {
        const node = SKILL_TREE_CATALOG.find((n) => n.id === id);
        if (!node) continue;
        applyNode(node);
        if (node.stats.squadDamagePct) mDmgPct += node.stats.squadDamagePct;
        if (node.stats.squadCooldownPct) mCdPct += node.stats.squadCooldownPct;
      }
      squadMemberDamageMult[mId] = 1 + mDmgPct;
      squadMemberCooldownScale[mId] = Math.max(0.55, 1 - mCdPct);
    }

    return {
      maxHp: Math.round(maxHp),
      playerDamageMult: 1 + damagePct,
      cooldownScale: Math.max(0.55, 1 - cooldownPct),
      damageTakenScale: Math.max(0.55, 1 - damageTakenPct),
      trickScoreMult: 1 + trickScorePct,
      bonusComboMult,
      fusionDamageMult: 1 + fusionDamagePct,
      railChargeMult: 1 + railChargePct,
      parryHealFlat,
      squadSyncGainMult: 1 + squadSyncGainPct,
      squadMemberDamageMult,
      squadMemberCooldownScale,
      waiBonusHeal,
    };
  }

  public getSnapshot(activeLeader: CharacterId): ProgressionHudSnapshot {
    const leader = this.units.find((u) => u.unitId === activeLeader) ?? this.units[0];
    let totalUnspentPoints = 0;
    for (const u of this.units) totalUnspentPoints += u.skillPoints;

    return {
      units: this.units.map((u) => ({
        ...u,
        unlockedSkills: [...u.unlockedSkills],
      })),
      activeLeaderLevel: leader.level,
      activeLeaderXp: leader.xp,
      activeLeaderXpToNext: leader.xpToNext,
      totalUnspentPoints,
      levelUpBanner: this.levelUpBanner,
    };
  }
}
