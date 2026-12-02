import * as THREE from 'three';
import {
  BossHudInfo,
  BossStageMarker,
  CharacterId,
  comboDamageMultiplier,
  ELEMENT_CONFIGS,
  ElementStanceId,
  getTrickTier,
  getTrickTierAccentHex,
  LockedTargetHudInfo,
  NearbyRivalPrompt,
  resolveTeamCombo,
  RivalCrewKind,
  RivalCrewMinimapMarker,
  RivalCrewTier,
  RivalEncounterHudInfo,
  RivalMemberHudInfo,
  RivalTrackerEntry,
  SquadMemberId,
  TEAM_COMBO_SPECS,
  TeamComboCallout,
  TeamComboSpec,
  TrickTier,
} from './combatTypes';
import { HoverBikeMesh } from './hoverBike';
import { clamp, mulberry32 } from './noise';
import { applyPainterlyUplift, createContactShadow, PainterlyUniforms } from './painterly';
import { TeamComboPulse } from './teamComboPulse';
import { groundHeightAt, WATER_LEVEL } from './terrain';
import { ProceduralTextures } from './textures';
import { WorldTrickPark } from './trickPark';

const _parkourRailPos = new THREE.Vector3();
const _parkourRailTan = new THREE.Vector3();
const _lockProj = new THREE.Vector3();
const _v3 = new THREE.Vector3();

export interface SquadHitSource {
  memberId: SquadMemberId;
  name: string;
  element: ElementStanceId;
  colorHex: string;
  pos: THREE.Vector3;
}

export interface CombatEvents {
  hitstopSec: number;
  cameraShake: number;
  scoreDelta: number;
  bindingDelta: number;
  squadSyncDelta: number;
  playerHeal: number;
  cooldownShaveSec: number;
  playerDamageTaken: number;
  enemyKilled: number;
  waveClearedBanner: string;
  trialVictory: boolean;
  sfxHits: number;
  sfxHeavyHit: boolean;
  surgeCollected: boolean;
  surgeLabel: string;
  bossStaggered: boolean;
  teamComboTriggered: TeamComboSpec | null;
  rivalCrewDefeatedName: string;
}

type EnemyArchetype =
  | 'hive_drone'
  | 'nano_sentinel'
  | 'ledger_warden'
  | 'phase_weaver'
  | 'colossus_boss'
  | 'rival_captain'
  | 'rival_wing';

interface RecentSquadHitRecord {
  memberId: SquadMemberId;
  name: string;
  element: ElementStanceId;
  colorHex: string;
  pos: THREE.Vector3;
  time: number;
}

interface CombatEnemy {
  id: number;
  archetype: EnemyArchetype;
  element: ElementStanceId;
  isBoss: boolean;
  isTrialEnemy: boolean;
  // 3v3 Rival Crew membership metadata
  rivalCrewId: string | null;
  rivalName: string;
  rivalRole: string;
  rivalIsCaptain: boolean;
  rivalSlotIndex: number; // 0 = captain, 1 = left wing, 2 = right wing
  rivalBike: HoverBikeMesh | null;
  rivalMounted: boolean;
  rivalPatrolAngle: number;
  homePos: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  stagger: number;
  maxStagger: number;
  radius: number;
  attackCooldown: number;
  windupTimer: number;
  windupDuration: number;
  windupType: 'slam' | 'dash' | 'bolt' | 'ring_wave';
  hitFlashTimer: number;
  slowTimer: number;
  staggerTimer: number;
  phaseTimer: number;
  dead: boolean;
  respawnTimer: number;
  // TeamComboPulse simultaneous-hit sync window
  lastPlayerHitTime: number;
  lastPlayerHitElement: ElementStanceId;
  lastPlayerHitPos: THREE.Vector3;
  recentSquadHits: RecentSquadHitRecord[];
  teamComboCooldown: number;
  // Enemy Parkour (Rail Grinding & Wall-Riding for agile constructs & unmounted rivals!)
  canParkour: boolean;
  grindingRailIdx: number;
  grindDist: number;
  grindDir: number;
  grindSpeed: number;
  grindTimer: number;
  railRegrabCooldown: number;
  wallRiding: boolean;
  wallRideTimer: number;
  wallMoveSign: number;
  wallColor: string;
  wallNormal: THREE.Vector3;
  wallTangent: THREE.Vector3;
  wallRegrabCooldown: number;
  parkourSparkTimer: number;
  root: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  telegraphMesh: THREE.Mesh;
  telegraphMat: THREE.MeshBasicMaterial;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
}

interface RivalCrewSpec {
  id: string;
  name: string;
  subtitle: string;
  kind: RivalCrewKind;
  tier: RivalCrewTier;
  tierLabel: string;
  accentHex: string;
  centerX: number;
  centerZ: number;
  patrolRadius: number;
  members: [
    { name: string; role: string; element: ElementStanceId },
    { name: string; role: string; element: ElementStanceId },
    { name: string; role: string; element: ElementStanceId },
  ];
}

interface RivalCrewState {
  spec: RivalCrewSpec;
  center: THREE.Vector3;
  engaged: boolean;
  defeated: boolean;
  disengageGrace: number;
  patrolPhase: number;
  linkAttackCooldown: number;
  linkAttackTimer: number;
  linkAttackActive: boolean;
  members: CombatEnemy[];
}

const RIVAL_CREW_CATALOG: RivalCrewSpec[] = [
  // 4 PATROLLING HIGHWAY RIVAL BIKER GANGS (Inter-kingdom transit corridors)
  {
    id: 'cinder_exhaust',
    name: 'Cinder Exhaust Crew',
    subtitle: 'Fire–Earth Transit Biker Gang',
    kind: 'biker_gang',
    tier: 1,
    tierLabel: 'TIER I',
    accentHex: '#ff6b35',
    centerX: 485,
    centerZ: 40,
    patrolRadius: 42,
    members: [
      { name: 'Kaelen Vane', role: 'Gang Captain · Flame Bike', element: 'fire_ai' },
      { name: 'Sora Spark', role: 'Outrider · Plasma Tail', element: 'fire_ai' },
      { name: 'Briggs Slate', role: 'Bruiser · Chain Ram', element: 'earth_chain' },
    ],
  },
  {
    id: 'tide_runners',
    name: 'Tide-Runner Drift Pack',
    subtitle: 'Water–Air Causeway Biker Gang',
    kind: 'biker_gang',
    tier: 2,
    tierLabel: 'TIER II',
    accentHex: '#2dd4e8',
    centerX: -510,
    centerZ: -35,
    patrolRadius: 46,
    members: [
      { name: 'Maren Drift', role: 'Pack Leader · Hydro Bike', element: 'water_nano' },
      { name: 'Kiyo Mist', role: 'Flanker · Nano Wake', element: 'water_nano' },
      { name: 'Jett Slip', role: 'Interceptor · Wind Draft', element: 'air_quantum' },
    ],
  },
  {
    id: 'vault_breakers',
    name: 'Vault-Breaker Outriders',
    subtitle: 'Earth–Water Highway Biker Gang',
    kind: 'biker_gang',
    tier: 3,
    tierLabel: 'TIER III',
    accentHex: '#78c86e',
    centerX: 30,
    centerZ: -520,
    patrolRadius: 48,
    members: [
      { name: 'Garrick Chain', role: 'Road Boss · Ledger Bike', element: 'earth_chain' },
      { name: 'Pia Shard', role: 'Vanguard · Stone Drift', element: 'earth_chain' },
      { name: 'Ruko Flare', role: 'Gunner · Thermal Bolt', element: 'fire_ai' },
    ],
  },
  {
    id: 'apex_quantum',
    name: 'Apex Quantum Syndicate',
    subtitle: 'Central Spire Expressway Biker Gang',
    kind: 'biker_gang',
    tier: 4,
    tierLabel: 'TIER IV',
    accentHex: '#a78bfa',
    centerX: 25,
    centerZ: 515,
    patrolRadius: 50,
    members: [
      { name: 'Zephira Null', role: 'Syndicate Ace · Phase Bike', element: 'air_quantum' },
      { name: 'Vance Phase', role: 'Lancer · Entangled Drift', element: 'air_quantum' },
      { name: 'Kora Blaze', role: 'Enforcer · AI Overburn', element: 'fire_ai' },
    ],
  },
  // 4 URBAN 3-PERSON RIVAL TOURNAMENT SQUADS (Scattered across all 4 cities)
  {
    id: 'forge_vanguard',
    name: 'Forge-Spire Vanguard',
    subtitle: 'Fire Nation · The Hive 3v3 Squad',
    kind: 'urban_squad',
    tier: 1,
    tierLabel: 'TIER I',
    accentHex: '#ff5a2c',
    centerX: 1050,
    centerZ: 1015,
    patrolRadius: 16,
    members: [
      { name: 'Vexia Cinder', role: 'Squad Captain · Fire/AI', element: 'fire_ai' },
      { name: 'Toren Ash', role: 'Striker · Ember Blade', element: 'fire_ai' },
      { name: 'Nala Fuse', role: 'Support · Steam Mist', element: 'water_nano' },
    ],
  },
  {
    id: 'hydro_fold',
    name: 'Hydro-Fold Trio',
    subtitle: 'Water Nation · The Collective 3v3 Squad',
    kind: 'urban_squad',
    tier: 2,
    tierLabel: 'TIER II',
    accentHex: '#38bdf8',
    centerX: -1065,
    centerZ: 1020,
    patrolRadius: 16,
    members: [
      { name: 'Orin Fold', role: 'Squad Captain · Water/Nano', element: 'water_nano' },
      { name: 'Sera Chrome', role: 'Weaver · Origami Whip', element: 'water_nano' },
      { name: 'Dax Reef', role: 'Anchor · Coral Guard', element: 'earth_chain' },
    ],
  },
  {
    id: 'ledger_triad',
    name: 'Ledger-Guard Triad',
    subtitle: 'Earth Nation · The Citadel 3v3 Squad',
    kind: 'urban_squad',
    tier: 3,
    tierLabel: 'TIER III',
    accentHex: '#e8b84b',
    centerX: 1085,
    centerZ: -1045,
    patrolRadius: 16,
    members: [
      { name: 'Aurelia Stamp', role: 'Squad Captain · Earth/Chain', element: 'earth_chain' },
      { name: 'Bram Pillar', role: 'Breaker · Stone Maul', element: 'earth_chain' },
      { name: 'Lina Gale', role: 'Flanker · Wind Vault', element: 'air_quantum' },
    ],
  },
  {
    id: 'zephyr_circuit',
    name: 'Zephyr Circuit Squad',
    subtitle: 'Air Nation · Air Dominion 3v3 Squad',
    kind: 'urban_squad',
    tier: 4,
    tierLabel: 'TIER IV',
    accentHex: '#8e9cff',
    centerX: -1080,
    centerZ: -1055,
    patrolRadius: 18,
    members: [
      { name: 'Caelum Spire', role: 'Squad Captain · Air/Quantum', element: 'air_quantum' },
      { name: 'Iona Drift', role: 'Aero Duelist · Vacuum Arc', element: 'air_quantum' },
      { name: 'Talis Prism', role: 'Tactician · Nano Mirror', element: 'water_nano' },
    ],
  },
];

interface BossSurgeNode {
  id: string;
  element: ElementStanceId;
  label: string;
  pos: THREE.Vector3;
  cooldown: number;
  root: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

interface PooledProjectile {
  active: boolean;
  fromPlayer: boolean;
  squadSource: SquadHitSource | null;
  element: ElementStanceId;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  damage: number;
  comboTier: TrickTier;
  damageMult: number;
  radius: number;
  homing: boolean;
  slowTarget: boolean;
  pullTarget: boolean;
  baseColorHex: string;
  mesh: THREE.Group;
  coreMesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  tailMesh: THREE.Mesh;
  tailMat: THREE.MeshBasicMaterial;
}

interface PooledShockRing {
  active: boolean;
  age: number;
  duration: number;
  startScale: number;
  endScale: number;
  damagesPlayer: boolean;
  hitPlayerAlready: boolean;
  damage: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

interface PooledDamageNumber {
  active: boolean;
  age: number;
  duration: number;
  baseScaleX: number;
  baseScaleY: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
}

const MAX_PARTICLES = 480;
const MAX_PROJECTILES = 36;
const MAX_RINGS = 16;
const MAX_DAMAGE_NUMBERS = 28;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _color = new THREE.Color();
const _quatTmp = new THREE.Quaternion();

export class BanqCombatSystem {
  public readonly group = new THREE.Group();
  public readonly teamComboPulse: TeamComboPulse;

  // Trial, Confined Boss Arena & 3v3 Rival Arena state
  public trialActive = false;
  public bossDuelActive = false;
  public waveIndex = 0;
  public readonly totalWaves = 5;
  public trialElapsedSec = 0;
  public enemiesDefeated = 0;
  public waveBanner = '';
  public stageBanner = '';
  public teamComboCallout: TeamComboCallout | null = null;
  private teamComboCalloutTimer = 0;
  private combatClock = 0;
  private waveBannerTimer = 0;
  private stageBannerTimer = 0;
  private betweenWaveTimer = 0;
  private colosseumBaseY: number;

  // Confined Boss Arena interactive stage nodes & perimeter barrier
  private readonly arenaBoundaryGroup = new THREE.Group();
  private readonly arenaBoundaryMat: THREE.MeshBasicMaterial;
  private readonly surgeNodes: BossSurgeNode[] = [];
  private readonly arenaStaticMarkers: Array<{
    id: string;
    kind: 'rail' | 'wall';
    label: string;
    sublabel: string;
    colorHex: string;
    pos: THREE.Vector3;
  }> = [];

  // Dynamic 3v3 Rival Biker Gang & Urban Squad Encounters
  private readonly rivalCrews: RivalCrewState[] = [];
  private activeRivalCrewId: string | null = null;
  private readonly rivalArenaGroup = new THREE.Group();
  private readonly rivalArenaMat: THREE.MeshBasicMaterial;
  private readonly rivalSurgeNodes: BossSurgeNode[] = [];
  private readonly rivalLinkPositions = new Float32Array(6);
  private readonly rivalLinkLine: THREE.Line;
  private readonly rivalLinkMat: THREE.LineBasicMaterial;

  // Enemies
  private readonly enemies: CombatEnemy[] = [];
  private nextEnemyId = 1;

  // Pooled particles (single draw call)
  private readonly pPos = new Float32Array(MAX_PARTICLES * 3);
  private readonly pVel = new Float32Array(MAX_PARTICLES * 3);
  private readonly pCol = new Float32Array(MAX_PARTICLES * 3);
  private readonly pLife = new Float32Array(MAX_PARTICLES);
  private readonly pMaxLife = new Float32Array(MAX_PARTICLES);
  private pCursor = 0;
  private readonly particleGeo: THREE.BufferGeometry;
  private readonly particlePoints: THREE.Points;

  // Pooled projectiles, shockwave rings & 3D floating damage numbers
  private readonly projectiles: PooledProjectile[] = [];
  private readonly rings: PooledShockRing[] = [];
  private readonly damageNumbers: PooledDamageNumber[] = [];
  private dmgCursor = 0;

  // Reusable player melee arc slash
  private readonly slashMesh: THREE.Mesh;
  private readonly slashMat: THREE.MeshBasicMaterial;
  private slashTimer = 0;
  private slashDuration = 0.22;
  private slashComboStep = 0;

  // Temporary Earth/Blockchain Pillar meshes (5 pooled pillars for Zeferra's Ledger Pillar Slam)
  private readonly ledgerPillars: Array<{ mesh: THREE.Mesh; timer: number }> = [];

  // Universal Enemy Lock-On 3D Reticle Ring
  private readonly lockReticleGroup = new THREE.Group();
  private readonly lockReticleOuter: THREE.Mesh;
  private readonly lockReticleInner: THREE.Mesh;
  private readonly lockReticleMat: THREE.MeshBasicMaterial;

  private readonly textures: ProceduralTextures;
  private readonly painterly: PainterlyUniforms;
  private readonly rand = mulberry32(4242);

  constructor(textures: ProceduralTextures, painterly: PainterlyUniforms) {
    this.textures = textures;
    this.painterly = painterly;
    this.group.name = 'BanqCombatSystem';
    this.colosseumBaseY = groundHeightAt(0, 0) + 0.22;

    // 0. Dedicated TeamComboPulse 3D VFX Emitter
    this.teamComboPulse = new TeamComboPulse(textures);
    this.group.add(this.teamComboPulse.group);

    // 0B. 3D Enemy Lock-On Reticle Ring (works in Open World & Boss/3v3 Arenas!)
    this.lockReticleMat = new THREE.MeshBasicMaterial({
      color: '#ffe08a',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.lockReticleOuter = new THREE.Mesh(
      new THREE.RingGeometry(1.75, 2.02, 6),
      this.lockReticleMat,
    );
    this.lockReticleOuter.rotation.x = -Math.PI / 2;
    this.lockReticleInner = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.06, 6, 24),
      this.lockReticleMat,
    );
    this.lockReticleInner.rotation.x = Math.PI / 2;
    this.lockReticleInner.position.y = 1.65;
    this.lockReticleGroup.add(this.lockReticleOuter, this.lockReticleInner);
    this.lockReticleGroup.visible = false;
    this.group.add(this.lockReticleGroup);

    // 1. Pooled Particle System (420 sparks/shards/flames)
    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.particleGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.pPos[i * 3 + 1] = -9999;
      this.pLife[i] = 0;
      this.pMaxLife[i] = 1;
    }
    const pMat = new THREE.PointsMaterial({
      size: 1.45,
      map: textures.particleGlow,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.particlePoints = new THREE.Points(this.particleGeo, pMat);
    this.particlePoints.frustumCulled = false;
    this.group.add(this.particlePoints);

    // 2. Pooled Projectiles (Composite High-Visibility Beacon + Danger Halo + Directional Streak Trail)
    const projGeo = new THREE.OctahedronGeometry(0.56, 1);
    const innerCoreGeo = new THREE.SphereGeometry(0.32, 8, 8);
    const innerCoreMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const haloGeo = new THREE.TorusGeometry(0.95, 0.11, 8, 20);
    const tailGeo = new THREE.ConeGeometry(0.36, 3.6, 8);
    tailGeo.rotateX(Math.PI / 2);
    tailGeo.translate(0, 0, -1.9);

    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const root = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: '#ff6b35',
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const coreMesh = new THREE.Mesh(projGeo, mat);
      const hotCenter = new THREE.Mesh(innerCoreGeo, innerCoreMat);
      coreMesh.add(hotCenter);

      const haloMat = new THREE.MeshBasicMaterial({
        color: '#ff3b5c',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.visible = false;

      const tailMat = new THREE.MeshBasicMaterial({
        color: '#ff6b35',
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const tailMesh = new THREE.Mesh(tailGeo, tailMat);

      root.add(coreMesh, haloMesh, tailMesh);
      root.visible = false;
      this.group.add(root);

      this.projectiles.push({
        active: false,
        fromPlayer: true,
        squadSource: null,
        element: 'fire_ai',
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 2.2,
        damage: 14,
        comboTier: 1,
        damageMult: 1,
        radius: 1.4,
        homing: false,
        slowTarget: false,
        pullTarget: false,
        baseColorHex: '#ff6b35',
        mesh: root,
        coreMesh,
        mat,
        haloMesh,
        haloMat,
        tailMesh,
        tailMat,
      });
    }

    // 2B. Pooled 3D Floating Damage Numbers (zero DOM churn, 60 FPS safe)
    for (let i = 0; i < MAX_DAMAGE_NUMBERS; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 96;
      const ctx = canvas.getContext('2d')!;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 55;
      this.group.add(sprite);
      this.damageNumbers.push({
        active: false,
        age: 0,
        duration: 0.88,
        baseScaleX: 3.4,
        baseScaleY: 1.28,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        sprite,
        mat,
        canvas,
        ctx,
        texture,
      });
    }

    // 3. Pooled Shockwave Rings
    const ringGeo = new THREE.TorusGeometry(1, 0.085, 8, 40);
    ringGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffe08a',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({
        active: false,
        age: 0,
        duration: 0.65,
        startScale: 1,
        endScale: 12,
        damagesPlayer: false,
        hitPlayerAlready: false,
        damage: 0,
        mesh,
        mat,
      });
    }

    // 4. Player Melee Crescent Slash VFX
    const slashGeo = new THREE.RingGeometry(1.1, 3.6, 20, 1, -Math.PI * 0.45, Math.PI * 0.9);
    slashGeo.rotateX(-Math.PI / 2);
    this.slashMat = new THREE.MeshBasicMaterial({
      color: '#ff6b35',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.slashMesh = new THREE.Mesh(slashGeo, this.slashMat);
    this.slashMesh.visible = false;
    this.group.add(this.slashMesh);

    // 5. Pooled Ledger Pillar Slams (Zeferra Earth/Blockchain skill)
    const pillarGeo = new THREE.BoxGeometry(1.6, 4.4, 1.6);
    pillarGeo.translate(0, 2.2, 0);
    const pillarMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({
        color: '#4e6b58',
        emissive: '#4ade80',
        emissiveIntensity: 0.65,
        roughness: 0.45,
        metalness: 0.4,
      }),
      painterly,
    );
    for (let i = 0; i < 5; i++) {
      const mesh = new THREE.Mesh(pillarGeo, pillarMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.ledgerPillars.push({ mesh, timer: 0 });
    }

    // 6. Confined Boss Arena Perimeter Ring & 4 Interactive Elemental Surge Nodes
    this.arenaBoundaryMat = new THREE.MeshBasicMaterial({
      color: '#e8b84b',
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const boundRing = new THREE.Mesh(
      new THREE.CylinderGeometry(50.5, 50.5, 4.2, 48, 1, true),
      this.arenaBoundaryMat,
    );
    boundRing.position.y = this.colosseumBaseY + 2.1;
    this.arenaBoundaryGroup.add(boundRing);
    this.arenaBoundaryGroup.visible = false;
    this.group.add(this.arenaBoundaryGroup);

    const surgeSpecs: Array<{
      id: string;
      element: ElementStanceId;
      label: string;
      angle: number;
    }> = [
      { id: 'surge-fire', element: 'fire_ai', label: 'FIRE / AI SURGE', angle: Math.PI * 0.25 },
      { id: 'surge-water', element: 'water_nano', label: 'WATER / NANO SURGE', angle: Math.PI * 0.75 },
      { id: 'surge-air', element: 'air_quantum', label: 'AIR / QUANTUM SURGE', angle: -Math.PI * 0.75 },
      { id: 'surge-earth', element: 'earth_chain', label: 'EARTH / CHAIN SURGE', angle: -Math.PI * 0.25 },
    ];
    const crystalGeo = new THREE.OctahedronGeometry(1.15, 0);
    const ringGeoNode = new THREE.TorusGeometry(2.4, 0.12, 8, 28);
    ringGeoNode.rotateX(Math.PI / 2);

    for (const spec of surgeSpecs) {
      const r = 27.5;
      const nx = Math.cos(spec.angle) * r;
      const nz = Math.sin(spec.angle) * r;
      const ny = groundHeightAt(nx, nz) + 0.25;
      const cfg = ELEMENT_CONFIGS[spec.element];

      const nodeRoot = new THREE.Group();
      nodeRoot.position.set(nx, ny, nz);
      const mat = new THREE.MeshStandardMaterial({
        color: cfg.secondaryHex,
        emissive: cfg.colorHex,
        emissiveIntensity: 1.65,
        roughness: 0.18,
        metalness: 0.45,
      });
      const crystal = new THREE.Mesh(crystalGeo, mat);
      crystal.position.y = 2.6;
      const ring = new THREE.Mesh(ringGeoNode, mat);
      ring.position.y = 0.25;
      nodeRoot.add(crystal, ring);
      nodeRoot.visible = false;
      this.group.add(nodeRoot);

      this.surgeNodes.push({
        id: spec.id,
        element: spec.element,
        label: spec.label,
        pos: new THREE.Vector3(nx, ny + 2.4, nz),
        cooldown: 0,
        root: nodeRoot,
        crystal,
        ring,
        mat,
      });
    }

    // Static Stage Interactive Markers for Grand Arena Grind Rails (r=44.5) & Wall-Ride Panels (r=49.4)
    const railDirs = [
      { id: 'arena-rail-n', label: 'NORTH GRIND ARC', x: 0, z: -44.5, color: '#38bdf8' },
      { id: 'arena-rail-s', label: 'SOUTH GRIND ARC', x: 0, z: 44.5, color: '#ff6b35' },
      { id: 'arena-rail-e', label: 'EAST GRIND ARC', x: 44.5, z: 0, color: '#4ade80' },
      { id: 'arena-rail-w', label: 'WEST GRIND ARC', x: -44.5, z: 0, color: '#a5b4fc' },
    ];
    for (const rd of railDirs) {
      this.arenaStaticMarkers.push({
        id: rd.id,
        kind: 'rail',
        label: rd.label,
        sublabel: 'GRIND · +CHARGE & JUMP',
        colorHex: rd.color,
        pos: new THREE.Vector3(rd.x, groundHeightAt(rd.x, rd.z) + 3.4, rd.z),
      });
    }
    const wallAngles = [
      { id: 'arena-wall-ne', label: 'NE LAUNCH WALL', a: Math.PI * 0.25, color: '#ff9248' },
      { id: 'arena-wall-se', label: 'SE LAUNCH WALL', a: Math.PI * 0.75, color: '#38bdf8' },
      { id: 'arena-wall-sw', label: 'SW LAUNCH WALL', a: -Math.PI * 0.75, color: '#8e9cff' },
      { id: 'arena-wall-nw', label: 'NW LAUNCH WALL', a: -Math.PI * 0.25, color: '#78c86e' },
    ];
    for (const wa of wallAngles) {
      const wx = Math.cos(wa.a) * 48.0;
      const wz = Math.sin(wa.a) * 48.0;
      this.arenaStaticMarkers.push({
        id: wa.id,
        kind: 'wall',
        label: wa.label,
        sublabel: 'WALL-RIDE · +FLIP LAUNCH',
        colorHex: wa.color,
        pos: new THREE.Vector3(wx, groundHeightAt(wx, wz) + 5.0, wz),
      });
    }

    // 6B. Dynamic Portable 3v3 Rival Squad Arena Ring + 2 Surge Nodes + Crimson Rival Link Tether
    this.rivalArenaMat = new THREE.MeshBasicMaterial({
      color: '#ff6b35',
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rivalBoundCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(44.5, 44.5, 4.0, 44, 1, true),
      this.rivalArenaMat,
    );
    rivalBoundCyl.position.y = 2.0;
    const rivalFloorRing = new THREE.Mesh(
      new THREE.RingGeometry(43.5, 45.0, 48),
      this.rivalArenaMat,
    );
    rivalFloorRing.rotation.x = -Math.PI / 2;
    rivalFloorRing.position.y = 0.25;
    this.rivalArenaGroup.add(rivalBoundCyl, rivalFloorRing);
    this.rivalArenaGroup.visible = false;
    this.group.add(this.rivalArenaGroup);

    const rivalSurgeElems: ElementStanceId[] = ['fire_ai', 'water_nano'];
    for (let i = 0; i < 2; i++) {
      const el = rivalSurgeElems[i];
      const cfg = ELEMENT_CONFIGS[el];
      const nodeRoot = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: cfg.secondaryHex,
        emissive: cfg.colorHex,
        emissiveIntensity: 1.65,
        roughness: 0.18,
        metalness: 0.45,
      });
      const crystal = new THREE.Mesh(crystalGeo, mat);
      crystal.position.y = 2.5;
      const ring = new THREE.Mesh(ringGeoNode, mat);
      ring.position.y = 0.25;
      nodeRoot.add(crystal, ring);
      nodeRoot.visible = false;
      this.group.add(nodeRoot);
      this.rivalSurgeNodes.push({
        id: `rival-surge-${i}`,
        element: el,
        label: i === 0 ? 'SYNC SURGE NORTH' : 'SYNC SURGE SOUTH',
        pos: new THREE.Vector3(),
        cooldown: 0,
        root: nodeRoot,
        crystal,
        ring,
        mat,
      });
    }

    const linkGeo = new THREE.BufferGeometry();
    linkGeo.setAttribute('position', new THREE.BufferAttribute(this.rivalLinkPositions, 3));
    this.rivalLinkMat = new THREE.LineBasicMaterial({
      color: '#ff3b5c',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.rivalLinkLine = new THREE.Line(linkGeo, this.rivalLinkMat);
    this.rivalLinkLine.visible = false;
    this.rivalLinkLine.frustumCulled = false;
    this.group.add(this.rivalLinkLine);

    // 7. Spawn 8 Open-World Roaming Constructs + 8 Scattered 3-Person Rival Biker Gangs & Urban Squads
    this.spawnOpenWorldRoamingEnemies();
    this.spawnScatteredRivalCrews();
  }

  private spawnOpenWorldRoamingEnemies(): void {
    const spots: Array<{ x: number; z: number; type: EnemyArchetype }> = [
      { x: 1030, z: -1030, type: 'ledger_warden' },
      { x: 1240, z: -1090, type: 'ledger_warden' },
      { x: 960, z: 980, type: 'hive_drone' },
      { x: 1265, z: 1200, type: 'hive_drone' },
      { x: -1010, z: 1070, type: 'nano_sentinel' },
      { x: -1290, z: 1120, type: 'nano_sentinel' },
      { x: -1050, z: -1080, type: 'phase_weaver' },
      { x: -1245, z: -1190, type: 'phase_weaver' },
    ];
    for (const s of spots) {
      this.createEnemy(s.type, s.x, s.z, false);
    }
  }

  private spawnScatteredRivalCrews(): void {
    for (const spec of RIVAL_CREW_CATALOG) {
      const cy = Math.max(groundHeightAt(spec.centerX, spec.centerZ), WATER_LEVEL + 0.35);
      const crewMembers: CombatEnemy[] = [];

      for (let i = 0; i < 3; i++) {
        const mSpec = spec.members[i];
        const isCaptain = i === 0;
        const angle = (i / 3) * Math.PI * 2;
        const offsetR = spec.kind === 'biker_gang' ? 7.5 : 5.5;
        const mx = spec.centerX + Math.cos(angle) * offsetR;
        const mz = spec.centerZ + Math.sin(angle) * offsetR;

        const enemy = this.createRivalMember(
          spec,
          mSpec,
          isCaptain,
          i,
          mx,
          mz,
        );
        crewMembers.push(enemy);
      }

      this.rivalCrews.push({
        spec,
        center: new THREE.Vector3(spec.centerX, cy, spec.centerZ),
        engaged: false,
        defeated: false,
        disengageGrace: 0,
        patrolPhase: this.rand() * Math.PI * 2,
        linkAttackCooldown: 7.5,
        linkAttackTimer: 0,
        linkAttackActive: false,
        members: crewMembers,
      });
    }
  }

  private createRivalMember(
    crew: RivalCrewSpec,
    member: { name: string; role: string; element: ElementStanceId },
    isCaptain: boolean,
    slotIndex: number,
    x: number,
    z: number,
  ): CombatEnemy {
    const cfg = ELEMENT_CONFIGS[member.element];
    const root = new THREE.Group();
    const y = Math.max(groundHeightAt(x, z), WATER_LEVEL + 0.25) + 0.22;
    root.position.set(x, y, z);

    const bodyMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({
        color: isCaptain ? '#1d2433' : '#252e3f',
        emissive: '#000000',
        emissiveIntensity: 0,
        roughness: 0.38,
        metalness: 0.56,
      }),
      this.painterly,
    );

    const coreMat = new THREE.MeshStandardMaterial({
      color: cfg.secondaryHex,
      emissive: crew.accentHex,
      emissiveIntensity: isCaptain ? 1.8 : 1.35,
      roughness: 0.18,
      metalness: 0.42,
    });

    // Sculpted rival fighter silhouette (Captain slightly taller with glowing shoulder pauldrons & crest!)
    const hScale = isCaptain ? 1.15 : 1.0;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.46), bodyMat);
    legs.position.y = 0.54 * hScale;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * hScale, 0.32 * hScale, 0.96 * hScale, 8), bodyMat);
    torso.position.y = 1.44 * hScale;
    const chestEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24 * hScale, 0), coreMat);
    chestEmblem.position.set(0, 1.5 * hScale, -0.34 * hScale);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28 * hScale, 10, 8), bodyMat);
    head.position.y = 2.16 * hScale;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46 * hScale, 0.14 * hScale, 0.28 * hScale), coreMat);
    visor.position.set(0, 2.18 * hScale, -0.18 * hScale);
    root.add(legs, torso, chestEmblem, head, visor);

    if (isCaptain) {
      const pauldronL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.48), coreMat);
      pauldronL.position.set(-0.56, 1.88, 0);
      const pauldronR = pauldronL.clone();
      pauldronR.position.x = 0.56;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.055, 6, 18), coreMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 2.68;
      root.add(pauldronL, pauldronR, halo);
    } else {
      const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.52), coreMat);
      scarf.position.y = 1.9;
      root.add(scarf);
    }

    // Telegraph ring
    const telegraphMat = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const telegraphMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.45, isCaptain ? 1.6 : 1.15, 24),
      telegraphMat,
    );
    telegraphMesh.rotation.x = -Math.PI / 2;
    telegraphMesh.position.y = 0.14;
    telegraphMesh.visible = false;
    root.add(telegraphMesh);

    // World-space HP bar above rival (visible in open world; hidden during 3v3 HUD mode)
    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.y = isCaptain ? 3.55 : 3.05;
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 0.22),
      new THREE.MeshBasicMaterial({ color: '#0e1117', side: THREE.DoubleSide }),
    );
    const hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(2.16, 0.14),
      new THREE.MeshBasicMaterial({ color: crew.accentHex, side: THREE.DoubleSide }),
    );
    hpBarFill.position.z = 0.02;
    hpBarGroup.add(hpBg, hpBarFill);
    root.add(hpBarGroup);
    root.add(createContactShadow(isCaptain ? 1.7 : 1.35, this.textures.contactShadow, 0.45));
    this.group.add(root);

    // Optional Dark-Chrome Neon Hover Bike for Rival Biker Gangs!
    let rivalBike: HoverBikeMesh | null = null;
    if (crew.kind === 'biker_gang') {
      rivalBike = new HoverBikeMesh(this.textures, this.painterly, {
        hullHex: isCaptain ? '#171c29' : '#202838',
        chassisHex: '#0f131d',
        trimHex: crew.accentHex,
        accentHex: crew.accentHex,
        includeLight: false,
        castShadows: false,
        scale: isCaptain ? 1.05 : 0.94,
      });
      rivalBike.root.position.set(x, y + 0.85, z);
      this.group.add(rivalBike.root);
    }

    // Tier-scaled HP & Stagger (Tier I -> Tier IV difficulty progression)
    const tierHpMult = 1 + (crew.tier - 1) * 0.34;
    const maxHp = Math.round((isCaptain ? 195 : 130) * tierHpMult);
    const maxStagger = isCaptain ? 85 : 55;

    const enemy: CombatEnemy = {
      id: this.nextEnemyId++,
      archetype: isCaptain ? 'rival_captain' : 'rival_wing',
      element: member.element,
      isBoss: false,
      isTrialEnemy: false,
      rivalCrewId: crew.id,
      rivalName: member.name,
      rivalRole: member.role,
      rivalIsCaptain: isCaptain,
      rivalSlotIndex: slotIndex,
      rivalBike,
      rivalMounted: crew.kind === 'biker_gang',
      rivalPatrolAngle: (slotIndex / 3) * Math.PI * 2,
      homePos: new THREE.Vector3(x, y, z),
      pos: new THREE.Vector3(x, y, z),
      vel: new THREE.Vector3(),
      yaw: 0,
      hp: maxHp,
      maxHp,
      stagger: 0,
      maxStagger,
      radius: isCaptain ? 1.85 : 1.5,
      attackCooldown: 1.6 + slotIndex * 0.55,
      windupTimer: 0,
      windupDuration: isCaptain ? 0.92 : 0.78,
      windupType: isCaptain ? 'ring_wave' : slotIndex === 1 ? 'dash' : 'bolt',
      hitFlashTimer: 0,
      slowTimer: 0,
      staggerTimer: 0,
      phaseTimer: 0,
      dead: false,
      respawnTimer: 0,
      lastPlayerHitTime: -99,
      lastPlayerHitElement: 'fire_ai',
      lastPlayerHitPos: new THREE.Vector3(),
      recentSquadHits: [],
      teamComboCooldown: 0,
      canParkour: true,
      grindingRailIdx: -1,
      grindDist: 0,
      grindDir: 1,
      grindSpeed: 22,
      grindTimer: 0,
      railRegrabCooldown: 0,
      wallRiding: false,
      wallRideTimer: 0,
      wallMoveSign: 1,
      wallColor: ELEMENT_CONFIGS[member.element].colorHex,
      wallNormal: new THREE.Vector3(0, 0, 1),
      wallTangent: new THREE.Vector3(1, 0, 0),
      wallRegrabCooldown: 0,
      parkourSparkTimer: 0,
      root,
      bodyMat,
      coreMat,
      telegraphMesh,
      telegraphMat,
      hpBarFill,
      hpBarGroup,
    };

    this.enemies.push(enemy);
    return enemy;
  }

  private createEnemy(
    archetype: EnemyArchetype,
    x: number,
    z: number,
    isTrialEnemy: boolean,
  ): CombatEnemy {
    const isBoss = archetype === 'colossus_boss';
    const element: ElementStanceId =
      archetype === 'hive_drone'
        ? 'fire_ai'
        : archetype === 'nano_sentinel'
          ? 'water_nano'
          : archetype === 'ledger_warden'
            ? 'earth_chain'
            : archetype === 'phase_weaver'
              ? 'air_quantum'
              : 'fire_ai';

    const cfg = ELEMENT_CONFIGS[element];
    const root = new THREE.Group();
    const y = groundHeightAt(x, z) + 0.22;
    root.position.set(x, y, z);

    const bodyMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({
        color: isBoss ? '#222836' : '#2a3242',
        emissive: '#000000',
        emissiveIntensity: 0,
        roughness: 0.42,
        metalness: 0.58,
      }),
      this.painterly,
    );

    const coreMat = new THREE.MeshStandardMaterial({
      color: cfg.secondaryHex,
      emissive: cfg.colorHex,
      emissiveIntensity: 1.75,
      roughness: 0.16,
      metalness: 0.35,
    });

    if (archetype === 'hive_drone') {
      // Hovering Hex-Core AI Drone
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.75, 1.4, 6), bodyMat);
      shell.position.y = 2.0;
      shell.castShadow = true;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), coreMat);
      core.position.y = 2.0;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.1, 8, 6), coreMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 2.0;
      root.add(shell, core, halo);
    } else if (archetype === 'nano_sentinel') {
      // Sleek Liquid-Chrome Nanite Construct
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.6, 8), bodyMat);
      body.position.y = 1.65;
      body.castShadow = true;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), coreMat);
      orb.position.y = 3.1;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 8, 24), coreMat);
      ring.position.y = 1.9;
      root.add(body, orb, ring);
    } else if (archetype === 'ledger_warden') {
      // Heavy Linked Stone-Block Golem
      const torso = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.2, 1.6), bodyMat);
      torso.position.y = 1.75;
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), bodyMat);
      head.position.y = 3.25;
      const seal = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 1.7), coreMat);
      seal.position.y = 1.85;
      const chain = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.12, 8, 12), coreMat);
      chain.rotation.x = Math.PI / 2;
      chain.position.y = 1.4;
      root.add(torso, head, seal, chain);
    } else if (archetype === 'phase_weaver') {
      // Floating Quantum Prism Construct
      const prism = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), bodyMat);
      prism.scale.set(0.85, 1.65, 0.85);
      prism.position.y = 2.4;
      prism.castShadow = true;
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.07, 8, 24), coreMat);
      ringA.position.y = 2.4;
      ringA.rotation.x = Math.PI / 3;
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.07, 8, 24), coreMat);
      ringB.position.y = 2.4;
      ringB.rotation.y = Math.PI / 3;
      root.add(prism, ringA, ringB);
    } else {
      // WAVE 5 BOSS: THE RESONANCE COLOSSUS (Towering multi-tier elemental juggernaut)
      const baseTorso = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.9, 4.6, 8), bodyMat);
      baseTorso.position.y = 3.1;
      baseTorso.castShadow = true;
      const chestCore = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 1), coreMat);
      chestCore.position.y = 4.1;
      const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.8, 1.9), bodyMat);
      shoulderL.position.set(-3.1, 4.6, 0);
      shoulderL.castShadow = true;
      const shoulderR = shoulderL.clone();
      shoulderR.position.x = 3.1;
      const crown = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.22, 10, 32), coreMat);
      crown.rotation.x = Math.PI / 2;
      crown.position.y = 6.2;
      const head = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), bodyMat);
      head.position.y = 6.2;
      root.add(baseTorso, chestCore, shoulderL, shoulderR, crown, head);
    }

    // Ground Windup Telegraph Ring (glows & expands before every enemy strike!)
    const telegraphMat = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const telegraphMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.4, isBoss ? 1.8 : 1.15, 28),
      telegraphMat,
    );
    telegraphMesh.rotation.x = -Math.PI / 2;
    telegraphMesh.position.y = 0.14;
    telegraphMesh.visible = false;
    root.add(telegraphMesh);

    // Compact world-space HP bar above non-boss enemies
    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.y = isBoss ? 8.4 : 4.2;
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(isBoss ? 4.4 : 2.1, 0.22),
      new THREE.MeshBasicMaterial({ color: '#0e1117', side: THREE.DoubleSide }),
    );
    const hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(isBoss ? 4.2 : 1.98, 0.14),
      new THREE.MeshBasicMaterial({ color: cfg.colorHex, side: THREE.DoubleSide }),
    );
    hpBarFill.position.z = 0.02;
    hpBarGroup.add(hpBg, hpBarFill);
    if (isBoss) hpBarGroup.visible = false; // Boss has dedicated top HUD bar
    root.add(hpBarGroup);

    root.add(createContactShadow(isBoss ? 3.8 : 1.45, this.textures.contactShadow, 0.48));
    this.group.add(root);

    const maxHp =
      archetype === 'colossus_boss'
        ? 460
        : archetype === 'ledger_warden'
          ? 125
          : archetype === 'nano_sentinel'
            ? 85
            : 75;

    const enemy: CombatEnemy = {
      id: this.nextEnemyId++,
      archetype,
      element,
      isBoss,
      isTrialEnemy,
      rivalCrewId: null,
      rivalName: '',
      rivalRole: '',
      rivalIsCaptain: false,
      rivalSlotIndex: 0,
      rivalBike: null,
      rivalMounted: false,
      rivalPatrolAngle: 0,
      homePos: new THREE.Vector3(x, y, z),
      pos: new THREE.Vector3(x, y, z),
      vel: new THREE.Vector3(),
      yaw: 0,
      hp: maxHp,
      maxHp,
      stagger: 0,
      maxStagger: isBoss ? 100 : 40,
      radius: isBoss ? 3.4 : archetype === 'ledger_warden' ? 1.8 : 1.45,
      attackCooldown: 1.5 + this.rand() * 1.4,
      windupTimer: 0,
      windupDuration: isBoss ? 1.05 : 0.78,
      windupType:
        archetype === 'colossus_boss'
          ? 'ring_wave'
          : archetype === 'ledger_warden'
            ? 'slam'
            : archetype === 'nano_sentinel'
              ? 'dash'
              : 'bolt',
      hitFlashTimer: 0,
      slowTimer: 0,
      staggerTimer: 0,
      phaseTimer: 0,
      dead: false,
      respawnTimer: 0,
      lastPlayerHitTime: -99,
      lastPlayerHitElement: 'fire_ai',
      lastPlayerHitPos: new THREE.Vector3(),
      recentSquadHits: [],
      teamComboCooldown: 0,
      canParkour: archetype === 'nano_sentinel' || archetype === 'phase_weaver',
      grindingRailIdx: -1,
      grindDist: 0,
      grindDir: 1,
      grindSpeed: 21,
      grindTimer: 0,
      railRegrabCooldown: 0,
      wallRiding: false,
      wallRideTimer: 0,
      wallMoveSign: 1,
      wallColor: cfg.colorHex,
      wallNormal: new THREE.Vector3(0, 0, 1),
      wallTangent: new THREE.Vector3(1, 0, 0),
      wallRegrabCooldown: 0,
      parkourSparkTimer: 0,
      root,
      bodyMat,
      coreMat,
      telegraphMesh,
      telegraphMat,
      hpBarFill,
      hpBarGroup,
    };

    this.enemies.push(enemy);
    return enemy;
  }

  public emitSparks(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: string,
    speed = 11,
    upwardBias = 4.5,
  ): void {
    _color.set(colorHex);
    for (let i = 0; i < count; i++) {
      const idx = this.pCursor;
      this.pCursor = (this.pCursor + 1) % MAX_PARTICLES;
      const i3 = idx * 3;
      this.pPos[i3] = x + (this.rand() - 0.5) * 0.45;
      this.pPos[i3 + 1] = y + (this.rand() - 0.5) * 0.35;
      this.pPos[i3 + 2] = z + (this.rand() - 0.5) * 0.45;

      const a = this.rand() * Math.PI * 2;
      const spd = (0.35 + this.rand() * 0.85) * speed;
      this.pVel[i3] = Math.cos(a) * spd;
      this.pVel[i3 + 1] = upwardBias + (this.rand() - 0.25) * speed * 0.65;
      this.pVel[i3 + 2] = Math.sin(a) * spd;

      this.pCol[i3] = _color.r;
      this.pCol[i3 + 1] = _color.g;
      this.pCol[i3 + 2] = _color.b;

      const life = 0.26 + this.rand() * 0.34;
      this.pLife[idx] = life;
      this.pMaxLife[idx] = life;
    }
  }

  public spawnShockRing(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    startScale: number,
    endScale: number,
    duration = 0.55,
    damagesPlayer = false,
    damage = 0,
  ): void {
    let slot = this.rings.find((r) => !r.active);
    if (!slot) slot = this.rings[0];
    slot.active = true;
    slot.age = 0;
    slot.duration = duration;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.damagesPlayer = damagesPlayer;
    slot.hitPlayerAlready = false;
    slot.damage = damage;
    slot.mat.color.set(colorHex);
    slot.mat.opacity = 0.92;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.set(startScale, startScale, startScale);
    slot.mesh.visible = true;
  }

  private spawnDamageNumber(
    worldPos: THREE.Vector3,
    dmg: number,
    colorHex: string,
    comboTier: TrickTier,
    damageMult: number,
    isStaggerBonus = false,
  ): void {
    const slot = this.damageNumbers[this.dmgCursor];
    this.dmgCursor = (this.dmgCursor + 1) % MAX_DAMAGE_NUMBERS;

    const { ctx, canvas } = slot;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const boosted = comboTier >= 2 || damageMult > 1.2 || isStaggerBonus;
    const fillCol =
      comboTier >= 4
        ? '#ffe08a'
        : comboTier === 3
          ? '#ffad5c'
          : comboTier === 2
            ? '#7ef0ff'
            : isStaggerBonus
              ? '#ffe08a'
              : '#ffffff';
    const strokeCol = comboTier >= 4 ? '#7a3b00' : comboTier === 3 ? '#5a1e04' : '#0b0f18';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Main bold damage numeral
    const fontSize = comboTier >= 4 ? 54 : comboTier === 3 ? 48 : comboTier === 2 ? 44 : 38;
    ctx.font = `900 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = boosted ? 9 : 7;
    ctx.strokeStyle = strokeCol;
    const mainText = `${dmg}`;
    const numY = boosted ? 40 : 48;
    ctx.strokeText(mainText, 128, numY);
    ctx.fillStyle = fillCol;
    ctx.fillText(mainText, 128, numY);

    // Tier multiplier sub-tag when boosted (e.g. "T3 · ×1.95" or "APEX · ×2.50")
    if (boosted) {
      const tag =
        comboTier >= 4
          ? `APEX ×${damageMult.toFixed(2)}`
          : damageMult > 1.05
            ? `T${comboTier} ×${damageMult.toFixed(2)}`
            : 'BREAK ×1.6';
      ctx.font = '800 20px "JetBrains Mono", ui-monospace, monospace';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText(tag, 128, 76);
      ctx.fillStyle = comboTier >= 4 ? '#fff6d6' : colorHex;
      ctx.fillText(tag, 128, 76);
    }

    slot.texture.needsUpdate = true;
    slot.active = true;
    slot.age = 0;
    slot.duration = boosted ? 0.96 : 0.78;

    const sizeMult = comboTier >= 4 ? 1.48 : comboTier === 3 ? 1.32 : comboTier === 2 ? 1.18 : 1.0;
    slot.baseScaleX = 3.5 * sizeMult;
    slot.baseScaleY = 1.32 * sizeMult;
    slot.pos.set(
      worldPos.x + (this.rand() - 0.5) * 1.4,
      worldPos.y + 2.6 + this.rand() * 0.6,
      worldPos.z + (this.rand() - 0.5) * 1.4,
    );
    slot.vel.set((this.rand() - 0.5) * 2.4, 3.6 + comboTier * 0.55, (this.rand() - 0.5) * 2.4);
    slot.sprite.position.copy(slot.pos);
    slot.sprite.scale.set(slot.baseScaleX * 0.5, slot.baseScaleY * 0.5, 1);
    slot.mat.opacity = 1;
    slot.sprite.visible = true;
  }

  private spawnProjectile(opts: {
    fromPlayer: boolean;
    squadSource?: SquadHitSource | null;
    element: ElementStanceId;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    damage: number;
    comboTier?: TrickTier;
    damageMult?: number;
    radius: number;
    colorHex: string;
    homing?: boolean;
    slowTarget?: boolean;
    pullTarget?: boolean;
    maxAge?: number;
  }): void {
    let slot = this.projectiles.find((p) => !p.active);
    if (!slot) slot = this.projectiles[0];
    slot.active = true;
    slot.fromPlayer = opts.fromPlayer;
    slot.squadSource = opts.squadSource
      ? { ...opts.squadSource, pos: opts.squadSource.pos.clone() }
      : null;
    slot.element = opts.element;
    slot.pos.copy(opts.pos);
    slot.vel.copy(opts.vel);
    slot.age = 0;
    slot.maxAge = opts.maxAge ?? 2.4;
    slot.damage = opts.damage;
    slot.comboTier = opts.comboTier ?? 1;
    slot.damageMult = opts.damageMult ?? 1;
    slot.radius = opts.radius;
    slot.homing = Boolean(opts.homing);
    slot.slowTarget = Boolean(opts.slowTarget);
    slot.pullTarget = Boolean(opts.pullTarget);
    slot.baseColorHex = opts.colorHex;
    slot.mat.color.set(opts.fromPlayer ? opts.colorHex : '#ff4d6d');
    slot.tailMat.color.set(opts.fromPlayer ? opts.colorHex : '#ff9f43');
    slot.tailMat.opacity = opts.fromPlayer ? 0.45 : 0.72;
    slot.tailMesh.scale.set(1, 1, opts.fromPlayer ? 0.62 : 1.25);
    slot.haloMesh.visible = !opts.fromPlayer;
    slot.haloMat.color.set('#ff3b5c');
    slot.haloMesh.scale.setScalar(1.0);
    slot.mesh.position.copy(opts.pos);
    slot.mesh.scale.setScalar(opts.fromPlayer ? 1.12 : 1.28);
    if (opts.vel.lengthSq() > 0.01) {
      _v3.copy(opts.pos).add(opts.vel);
      slot.mesh.lookAt(_v3);
    }
    slot.mesh.visible = true;
    if (!opts.fromPlayer) {
      // Crisp launch muzzle flash so incoming enemy fire is immediately visible!
      this.emitSparks(opts.pos.x, opts.pos.y, opts.pos.z, 8, '#ff9f43', 9, 2);
    }
  }

  /**
   * Starts or restarts the 5-Wave Battle Colosseum Trial.
   */
  public startColosseumTrial(): void {
    this.clearTrialEnemies();
    this.clearActiveProjectiles();
    this.bossDuelActive = false;
    this.trialActive = true;
    this.waveIndex = 1;
    this.trialElapsedSec = 0;
    this.enemiesDefeated = 0;
    this.betweenWaveTimer = 0;
    this.setBossArenaStageVisuals(false);
    this.spawnWave(1);
  }

  /**
   * Immediately starts a confined 1v1 Boss Arena Mode encounter against The Resonance Colossus.
   */
  public startBossDuel(): void {
    this.clearTrialEnemies();
    this.clearActiveProjectiles();
    this.trialActive = false;
    this.bossDuelActive = true;
    this.waveIndex = 5;
    this.trialElapsedSec = 0;
    this.betweenWaveTimer = 0;
    this.createEnemy('colossus_boss', 0, -14, true);
    this.spawnShockRing(0, this.colosseumBaseY + 0.4, -14, '#e8b84b', 1.2, 16.0, 0.72);
    this.setBossArenaStageVisuals(true);
    this.waveBanner = 'BOSS ARENA · THE RESONANCE COLOSSUS';
    this.waveBannerTimer = 2.8;
    this.stageBanner = 'GRIND RAILS & WALL-RIDES CHARGE SKILLS · COLLECT SURGE NODES';
    this.stageBannerTimer = 4.0;
  }

  public stopColosseumTrial(): void {
    this.trialActive = false;
    this.bossDuelActive = false;
    this.waveIndex = 0;
    this.waveBanner = '';
    this.waveBannerTimer = 0;
    this.stageBanner = '';
    this.stageBannerTimer = 0;
    this.setBossArenaStageVisuals(false);
    this.clearTrialEnemies();
    this.clearActiveProjectiles();
  }

  private setBossArenaStageVisuals(visible: boolean): void {
    this.arenaBoundaryGroup.visible = visible;
    for (const node of this.surgeNodes) {
      node.cooldown = 0;
      node.root.visible = visible;
    }
  }

  public isBossEncounterActive(): boolean {
    return this.enemies.some((e) => e.isBoss && !e.dead);
  }

  public isRivalEncounterActive(): boolean {
    if (!this.activeRivalCrewId) return false;
    const crew = this.rivalCrews.find((c) => c.spec.id === this.activeRivalCrewId);
    return Boolean(crew && crew.engaged && !crew.defeated && crew.members.some((m) => !m.dead));
  }

  public isAnyArenaEncounterActive(): boolean {
    return this.isBossEncounterActive() || this.isRivalEncounterActive();
  }

  public getActiveArenaBounds(): {
    active: boolean;
    centerX: number;
    centerZ: number;
    radius: number;
    allowsBike: boolean;
  } {
    if (this.isBossEncounterActive()) {
      return { active: true, centerX: 0, centerZ: 0, radius: 50.2, allowsBike: false };
    }
    if (this.activeRivalCrewId) {
      const crew = this.rivalCrews.find((c) => c.spec.id === this.activeRivalCrewId);
      if (crew && crew.engaged && !crew.defeated) {
        return {
          active: true,
          centerX: crew.center.x,
          centerZ: crew.center.z,
          radius: 44.0,
          allowsBike: crew.spec.kind === 'biker_gang',
        };
      }
    }
    return { active: false, centerX: 0, centerZ: 0, radius: 0, allowsBike: false };
  }

  public engageRivalCrew(crewId: string): boolean {
    const crew = this.rivalCrews.find((c) => c.spec.id === crewId);
    if (!crew || crew.defeated) return false;
    if (this.activeRivalCrewId === crewId && crew.engaged) return true;

    // Cleanly release any previous rival encounter
    if (this.activeRivalCrewId && this.activeRivalCrewId !== crewId) {
      this.leaveRivalEncounter();
    }

    crew.engaged = true;
    crew.disengageGrace = 0;
    crew.linkAttackCooldown = 8.0;
    crew.linkAttackTimer = 0;
    crew.linkAttackActive = false;
    this.activeRivalCrewId = crewId;

    // Position portable 3v3 Arena Ring + 2 Surge Nodes around the crew's turf
    const baseY = Math.max(groundHeightAt(crew.center.x, crew.center.z), WATER_LEVEL + 0.25);
    crew.center.y = baseY;
    this.rivalArenaGroup.position.set(crew.center.x, baseY, crew.center.z);
    this.rivalArenaMat.color.set(crew.spec.accentHex);
    this.rivalArenaGroup.visible = true;

    for (let i = 0; i < this.rivalSurgeNodes.length; i++) {
      const node = this.rivalSurgeNodes[i];
      const sign = i === 0 ? -1 : 1;
      const nx = crew.center.x + sign * 21.5;
      const nz = crew.center.z + sign * 12.0;
      const ny = Math.max(groundHeightAt(nx, nz), WATER_LEVEL + 0.25) + 0.25;
      node.pos.set(nx, ny + 2.4, nz);
      node.root.position.set(nx, ny, nz);
      node.cooldown = 0;
      node.root.visible = true;
    }

    this.spawnShockRing(crew.center.x, baseY + 0.5, crew.center.z, crew.spec.accentHex, 2.0, 26.0, 0.72);
    this.waveBanner = `3v3 SHOWDOWN · ${crew.spec.name.toUpperCase()} (${crew.spec.tierLabel})`;
    this.waveBannerTimer = 3.0;
    this.stageBanner =
      crew.spec.kind === 'biker_gang'
        ? 'RIVAL BIKER GANG PULL-UP · FIGHT ON BIKES OR DISMOUNT · PRESS G AT 100% SYNC'
        : '3v3 SQUAD ARENA SEALED · SYNC HITS FOR TEAM COMBO PULSE · PRESS G FINISHER';
    this.stageBannerTimer = 4.2;
    return true;
  }

  public leaveRivalEncounter(): void {
    if (!this.activeRivalCrewId) return;
    const crew = this.rivalCrews.find((c) => c.spec.id === this.activeRivalCrewId);
    if (crew) {
      crew.engaged = false;
      crew.linkAttackActive = false;
      crew.linkAttackTimer = 0;
      if (!crew.defeated) {
        crew.disengageGrace = 6.0;
        for (const m of crew.members) {
          m.dead = false;
          m.hp = m.maxHp;
          m.stagger = 0;
          m.staggerTimer = 0;
          m.windupTimer = 0;
          m.telegraphMesh.visible = false;
          m.root.visible = true;
          if (m.rivalBike) {
            m.rivalBike.root.visible = true;
            m.rivalMounted = crew.spec.kind === 'biker_gang';
          }
        }
      }
    }
    this.activeRivalCrewId = null;
    this.rivalArenaGroup.visible = false;
    this.rivalLinkLine.visible = false;
    for (const node of this.rivalSurgeNodes) {
      node.root.visible = false;
    }
  }

  public getRivalCrewSpawn(crewId: string): { x: number; z: number; yaw: number } | null {
    const crew = this.rivalCrews.find((c) => c.spec.id === crewId);
    if (!crew) return null;
    return {
      x: crew.spec.centerX,
      z: crew.spec.centerZ + 29,
      yaw: 0,
    };
  }

  public getRivalCrewStats(): { defeated: number; total: number } {
    let defeated = 0;
    for (const c of this.rivalCrews) {
      if (c.defeated) defeated += 1;
    }
    return { defeated, total: this.rivalCrews.length };
  }

  public getRivalMinimapMarkers(): RivalCrewMinimapMarker[] {
    return this.rivalCrews.map((c) => {
      const captain = c.members.find((m) => !m.dead) ?? c.members[0];
      return {
        id: c.spec.id,
        name: c.spec.name,
        kind: c.spec.kind,
        tier: c.spec.tier,
        x: c.defeated ? c.spec.centerX : captain.pos.x,
        z: c.defeated ? c.spec.centerZ : captain.pos.z,
        accentHex: c.spec.accentHex,
        defeated: c.defeated,
        active: this.activeRivalCrewId === c.spec.id,
      };
    });
  }

  public getNearbyRivalPrompt(playerPos: THREE.Vector3): NearbyRivalPrompt | null {
    if (this.isAnyArenaEncounterActive()) return null;
    let best: NearbyRivalPrompt | null = null;
    let bestDist = 52;
    for (const c of this.rivalCrews) {
      if (c.defeated || c.engaged) continue;
      const d = Math.hypot(c.center.x - playerPos.x, c.center.z - playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = {
          crewId: c.spec.id,
          crewName: c.spec.name,
          kind: c.spec.kind,
          tier: c.spec.tier,
          accentHex: c.spec.accentHex,
          distanceM: Math.round(d),
        };
      }
    }
    return best;
  }

  public getRivalTrackerEntries(
    playerPos: THREE.Vector3,
    playerYaw: number,
  ): RivalTrackerEntry[] {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const entries: RivalTrackerEntry[] = this.rivalCrews.map((c) => {
      const lead =
        c.members.find((m) => m.rivalIsCaptain && !m.dead) ??
        c.members.find((m) => !m.dead);
      const tx = c.defeated || !lead ? c.spec.centerX : lead.pos.x;
      const tz = c.defeated || !lead ? c.spec.centerZ : lead.pos.z;
      const dx = tx - playerPos.x;
      const dz = tz - playerPos.z;
      const dist = Math.hypot(dx, dz);

      const angleTo = Math.atan2(-dx, -dz);
      const relRad = Math.atan2(
        Math.sin(angleTo - playerYaw),
        Math.cos(angleTo - playerYaw),
      );
      const bearingDeg = Math.round((-relRad * 180) / Math.PI);

      const compassDeg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      const cardinalDir = dirs[Math.round(compassDeg / 45) % 8];

      let aliveCount = 0;
      let mountedOnBikes = false;
      for (const m of c.members) {
        if (!m.dead) {
          aliveCount += 1;
          if (m.rivalMounted) mountedOnBikes = true;
        }
      }

      return {
        crewId: c.spec.id,
        crewName: c.spec.name,
        subtitle: c.spec.subtitle,
        kind: c.spec.kind,
        tier: c.spec.tier,
        tierLabel: c.spec.tierLabel,
        accentHex: c.spec.accentHex,
        squadSize: c.members.length,
        aliveCount,
        distanceM: Math.round(dist),
        bearingDeg,
        cardinalDir,
        patrolling: !c.defeated && !c.engaged,
        mountedOnBikes,
        engaged: c.engaged,
        defeated: c.defeated,
        inPullUpRange: !c.defeated && dist <= 68,
      };
    });

    entries.sort((a, b) => {
      if (a.defeated !== b.defeated) return a.defeated ? 1 : -1;
      return a.distanceM - b.distanceM;
    });
    return entries;
  }

  public getRivalEncounterHud(
    playerPos: THREE.Vector3,
    cameraYaw: number,
  ): RivalEncounterHudInfo | null {
    if (!this.activeRivalCrewId) return null;
    const crew = this.rivalCrews.find((c) => c.spec.id === this.activeRivalCrewId);
    if (!crew || !crew.engaged || crew.defeated) return null;

    const focus = crew.members.find((m) => m.rivalIsCaptain && !m.dead) ?? crew.members.find((m) => !m.dead);
    if (!focus) return null;

    const dx = focus.pos.x - playerPos.x;
    const dz = focus.pos.z - playerPos.z;
    const dist = Math.hypot(dx, dz);
    const angleTo = Math.atan2(-dx, -dz);
    const relRad = Math.atan2(Math.sin(angleTo - cameraYaw), Math.cos(angleTo - cameraYaw));
    const bearingDeg = Math.round((-relRad * 180) / Math.PI);
    const rangeBand: 'melee' | 'mid' | 'rail' = dist < 11 ? 'melee' : dist < 27 ? 'mid' : 'rail';

    const members: RivalMemberHudInfo[] = crew.members.map((m) => ({
      id: m.id,
      name: m.rivalName,
      role: m.rivalRole,
      element: m.element,
      colorHex: ELEMENT_CONFIGS[m.element].colorHex,
      hp: Math.max(0, Math.ceil(m.hp)),
      maxHp: m.maxHp,
      stagger: Math.round(m.stagger),
      maxStagger: m.maxStagger,
      staggered: m.staggerTimer > 0,
      dead: m.dead,
      isCaptain: m.rivalIsCaptain,
      mounted: m.rivalMounted,
      telegraphing: m.windupTimer > 0,
    }));

    return {
      crewId: crew.spec.id,
      crewName: crew.spec.name,
      subtitle: crew.spec.subtitle,
      kind: crew.spec.kind,
      tier: crew.spec.tier,
      tierLabel: crew.spec.tierLabel,
      accentHex: crew.spec.accentHex,
      members,
      linkAttackTelegraph: crew.linkAttackActive,
      linkAttackLabel: crew.linkAttackActive
        ? 'RIVAL LINK ATTACK INCOMING · PARRY (X), BREAK (B), OR TEAM FINISHER (G)!'
        : '',
      distanceM: Math.round(dist),
      bearingDeg,
      rangeBand,
      bikeFightAllowed: crew.spec.kind === 'biker_gang',
    };
  }

  public getActiveBossPosition(out: THREE.Vector3): boolean {
    const boss = this.enemies.find((e) => e.isBoss && !e.dead);
    if (boss) {
      out.copy(boss.pos);
      return true;
    }
    if (this.activeRivalCrewId) {
      const crew = this.rivalCrews.find((c) => c.spec.id === this.activeRivalCrewId);
      const target =
        crew?.members.find((m) => m.rivalIsCaptain && !m.dead) ??
        crew?.members.find((m) => !m.dead);
      if (target) {
        out.copy(target.pos);
        return true;
      }
    }
    return false;
  }

  private clearTrialEnemies(): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].isTrialEnemy) {
        this.group.remove(this.enemies[i].root);
        this.enemies.splice(i, 1);
      }
    }
  }

  private clearActiveProjectiles(): void {
    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
  }

  private spawnWave(wave: number): void {
    const waveRoster: Record<number, EnemyArchetype[]> = {
      1: ['hive_drone', 'hive_drone', 'hive_drone', 'hive_drone'],
      2: ['nano_sentinel', 'nano_sentinel', 'nano_sentinel', 'hive_drone', 'hive_drone'],
      3: ['ledger_warden', 'ledger_warden', 'phase_weaver', 'phase_weaver', 'nano_sentinel'],
      4: ['hive_drone', 'nano_sentinel', 'ledger_warden', 'ledger_warden', 'phase_weaver', 'phase_weaver'],
      5: ['colossus_boss', 'hive_drone', 'phase_weaver'],
    };

    const list = waveRoster[wave] ?? waveRoster[1];
    for (let i = 0; i < list.length; i++) {
      const arch = list[i];
      const angle = (i / list.length) * Math.PI * 2 + wave * 0.6;
      const r = arch === 'colossus_boss' ? 4.0 : 21.5;
      const ex = Math.cos(angle) * r;
      const ez = Math.sin(angle) * r - 4;
      this.createEnemy(arch, ex, ez, true);
      this.spawnShockRing(ex, this.colosseumBaseY + 0.35, ez, '#e8b84b', 0.8, 5.5, 0.5);
    }

    if (wave === 5) {
      this.setBossArenaStageVisuals(true);
      this.stageBanner = 'BOSS ARENA ENGAGED · GRIND RAILS & SURGE NODES ONLINE';
      this.stageBannerTimer = 3.8;
    }

    this.waveBanner =
      wave === 5 ? 'WAVE 5 · THE RESONANCE COLOSSUS' : `WAVE ${wave} OF ${this.totalWaves}`;
    this.waveBannerTimer = 2.8;
  }

  public getBossHud(playerPos: THREE.Vector3, cameraYaw: number): BossHudInfo | null {
    const boss = this.enemies.find((e) => e.isBoss && !e.dead);
    if (!boss) return null;
    const dx = boss.pos.x - playerPos.x;
    const dz = boss.pos.z - playerPos.z;
    const dist = Math.hypot(dx, dz);
    const angleToBoss = Math.atan2(-dx, -dz);
    const relRad = Math.atan2(Math.sin(angleToBoss - cameraYaw), Math.cos(angleToBoss - cameraYaw));
    const bearingDeg = Math.round((-relRad * 180) / Math.PI);
    const hpRatio = boss.hp / boss.maxHp;
    const phaseIndex: 1 | 2 | 3 = hpRatio > 0.7 ? 1 : hpRatio > 0.35 ? 2 : 3;
    const rangeBand: 'melee' | 'mid' | 'rail' = dist < 10 ? 'melee' : dist < 26 ? 'mid' : 'rail';

    return {
      name: 'The Resonance Colossus',
      subtitle: 'Four-Pillar Convergence Construct',
      hp: Math.max(0, Math.ceil(boss.hp)),
      maxHp: boss.maxHp,
      stagger: Math.round(boss.stagger),
      maxStagger: boss.maxStagger,
      staggered: boss.staggerTimer > 0,
      phaseIndex,
      phaseElement: boss.element,
      telegraphing: boss.windupTimer > 0,
      telegraphLabel:
        boss.windupTimer > 0 ? 'SHOCKWAVE TELEGRAPH · JUMP, GRIND OR PARRY (X)' : '',
      distanceM: Math.round(dist),
      bearingDeg,
      rangeBand,
    };
  }

  public getProjectedStageMarkers(
    playerPos: THREE.Vector3,
    camera: THREE.PerspectiveCamera,
  ): BossStageMarker[] {
    const bossActive = this.isBossEncounterActive();
    const rivalActive = this.isRivalEncounterActive();
    if (!bossActive && !rivalActive) return [];
    const results: BossStageMarker[] = [];

    const projectPoint = (
      id: string,
      kind: 'rail' | 'wall' | 'surge',
      label: string,
      sublabel: string,
      colorHex: string,
      worldPos: THREE.Vector3,
      active: boolean,
      element?: ElementStanceId,
    ) => {
      const distM = Math.round(Math.hypot(worldPos.x - playerPos.x, worldPos.z - playerPos.z));
      _projVec.copy(worldPos).project(camera);
      const inFront = _projVec.z >= -1 && _projVec.z <= 1;
      const screenX = (_projVec.x + 1) * 0.5;
      const screenY = (1 - _projVec.y) * 0.5;
      results.push({
        id,
        kind,
        label,
        sublabel,
        colorHex,
        element,
        distanceM: distM,
        screenX,
        screenY,
        inFront,
        active,
      });
    };

    if (rivalActive) {
      for (const node of this.rivalSurgeNodes) {
        const cfg = ELEMENT_CONFIGS[node.element];
        const ready = node.cooldown <= 0;
        projectPoint(
          node.id,
          'surge',
          node.label,
          ready ? 'SKATE THROUGH · +22% SYNC & RESET' : `RECHARGING ${Math.ceil(node.cooldown)}s`,
          cfg.colorHex,
          node.pos,
          ready,
          node.element,
        );
      }
      return results;
    }

    // 1. All 4 Elemental Surge Nodes
    for (const node of this.surgeNodes) {
      const cfg = ELEMENT_CONFIGS[node.element];
      const ready = node.cooldown <= 0;
      projectPoint(
        node.id,
        'surge',
        node.label,
        ready ? 'SKATE THROUGH · +18% FUSION & RESET' : `RECHARGING ${Math.ceil(node.cooldown)}s`,
        cfg.colorHex,
        node.pos,
        ready,
        node.element,
      );
    }

    // 2. Nearest 2 Grind Rails + Nearest 2 Wall-Ride Launch Panels (keeps viewport crisp!)
    const railsSorted = this.arenaStaticMarkers
      .filter((m) => m.kind === 'rail')
      .map((m) => ({ m, d: Math.hypot(m.pos.x - playerPos.x, m.pos.z - playerPos.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);

    const wallsSorted = this.arenaStaticMarkers
      .filter((m) => m.kind === 'wall')
      .map((m) => ({ m, d: Math.hypot(m.pos.x - playerPos.x, m.pos.z - playerPos.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);

    for (const item of [...railsSorted, ...wallsSorted]) {
      projectPoint(
        item.m.id,
        item.m.kind,
        item.m.label,
        item.m.sublabel,
        item.m.colorHex,
        item.m.pos,
        true,
      );
    }

    return results;
  }

  public getTrialEnemiesRemaining(): number {
    let count = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].isTrialEnemy && !this.enemies[i].dead) count++;
    }
    return count;
  }

  /**
   * Player Primary Melee / Aerial Drop Slam (LMB / J).
   * Directly scaled by hud.combat.comboDamageMult & comboTier!
   */
  public performPrimaryAttack(
    playerPos: THREE.Vector3,
    playerYaw: number,
    stance: ElementStanceId,
    isAirborne: boolean,
    comboMultiplier: number,
    explicitDamageMult?: number,
    explicitTier?: TrickTier,
  ): CombatEvents {
    const ev = this.blankEvents();
    const cfg = ELEMENT_CONFIGS[stance];
    const comboTier = explicitTier ?? getTrickTier(comboMultiplier);
    const multBoost = explicitDamageMult ?? comboDamageMultiplier(comboMultiplier);
    const tierAccent = getTrickTierAccentHex(comboTier, cfg.colorHex);
    const fwdX = -Math.sin(playerYaw);
    const fwdZ = -Math.cos(playerYaw);

    this.slashComboStep = (this.slashComboStep + 1) % 3;
    this.slashTimer = this.slashDuration;
    this.slashMat.color.set(comboTier >= 3 ? tierAccent : cfg.colorHex);
    this.slashMat.opacity = 0.94;
    this.slashMesh.position.set(
      playerPos.x + fwdX * 1.4,
      playerPos.y + 1.25,
      playerPos.z + fwdZ * 1.4,
    );
    this.slashMesh.rotation.set(
      isAirborne ? 0.35 : (this.slashComboStep - 1) * 0.22,
      playerYaw + (this.slashComboStep === 1 ? -0.4 : 0.4),
      0,
    );
    const range = (isAirborne ? 9.5 : 6.4) + (comboTier >= 3 ? 0.85 : 0);
    this.slashMesh.scale.setScalar((isAirborne ? 1.55 : 1.15) * (1 + (comboTier - 1) * 0.1));
    this.slashMesh.visible = true;

    if (isAirborne) {
      this.spawnShockRing(playerPos.x, playerPos.y + 0.3, playerPos.z, tierAccent, 1.2, 10.5 + comboTier * 1.2, 0.48);
      this.emitSparks(playerPos.x, playerPos.y + 0.8, playerPos.z, 26 + comboTier * 6, tierAccent, 16 + comboTier * 2, 6);
    } else {
      this.emitSparks(
        playerPos.x + fwdX * 2.5,
        playerPos.y + 1.3,
        playerPos.z + fwdZ * 2.5,
        14 + (comboTier - 1) * 6,
        cfg.colorHex,
        12 + comboTier * 1.5,
        3.5,
      );
    }

    const baseDmg = isAirborne ? 34 : this.slashComboStep === 2 ? 26 : 19;
    const finalDmg = Math.round(baseDmg * multBoost);
    if (comboTier >= 2) {
      this.emitSparks(
        playerPos.x + fwdX * 2.0,
        playerPos.y + 1.35,
        playerPos.z + fwdZ * 2.0,
        10 + comboTier * 6,
        tierAccent,
        15 + comboTier * 2,
        5,
      );
    }

    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const dx = enemy.pos.x - playerPos.x;
      const dz = enemy.pos.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range + enemy.radius) continue;

      if (!isAirborne && dist > 1.8) {
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot < 0.05) continue;
      }

      this.damageEnemy(
        enemy,
        finalDmg,
        dx,
        dz,
        isAirborne ? 18 : 11,
        stance,
        ev,
        10,
        comboTier,
        multBoost,
        { kind: 'player', pos: playerPos },
      );
    }

    if (ev.sfxHits > 0) {
      ev.hitstopSec = isAirborne || this.slashComboStep === 2 || comboTier >= 3 ? 0.055 : 0.032;
      ev.cameraShake = Math.max(ev.cameraShake, (isAirborne ? 0.72 : 0.36) + (comboTier - 1) * 0.14);
      ev.sfxHeavyHit = isAirborne || this.slashComboStep === 2 || comboTier >= 3;
    }

    return ev;
  }

  /**
   * Player Hover-Bike Twin Ion Bolt Salvo (LMB / J while flying Hover Bike).
   * Capable of synchronizing mid-air TeamComboPulse detonations with wingmate Hover Bikes!
   */
  public performHoverBikeFire(
    bikePos: THREE.Vector3,
    bikeYaw: number,
    stance: ElementStanceId,
    comboMultiplier: number,
    explicitDamageMult?: number,
    explicitTier?: TrickTier,
  ): CombatEvents {
    const ev = this.blankEvents();
    const cfg = ELEMENT_CONFIGS[stance];
    const comboTier = explicitTier ?? getTrickTier(comboMultiplier);
    const dmgScale = explicitDamageMult ?? comboDamageMultiplier(comboMultiplier);
    const fwdX = -Math.sin(bikeYaw);
    const fwdZ = -Math.cos(bikeYaw);
    const rightX = Math.cos(bikeYaw);
    const rightZ = -Math.sin(bikeYaw);

    for (const side of [-0.62, 0.62]) {
      const origin = new THREE.Vector3(
        bikePos.x + fwdX * 2.2 + rightX * side,
        bikePos.y + 1.0,
        bikePos.z + fwdZ * 2.2 + rightZ * side,
      );
      this.spawnProjectile({
        fromPlayer: true,
        squadSource: null,
        element: stance,
        pos: origin,
        vel: new THREE.Vector3(fwdX * 68, -1.2, fwdZ * 68),
        damage: Math.round(18 * dmgScale),
        comboTier,
        damageMult: dmgScale,
        radius: 1.85,
        colorHex: comboTier >= 4 ? '#ffe08a' : cfg.colorHex,
        homing: true,
        maxAge: 1.8,
      });
    }
    this.emitSparks(bikePos.x + fwdX * 2.4, bikePos.y + 1.0, bikePos.z + fwdZ * 2.4, 14, cfg.colorHex, 14, 2);
    ev.cameraShake = 0.22;
    return ev;
  }

  /**
   * Manual Squad Team Finisher (G Key / HUD Button at 100% Squad Sync Charge):
   * Commands BOTH canon squadmates to converge with the protagonist onto the primary target,
   * detonating a guaranteed 3-person Tri-Convergence TeamComboPulse!
   */
  public performManualTeamFinisher(
    playerPos: THREE.Vector3,
    playerName: string,
    playerElement: ElementStanceId,
    squadAttackers: Array<{ name: string; colorHex: string; pos: THREE.Vector3 }>,
    comboMultiplier: number,
    explicitDamageMult?: number,
    explicitTier?: TrickTier,
  ): { triggered: boolean; targetPos: THREE.Vector3 | null; events: CombatEvents } {
    const ev = this.blankEvents();
    const comboTier = explicitTier ?? getTrickTier(comboMultiplier);
    const dmgScale = explicitDamageMult ?? comboDamageMultiplier(comboMultiplier);

    // Priority target: Active Boss > Active Rival Captain > Active Rival Wing > Nearest Enemy within 62m
    let primary: CombatEnemy | null =
      this.enemies.find((e) => e.isBoss && !e.dead) ?? null;
    if (!primary && this.activeRivalCrewId) {
      const crew = this.rivalCrews.find((c) => c.spec.id === this.activeRivalCrewId);
      primary =
        crew?.members.find((m) => m.rivalIsCaptain && !m.dead) ??
        crew?.members.find((m) => !m.dead) ??
        null;
    }
    if (!primary) {
      let bestD = 62;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.pos.x - playerPos.x, e.pos.z - playerPos.z);
        if (d < bestD) {
          bestD = d;
          primary = e;
        }
      }
    }
    if (!primary) {
      return { triggered: false, targetPos: null, events: ev };
    }

    const combo = TEAM_COMBO_SPECS.tri_convergence;
    const baseFinisherDmg = Math.round(72 * combo.multiplier * Math.max(1, dmgScale * 0.72));
    const playerCfg = ELEMENT_CONFIGS[playerElement];

    const attackerSources = [
      { pos: playerPos.clone(), colorHex: playerCfg.colorHex },
      ...squadAttackers.map((s) => ({ pos: s.pos.clone(), colorHex: s.colorHex })),
    ];

    this.teamComboPulse.triggerPulse({
      targetPos: primary.pos,
      attackerSources,
      combo,
      bonusDamage: baseFinisherDmg,
    });

    // Interrupt Rival Link Attack if active for bonus Sync refund!
    let interruptedLink = false;
    if (this.activeRivalCrewId) {
      const crew = this.rivalCrews.find((c) => c.spec.id === this.activeRivalCrewId);
      if (crew && crew.linkAttackActive) {
        crew.linkAttackActive = false;
        crew.linkAttackTimer = 0;
        crew.linkAttackCooldown = 11.0;
        this.rivalLinkLine.visible = false;
        interruptedLink = true;
        ev.squadSyncDelta += 35;
      }
    }

    // Deal Tri-Convergence prism damage to primary target + AoE shockwave splash to nearby hostiles!
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.pos.x - primary.pos.x;
      const dz = e.pos.z - primary.pos.z;
      const d = Math.hypot(dx, dz);
      if (e.id === primary.id || d < 16.5 + e.radius) {
        const isMain = e.id === primary.id;
        e.staggerTimer = Math.max(e.staggerTimer, isMain ? 3.2 : 1.8);
        e.windupTimer = 0;
        e.telegraphMesh.visible = false;
        this.damageEnemy(
          e,
          isMain ? baseFinisherDmg : Math.round(baseFinisherDmg * 0.62),
          e.pos.x - playerPos.x,
          e.pos.z - playerPos.z,
          24,
          playerElement,
          ev,
          isMain ? 65 : 35,
          comboTier,
          dmgScale * combo.multiplier,
          { kind: 'team_combo', pos: playerPos },
        );
      }
    }

    const allyNames = squadAttackers.map((s) => s.name).join(' + ');
    this.teamComboCallout = {
      id: combo.id,
      name: combo.name,
      multiplier: combo.multiplier,
      participants: `${playerName} + ${allyNames || 'Squad'}`,
      bonusLabel: interruptedLink
        ? 'RIVAL LINK SHATTERED · +35% SYNC REFUND'
        : combo.bonusLabel,
      primaryHex: combo.primaryHex,
      secondaryHex: combo.secondaryHex,
      tertiaryHex: combo.tertiaryHex,
    };
    this.teamComboCalloutTimer = 3.1;
    this.stageBanner = interruptedLink
      ? 'TRI-CONVERGENCE COUNTER · RIVAL LINK BROKEN (+35% SYNC)'
      : 'TRI-CONVERGENCE FINISHER · 3-PERSON PRISM DETONATION';
    this.stageBannerTimer = 2.8;

    ev.teamComboTriggered = combo;
    ev.hitstopSec = 0.08;
    ev.cameraShake = 1.25;
    ev.bindingDelta += 22;
    ev.scoreDelta += 1400;
    ev.sfxHeavyHit = true;

    return { triggered: true, targetPos: primary.pos.clone(), events: ev };
  }

  /**
   * Player Canon Element/Tech Skill (RMB / K) — scaled directly by comboDamageMult & comboTier!
   */
  public performTechSkill(
    playerPos: THREE.Vector3,
    playerYaw: number,
    stance: ElementStanceId,
    comboMultiplier: number,
    explicitDamageMult?: number,
    explicitTier?: TrickTier,
  ): { events: CombatEvents; grantShieldSec: number; grantAirLift: number } {
    const ev = this.blankEvents();
    const cfg = ELEMENT_CONFIGS[stance];
    const comboTier = explicitTier ?? getTrickTier(comboMultiplier);
    const dmgScale = explicitDamageMult ?? comboDamageMultiplier(comboMultiplier);
    const fwdX = -Math.sin(playerYaw);
    const fwdZ = -Math.cos(playerYaw);
    const rightX = Math.cos(playerYaw);
    const rightZ = -Math.sin(playerYaw);

    let grantShieldSec = 0;
    let grantAirLift = 0;

    if (stance === 'fire_ai') {
      for (let i = 0; i < 4; i++) {
        const spread = (i - 1.5) * 0.28;
        const dirX = fwdX * Math.cos(spread) - fwdZ * Math.sin(spread);
        const dirZ = fwdX * Math.sin(spread) + fwdZ * Math.cos(spread);
        this.spawnProjectile({
          fromPlayer: true,
          element: 'fire_ai',
          pos: new THREE.Vector3(
            playerPos.x + fwdX * 1.4 + rightX * (i - 1.5) * 0.45,
            playerPos.y + 1.55,
            playerPos.z + fwdZ * 1.4 + rightZ * (i - 1.5) * 0.45,
          ),
          vel: new THREE.Vector3(dirX * 34, 1.8, dirZ * 34),
          damage: Math.round(24 * dmgScale),
          comboTier,
          damageMult: dmgScale,
          radius: 1.7,
          colorHex: comboTier >= 4 ? '#ffe08a' : cfg.colorHex,
          homing: true,
        });
      }
      this.emitSparks(playerPos.x + fwdX * 1.6, playerPos.y + 1.5, playerPos.z + fwdZ * 1.6, 28 + comboTier * 5, cfg.colorHex, 16, 4);
      this.spawnShockRing(playerPos.x, playerPos.y + 0.5, playerPos.z, cfg.colorHex, 1.0, 7.5 + comboTier, 0.38);
      ev.cameraShake = 0.42 + (comboTier - 1) * 0.1;
    } else if (stance === 'water_nano') {
      this.spawnShockRing(playerPos.x, playerPos.y + 0.6, playerPos.z, cfg.colorHex, 1.4, 14.5 + comboTier, 0.52);
      this.emitSparks(playerPos.x, playerPos.y + 1.3, playerPos.z, 34 + comboTier * 5, cfg.colorHex, 18, 5);
      for (let i = -1; i <= 1; i++) {
        const ang = i * 0.32;
        const dx = fwdX * Math.cos(ang) - fwdZ * Math.sin(ang);
        const dz = fwdX * Math.sin(ang) + fwdZ * Math.cos(ang);
        this.spawnProjectile({
          fromPlayer: true,
          element: 'water_nano',
          pos: new THREE.Vector3(playerPos.x + dx * 1.6, playerPos.y + 1.4, playerPos.z + dz * 1.6),
          vel: new THREE.Vector3(dx * 28, 0, dz * 28),
          damage: Math.round(22 * dmgScale),
          comboTier,
          damageMult: dmgScale,
          radius: 2.0,
          colorHex: comboTier >= 4 ? '#ffe08a' : cfg.colorHex,
          slowTarget: true,
        });
      }
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.pos.x - playerPos.x, e.pos.z - playerPos.z);
        if (d < 13.5 + e.radius) {
          e.slowTimer = 4.2;
          this.damageEnemy(e, Math.round(26 * dmgScale), e.pos.x - playerPos.x, e.pos.z - playerPos.z, 10, stance, ev, 12, comboTier, dmgScale, { kind: 'player', pos: playerPos });
        }
      }
      ev.cameraShake = 0.48 + (comboTier - 1) * 0.1;
    } else if (stance === 'air_quantum') {
      const vx = playerPos.x + fwdX * 10.5;
      const vz = playerPos.z + fwdZ * 10.5;
      const vy = groundHeightAt(vx, vz) + 1.2;
      this.spawnShockRing(vx, vy, vz, cfg.colorHex, 12.5, 1.4, 0.55);
      this.emitSparks(vx, vy + 0.8, vz, 36 + comboTier * 6, cfg.colorHex, 19, 8);
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dx = vx - e.pos.x;
        const dz = vz - e.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 15.5) {
          e.vel.x += (dx / Math.max(0.5, d)) * 24;
          e.vel.z += (dz / Math.max(0.5, d)) * 24;
          this.damageEnemy(e, Math.round(32 * dmgScale), -dx, -dz, 6, stance, ev, 14, comboTier, dmgScale, { kind: 'player', pos: playerPos });
        }
      }
      grantAirLift = 11.5;
      ev.cameraShake = 0.45 + (comboTier - 1) * 0.1;
    } else {
      grantShieldSec = 2.4;
      for (let i = 0; i < this.ledgerPillars.length; i++) {
        const dist = 3.8 + i * 3.1;
        const px = playerPos.x + fwdX * dist;
        const pz = playerPos.z + fwdZ * dist;
        const py = groundHeightAt(px, pz);
        const p = this.ledgerPillars[i];
        p.mesh.position.set(px, py, pz);
        p.mesh.rotation.y = playerYaw + i * 0.25;
        p.mesh.visible = true;
        p.timer = 0.95 - i * 0.06;
        this.emitSparks(px, py + 1.8, pz, 10 + comboTier * 2, cfg.colorHex, 12, 9);
      }
      this.spawnShockRing(playerPos.x + fwdX * 6, playerPos.y + 0.4, playerPos.z + fwdZ * 6, cfg.colorHex, 1.5, 11.5, 0.5);
      for (const e of this.enemies) {
        if (e.dead) continue;
        const rx = e.pos.x - playerPos.x;
        const rz = e.pos.z - playerPos.z;
        const along = rx * fwdX + rz * fwdZ;
        const across = Math.abs(-rx * fwdZ + rz * fwdX);
        if (along > 0.5 && along < 19.5 && across < 4.5 + e.radius) {
          e.staggerTimer = 1.3;
          this.damageEnemy(e, Math.round(38 * dmgScale), fwdX, fwdZ, 18, stance, ev, 18, comboTier, dmgScale, { kind: 'player', pos: playerPos });
        }
      }
      ev.cameraShake = 0.65 + (comboTier - 1) * 0.12;
    }

    if (ev.sfxHits > 0) {
      ev.hitstopSec = 0.05;
      ev.sfxHeavyHit = true;
    }

    return { events: ev, grantShieldSec, grantAirLift };
  }

  /**
   * Boss-Mode Heavy Guard Break / Aerial Shatter Slam (B / HUD button).
   */
  public performHeavyBreak(
    playerPos: THREE.Vector3,
    playerYaw: number,
    stance: ElementStanceId,
    isAirborne: boolean,
    comboMultiplier: number,
    explicitDamageMult?: number,
    explicitTier?: TrickTier,
  ): CombatEvents {
    const ev = this.blankEvents();
    const cfg = ELEMENT_CONFIGS[stance];
    const comboTier = explicitTier ?? getTrickTier(comboMultiplier);
    const multBoost = explicitDamageMult ?? comboDamageMultiplier(comboMultiplier);
    const tierAccent = getTrickTierAccentHex(comboTier, cfg.secondaryHex);
    const fwdX = -Math.sin(playerYaw);
    const fwdZ = -Math.cos(playerYaw);

    const impactX = playerPos.x + fwdX * (isAirborne ? 1.5 : 3.2);
    const impactZ = playerPos.z + fwdZ * (isAirborne ? 1.5 : 3.2);
    const impactY = groundHeightAt(impactX, impactZ) + 0.45;
    this.spawnShockRing(impactX, impactY, impactZ, tierAccent, 1.2, (isAirborne ? 14.5 : 11.0) + comboTier, 0.52);
    this.emitSparks(impactX, impactY + 0.8, impactZ, 38 + comboTier * 8, tierAccent, 18 + comboTier * 2, 9);

    const baseDmg = isAirborne ? 60 : 46;
    const finalDmg = Math.round(baseDmg * multBoost);
    const range = isAirborne ? 13.0 : 9.8;

    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const dx = enemy.pos.x - impactX;
      const dz = enemy.pos.z - impactZ;
      const dist = Math.hypot(dx, dz);
      if (dist > range + enemy.radius) continue;
      this.damageEnemy(enemy, finalDmg, dx, dz, 22, stance, ev, isAirborne ? 44 : 34, comboTier, multBoost, { kind: 'player', pos: playerPos });
    }

    ev.hitstopSec = ev.sfxHits > 0 ? 0.068 : 0.025;
    ev.cameraShake = Math.max(ev.cameraShake, (ev.sfxHits > 0 ? 0.92 : 0.45) + (comboTier - 1) * 0.14);
    ev.sfxHeavyHit = true;
    return ev;
  }

  /**
   * Timed Dodge / Perfect Parry Counter (X / Boss HUD button).
   */
  public tryPerfectParry(
    playerPos: THREE.Vector3,
    stance: ElementStanceId,
    comboMultiplier = 1,
    explicitDamageMult?: number,
    explicitTier?: TrickTier,
  ): { parried: boolean; events: CombatEvents } {
    const ev = this.blankEvents();
    let parried = false;
    const comboTier = explicitTier ?? getTrickTier(comboMultiplier);
    const multBoost = explicitDamageMult ?? comboDamageMultiplier(comboMultiplier);

    for (const p of this.projectiles) {
      if (!p.active || p.fromPlayer) continue;
      if (p.pos.distanceTo(playerPos) < 10.8) {
        // Deflect parried enemy projectile straight back with homing surge!
        p.fromPlayer = true;
        p.homing = true;
        p.age = 0;
        p.maxAge = 2.0;
        p.damage = Math.round(34 * multBoost);
        p.comboTier = comboTier;
        p.damageMult = multBoost;
        p.vel.negate().multiplyScalar(1.55);
        p.mat.color.set('#ffe08a');
        p.tailMat.color.set('#7eeeff');
        p.haloMesh.visible = false;
        this.emitSparks(p.pos.x, p.pos.y, p.pos.z, 18, '#ffe08a', 15, 5);
        parried = true;
      }
    }
    for (const r of this.rings) {
      if (!r.active || !r.damagesPlayer) continue;
      const t = clamp(r.age / r.duration, 0, 1);
      const curR = THREE.MathUtils.lerp(r.startScale, r.endScale, 1 - Math.pow(1 - t, 2));
      const d = Math.hypot(playerPos.x - r.mesh.position.x, playerPos.z - r.mesh.position.z);
      if (Math.abs(d - curR) < 6.5) {
        r.hitPlayerAlready = true;
        parried = true;
      }
    }

    const boss = this.enemies.find((e) => e.isBoss && !e.dead);
    if (boss && boss.windupTimer > 0 && boss.pos.distanceTo(playerPos) < 30) {
      parried = true;
    }

    // Check Rival Link Attack or Rival Telegraph parry!
    let interruptedRivalLink = false;
    let parriedRival: CombatEnemy | null = null;
    if (this.activeRivalCrewId) {
      const crew = this.rivalCrews.find((c) => c.spec.id === this.activeRivalCrewId);
      if (crew && crew.engaged) {
        if (crew.linkAttackActive) {
          crew.linkAttackActive = false;
          crew.linkAttackTimer = 0;
          crew.linkAttackCooldown = 11.0;
          this.rivalLinkLine.visible = false;
          parried = true;
          interruptedRivalLink = true;
        }
        for (const m of crew.members) {
          if (!m.dead && m.windupTimer > 0 && m.pos.distanceTo(playerPos) < 26) {
            parried = true;
            parriedRival = m;
          }
        }
      }
    }

    if (parried) {
      this.spawnShockRing(playerPos.x, playerPos.y + 0.9, playerPos.z, '#ffe08a', 0.8, 13.0, 0.48);
      this.emitSparks(playerPos.x, playerPos.y + 1.4, playerPos.z, 46, '#ffe08a', 20, 8);
      ev.bindingDelta += 22;
      ev.squadSyncDelta += interruptedRivalLink ? 35 : 20;
      ev.scoreDelta += interruptedRivalLink ? 950 : 650;
      ev.hitstopSec = 0.065;
      ev.cameraShake = 0.8;
      ev.sfxHits += 1;
      ev.sfxHeavyHit = true;

      const counterTarget = boss ?? parriedRival;
      if (counterTarget) {
        this.damageEnemy(
          counterTarget,
          Math.round(38 * multBoost),
          counterTarget.pos.x - playerPos.x,
          counterTarget.pos.z - playerPos.z,
          12,
          stance,
          ev,
          48,
          comboTier,
          multBoost,
          { kind: 'player', pos: playerPos },
        );
      }
      this.stageBanner = interruptedRivalLink
        ? 'RIVAL LINK INTERRUPTED · +35% SQUAD SYNC & GUARD BREAK'
        : 'PERFECT PARRY · +22% BINDING & STAGGER';
      this.stageBannerTimer = 2.4;
    }

    return { parried, events: ev };
  }

  /**
   * Tracks the closest incoming enemy projectile for crisp HUD parry/dodge awareness.
   */
  public getIncomingProjectileThreat(
    playerPos: THREE.Vector3,
  ): { distanceM: number; parryReady: boolean } | null {
    let bestDist = 30;
    for (const p of this.projectiles) {
      if (!p.active || p.fromPlayer) continue;
      const toPlayerX = playerPos.x - p.pos.x;
      const toPlayerY = playerPos.y + 1.2 - p.pos.y;
      const toPlayerZ = playerPos.z - p.pos.z;
      const dist = Math.hypot(toPlayerX, toPlayerY, toPlayerZ);
      if (dist >= bestDist) continue;
      const dot = toPlayerX * p.vel.x + toPlayerY * p.vel.y + toPlayerZ * p.vel.z;
      if (dot > 0 || dist < 11.5) {
        bestDist = dist;
      }
    }
    if (bestDist >= 30) return null;
    return {
      distanceM: Math.max(1, Math.round(bestDist)),
      parryReady: bestDist <= 11.2,
    };
  }

  /**
   * Shared Fifth-Element Hydrogen Fusion Overdrive (R at 100% Binding Resonance).
   */
  public performFusionOverdrive(
    playerPos: THREE.Vector3,
    _activeCharacter: CharacterId,
    comboMultiplier = 1,
    explicitDamageMult?: number,
    explicitTier?: TrickTier,
  ): CombatEvents {
    const ev = this.blankEvents();
    const comboTier = explicitTier ?? getTrickTier(comboMultiplier);
    const dmgScale = explicitDamageMult ?? comboDamageMultiplier(comboMultiplier);
    this.spawnShockRing(playerPos.x, playerPos.y + 0.6, playerPos.z, '#ffe08a', 1.4, 26.0, 0.85);
    this.spawnShockRing(playerPos.x, playerPos.y + 1.4, playerPos.z, '#7eeeff', 1.0, 22.0, 0.72);
    this.emitSparks(playerPos.x, playerPos.y + 1.4, playerPos.z, 75, '#ffe08a', 26, 12);
    this.emitSparks(playerPos.x, playerPos.y + 1.4, playerPos.z, 55, '#7eeeff', 22, 10);

    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.pos.x - playerPos.x;
      const dz = e.pos.z - playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < 25.5 + e.radius) {
        e.staggerTimer = 2.2;
        this.damageEnemy(e, Math.round(95 * dmgScale), dx, dz, 26, 'fire_ai', ev, 50, comboTier, dmgScale, { kind: 'player', pos: playerPos });
      }
    }

    ev.hitstopSec = 0.075;
    ev.cameraShake = 1.25 + (comboTier - 1) * 0.12;
    ev.sfxHeavyHit = true;
    return ev;
  }

  /**
   * Twin Collision Hydrogen Fusion Blast:
   * Triggered whenever Dante & Zeferra collide in the Grand Arena — deals real AoE damage,
   * radial knockback, and Boss Stagger scaled by active comboDamageMult!
   */
  public triggerTwinCollisionExplosion(
    epicenter: THREE.Vector3,
    comboMultiplier = 1,
    explicitDamageMult?: number,
    explicitTier?: TrickTier,
  ): CombatEvents {
    const ev = this.blankEvents();
    const blastRadius = 21.0;
    const comboTier = explicitTier ?? getTrickTier(comboMultiplier);
    const dmgScale = explicitDamageMult ?? comboDamageMultiplier(comboMultiplier);
    const blastDmg = Math.round(78 * dmgScale);

    this.spawnShockRing(epicenter.x, epicenter.y + 0.5, epicenter.z, '#ffe08a', 1.2, blastRadius, 0.78);
    this.spawnShockRing(epicenter.x, epicenter.y + 1.4, epicenter.z, '#7eeeff', 0.9, blastRadius * 0.86, 0.66);
    this.emitSparks(epicenter.x, epicenter.y + 1.4, epicenter.z, 64, '#ffe08a', 24, 11);
    this.emitSparks(epicenter.x, epicenter.y + 1.4, epicenter.z, 48, '#7eeeff', 21, 9);

    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.pos.x - epicenter.x;
      const dz = e.pos.z - epicenter.z;
      const d = Math.hypot(dx, dz);
      if (d < blastRadius + e.radius) {
        e.staggerTimer = Math.max(e.staggerTimer, 1.8);
        this.damageEnemy(e, blastDmg, dx, dz, 25, 'fire_ai', ev, 45, comboTier, dmgScale, { kind: 'player', pos: epicenter });
      }
    }

    if (ev.sfxHits > 0) {
      ev.hitstopSec = 0.07;
      ev.sfxHeavyHit = true;
      this.stageBanner = `TWIN FUSION BLAST · ${ev.sfxHits} HOSTILE${ev.sfxHits > 1 ? 'S' : ''} SCORCHED`;
      this.stageBannerTimer = 2.6;
    }
    ev.cameraShake = 1.35;
    return ev;
  }

  /**
   * Finds the nearest living enemy for canon 3-person tournament squad support AI.
   */
  public findNearestHostile(
    fromPos: THREE.Vector3,
    maxDist: number,
    outPos: THREE.Vector3,
  ): boolean {
    let best: CombatEnemy | null = null;
    let bestD = maxDist;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.pos.x - fromPos.x, e.pos.z - fromPos.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (!best) return false;
    outPos.copy(best.pos);
    return true;
  }

  private getEnemyDisplayName(e: CombatEnemy): string {
    if (e.isBoss) return 'Resonance Colossus';
    if (e.rivalName) return e.rivalName;
    switch (e.archetype) {
      case 'hive_drone':
        return 'Hive AI Drone';
      case 'nano_sentinel':
        return 'Nano Sentinel';
      case 'ledger_warden':
        return 'Ledger Warden';
      case 'phase_weaver':
        return 'Phase Weaver';
      default:
        return 'Hostile';
    }
  }

  /**
   * Resolves the active locked-on enemy anywhere in the world (Open World + Boss/3v3 Arenas).
   * Keeps the preferred target while alive & within 82m; otherwise prioritizes Boss/Rival Captain or nearest hostile.
   */
  public resolveLockedEnemy(
    playerPos: THREE.Vector3,
    preferredId: number | null,
    lockOnEnabled: boolean,
    outPos: THREE.Vector3,
  ): number | null {
    if (!lockOnEnabled) return null;

    if (preferredId !== null) {
      const existing = this.enemies.find((e) => e.id === preferredId && !e.dead);
      if (existing) {
        const d = Math.hypot(existing.pos.x - playerPos.x, existing.pos.z - playerPos.z);
        if (d < 85) {
          outPos.copy(existing.pos);
          return existing.id;
        }
      }
    }

    // Prioritize Boss or active Rival Captain when in an encounter
    const boss = this.enemies.find((e) => e.isBoss && !e.dead);
    if (boss && Math.hypot(boss.pos.x - playerPos.x, boss.pos.z - playerPos.z) < 95) {
      outPos.copy(boss.pos);
      return boss.id;
    }

    if (this.activeRivalCrewId) {
      const rival =
        this.enemies.find(
          (e) => e.rivalCrewId === this.activeRivalCrewId && e.rivalIsCaptain && !e.dead,
        ) ?? this.enemies.find((e) => e.rivalCrewId === this.activeRivalCrewId && !e.dead);
      if (rival) {
        outPos.copy(rival.pos);
        return rival.id;
      }
    }

    // Otherwise lock onto the nearest living enemy within 78m
    let best: CombatEnemy | null = null;
    let bestD = 78;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.pos.x - playerPos.x, e.pos.z - playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (!best) return null;
    outPos.copy(best.pos);
    return best.id;
  }

  /**
   * Cycles lock-on to the next living hostile within 78m (O key / HUD button).
   */
  public cycleLockedEnemy(playerPos: THREE.Vector3, currentId: number | null): number | null {
    const candidates = this.enemies
      .filter((e) => !e.dead && Math.hypot(e.pos.x - playerPos.x, e.pos.z - playerPos.z) < 78)
      .sort(
        (a, b) =>
          Math.hypot(a.pos.x - playerPos.x, a.pos.z - playerPos.z) -
          Math.hypot(b.pos.x - playerPos.x, b.pos.z - playerPos.z),
      );
    if (candidates.length === 0) return null;
    if (currentId === null) return candidates[0].id;
    const idx = candidates.findIndex((e) => e.id === currentId);
    return candidates[(idx + 1) % candidates.length].id;
  }

  public updateLockReticle(elapsed: number, lockedId: number | null, visible: boolean): void {
    if (!visible || lockedId === null) {
      this.lockReticleGroup.visible = false;
      return;
    }
    const target = this.enemies.find((e) => e.id === lockedId && !e.dead);
    if (!target) {
      this.lockReticleGroup.visible = false;
      return;
    }
    this.lockReticleGroup.visible = true;
    this.lockReticleGroup.position.set(target.pos.x, target.pos.y + 0.18, target.pos.z);
    const radiusScale = target.isBoss ? 1.95 : 1.05;
    const pulse = 1 + Math.sin(elapsed * 7.5) * 0.08;
    this.lockReticleOuter.scale.setScalar(radiusScale * pulse);
    this.lockReticleOuter.rotation.z = elapsed * 1.9;
    this.lockReticleInner.scale.setScalar(radiusScale);
    this.lockReticleInner.position.y = target.isBoss ? 3.8 : 1.75;
    this.lockReticleInner.rotation.z = -elapsed * 2.6;
    this.lockReticleMat.color.set(
      target.grindingRailIdx >= 0 || target.wallRiding
        ? '#67e8f9'
        : ELEMENT_CONFIGS[target.element].colorHex,
    );
  }

  public getLockedTargetHud(
    playerPos: THREE.Vector3,
    camera: THREE.PerspectiveCamera,
    lockedId: number | null,
  ): LockedTargetHudInfo | null {
    if (lockedId === null) return null;
    const target = this.enemies.find((e) => e.id === lockedId && !e.dead);
    if (!target) return null;

    _lockProj.set(target.pos.x, target.pos.y + (target.isBoss ? 4.4 : 2.15), target.pos.z);
    _lockProj.project(camera);
    const inFront = _lockProj.z >= -1 && _lockProj.z <= 1;
    const screenX = clamp((_lockProj.x + 1) * 0.5, 0.06, 0.94);
    const screenY = clamp((1 - _lockProj.y) * 0.5, 0.08, 0.9);

    const motionTag: LockedTargetHudInfo['motionTag'] =
      target.grindingRailIdx >= 0
        ? 'GRINDING'
        : target.wallRiding
          ? 'WALL-RIDING'
          : target.rivalMounted
            ? 'BIKE'
            : '';

    return {
      enemyId: target.id,
      name: this.getEnemyDisplayName(target),
      hp: Math.max(0, Math.round(target.hp)),
      maxHp: target.maxHp,
      distanceM: Math.round(Math.hypot(target.pos.x - playerPos.x, target.pos.z - playerPos.z)),
      element: target.element,
      colorHex: ELEMENT_CONFIGS[target.element].colorHex,
      screenX,
      screenY,
      inFront,
      motionTag,
    };
  }

  /**
   * Fires a squadmate's ranged elemental support projectile (Wai's Nanite Orb OR Hover-Bike Twin Bolts).
   */
  public spawnSquadSupportProjectile(opts: {
    origin: THREE.Vector3;
    target: THREE.Vector3;
    element: ElementStanceId;
    damage: number;
    comboTier?: TrickTier;
    damageMult?: number;
    slowTarget: boolean;
    colorHex: string;
    speed?: number;
    squadSource?: SquadHitSource;
  }): void {
    const dir = opts.target.clone().sub(opts.origin).normalize();
    const spd = opts.speed ?? 29;
    this.spawnProjectile({
      fromPlayer: true,
      squadSource: opts.squadSource ?? null,
      element: opts.element,
      pos: opts.origin,
      vel: dir.multiplyScalar(spd),
      damage: opts.damage,
      comboTier: opts.comboTier ?? 1,
      damageMult: opts.damageMult ?? 1,
      radius: 1.65,
      colorHex: opts.colorHex,
      homing: true,
      slowTarget: opts.slowTarget,
      maxAge: 2.0,
    });
    this.emitSparks(opts.origin.x, opts.origin.y, opts.origin.z, 10, opts.colorHex, 10, 4);
  }

  /**
   * Applies a squadmate's close-range elemental slam/wave hit (Keyholder's Son, Calex, Water Veteran).
   */
  public applySquadMeleeSupport(
    center: THREE.Vector3,
    radius: number,
    damage: number,
    element: ElementStanceId,
    staggerAmount: number,
    applySlow: boolean,
    comboTier: TrickTier = 1,
    damageMult = 1,
    squadSource?: SquadHitSource,
  ): CombatEvents {
    const ev = this.blankEvents();
    const cfg = ELEMENT_CONFIGS[element];
    this.spawnShockRing(center.x, center.y + 0.45, center.z, cfg.colorHex, 0.8, radius * 0.9, 0.44);
    this.emitSparks(center.x, center.y + 1.1, center.z, 16 + (comboTier - 1) * 4, cfg.colorHex, 13, 5);

    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.pos.x - center.x;
      const dz = e.pos.z - center.z;
      const d = Math.hypot(dx, dz);
      if (d <= radius + e.radius) {
        if (applySlow) e.slowTimer = Math.max(e.slowTimer, 3.0);
        this.damageEnemy(
          e,
          damage,
          dx,
          dz,
          9,
          element,
          ev,
          staggerAmount,
          comboTier,
          damageMult,
          squadSource ? { kind: 'squad', source: squadSource } : undefined,
        );
      }
    }
    return ev;
  }

  private triggerSynchronizedTeamCombo(
    enemy: CombatEnemy,
    baseRefDmg: number,
    comboTier: TrickTier,
    damageMult: number,
    ev: CombatEvents,
  ): void {
    const windowSec = 1.85;
    const now = this.combatClock;
    if (enemy.teamComboCooldown > 0) return;
    if (now - enemy.lastPlayerHitTime > windowSec) return;

    // Prune stale squad hits outside the 1.85s simultaneous strike window
    enemy.recentSquadHits = enemy.recentSquadHits.filter((h) => now - h.time <= windowSec);
    if (enemy.recentSquadHits.length === 0) return;

    enemy.teamComboCooldown = 2.2;
    const uniqueAllies = enemy.recentSquadHits;
    const combo = resolveTeamCombo(
      enemy.lastPlayerHitElement,
      uniqueAllies.map((a) => a.element),
    );
    const bonusDmg = Math.max(
      14,
      Math.round(baseRefDmg * (combo.multiplier - 1) * Math.max(1.0, damageMult * 0.72) + 12),
    );

    const playerCfg = ELEMENT_CONFIGS[enemy.lastPlayerHitElement];
    const attackerSources = [
      { pos: enemy.lastPlayerHitPos.clone(), colorHex: playerCfg.colorHex },
      ...uniqueAllies.map((a) => ({ pos: a.pos.clone(), colorHex: a.colorHex })),
    ];

    this.teamComboPulse.triggerPulse({
      targetPos: enemy.pos,
      attackerSources,
      combo,
      bonusDamage: bonusDmg,
    });

    // Apply combo-specific tactical secondary effects!
    if (combo.bonusEffect === 'slow_aoe') {
      for (const other of this.enemies) {
        if (other.dead) continue;
        if (other.pos.distanceTo(enemy.pos) < 13.5) {
          other.slowTimer = Math.max(other.slowTimer, 4.0);
        }
      }
    } else if (combo.bonusEffect === 'stagger_shatter') {
      enemy.stagger = Math.min(enemy.maxStagger, enemy.stagger + 36);
    } else if (combo.bonusEffect === 'heal_shield') {
      ev.playerHeal += 12;
    } else if (combo.bonusEffect === 'vortex_pull') {
      for (const other of this.enemies) {
        if (other.dead || other.id === enemy.id) continue;
        const px = enemy.pos.x - other.pos.x;
        const pz = enemy.pos.z - other.pos.z;
        const pd = Math.hypot(px, pz);
        if (pd > 1.5 && pd < 16.0) {
          other.vel.x += (px / pd) * 20;
          other.vel.z += (pz / pd) * 20;
        }
      }
    } else if (combo.bonusEffect === 'cooldown_surge') {
      ev.cooldownShaveSec += 1.4;
      ev.bindingDelta += 14;
    } else if (combo.bonusEffect === 'tri_prism') {
      enemy.stagger = Math.min(enemy.maxStagger, enemy.stagger + 48);
      ev.bindingDelta += 18;
    }

    // Apply bonus damage cleanly without recursing into another team combo
    this.damageEnemy(
      enemy,
      bonusDmg,
      enemy.pos.x - enemy.lastPlayerHitPos.x,
      enemy.pos.z - enemy.lastPlayerHitPos.z,
      14,
      enemy.lastPlayerHitElement,
      ev,
      combo.bonusEffect === 'stagger_shatter' ? 32 : 18,
      comboTier,
      damageMult * combo.multiplier,
      { kind: 'team_combo', pos: enemy.lastPlayerHitPos },
    );

    const allyNames = uniqueAllies.map((a) => a.name).join(' + ');
    this.teamComboCallout = {
      id: combo.id,
      name: combo.name,
      multiplier: combo.multiplier,
      participants: `Synced · ${allyNames}`,
      bonusLabel: combo.bonusLabel,
      primaryHex: combo.primaryHex,
      secondaryHex: combo.secondaryHex,
      tertiaryHex: combo.tertiaryHex,
    };
    this.teamComboCalloutTimer = 2.65;

    ev.teamComboTriggered = combo;
    ev.squadSyncDelta += combo.id === 'tri_convergence' ? 36 : 24;
    ev.bindingDelta += 12;
    ev.scoreDelta += Math.round(520 * combo.multiplier);
    ev.hitstopSec = Math.max(ev.hitstopSec, 0.048);
    ev.cameraShake = Math.max(ev.cameraShake, combo.id === 'tri_convergence' ? 0.95 : 0.62);
    ev.sfxHeavyHit = true;
    enemy.recentSquadHits = [];
  }

  private damageEnemy(
    enemy: CombatEnemy,
    amount: number,
    dirX: number,
    dirZ: number,
    knockback: number,
    stance: ElementStanceId,
    ev: CombatEvents,
    staggerAmount = 10,
    comboTier: TrickTier = 1,
    damageMult = 1,
    hitOrigin?:
      | { kind: 'player'; pos: THREE.Vector3 }
      | { kind: 'squad'; source: SquadHitSource }
      | { kind: 'team_combo'; pos: THREE.Vector3 },
  ): void {
    // Auto-engage a 3v3 Rival Crew the moment you or your squadmates strike any of their members!
    if (enemy.rivalCrewId && !this.activeRivalCrewId && !this.isBossEncounterActive()) {
      this.engageRivalCrew(enemy.rivalCrewId);
    }

    const canStagger = enemy.isBoss || enemy.rivalCrewId !== null;
    const isStaggerBonus = canStagger && enemy.staggerTimer > 0;
    const staggerMult = isStaggerBonus ? 1.6 : 1.0;
    const finalDmg = Math.round(amount * staggerMult);
    enemy.hp -= finalDmg;
    enemy.hitFlashTimer = 0.16;

    if (canStagger && enemy.staggerTimer <= 0) {
      enemy.stagger = Math.min(enemy.maxStagger, enemy.stagger + staggerAmount);
      if (enemy.stagger >= enemy.maxStagger) {
        enemy.stagger = 0;
        enemy.staggerTimer = enemy.isBoss ? 3.6 : 2.8;
        enemy.windupTimer = 0;
        enemy.telegraphMesh.visible = false;
        ev.bossStaggered = true;
        this.stageBanner = enemy.isBoss
          ? 'BOSS GUARD BROKEN · 1.6× VULNERABILITY'
          : `${enemy.rivalName.toUpperCase()} GUARD BROKEN · 1.6× DMG`;
        this.stageBannerTimer = 2.8;
        this.spawnShockRing(enemy.pos.x, enemy.pos.y + 1.5, enemy.pos.z, '#ffe08a', 1.8, 13.0, 0.55);
      }
    }

    const len = Math.hypot(dirX, dirZ) || 1;
    const kbScale = enemy.isBoss ? 0.28 : enemy.rivalIsCaptain ? 0.52 : 1.0;
    enemy.vel.x += (dirX / len) * knockback * kbScale;
    enemy.vel.z += (dirZ / len) * knockback * kbScale;

    const cfg = ELEMENT_CONFIGS[stance];
    const tierAccent = getTrickTierAccentHex(comboTier, cfg.colorHex);
    const sparkCount = 14 + (comboTier - 1) * 8;
    this.emitSparks(enemy.pos.x, enemy.pos.y + 2.0, enemy.pos.z, sparkCount, cfg.colorHex, 14 + comboTier * 2, 5.5);

    // Tier 2-4 Heavy Boosted Hit Sparks, Micro-Shockwave & Camera Shake!
    if (comboTier >= 2) {
      this.emitSparks(enemy.pos.x, enemy.pos.y + 2.1, enemy.pos.z, 8 + comboTier * 5, tierAccent, 17 + comboTier * 2, 7.5);
      ev.cameraShake = Math.max(ev.cameraShake, 0.22 + (comboTier - 1) * 0.16);
      if (comboTier >= 3) {
        this.spawnShockRing(
          enemy.pos.x,
          enemy.pos.y + 1.4,
          enemy.pos.z,
          tierAccent,
          0.7,
          comboTier >= 4 ? 7.4 : 5.2,
          0.34,
        );
      }
    }

    // Spawn Pooled 3D Floating Damage Number above struck enemy!
    this.spawnDamageNumber(enemy.pos, finalDmg, tierAccent, comboTier, damageMult, isStaggerBonus);

    ev.sfxHits += 1;
    ev.bindingDelta += enemy.isBoss ? 5 : 7;
    ev.squadSyncDelta += hitOrigin?.kind === 'squad' ? 6 : 4;
    ev.scoreDelta += finalDmg * 4;

    // Record simultaneous hit timestamps & trigger TeamComboPulse when player + squad strike together!
    if (enemy.hp > 0 && hitOrigin?.kind !== 'team_combo') {
      if (hitOrigin?.kind === 'squad') {
        const src = hitOrigin.source;
        const existing = enemy.recentSquadHits.find((h) => h.memberId === src.memberId);
        if (existing) {
          existing.time = this.combatClock;
          existing.pos.copy(src.pos);
          existing.element = src.element;
        } else {
          enemy.recentSquadHits.push({
            memberId: src.memberId,
            name: src.name,
            element: src.element,
            colorHex: src.colorHex,
            pos: src.pos.clone(),
            time: this.combatClock,
          });
        }
        this.triggerSynchronizedTeamCombo(enemy, finalDmg, comboTier, damageMult, ev);
      } else {
        enemy.lastPlayerHitTime = this.combatClock;
        enemy.lastPlayerHitElement = stance;
        if (hitOrigin?.kind === 'player') {
          enemy.lastPlayerHitPos.copy(hitOrigin.pos);
        } else {
          enemy.lastPlayerHitPos.set(enemy.pos.x - dirX, enemy.pos.y, enemy.pos.z - dirZ);
        }
        this.triggerSynchronizedTeamCombo(enemy, finalDmg, comboTier, damageMult, ev);
      }
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.dead = true;
      enemy.root.visible = false;
      if (enemy.rivalBike) {
        enemy.rivalBike.root.visible = false;
      }
      enemy.respawnTimer = enemy.isTrialEnemy || enemy.rivalCrewId ? 9999 : 22;
      ev.enemyKilled += 1;
      ev.scoreDelta += enemy.isBoss ? 3000 : enemy.rivalIsCaptain ? 1400 : enemy.rivalCrewId ? 850 : 350;
      ev.bindingDelta += enemy.isBoss ? 40 : enemy.rivalCrewId ? 18 : 14;
      ev.squadSyncDelta += enemy.rivalCrewId ? 18 : 10;
      this.enemiesDefeated += 1;
      this.spawnShockRing(enemy.pos.x, enemy.pos.y + 1.0, enemy.pos.z, cfg.colorHex, 1.0, enemy.isBoss ? 18 : 8.5, 0.55);
      this.emitSparks(enemy.pos.x, enemy.pos.y + 1.8, enemy.pos.z, enemy.isBoss ? 70 : 32, cfg.secondaryHex, 18, 9);
    }
  }

  private blankEvents(): CombatEvents {
    return {
      hitstopSec: 0,
      cameraShake: 0,
      scoreDelta: 0,
      bindingDelta: 0,
      squadSyncDelta: 0,
      playerHeal: 0,
      cooldownShaveSec: 0,
      playerDamageTaken: 0,
      enemyKilled: 0,
      waveClearedBanner: '',
      trialVictory: false,
      sfxHits: 0,
      sfxHeavyHit: false,
      surgeCollected: false,
      surgeLabel: '',
      bossStaggered: false,
      teamComboTriggered: null,
      rivalCrewDefeatedName: '',
    };
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerShieldActive: boolean,
    playerInvuln: boolean,
    inCavern: boolean,
    cameraPos: THREE.Vector3,
    playerRidingBike = false,
    trickPark?: WorldTrickPark,
  ): CombatEvents {
    const safeDt = Math.min(dt, 0.05);
    const ev = this.blankEvents();
    this.combatClock += safeDt;

    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer = Math.max(0, this.waveBannerTimer - safeDt);
      if (this.waveBannerTimer === 0) this.waveBanner = '';
    }
    if (this.stageBannerTimer > 0) {
      this.stageBannerTimer = Math.max(0, this.stageBannerTimer - safeDt);
      if (this.stageBannerTimer === 0) this.stageBanner = '';
    }
    if (this.teamComboCalloutTimer > 0) {
      this.teamComboCalloutTimer = Math.max(0, this.teamComboCalloutTimer - safeDt);
      if (this.teamComboCalloutTimer === 0) this.teamComboCallout = null;
    }

    // Update TeamComboPulse 3D converging arcs, burst particles & multiplier tags
    this.teamComboPulse.update(safeDt);

    // 0. Update Confined Boss Arena Boundary & Interactive Elemental Surge Nodes
    const bossLive = this.isBossEncounterActive();
    if (bossLive && !inCavern) {
      this.arenaBoundaryGroup.visible = true;
      this.arenaBoundaryMat.opacity = 0.16 + Math.sin(elapsed * 3.2) * 0.06;
      const boss = this.enemies.find((e) => e.isBoss && !e.dead);
      if (boss) {
        this.arenaBoundaryMat.color.set(ELEMENT_CONFIGS[boss.element].colorHex);
      }

      for (const node of this.surgeNodes) {
        node.root.visible = true;
        if (node.cooldown > 0) {
          node.cooldown = Math.max(0, node.cooldown - safeDt);
          node.crystal.visible = false;
          node.mat.emissiveIntensity = 0.25;
        } else {
          node.crystal.visible = true;
          node.crystal.rotation.y = elapsed * 2.2;
          node.crystal.position.y = 2.55 + Math.sin(elapsed * 3.6 + node.pos.x) * 0.35;
          node.ring.rotation.z = elapsed * 1.4;
          node.mat.emissiveIntensity = 1.6 + Math.sin(elapsed * 5.0) * 0.4;

          const distNode = Math.hypot(playerPos.x - node.pos.x, playerPos.z - node.pos.z);
          if (distNode < 4.0) {
            node.cooldown = 12.0;
            ev.surgeCollected = true;
            ev.surgeLabel = node.label;
            ev.bindingDelta += 18;
            ev.squadSyncDelta += 18;
            ev.scoreDelta += 450;
            ev.sfxHits += 1;
            const cfg = ELEMENT_CONFIGS[node.element];
            this.spawnShockRing(node.pos.x, node.pos.y - 1.8, node.pos.z, cfg.colorHex, 1.0, 12.0, 0.52);
            this.emitSparks(node.pos.x, node.pos.y, node.pos.z, 32, cfg.secondaryHex, 16, 8);
            this.stageBanner = `${node.label} ABSORBED · COOLDOWNS RESET & +18% FUSION`;
            this.stageBannerTimer = 2.8;
            if (boss) {
              boss.stagger = Math.min(boss.maxStagger, boss.stagger + 20);
            }
          }
        }
      }
    } else if (this.arenaBoundaryGroup.visible) {
      this.setBossArenaStageVisuals(false);
    }

    // 0B. Update 8 Scattered 3v3 Rival Biker Gangs & Urban Tournament Squads
    let activeCrew: RivalCrewState | null = null;
    if (!inCavern) {
      for (const crew of this.rivalCrews) {
        if (crew.disengageGrace > 0) {
          crew.disengageGrace = Math.max(0, crew.disengageGrace - safeDt);
        }
        if (crew.defeated) continue;

        if (crew.engaged && crew.spec.id === this.activeRivalCrewId) {
          activeCrew = crew;
          continue;
        }

        // Unengaged Rival Crew: patrol highways on Hover Bikes OR hold urban formation!
        crew.patrolPhase += safeDt * (crew.spec.kind === 'biker_gang' ? 0.48 : 0.25);
        let closestDist = Infinity;

        for (let i = 0; i < crew.members.length; i++) {
          const m = crew.members[i];
          if (m.dead) continue;

          if (crew.spec.kind === 'biker_gang' && m.rivalBike) {
            m.rivalMounted = true;
            const ang = crew.patrolPhase + i * 0.42;
            const radX = crew.spec.patrolRadius * (i === 0 ? 1.0 : 0.9);
            const radZ = crew.spec.patrolRadius * 0.68 * (i === 0 ? 1.0 : 1.06);
            const px = crew.center.x + Math.cos(ang) * radX;
            const pz = crew.center.z + Math.sin(ang) * radZ;
            const tx = -Math.sin(ang) * radX;
            const tz = Math.cos(ang) * radZ;
            const yaw = Math.atan2(-tx, -tz);
            const gy = groundHeightAt(px, pz);
            const hoverY = gy + 2.5 + Math.sin(elapsed * 2.6 + i * 1.4) * 0.35;

            m.pos.set(px, hoverY, pz);
            m.yaw = yaw;
            m.rivalBike.root.visible = true;
            m.rivalBike.root.position.set(px, hoverY, pz);
            m.rivalBike.root.rotation.set(0.04, yaw, -0.22);
            m.rivalBike.updateVisuals(elapsed, 0.72, false, Math.max(0.6, hoverY - gy), true);
            m.rivalBike.root.updateMatrixWorld(true);
            m.rivalBike.seatAnchor.getWorldPosition(_v1);
            m.rivalBike.seatAnchor.getWorldQuaternion(_quatTmp);
            m.root.position.copy(_v1);
            m.root.quaternion.copy(_quatTmp);
          } else {
            m.rivalMounted = false;
            const spread = i === 0 ? 0 : i === 1 ? -4.8 : 4.8;
            const back = i === 0 ? 0 : 3.2;
            const px = crew.center.x + spread;
            const pz = crew.center.z + back;
            const gy = groundHeightAt(px, pz) + 0.22;
            m.pos.set(px, gy, pz);
            m.yaw = Math.atan2(-(playerPos.x - px), -(playerPos.z - pz));
            m.root.position.copy(m.pos);
            m.root.rotation.set(0, m.yaw, 0);
          }

          m.hpBarGroup.visible = true;
          m.hpBarGroup.lookAt(cameraPos);
          const ratio = clamp(m.hp / m.maxHp, 0.001, 1);
          m.hpBarFill.scale.x = ratio;
          m.hpBarFill.position.x = -(1 - ratio) * 0.99;

          const dMem = Math.hypot(playerPos.x - m.pos.x, playerPos.z - m.pos.z);
          if (dMem < closestDist) closestDist = dMem;
        }

        // Pull-up auto-engage when riding or skating into a rival crew's territory!
        const distCenter = Math.hypot(playerPos.x - crew.center.x, playerPos.z - crew.center.z);
        if (
          !this.isAnyArenaEncounterActive() &&
          crew.disengageGrace <= 0 &&
          (distCenter < 25 || closestDist < 18)
        ) {
          this.engageRivalCrew(crew.spec.id);
          activeCrew = crew;
        }
      }

      // Active 3v3 Rival Arena Encounter Logic
      if (activeCrew) {
        this.rivalArenaGroup.visible = true;
        this.rivalArenaMat.opacity = 0.17 + Math.sin(elapsed * 3.6) * 0.06;

        const aliveMembers = activeCrew.members.filter((m) => !m.dead);
        if (aliveMembers.length === 0) {
          // 3v3 VICTORY!
          activeCrew.defeated = true;
          activeCrew.engaged = false;
          this.activeRivalCrewId = null;
          this.rivalArenaGroup.visible = false;
          this.rivalLinkLine.visible = false;
          for (const n of this.rivalSurgeNodes) n.root.visible = false;
          for (const m of activeCrew.members) {
            if (m.rivalBike) m.rivalBike.root.visible = false;
          }

          ev.rivalCrewDefeatedName = activeCrew.spec.name;
          ev.scoreDelta += 2400 * activeCrew.spec.tier;
          ev.bindingDelta += 35;
          ev.squadSyncDelta += 45;
          ev.playerHeal += 25;
          ev.waveClearedBanner = `${activeCrew.spec.name.toUpperCase()} DEFEATED`;
          this.waveBanner = `${activeCrew.spec.name.toUpperCase()} · 3V3 VICTORY`;
          this.waveBannerTimer = 3.2;
          this.stageBanner = `${activeCrew.spec.tierLabel} CREW CLEARED · +${2400 * activeCrew.spec.tier} PTS & +25 HP`;
          this.stageBannerTimer = 3.4;
          const cy = groundHeightAt(activeCrew.center.x, activeCrew.center.z) + 1.0;
          this.spawnShockRing(activeCrew.center.x, cy, activeCrew.center.z, activeCrew.spec.accentHex, 2.0, 28.0, 0.85);
          this.spawnShockRing(activeCrew.center.x, cy + 1.4, activeCrew.center.z, '#ffe08a', 1.4, 22.0, 0.72);
          this.emitSparks(activeCrew.center.x, cy + 1.6, activeCrew.center.z, 64, '#ffe08a', 22, 10);
        } else {
          // Portable Rival Arena Surge Nodes
          for (const node of this.rivalSurgeNodes) {
            node.root.visible = true;
            if (node.cooldown > 0) {
              node.cooldown = Math.max(0, node.cooldown - safeDt);
              node.crystal.visible = false;
              node.mat.emissiveIntensity = 0.25;
            } else {
              node.crystal.visible = true;
              node.crystal.rotation.y = elapsed * 2.4;
              node.crystal.position.y = 2.55 + Math.sin(elapsed * 3.8 + node.pos.x) * 0.35;
              node.ring.rotation.z = elapsed * 1.6;
              node.mat.emissiveIntensity = 1.65 + Math.sin(elapsed * 5.0) * 0.4;

              const distNode = Math.hypot(playerPos.x - node.pos.x, playerPos.z - node.pos.z);
              if (distNode < 4.8) {
                node.cooldown = 11.0;
                ev.surgeCollected = true;
                ev.surgeLabel = node.label;
                ev.bindingDelta += 14;
                ev.squadSyncDelta += 24;
                ev.scoreDelta += 450;
                ev.sfxHits += 1;
                this.spawnShockRing(node.pos.x, node.pos.y - 1.6, node.pos.z, '#ffe08a', 1.0, 11.0, 0.48);
                this.emitSparks(node.pos.x, node.pos.y, node.pos.z, 28, '#ffe08a', 16, 7);
                this.stageBanner = `${node.label} ABSORBED · +24% SQUAD SYNC & COOLDOWNS RESET`;
                this.stageBannerTimer = 2.6;
                const lead = aliveMembers[0];
                if (lead) lead.stagger = Math.min(lead.maxStagger, lead.stagger + 16);
              }
            }
          }

          // Biker Gangs match player's mode: 3v3 Hover-Bike Dogfight if riding, or dismount & park bikes on perimeter!
          if (activeCrew.spec.kind === 'biker_gang') {
            for (let i = 0; i < activeCrew.members.length; i++) {
              const m = activeCrew.members[i];
              if (m.dead || !m.rivalBike) continue;
              m.rivalMounted = playerRidingBike;
              if (!playerRidingBike) {
                // Park dark-chrome hover bike neatly around the 3v3 arena perimeter!
                const parkAng = (i / 3) * Math.PI * 2 + 0.5;
                const bx = activeCrew.center.x + Math.cos(parkAng) * 35;
                const bz = activeCrew.center.z + Math.sin(parkAng) * 35;
                const by = groundHeightAt(bx, bz) + 1.05 + Math.sin(elapsed * 2.4 + i) * 0.14;
                m.rivalBike.root.visible = true;
                m.rivalBike.root.position.set(bx, by, bz);
                m.rivalBike.root.rotation.set(0, Math.atan2(-(activeCrew.center.x - bx), -(activeCrew.center.z - bz)), 0);
                m.rivalBike.updateVisuals(elapsed, 0.12, false, 1.05, false);
              }
            }
          }

          // Telegraphed Crimson RIVAL LINK ATTACK (interruptible with Parry X / Guard Break B / Team Finisher G!)
          if (aliveMembers.length >= 2) {
            const linkA = aliveMembers[0];
            const linkB = aliveMembers[1];
            if (!activeCrew.linkAttackActive) {
              activeCrew.linkAttackCooldown -= safeDt;
              this.rivalLinkLine.visible = false;
              if (activeCrew.linkAttackCooldown <= 0) {
                activeCrew.linkAttackActive = true;
                activeCrew.linkAttackTimer = 2.6;
                this.stageBanner = `${activeCrew.spec.name.toUpperCase()} · RIVAL LINK INCOMING — PARRY (X) OR TEAM FINISHER (G)`;
                this.stageBannerTimer = 2.6;
              }
            } else {
              activeCrew.linkAttackTimer -= safeDt;
              this.rivalLinkPositions[0] = linkA.pos.x;
              this.rivalLinkPositions[1] = linkA.pos.y + 1.9;
              this.rivalLinkPositions[2] = linkA.pos.z;
              this.rivalLinkPositions[3] = linkB.pos.x;
              this.rivalLinkPositions[4] = linkB.pos.y + 1.9;
              this.rivalLinkPositions[5] = linkB.pos.z;
              (this.rivalLinkLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
              this.rivalLinkMat.opacity = 0.6 + Math.sin(elapsed * 24) * 0.35;
              this.rivalLinkLine.visible = true;

              if (activeCrew.linkAttackTimer <= 0) {
                activeCrew.linkAttackActive = false;
                activeCrew.linkAttackCooldown = 10.5;
                this.rivalLinkLine.visible = false;
                const linkDmg = 13 + activeCrew.spec.tier * 2;
                this.spawnShockRing(linkA.pos.x, linkA.pos.y + 0.5, linkA.pos.z, '#ef4444', 1.6, 22.0, 1.15, true, linkDmg);
                this.spawnShockRing(linkB.pos.x, linkB.pos.y + 0.5, linkB.pos.z, '#f97316', 1.6, 22.0, 1.15, true, linkDmg);
                this.emitSparks(linkA.pos.x, linkA.pos.y + 1.8, linkA.pos.z, 26, '#ef4444', 18, 8);
                this.emitSparks(linkB.pos.x, linkB.pos.y + 1.8, linkB.pos.z, 26, '#f97316', 18, 8);
                ev.cameraShake = Math.max(ev.cameraShake, 0.65);
              }
            }
          } else {
            activeCrew.linkAttackActive = false;
            this.rivalLinkLine.visible = false;
          }
        }
      } else if (this.rivalArenaGroup.visible) {
        this.rivalArenaGroup.visible = false;
        this.rivalLinkLine.visible = false;
        for (const n of this.rivalSurgeNodes) n.root.visible = false;
      }
    }

    // 1. Update melee arc slash fade
    if (this.slashTimer > 0) {
      this.slashTimer = Math.max(0, this.slashTimer - safeDt);
      const t = this.slashTimer / this.slashDuration;
      this.slashMat.opacity = t * 0.92;
      this.slashMesh.rotation.y += safeDt * 12;
      if (this.slashTimer <= 0) this.slashMesh.visible = false;
    }

    // 2. Update Ledger Pillars
    for (const p of this.ledgerPillars) {
      if (p.timer > 0) {
        p.timer -= safeDt;
        const s = clamp(p.timer * 3.5, 0.01, 1);
        p.mesh.scale.set(1, s, 1);
        if (p.timer <= 0) p.mesh.visible = false;
      }
    }

    // 3. Update Pooled Particles
    let anyParticles = false;
    const posAttr = this.particleGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.pLife[i] <= 0) continue;
      anyParticles = true;
      this.pLife[i] -= safeDt;
      const i3 = i * 3;
      if (this.pLife[i] <= 0) {
        this.pPos[i3 + 1] = -9999;
        continue;
      }
      this.pVel[i3 + 1] -= 18 * safeDt;
      this.pPos[i3] += this.pVel[i3] * safeDt;
      this.pPos[i3 + 1] += this.pVel[i3 + 1] * safeDt;
      this.pPos[i3 + 2] += this.pVel[i3 + 2] * safeDt;
    }
    if (anyParticles) posAttr.needsUpdate = true;

    // 4. Update Pooled Shockwave Rings (including boss jumpable ground waves!)
    for (const r of this.rings) {
      if (!r.active) continue;
      r.age += safeDt;
      const t = clamp(r.age / r.duration, 0, 1);
      const curR = THREE.MathUtils.lerp(r.startScale, r.endScale, 1 - Math.pow(1 - t, 2));
      r.mesh.scale.set(curR, 1 + t * 0.8, curR);
      r.mat.opacity = (1 - t) * 0.88;

      if (r.damagesPlayer && !r.hitPlayerAlready && !inCavern && !playerInvuln) {
        const distXZ = Math.hypot(playerPos.x - r.mesh.position.x, playerPos.z - r.mesh.position.z);
        const dy = playerPos.y - r.mesh.position.y;
        // Players can JUMP or RAIL-GRIND right over the expanding boss shockwave!
        if (Math.abs(distXZ - curR) < 1.65 && dy < 1.75 && dy > -1.2) {
          r.hitPlayerAlready = true;
          const dmg = playerShieldActive ? Math.round(r.damage * 0.35) : r.damage;
          ev.playerDamageTaken += dmg;
          ev.cameraShake = Math.max(ev.cameraShake, 0.55);
        }
      }

      if (r.age >= r.duration) {
        r.active = false;
        r.mesh.visible = false;
      }
    }

    // 5. Update Pooled Projectiles
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.age += safeDt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      // Homing steering for Dante's AI seekers & squad hover-bike bolts
      if (p.fromPlayer && p.homing) {
        let bestEnemy: CombatEnemy | null = null;
        let bestD = 38;
        for (const e of this.enemies) {
          if (e.dead) continue;
          const d = p.pos.distanceTo(e.pos);
          if (d < bestD) {
            bestD = d;
            bestEnemy = e;
          }
        }
        if (bestEnemy) {
          _v1.set(bestEnemy.pos.x, bestEnemy.pos.y + 1.8, bestEnemy.pos.z).sub(p.pos).normalize();
          const speed = p.vel.length();
          p.vel.lerp(_v1.multiplyScalar(speed), 1 - Math.exp(-7.5 * safeDt));
        }
      }

      p.pos.addScaledVector(p.vel, safeDt);
      p.mesh.position.copy(p.pos);
      if (p.vel.lengthSq() > 0.01) {
        _v3.copy(p.pos).add(p.vel);
        p.mesh.lookAt(_v3);
      }
      p.coreMesh.rotation.y += safeDt * 9;
      p.coreMesh.rotation.x += safeDt * 7;

      // High-visibility proximity Parry Flare for incoming enemy projectiles
      if (!p.fromPlayer) {
        const distToPlayer = p.pos.distanceTo(playerPos);
        const inParryWindow = distToPlayer <= 11.2;
        p.haloMesh.visible = true;
        p.haloMesh.rotation.z += safeDt * (inParryWindow ? 12 : 4.5);
        if (inParryWindow) {
          p.haloMat.color.set('#fff099');
          p.mat.color.set('#ffe08a');
          const pulse = 1.28 + Math.sin(p.age * 28) * 0.22;
          p.haloMesh.scale.setScalar(pulse);
        } else {
          p.haloMat.color.set('#ff3b5c');
          p.mat.color.set('#ff5270');
          p.haloMesh.scale.setScalar(1.0);
        }
      }

      if (p.fromPlayer) {
        for (const e of this.enemies) {
          if (e.dead) continue;
          const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
          if (d < p.radius + e.radius && Math.abs(e.pos.y + 1.6 - p.pos.y) < 4.2) {
            if (p.slowTarget) e.slowTimer = 3.8;
            this.damageEnemy(
              e,
              p.damage,
              p.vel.x,
              p.vel.z,
              9,
              p.element,
              ev,
              10,
              p.comboTier,
              p.damageMult,
              p.squadSource ? { kind: 'squad', source: p.squadSource } : { kind: 'player', pos: playerPos },
            );
            p.active = false;
            p.mesh.visible = false;
            break;
          }
        }
      } else if (!inCavern && !playerInvuln) {
        const d = Math.hypot(playerPos.x - p.pos.x, playerPos.z - p.pos.z);
        if (d < p.radius + 1.05 && Math.abs(playerPos.y + 1.1 - p.pos.y) < 2.6) {
          const dmg = playerShieldActive ? Math.round(p.damage * 0.35) : p.damage;
          ev.playerDamageTaken += dmg;
          ev.cameraShake = Math.max(ev.cameraShake, 0.45);
          this.emitSparks(playerPos.x, playerPos.y + 1.2, playerPos.z, 12, '#ef4444', 12, 4);
          p.active = false;
          p.mesh.visible = false;
        }
      }
    }

    // 5B. Update Pooled 3D Floating Damage Numbers
    for (let i = 0; i < this.damageNumbers.length; i++) {
      const dn = this.damageNumbers[i];
      if (!dn.active) continue;
      dn.age += safeDt;
      if (dn.age >= dn.duration) {
        dn.active = false;
        dn.sprite.visible = false;
        continue;
      }
      const t = dn.age / dn.duration;
      dn.vel.y = THREE.MathUtils.damp(dn.vel.y, 0.8, 3.2, safeDt);
      dn.pos.addScaledVector(dn.vel, safeDt);
      dn.sprite.position.copy(dn.pos);
      const pop = t < 0.14 ? 0.65 + (t / 0.14) * 0.55 : t < 0.28 ? 1.2 - ((t - 0.14) / 0.14) * 0.2 : 1.0;
      dn.sprite.scale.set(dn.baseScaleX * pop, dn.baseScaleY * pop, 1);
      dn.mat.opacity = t > 0.62 ? 1 - (t - 0.62) / 0.38 : 1;
    }

    // 6. Update Enemies & AI Telegraphs
    if (!inCavern) {
      for (const e of this.enemies) {
        if (e.teamComboCooldown > 0) {
          e.teamComboCooldown = Math.max(0, e.teamComboCooldown - safeDt);
        }
        if (e.dead) {
          if (!e.isTrialEnemy && !e.rivalCrewId) {
            e.respawnTimer -= safeDt;
            if (e.respawnTimer <= 0) {
              e.dead = false;
              e.hp = e.maxHp;
              e.pos.copy(e.homePos);
              e.root.position.copy(e.pos);
              e.root.visible = true;
            }
          }
          continue;
        }

        // Unengaged Rival Crew members are animated smoothly in Section 0B above
        if (e.rivalCrewId && e.rivalCrewId !== this.activeRivalCrewId) {
          continue;
        }

        // Hit flash & status timers
        if (e.hitFlashTimer > 0) {
          e.hitFlashTimer = Math.max(0, e.hitFlashTimer - safeDt);
          e.bodyMat.emissive.set(e.hitFlashTimer > 0 ? '#ffffff' : '#000000');
          e.bodyMat.emissiveIntensity = e.hitFlashTimer > 0 ? 1.6 : 0;
        }
        if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - safeDt);
        if (e.staggerTimer > 0) e.staggerTimer = Math.max(0, e.staggerTimer - safeDt);
        if (e.railRegrabCooldown > 0) e.railRegrabCooldown = Math.max(0, e.railRegrabCooldown - safeDt);
        if (e.wallRegrabCooldown > 0) e.wallRegrabCooldown = Math.max(0, e.wallRegrabCooldown - safeDt);

        // Knock staggered enemy off rails or walls cleanly
        if (e.staggerTimer > 0 && (e.grindingRailIdx >= 0 || e.wallRiding)) {
          e.grindingRailIdx = -1;
          e.wallRiding = false;
          e.railRegrabCooldown = 1.6;
          e.wallRegrabCooldown = 1.6;
        }

        // Boss cycles regional elemental affinity every 9 seconds
        if (e.isBoss) {
          e.phaseTimer += safeDt;
          if (e.phaseTimer > 9.0) {
            e.phaseTimer = 0;
            const cycle: ElementStanceId[] = ['fire_ai', 'water_nano', 'earth_chain', 'air_quantum'];
            const nextIdx = (cycle.indexOf(e.element) + 1) % cycle.length;
            e.element = cycle[nextIdx];
            const cfg = ELEMENT_CONFIGS[e.element];
            e.coreMat.color.set(cfg.secondaryHex);
            e.coreMat.emissive.set(cfg.colorHex);
            this.spawnShockRing(e.pos.x, e.pos.y + 1.2, e.pos.z, cfg.colorHex, 1.5, 11, 0.5);
          }
        }

        const dx = playerPos.x - e.pos.x;
        const dz = playerPos.z - e.pos.z;
        const distPlayer = Math.hypot(dx, dz);
        const aggroRange = e.isTrialEnemy || e.rivalCrewId ? 90 : 52;
        const speedMul = e.slowTimer > 0 ? 0.52 : 1.0;

        // Damp velocity (knockback + dash)
        e.vel.x = THREE.MathUtils.damp(e.vel.x, 0, 5.2, safeDt);
        e.vel.z = THREE.MathUtils.damp(e.vel.z, 0, 5.2, safeDt);

        // =====================================================================
        // ENEMY PARKOUR: RAIL GRINDING & WALL-RIDING (Agile Constructs & Rivals!)
        // =====================================================================
        let enemyOnParkour = false;
        if (e.canParkour && !e.isBoss && !e.rivalMounted && trickPark && distPlayer < aggroRange && e.staggerTimer <= 0) {
          // A. Currently Grinding a Rail
          if (e.grindingRailIdx >= 0) {
            enemyOnParkour = true;
            e.grindTimer += safeDt;
            const targetSpd = (e.rivalCrewId ? 23.5 : 21.0) * speedMul;
            e.grindSpeed = THREE.MathUtils.damp(e.grindSpeed, targetSpd, 4.5, safeDt);
            e.grindDist += e.grindDir * e.grindSpeed * safeDt;

            const sample = trickPark.sampleRail(e.grindingRailIdx, e.grindDist, _parkourRailPos, _parkourRailTan);
            e.grindDist = sample.wrappedDist;
            e.pos.set(_parkourRailPos.x, _parkourRailPos.y + 0.16, _parkourRailPos.z);

            const dirX = _parkourRailTan.x * e.grindDir;
            const dirZ = _parkourRailTan.z * e.grindDir;
            e.yaw = Math.atan2(-dirX, -dirZ);

            e.parkourSparkTimer -= safeDt;
            if (e.parkourSparkTimer <= 0) {
              e.parkourSparkTimer = 0.095;
              this.emitSparks(e.pos.x, e.pos.y + 0.08, e.pos.z, 4, ELEMENT_CONFIGS[e.element].colorHex, 8, 3.4);
            }

            // Fire ranged bolts while grinding!
            e.attackCooldown -= safeDt * speedMul;
            if (e.attackCooldown <= 0 && distPlayer < 34) {
              e.attackCooldown = 2.4;
              this.executeEnemyAttack(e, playerPos, dx, dz, distPlayer, playerShieldActive, playerInvuln, ev);
            }

            if (sample.reachedEnd || e.grindTimer > 3.1 || distPlayer > 44) {
              e.grindingRailIdx = -1;
              e.railRegrabCooldown = 2.6;
              e.vel.x = dirX * 14;
              e.vel.z = dirZ * 14;
              this.emitSparks(e.pos.x, e.pos.y + 0.3, e.pos.z, 10, ELEMENT_CONFIGS[e.element].secondaryHex, 12, 5);
            }
          }
          // B. Currently Wall-Riding a Billboard / Parkour Wall
          else if (e.wallRiding) {
            enemyOnParkour = true;
            e.wallRideTimer += safeDt;
            const wallSpd = (e.rivalCrewId ? 22.0 : 19.5) * speedMul;
            const moveX = e.wallTangent.x * e.wallMoveSign;
            const moveZ = e.wallTangent.z * e.wallMoveSign;
            e.pos.x += moveX * wallSpd * safeDt;
            e.pos.z += moveZ * wallSpd * safeDt;
            e.pos.y += Math.max(-0.8, 1.8 - e.wallRideTimer * 2.0) * safeDt;
            e.yaw = Math.atan2(-moveX, -moveZ);

            e.parkourSparkTimer -= safeDt;
            if (e.parkourSparkTimer <= 0) {
              e.parkourSparkTimer = 0.095;
              this.emitSparks(e.pos.x, e.pos.y + 0.65, e.pos.z, 4, e.wallColor, 8, 3.2);
            }

            const stillOnWall = trickPark.findWallRideSurface(e.pos, 3.0);
            if (!stillOnWall || e.wallRideTimer > 1.45) {
              e.wallRiding = false;
              e.wallRegrabCooldown = 2.8;
              e.vel.x = e.wallNormal.x * 15 + moveX * 12;
              e.vel.z = e.wallNormal.z * 15 + moveZ * 12;
              this.emitSparks(e.pos.x, e.pos.y + 0.8, e.pos.z, 12, e.wallColor, 13, 6);
            }
          }
          // C. Opportunistically Snap onto Nearby Grind Rail or Wall-Ride Surface during Combat!
          else if (e.windupTimer <= 0 && distPlayer > 6.5) {
            if (e.railRegrabCooldown <= 0) {
              const railHit = trickPark.findNearestRail(e.pos, 3.8);
              if (railHit) {
                e.grindingRailIdx = railHit.railIndex;
                e.grindDist = railHit.distAlong;
                const toPlayerDot = dx * railHit.tangent.x + dz * railHit.tangent.z;
                e.grindDir = toPlayerDot >= 0 ? 1 : -1;
                e.grindSpeed = 22.0;
                e.grindTimer = 0;
                e.pos.set(railHit.point.x, railHit.point.y + 0.16, railHit.point.z);
                this.emitSparks(railHit.point.x, railHit.point.y, railHit.point.z, 10, railHit.rail.color, 11, 4);
                enemyOnParkour = true;
              }
            }
            if (!enemyOnParkour && e.wallRegrabCooldown <= 0) {
              const wallHit = trickPark.findWallRideSurface(e.pos, 2.9);
              if (wallHit) {
                e.wallRiding = true;
                e.wallRideTimer = 0;
                e.wallNormal.copy(wallHit.normal);
                e.wallTangent.copy(wallHit.tangent);
                e.wallColor = wallHit.color;
                const tanDot = dx * wallHit.tangent.x + dz * wallHit.tangent.z;
                e.wallMoveSign = tanDot >= 0 ? 1 : -1;
                e.pos.set(wallHit.point.x, Math.max(e.pos.y, wallHit.point.y + 1.4), wallHit.point.z);
                this.emitSparks(e.pos.x, e.pos.y + 0.7, e.pos.z, 10, wallHit.color, 11, 4);
                enemyOnParkour = true;
              }
            }
          }
        }

        if (!enemyOnParkour && distPlayer < aggroRange && e.staggerTimer <= 0) {
          const desiredYaw = Math.atan2(-dx, -dz);
          const diff = Math.atan2(Math.sin(desiredYaw - e.yaw), Math.cos(desiredYaw - e.yaw));
          e.yaw += diff * (1 - Math.exp(-6 * safeDt));

          // Approach / orbit behavior when not winding up
          if (e.windupTimer <= 0) {
            const preferredDist = e.rivalMounted
              ? 18
              : e.archetype === 'hive_drone' || e.archetype === 'phase_weaver'
                ? 14
                : e.isBoss
                  ? 12
                  : e.rivalCrewId
                    ? e.rivalSlotIndex === 0
                      ? 8.5
                      : 11.5
                    : 5.5;
            const moveSpd =
              (e.rivalMounted
                ? 22.0
                : e.isBoss
                  ? 7.5
                  : e.rivalCrewId
                    ? 11.4
                    : e.archetype === 'ledger_warden'
                      ? 6.5
                      : 10.2) * speedMul;
            const orbitDir = e.rivalSlotIndex === 1 ? -1 : 1;
            if (distPlayer > preferredDist + 1.8) {
              e.pos.x += (dx / distPlayer) * moveSpd * safeDt;
              e.pos.z += (dz / distPlayer) * moveSpd * safeDt;
            } else if (distPlayer < preferredDist - 2.2) {
              e.pos.x += (-dz / distPlayer) * moveSpd * 0.72 * orbitDir * safeDt;
              e.pos.z += (dx / distPlayer) * moveSpd * 0.72 * orbitDir * safeDt;
            } else if (e.rivalCrewId) {
              // Active 3v3 flank weaving around the player
              e.pos.x += (-dz / Math.max(1, distPlayer)) * moveSpd * 0.55 * orbitDir * safeDt;
              e.pos.z += (dx / Math.max(1, distPlayer)) * moveSpd * 0.55 * orbitDir * safeDt;
            }

            e.attackCooldown -= safeDt * speedMul;
            if (e.attackCooldown <= 0 && distPlayer < (e.isBoss || e.rivalMounted ? 42 : 28)) {
              e.windupTimer = e.windupDuration;
              e.telegraphMesh.visible = true;
            }
          } else {
            // Visible telegraph windup!
            e.windupTimer -= safeDt;
            const wProg = 1 - clamp(e.windupTimer / e.windupDuration, 0, 1);
            const scale = (e.isBoss ? 2.0 : 1.2) + wProg * (e.windupType === 'slam' ? 5.0 : 2.6);
            e.telegraphMesh.scale.set(scale, scale, 1);
            e.telegraphMat.opacity = 0.25 + wProg * 0.68;

            if (e.windupTimer <= 0) {
              e.telegraphMesh.visible = false;
              e.attackCooldown = e.isBoss ? 2.4 : e.rivalCrewId ? 2.3 + this.rand() * 1.0 : 2.2 + this.rand() * 1.1;
              this.executeEnemyAttack(e, playerPos, dx, dz, distPlayer, playerShieldActive, playerInvuln, ev);
            }
          }
        } else if (!enemyOnParkour) {
          e.telegraphMesh.visible = false;
          e.windupTimer = 0;
        }

        if (!enemyOnParkour) {
          e.pos.x += e.vel.x * safeDt;
          e.pos.z += e.vel.z * safeDt;
        }

        // Keep trial enemies inside 104m Grand Arena bowl OR engaged rivals inside 44m 3v3 arena
        if (e.isTrialEnemy && !enemyOnParkour) {
          const rCol = Math.hypot(e.pos.x, e.pos.z);
          if (rCol > 48.0) {
            e.pos.x = (e.pos.x / rCol) * 48.0;
            e.pos.z = (e.pos.z / rCol) * 48.0;
          }
        } else if (e.rivalCrewId && activeCrew && e.rivalCrewId === activeCrew.spec.id && !enemyOnParkour) {
          const rx = e.pos.x - activeCrew.center.x;
          const rz = e.pos.z - activeCrew.center.z;
          const rr = Math.hypot(rx, rz);
          if (rr > 41.0) {
            e.pos.x = activeCrew.center.x + (rx / rr) * 41.0;
            e.pos.z = activeCrew.center.z + (rz / rr) * 41.0;
          }
        }

        const gy = groundHeightAt(e.pos.x, e.pos.z) + 0.22;
        if (e.rivalCrewId && e.rivalMounted && e.rivalBike) {
          const targetHoverY = Math.max(gy + 2.8, Math.min(gy + 11.5, playerPos.y + 0.8 + e.rivalSlotIndex * 0.7));
          e.pos.y = THREE.MathUtils.damp(e.pos.y, targetHoverY, 4.5, safeDt);
          e.rivalBike.root.visible = true;
          e.rivalBike.root.position.set(e.pos.x, e.pos.y + Math.sin(elapsed * 3.6 + e.id) * 0.25, e.pos.z);
          e.rivalBike.root.rotation.set(0.06, e.yaw, e.rivalSlotIndex === 1 ? 0.24 : -0.24);
          e.rivalBike.updateVisuals(elapsed, 0.85, e.windupTimer > 0, Math.max(0.6, e.pos.y - gy), true);
          e.rivalBike.root.updateMatrixWorld(true);
          e.rivalBike.seatAnchor.getWorldPosition(_v1);
          e.rivalBike.seatAnchor.getWorldQuaternion(_quatTmp);
          e.root.position.copy(_v1);
          e.root.quaternion.copy(_quatTmp);
        } else if (enemyOnParkour) {
          e.root.position.copy(e.pos);
          e.root.rotation.set(
            e.grindingRailIdx >= 0 ? -0.14 : 0,
            e.yaw,
            e.wallRiding ? e.wallMoveSign * 0.56 : 0,
          );
        } else {
          e.pos.y = gy;
          e.root.position.set(
            e.pos.x,
            e.pos.y + (e.archetype === 'hive_drone' || e.archetype === 'phase_weaver' ? Math.sin(elapsed * 3.2 + e.id) * 0.35 : 0),
            e.pos.z,
          );
          e.root.rotation.set(0, e.yaw, 0);
        }

        // Update HP bar orientation & fill (hidden for engaged 3v3 rivals because BossArenaMode HUD shows their bars!)
        if (!e.isBoss) {
          const hideInHud = e.rivalCrewId !== null && e.rivalCrewId === this.activeRivalCrewId;
          e.hpBarGroup.visible = !hideInHud;
          if (!hideInHud) {
            e.hpBarGroup.lookAt(cameraPos);
            const ratio = clamp(e.hp / e.maxHp, 0.001, 1);
            e.hpBarFill.scale.x = ratio;
            e.hpBarFill.position.x = -(1 - ratio) * 0.99;
          }
        }
      }
    }

    // 7. Advance Colosseum 5-Wave Trial OR Standalone Confined Boss Duel Progression
    if (this.bossDuelActive) {
      this.trialElapsedSec += safeDt;
      if (!this.isBossEncounterActive()) {
        this.bossDuelActive = false;
        this.setBossArenaStageVisuals(false);
        ev.trialVictory = true;
        ev.waveClearedBanner = 'RESONANCE COLOSSUS DEFEATED';
      }
    } else if (this.trialActive) {
      this.trialElapsedSec += safeDt;
      const alive = this.getTrialEnemiesRemaining();
      if (alive === 0) {
        if (this.waveIndex >= this.totalWaves) {
          this.trialActive = false;
          this.setBossArenaStageVisuals(false);
          ev.trialVictory = true;
          ev.waveClearedBanner = 'COLOSSEUM CONVERGENCE VICTORY';
        } else {
          if (this.betweenWaveTimer <= 0) {
            this.betweenWaveTimer = 2.0;
            this.waveBanner = `WAVE ${this.waveIndex} CLEARED`;
            this.waveBannerTimer = 1.9;
            ev.waveClearedBanner = this.waveBanner;
          } else {
            this.betweenWaveTimer -= safeDt;
            if (this.betweenWaveTimer <= 0) {
              this.waveIndex += 1;
              this.spawnWave(this.waveIndex);
            }
          }
        }
      }
    }

    return ev;
  }

  private executeEnemyAttack(
    e: CombatEnemy,
    playerPos: THREE.Vector3,
    dx: number,
    dz: number,
    distPlayer: number,
    playerShieldActive: boolean,
    playerInvuln: boolean,
    ev: CombatEvents,
  ): void {
    const cfg = ELEMENT_CONFIGS[e.element];
    const invD = distPlayer > 0.05 ? 1 / distPlayer : 1;

    if (e.windupType === 'ring_wave') {
      // Boss expanding shockwave ring (player can jump or grind rails over it!) + 3 elemental bolts
      this.spawnShockRing(e.pos.x, e.pos.y + 0.45, e.pos.z, cfg.colorHex, 2.2, 33.0, 1.55, true, 18);
      for (let i = -1; i <= 1; i++) {
        const ang = i * 0.28;
        const bx = (dx * invD) * Math.cos(ang) - (dz * invD) * Math.sin(ang);
        const bz = (dx * invD) * Math.sin(ang) + (dz * invD) * Math.cos(ang);
        this.spawnProjectile({
          fromPlayer: false,
          element: e.element,
          pos: new THREE.Vector3(e.pos.x, e.pos.y + 3.2, e.pos.z),
          vel: new THREE.Vector3(bx * 18.0, -0.65, bz * 18.0),
          damage: 14,
          radius: 1.35,
          colorHex: cfg.colorHex,
          maxAge: 3.1,
        });
      }
      ev.cameraShake = Math.max(ev.cameraShake, 0.5);
    } else if (e.windupType === 'slam') {
      // Heavy ground shockwave ring (jumpable!)
      this.spawnShockRing(e.pos.x, e.pos.y + 0.35, e.pos.z, cfg.colorHex, 1.4, 11.5, 0.72, true, 16);
      this.emitSparks(e.pos.x, e.pos.y + 0.8, e.pos.z, 18, cfg.colorHex, 12, 6);
    } else if (e.windupType === 'dash') {
      // Fast forward dash strike
      e.vel.x = (dx * invD) * 28;
      e.vel.z = (dz * invD) * 28;
      if (!playerInvuln && distPlayer < 7.2 && Math.abs(playerPos.y - e.pos.y) < 2.6) {
        ev.playerDamageTaken += playerShieldActive ? 5 : 13;
        ev.cameraShake = Math.max(ev.cameraShake, 0.4);
      }
    } else {
      // Ranged elemental bolt (calibrated speed + high-vis trail for clean dodge/parry reads)
      _v2.set(dx * invD * 18.5, (playerPos.y + 1.05 - (e.pos.y + 2.0)) * 0.5, dz * invD * 18.5);
      this.spawnProjectile({
        fromPlayer: false,
        element: e.element,
        pos: new THREE.Vector3(e.pos.x, e.pos.y + 2.0, e.pos.z),
        vel: _v2.clone(),
        damage: 11,
        radius: 1.2,
        colorHex: cfg.colorHex,
        maxAge: 3.0,
      });
    }
  }
}
