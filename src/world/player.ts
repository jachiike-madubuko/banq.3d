import * as THREE from 'three';
import { ColliderRegistry } from './colliders';
import {
  CHARACTER_CONFIGS,
  CharacterId,
  ELEMENT_CONFIGS,
  ElementStanceId,
  getTrickTier,
  RideState,
  TrickTier,
} from './combatTypes';
import { buildFighterRig, FighterRig, tryAttachDropInGlb } from './fighterModels';
import { HoverBikeMesh } from './hoverBike';
import { clamp } from './noise';
import { PainterlyUniforms } from './painterly';
import {
  MYCELIUM_CAVERN_CENTER,
  MYCELIUM_CAVERN_RADIUS,
  RavePulseEnvelope,
} from './regions/myceliumRave';
import { groundHeightAt, WATER_LEVEL, WORLD_PLAYABLE_RADIUS } from './terrain';
import { ProceduralTextures } from './textures';
import {
  createEmptySentenceSteps,
  DEFAULT_TRAVERSAL_ASSISTS,
  GuideSurfaceClass,
  inferVerticalLayer,
  LandingGrade,
  LAYER_LABELS,
  MovementSentenceWord,
  SENTENCE_WORD_ORDER,
  TRAVERSAL_TUNING,
  TraversalAssistsState,
  VerticalLayer,
} from './traversalTuning';
import { WorldTrickPark } from './trickPark';

export type CameraMode = 'third-person' | 'free-cam';

export interface PlayerTraversalSync {
  rideState: RideState;
  grindingRailIdx: number;
  grindDist: number;
  grindDir: number;
  grindSpeed: number;
  wallRiding: boolean;
  wallSurfaceId: string;
  wallMoveSign: number;
  wallColor: string;
  wallNormal: THREE.Vector3;
  wallTangent: THREE.Vector3;
  // Hover Bike squadron formation & aerial trick sync
  ridingBike: boolean;
  bikePos: THREE.Vector3;
  bikeYaw: number;
  bikeVel: THREE.Vector3;
  bikeBank: number;
  bikePitch: number;
  bikeBoosting: boolean;
  bikeTrickTimer: number;
  bikeTrickDuration: number;
  bikeTrickStyle: FlipStyle;
  bikeTrickTurns: number;
  bikeTrickDir: number;
}

export interface PlayerActionCallbacks {
  onStateChange?: () => void;
  onInteract?: () => void;
  onPrimaryAttack?: (isAirborne: boolean) => void;
  onHoverBikeFire?: () => void;
  onTechSkill?: () => void;
  onHeavyBreak?: (isAirborne: boolean) => void;
  onDodgeParry?: () => void;
  onToggleLockOn?: () => void;
  onCycleLockTarget?: () => void;
  onFusionOverdrive?: () => void;
  onCharacterSwitch?: (next: CharacterId) => void;
  onElementSwitch?: (next: ElementStanceId) => void;
  onStartTrial?: () => void;
  onStartBossDuel?: () => void;
  onEmitSparks?: (x: number, y: number, z: number, count: number, colorHex: string, speed?: number) => void;
  onOlliePop?: (isInlineSkates: boolean) => void;
  onRailSnap?: () => void;
  onGrindSpark?: (pitchBoost: number, surfaceClass?: GuideSurfaceClass) => void;
  onWallJump?: () => void;
  onRailOrWallBoost?: (kind: 'rail' | 'wall', trickLabel: string) => void;
  onTrickScored?: (label: string, points: number, multiplier: number) => void;
  onComboBanked?: (bankedPoints: number, bindingGain: number) => void;
  onLandingGrade?: (grade: LandingGrade) => void;
  onSentenceComplete?: (bonusPoints: number) => void;
  onVehicleBounce?: (label: string) => void;
}

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _seatWorldPos = new THREE.Vector3();
const _seatWorldQuat = new THREE.Quaternion();
const _railPos = new THREE.Vector3();
const _railTan = new THREE.Vector3();

type FlipStyle = 'board' | 'backflip' | 'spin' | 'corkscrew' | 'double_backflip';

interface TrickSpec {
  label: string;
  points: number;
  style: FlipStyle;
  turns: number;
  duration: number;
}

const DANTE_AIR_TIERS: Record<TrickTier, TrickSpec[]> = {
  1: [
    { label: 'KICKFLIP', points: 190, style: 'board', turns: 1, duration: 0.42 },
    { label: 'HEELFLIP', points: 200, style: 'board', turns: 1, duration: 0.42 },
    { label: 'OLLIE 180', points: 210, style: 'spin', turns: 0.5, duration: 0.4 },
  ],
  2: [
    { label: 'BACKFLIP', points: 310, style: 'backflip', turns: 1, duration: 0.48 },
    { label: '360 SHUVIT', points: 320, style: 'spin', turns: 1, duration: 0.46 },
    { label: 'INDY 360', points: 340, style: 'spin', turns: 1, duration: 0.46 },
  ],
  3: [
    { label: 'MISTY FLIP 540', points: 460, style: 'corkscrew', turns: 1.5, duration: 0.54 },
    { label: '540 HARDFLIP', points: 480, style: 'spin', turns: 1.5, duration: 0.52 },
    { label: 'RODEO BACKFLIP', points: 500, style: 'corkscrew', turns: 1.5, duration: 0.54 },
  ],
  4: [
    { label: '720 CORKSCREW', points: 680, style: 'corkscrew', turns: 2, duration: 0.62 },
    { label: 'DOUBLE BACKFLIP', points: 720, style: 'double_backflip', turns: 2, duration: 0.62 },
    { label: 'QUANTUM 900', points: 780, style: 'corkscrew', turns: 2.5, duration: 0.66 },
  ],
};

const ZEFERRA_AIR_TIERS: Record<TrickTier, TrickSpec[]> = {
  1: [
    { label: 'AIR 180', points: 190, style: 'spin', turns: 0.5, duration: 0.4 },
    { label: 'MUTE GRAB', points: 200, style: 'spin', turns: 0.5, duration: 0.42 },
    { label: 'SAFETY GRAB', points: 210, style: 'spin', turns: 1, duration: 0.42 },
  ],
  2: [
    { label: 'KINETIC BACKFLIP', points: 320, style: 'backflip', turns: 1, duration: 0.48 },
    { label: 'AIR 360 SPIN', points: 330, style: 'spin', turns: 1, duration: 0.46 },
    { label: 'UNITY 360', points: 340, style: 'spin', turns: 1, duration: 0.46 },
  ],
  3: [
    { label: 'MISTY FLIP 540', points: 470, style: 'corkscrew', turns: 1.5, duration: 0.54 },
    { label: 'PHASE BIO 540', points: 490, style: 'corkscrew', turns: 1.5, duration: 0.54 },
    { label: 'VORTEX BACKFLIP', points: 510, style: 'backflip', turns: 1.5, duration: 0.54 },
  ],
  4: [
    { label: '720 CORKSCREW', points: 690, style: 'corkscrew', turns: 2, duration: 0.62 },
    { label: 'DOUBLE BACKFLIP', points: 730, style: 'double_backflip', turns: 2, duration: 0.62 },
    { label: 'QUANTUM 900', points: 790, style: 'corkscrew', turns: 2.5, duration: 0.66 },
  ],
};

const DANTE_GRIND_TRICKS = ['50-50 GRIND', 'BOARDSLIDE', 'NOSEGRIND', 'CROOKED GRIND'];
const ZEFERRA_GRIND_TRICKS = ['SOUL GRIND', 'ROYAL GRIND', 'ACID GRIND', 'TORQUE SLIDE'];

const RAIL_EXIT_TIERS: Record<TrickTier, TrickSpec> = {
  1: { label: 'RAIL OLLIE BOOST', points: 240, style: 'board', turns: 1, duration: 0.44 },
  2: { label: 'RAIL BACKFLIP BOOST', points: 360, style: 'backflip', turns: 1, duration: 0.5 },
  3: { label: 'RAIL 540 MISTY LAUNCH', points: 520, style: 'corkscrew', turns: 1.5, duration: 0.56 },
  4: { label: '720 SUPERNOVA RAIL LAUNCH', points: 740, style: 'double_backflip', turns: 2, duration: 0.64 },
};

const BIKE_AIR_TIERS: Record<TrickTier, TrickSpec[]> = {
  1: [
    { label: 'AERO BARREL ROLL', points: 220, style: 'board', turns: 1, duration: 0.46 },
    { label: 'ION TAIL HOP', points: 230, style: 'spin', turns: 0.5, duration: 0.44 },
  ],
  2: [
    { label: 'HOVER BACKFLIP', points: 360, style: 'backflip', turns: 1, duration: 0.52 },
    { label: '360 ION TAILWHIP', points: 380, style: 'spin', turns: 1, duration: 0.52 },
  ],
  3: [
    { label: '540 BARREL CORKSCREW', points: 540, style: 'corkscrew', turns: 1.5, duration: 0.58 },
    { label: 'INVERTED BOOST LOOP', points: 560, style: 'backflip', turns: 1.5, duration: 0.58 },
  ],
  4: [
    { label: '720 HYPER-CORKSCREW', points: 760, style: 'corkscrew', turns: 2, duration: 0.66 },
    { label: 'DOUBLE BACKFLIP SURGE', points: 820, style: 'double_backflip', turns: 2, duration: 0.68 },
  ],
};

type TrickKey = 'J' | 'K' | 'L' | 'I' | 'N';
type TrickPoseStyle = 'grab' | 'tweak' | 'handplant' | 'stall' | 'elemental';

interface TrickModeMoveDef {
  label: string;
  points: number;
  pose: TrickPoseStyle;
  style?: FlipStyle;
  turns?: number;
}

const TRICK_CODE_TO_KEY: Partial<Record<string, TrickKey>> = {
  KeyJ: 'J',
  KeyK: 'K',
  KeyL: 'L',
  KeyI: 'I',
  KeyN: 'N',
};

const DANTE_AIR_KEY_TRICKS: Record<TrickKey, TrickModeMoveDef> = {
  J: { label: 'KICKFLIP', points: 210, pose: 'tweak', style: 'board', turns: 1 },
  K: { label: 'INDY GRAB', points: 220, pose: 'grab' },
  L: { label: '360 SHUVIT', points: 240, pose: 'tweak', style: 'board', turns: 1.5 },
  I: { label: 'METHOD AIR', points: 250, pose: 'tweak' },
  N: { label: 'CHRIST AIR', points: 280, pose: 'stall' },
};

const ZEFERRA_AIR_KEY_TRICKS: Record<TrickKey, TrickModeMoveDef> = {
  J: { label: 'SAFETY GRAB', points: 210, pose: 'grab' },
  K: { label: 'MUTE GRAB', points: 220, pose: 'grab' },
  L: { label: 'PHASE 360 TWIST', points: 240, pose: 'tweak', style: 'spin', turns: 1 },
  I: { label: 'UNITY GRAB', points: 250, pose: 'tweak' },
  N: { label: 'QUANTUM STARFISH', points: 280, pose: 'stall' },
};

const DANTE_RAIL_KEY_TRICKS: Record<TrickKey, TrickModeMoveDef> = {
  J: { label: '50-50 GRIND', points: 200, pose: 'tweak' },
  K: { label: 'BOARDSLIDE', points: 220, pose: 'grab' },
  L: { label: 'NOSEBLUNT', points: 250, pose: 'handplant' },
  I: { label: 'CROOKED GRIND', points: 240, pose: 'tweak' },
  N: { label: 'DARKSLIDE', points: 290, pose: 'stall' },
};

const ZEFERRA_RAIL_KEY_TRICKS: Record<TrickKey, TrickModeMoveDef> = {
  J: { label: 'SOUL GRIND', points: 200, pose: 'tweak' },
  K: { label: 'ROYAL GRIND', points: 220, pose: 'grab' },
  L: { label: 'ACID GRIND', points: 250, pose: 'tweak' },
  I: { label: 'MIZOU SLIDE', points: 240, pose: 'handplant' },
  N: { label: 'TRUE TOP-SOUL', points: 290, pose: 'stall' },
};

const COMBO_PAIR_TRICKS: Record<
  string,
  {
    danteAir: TrickModeMoveDef;
    zeferraAir: TrickModeMoveDef;
    danteRail: TrickModeMoveDef;
    zeferraRail: TrickModeMoveDef;
  }
> = {
  'J+K': {
    danteAir: { label: 'PLASMA VARIAL FLIP', points: 380, pose: 'elemental', style: 'board', turns: 1.5 },
    zeferraAir: { label: 'PHASE BIO-GRAB', points: 380, pose: 'elemental', style: 'spin', turns: 1 },
    danteRail: { label: 'THERMAL SMITH TRANSFER', points: 360, pose: 'elemental' },
    zeferraRail: { label: 'QUANTUM UNITY SWAP', points: 360, pose: 'elemental' },
  },
  'K+L': {
    danteAir: { label: 'SUPERHEATED BENIHANA', points: 410, pose: 'elemental' },
    zeferraAir: { label: 'VORTEX UNITY 540', points: 410, pose: 'elemental', style: 'spin', turns: 1.5 },
    danteRail: { label: 'EMBER FEEBLE SLIDE', points: 380, pose: 'elemental' },
    zeferraRail: { label: 'AERO ROYAL SWITCH', points: 380, pose: 'elemental' },
  },
  'I+J': {
    danteAir: { label: 'MC-TWIST IGNITION', points: 430, pose: 'elemental', style: 'corkscrew', turns: 1.5 },
    zeferraAir: { label: 'ZERO-G MISTY GRAB', points: 430, pose: 'elemental', style: 'corkscrew', turns: 1.5 },
    danteRail: { label: 'BLAZE LIPSLIDE', points: 390, pose: 'elemental' },
    zeferraRail: { label: 'WIND-CARVE TORQUE', points: 390, pose: 'elemental' },
  },
  'I+K': {
    danteAir: { label: 'DRAGON TAIL-TWEAK', points: 400, pose: 'elemental' },
    zeferraAir: { label: 'ALABASTER STALEFISH', points: 400, pose: 'elemental' },
    danteRail: { label: 'CALDERA HURRICANE', points: 380, pose: 'elemental' },
    zeferraRail: { label: 'PRISM SAVANNAH GRIND', points: 380, pose: 'elemental' },
  },
  'I+L': {
    danteAir: { label: 'SOLAR 720 HARDFLIP', points: 470, pose: 'elemental', style: 'board', turns: 2 },
    zeferraAir: { label: 'QUANTUM CORK 720', points: 470, pose: 'elemental', style: 'corkscrew', turns: 2 },
    danteRail: { label: 'OVERCLOCK BLUNT-SPIN', points: 420, pose: 'elemental' },
    zeferraRail: { label: 'SUPERPOSITION 360 SOUL', points: 420, pose: 'elemental' },
  },
  'J+L': {
    danteAir: { label: 'LASER FLIP OVERDRIVE', points: 440, pose: 'elemental', style: 'board', turns: 2 },
    zeferraAir: { label: 'HYPER-SHIFT 540', points: 440, pose: 'elemental', style: 'spin', turns: 1.5 },
    danteRail: { label: 'KINETIC NOSEGRIND SWAP', points: 400, pose: 'elemental' },
    zeferraRail: { label: 'TWIN-EDGE BACKSLIDE', points: 400, pose: 'elemental' },
  },
  'J+N': {
    danteAir: { label: 'HYDROGEN CHRIST AIR', points: 490, pose: 'stall' },
    zeferraAir: { label: 'TWIN-RING STARFISH', points: 490, pose: 'stall' },
    danteRail: { label: 'ONE-FOOT RAIL MANUAL', points: 440, pose: 'handplant' },
    zeferraRail: { label: 'ONE-BLADE QUANTUM STALL', points: 440, pose: 'handplant' },
  },
  'K+N': {
    danteAir: { label: 'CALDERA AIRWALK', points: 470, pose: 'stall' },
    zeferraAir: { label: 'SKYLINE ROCKET GRAB', points: 470, pose: 'stall' },
    danteRail: { label: 'INVERTED RAIL HANDPLANT', points: 450, pose: 'handplant' },
    zeferraRail: { label: 'AERO PALM-STALL GRIND', points: 450, pose: 'handplant' },
  },
  'L+N': {
    danteAir: { label: 'ATOMIC NOSE-BONE 540', points: 500, pose: 'elemental', style: 'corkscrew', turns: 1.5 },
    zeferraAir: { label: 'ENTANGLED ROYAL 540', points: 500, pose: 'elemental', style: 'corkscrew', turns: 1.5 },
    danteRail: { label: 'FLAME DARKSLIDE TRANSFER', points: 460, pose: 'elemental' },
    zeferraRail: { label: 'PHASE TOP-ACID SWITCH', points: 460, pose: 'elemental' },
  },
  'I+N': {
    danteAir: { label: 'FIFTH-ELEMENT SUPERNOVA', points: 540, pose: 'elemental', style: 'double_backflip', turns: 2 },
    zeferraAir: { label: 'GENESIS SEAM 900', points: 540, pose: 'elemental', style: 'corkscrew', turns: 2.5 },
    danteRail: { label: 'GENESIS RAIL OVERDRIVE', points: 500, pose: 'elemental' },
    zeferraRail: { label: 'HARMONIC RAIL RESONANCE', points: 500, pose: 'elemental' },
  },
};

/**
 * Dual-Character Skate 3 / Jet Set Radio Future + Element-Tech Action Controller
 * - Live switching between Dante (Energy Skateboard) and Zeferra (Kinetic Inline Skates)
 * - Spline Rail Grinding, Wall-Riding & Wall-Jumping, Launch Ramps, Trick Combos
 * - Coyote Time, Jump/Trick Buffering, Window Blur Hygiene
 * - Preserves Hover Bike flight (F), Mycelium Rave Dance Mode (B), and Free Cam (V)
 */
export class WorldPlayer {
  public readonly avatar = new THREE.Group();
  public readonly hoverBike: HoverBikeMesh;
  public readonly danteRig: FighterRig;
  public readonly zeferraRig: FighterRig;
  public activeRig: FighterRig;

  // Dual-character & canon element state
  public activeCharacter: CharacterId = 'dante';
  public activeElement: ElementStanceId = 'fire_ai';
  public rideState: RideState = 'skating';
  public inputEnabled = true;

  public readonly position = new THREE.Vector3(0, 2.4, 24);
  public readonly velocity = new THREE.Vector3();
  public yaw = 0;
  public pitch = -0.07;
  public cameraDistance = 9.0;
  public targetCameraDistance = 9.0;
  public cameraMode: CameraMode = 'third-person';
  public onGround = true;
  public isGliding = false;

  // Hover Bike & Cavern state
  public ridingBike = false;
  public inMyceliumRave = false;
  public isDancing = false;
  public readonly cavernCenter = new THREE.Vector3(
    MYCELIUM_CAVERN_CENTER.x,
    MYCELIUM_CAVERN_CENTER.y,
    MYCELIUM_CAVERN_CENTER.z,
  );
  public cavernRadius = MYCELIUM_CAVERN_RADIUS;
  public readonly bikePos = new THREE.Vector3(4.5, 4.0, 24);
  public bikeYaw = 0;
  public readonly bikeVel = new THREE.Vector3();
  public speedKmh = 0;
  public altitude = 0;
  private bikeBank = 0;
  private bikePitch = 0;
  public avatarYaw = 0;
  private currentFov = 56;

  // Skate / Grind / Wall-Ride / Trick state
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private trickBufferTimer = 0;
  private trickCooldown = 0;
  private railRegrabCooldown = 0;
  private wallRegrabCooldown = 0;
  private grindingRailIdx = -1;
  private grindDist = 0;
  private grindDir = 1;
  private grindSpeed = 24;
  private grindSparkTimer = 0;
  private grindTrickTimer = 0;

  private wallRiding = false;
  private wallRideTimer = 0;
  private wallSurfaceId = '';
  private readonly wallNormal = new THREE.Vector3();
  private readonly wallTangent = new THREE.Vector3();
  private wallMoveSign = 1;
  private wallColor = '#e8b84b';

  // Trick animation timers (escalating multi-axis flips for fighters & Hover Bike)
  private flipAnimTimer = 0;
  private flipDuration = 0.44;
  private flipStyle: FlipStyle = 'board';
  private flipTurns = 1;
  private flipAxis: 'x' | 'y' | 'z' = 'z';
  private attackAnimTimer = 0;
  private carveLean = 0;
  private walkCycle = 0;
  private danceSpinOffset = 0;
  private cameraShake = 0;
  private manualOrbitCooldown = 0;

  // Hover Bike aerial stunt state
  private bikeTrickTimer = 0;
  private bikeTrickDuration = 0.52;
  private bikeTrickStyle: FlipStyle = 'board';
  private bikeTrickTurns = 1;
  private bikeTrickDir = 1;
  private bikeTrickCooldown = 0;
  private bikeCrestCooldown = 0;
  private prevBikeGroundY = 0;
  private prevBikeHorizSpeed = 0;

  // Trick Combo scoring
  public pendingComboPoints = 0;
  public comboMultiplier = 1;
  public comboSource: 'gear' | 'bike' = 'gear';
  public currentTrickLabel = '';
  public trickFeed: string[] = [];
  public bestCombo = 0;
  public totalTrickScore = 0;
  public comboBankedFlash = 0;
  public trickModeActive = false;
  public trickModeContext: 'none' | 'air' | 'rail' = 'none';
  public activeRotationLabel = '';
  public lastTrickInput = '';
  public bailFlash = 0;
  public bailMessage = '';

  private trickLabelTimer = 0;
  private comboGraceTimer = 0;
  private readonly comboGraceMax = 2.1;
  private trickCycleIdx = 0;
  private bailStumbleTimer = 0;

  // Space-Hold Rail vs Tap-Jump disambiguation + Manual 3D Rotation + J/K/L/I/N Chord/Sequence Buffer
  private railSpaceHeld = false;
  private railSpaceHoldTimer = 0;
  private railTrickUsedDuringHold = false;
  private manualPitch = 0;
  private manualSpin = 0;
  private manualRoll = 0;
  private accumPitchRad = 0;
  private accumSpinRad = 0;
  private completedFlips = 0;
  private completedHalfSpins = 0;
  private pendingTrickKey: TrickKey | null = null;
  private pendingTrickChordTimer = 0;
  private prevTrickKey: TrickKey | null = null;
  private prevTrickSeqTimer = 0;
  private trickPoseTimer = 0;
  private trickPoseStyle: TrickPoseStyle = 'grab';
  private railLeanDir = 0;

  // Traversal City Dev Spec: Assists/God Flow, L0-L4 Layering, Transfers & Movement Sentence
  public assists: TraversalAssistsState = { ...DEFAULT_TRAVERSAL_ASSISTS };
  public currentLayer: VerticalLayer = 0;
  public sentenceSteps: Record<MovementSentenceWord, boolean> = createEmptySentenceSteps();
  public sentenceCompletedCount = 0;
  public sentenceFlashBanner = '';
  public lastLandingGrade: LandingGrade | null = null;
  public landingGradeTimer = 0;
  public transferChainCount = 0;
  public activeSurfaceClass: GuideSurfaceClass | null = null;
  private sentenceFlashTimer = 0;
  private lastGuideRailIdx = -1;
  private lastGuideLayer: VerticalLayer = 0;
  private touchedGroundSinceGuide = true;
  private vehicleBounceCooldown = 0;
  private prevYForVehicle = 0;
  private landingCrouchTimer = 0;

  // Combat visual buffs & Boss Arena Mode state
  public shieldTimer = 0;
  public invulnTimer = 0;
  public railBoostTimer = 0;
  // Confined Boss / 3v3 Rival Arena confinement & Lock-On
  public arenaConfineRadius = 0;
  public readonly arenaConfineCenter = new THREE.Vector3(0, 0, 0);
  public arenaAllowsBike = false;
  private bikeBoostingLive = false;
  public bossLockTarget: THREE.Vector3 | null = null;

  // Free-cam & smooth camera state
  public readonly freeCamPos = new THREE.Vector3(0, 24, 62);
  private readonly smoothCamPos = new THREE.Vector3(0, 12, 60);
  private readonly smoothLookTarget = new THREE.Vector3(0, 5, 0);

  private transition: {
    active: boolean;
    targetPos: THREE.Vector3;
    targetYaw: number;
    targetPitch: number;
  } = {
    active: false,
    targetPos: new THREE.Vector3(),
    targetYaw: 0,
    targetPitch: 0,
  };

  // Input state (separate held vs pointer click/drag disambiguation)
  private readonly keys = new Set<string>();
  private dragging = false;
  private pointerDownButton = -1;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerMovedDist = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private readonly domElement: HTMLElement;
  private readonly cb: PlayerActionCallbacks;

  constructor(
    domElement: HTMLElement,
    textures: ProceduralTextures,
    painterly: PainterlyUniforms,
    callbacks: PlayerActionCallbacks,
  ) {
    this.domElement = domElement;
    this.cb = callbacks;
    this.avatar.name = 'ActivePlayerAvatar';
    this.hoverBike = new HoverBikeMesh(textures, painterly);

    this.danteRig = buildFighterRig('dante', textures, painterly, true);
    this.zeferraRig = buildFighterRig('zeferra', textures, painterly, true);
    this.zeferraRig.root.visible = false;
    this.activeRig = this.danteRig;

    this.avatar.add(this.danteRig.root, this.zeferraRig.root);

    this.position.y = Math.max(groundHeightAt(this.position.x, this.position.z), WATER_LEVEL + 0.2);
    this.avatar.position.copy(this.position);
    this.avatar.rotation.y = this.avatarYaw;
    this.parkBikeBesidePlayer();

    this.bindEvents();
  }

  public setCharacter(char: CharacterId, silent = false): void {
    if (this.activeCharacter === char && !silent) return;
    this.activeCharacter = char;
    this.activeElement = CHARACTER_CONFIGS[char].defaultElement;

    this.danteRig.root.visible = char === 'dante';
    this.zeferraRig.root.visible = char === 'zeferra';
    this.activeRig = char === 'dante' ? this.danteRig : this.zeferraRig;
    this.activeRig.setElementVisual(this.activeElement);
    this.activeRig.setGearVisible(!this.ridingBike && !this.isDancing);

    // Brief invuln grace + stylish swap burst preserving velocity & combo!
    this.invulnTimer = Math.max(this.invulnTimer, 0.45);
    if (!silent) {
      this.cb.onEmitSparks?.(
        this.position.x,
        this.position.y + 1.2,
        this.position.z,
        28,
        ELEMENT_CONFIGS[this.activeElement].colorHex,
        15,
      );
      this.cb.onCharacterSwitch?.(char);
      this.cb.onStateChange?.();
    }
  }

  public switchCharacter(): void {
    this.setCharacter(this.activeCharacter === 'dante' ? 'zeferra' : 'dante');
  }

  public setElementStance(stance: ElementStanceId): void {
    const allowed = CHARACTER_CONFIGS[this.activeCharacter].elements;
    if (!allowed.includes(stance)) return;
    if (this.activeElement === stance) return;
    this.activeElement = stance;
    this.activeRig.setElementVisual(stance);
    this.cb.onEmitSparks?.(
      this.position.x,
      this.position.y + 1.3,
      this.position.z,
      16,
      ELEMENT_CONFIGS[stance].colorHex,
      11,
    );
    this.cb.onElementSwitch?.(stance);
    this.cb.onStateChange?.();
  }

  public toggleElementStance(): void {
    const [a, b] = CHARACTER_CONFIGS[this.activeCharacter].elements;
    this.setElementStance(this.activeElement === a ? b : a);
  }

  public clearHeldInputs(): void {
    this.keys.clear();
    this.dragging = false;
    this.pointerDownButton = -1;
    this.railSpaceHeld = false;
    this.trickModeActive = false;
    this.trickModeContext = 'none';
    this.pendingTrickKey = null;
    this.pendingTrickChordTimer = 0;
  }

  public isTrickModeInputCaptured(): boolean {
    if (this.ridingBike || this.inMyceliumRave || this.cameraMode !== 'third-person') return false;
    if (!this.keys.has('Space')) return false;
    return !this.onGround || this.grindingRailIdx >= 0;
  }

  private getActiveGraceMax(): number {
    if (this.assists.godFlow) return 9.0;
    return this.assists.extendedComboTimer
      ? TRAVERSAL_TUNING.extendedGroundGraceSec
      : TRAVERSAL_TUNING.baseGroundGraceSec;
  }

  private markSentenceWord(word: MovementSentenceWord): void {
    if (this.sentenceSteps[word]) return;
    this.sentenceSteps[word] = true;
    const allComplete = SENTENCE_WORD_ORDER.every((w) => this.sentenceSteps[w]);
    if (allComplete) {
      this.sentenceCompletedCount += 1;
      const bonus = TRAVERSAL_TUNING.fullSentenceBonusPts;
      this.sentenceFlashBanner = `FULL SENTENCE COMPLETE · +${bonus}`;
      this.sentenceFlashTimer = 2.6;
      this.comboMultiplier = Math.min(8, this.comboMultiplier + 1);
      this.addTrick('FULL SENTENCE BONUS', bonus, 'gear');
      this.cb.onSentenceComplete?.(bonus);
      this.cb.onEmitSparks?.(
        this.position.x,
        this.position.y + 1.1,
        this.position.z,
        30,
        '#ffe08a',
        18,
      );
      this.sentenceSteps = createEmptySentenceSteps();
      this.sentenceSteps.approach = true;
    }
  }

  public breakCombo(): void {
    if (this.assists.godFlow) return;
    this.pendingComboPoints = 0;
    this.comboMultiplier = 1;
    this.comboGraceTimer = 0;
    this.transferChainCount = 0;
    this.sentenceSteps = createEmptySentenceSteps();
    this.trickFeed = [];
    this.currentTrickLabel = 'COMBO BROKEN';
    this.trickLabelTimer = 1.1;
  }

  public triggerBail(reason: 'landing' | 'midair_hit'): void {
    // God Flow Assist: automatically recovers orientation & preserves flow with zero bails!
    if (this.assists.godFlow) {
      this.manualPitch = 0;
      this.manualSpin = 0;
      this.manualRoll = 0;
      this.accumPitchRad = 0;
      this.accumSpinRad = 0;
      this.completedFlips = 0;
      this.completedHalfSpins = 0;
      this.lastLandingGrade = 'clean';
      this.landingGradeTimer = 1.25;
      this.cb.onLandingGrade?.('clean');
      this.cb.onEmitSparks?.(this.position.x, this.position.y + 0.5, this.position.z, 14, '#7eeeff', 12);
      return;
    }

    const hadCombo = this.pendingComboPoints > 0;
    this.pendingComboPoints = 0;
    this.comboMultiplier = 1;
    this.comboGraceTimer = 0;
    this.transferChainCount = 0;
    this.sentenceSteps = createEmptySentenceSteps();
    this.lastLandingGrade = 'bail';
    this.landingGradeTimer = 1.65;
    this.trickFeed = [];
    this.trickModeActive = false;
    this.trickModeContext = 'none';
    this.activeRotationLabel = '';
    this.isGliding = false;
    this.grindingRailIdx = -1;
    this.wallRiding = false;
    this.railSpaceHeld = false;
    this.pendingTrickKey = null;
    this.pendingTrickChordTimer = 0;
    this.flipAnimTimer = 0;
    this.trickPoseTimer = 0;
    this.bailStumbleTimer = reason === 'landing' ? TRAVERSAL_TUNING.bailRecoverySec : 0.52;
    this.bailFlash = 1.9;
    this.bailMessage =
      reason === 'landing'
        ? hadCombo
          ? 'BAIL! LANDED MISALIGNED · COMBO LOST'
          : 'BAIL! ALIGN BEFORE TOUCHDOWN'
        : hadCombo
          ? 'HIT IN MID-AIR · COMBO BROKEN'
          : 'KNOCKED OUT OF AIR!';
    this.currentTrickLabel =
      reason === 'landing' ? 'BAIL! COMBO LOST' : 'MID-AIR HIT · COMBO BROKEN';
    this.trickLabelTimer = 1.75;
    this.manualPitch = 0;
    this.manualSpin = 0;
    this.manualRoll = 0;
    this.accumPitchRad = 0;
    this.accumSpinRad = 0;
    this.completedFlips = 0;
    this.completedHalfSpins = 0;

    if (reason === 'landing') {
      this.velocity.x *= 0.35;
      this.velocity.z *= 0.35;
    } else {
      this.velocity.x *= 0.55;
      this.velocity.z *= 0.55;
      this.velocity.y = Math.min(this.velocity.y, -4.5);
    }

    this.triggerCameraShake(reason === 'landing' ? 0.78 : 0.85);
    this.cb.onEmitSparks?.(
      this.position.x,
      this.position.y + 0.65,
      this.position.z,
      24,
      '#ef4444',
      14,
    );
    this.cb.onStateChange?.();
  }

  public resetComboAndScores(): void {
    this.pendingComboPoints = 0;
    this.comboMultiplier = 1;
    this.comboGraceTimer = 0;
    this.transferChainCount = 0;
    this.sentenceSteps = createEmptySentenceSteps();
    this.sentenceFlashBanner = '';
    this.sentenceFlashTimer = 0;
    this.lastLandingGrade = null;
    this.landingGradeTimer = 0;
    this.trickFeed = [];
    this.currentTrickLabel = '';
    this.trickLabelTimer = 0;
    this.totalTrickScore = 0;
    this.bestCombo = 0;
  }

  public getComboGraceRatio(): number {
    if (this.pendingComboPoints <= 0) return 0;
    if (this.assists.godFlow) return 1;
    if (
      this.grindingRailIdx >= 0 ||
      this.wallRiding ||
      (!this.onGround && !this.ridingBike) ||
      (this.ridingBike && this.altitude >= 4)
    ) {
      return 1;
    }
    return clamp(this.comboGraceTimer / this.getActiveGraceMax(), 0, 1);
  }

  public extendComboGrace(bonusSec = 0.9): void {
    if (this.pendingComboPoints <= 0) return;
    const maxGrace = this.getActiveGraceMax();
    this.comboGraceTimer = Math.min(maxGrace, this.comboGraceTimer + bonusSec);
  }

  public getTraversalSync(): PlayerTraversalSync {
    return {
      rideState: this.rideState,
      grindingRailIdx: this.grindingRailIdx,
      grindDist: this.grindDist,
      grindDir: this.grindDir,
      grindSpeed: this.grindSpeed,
      wallRiding: this.wallRiding,
      wallSurfaceId: this.wallSurfaceId,
      wallMoveSign: this.wallMoveSign,
      wallColor: this.wallColor,
      wallNormal: this.wallNormal,
      wallTangent: this.wallTangent,
      ridingBike: this.ridingBike,
      bikePos: this.bikePos,
      bikeYaw: this.bikeYaw,
      bikeVel: this.bikeVel,
      bikeBank: this.bikeBank,
      bikePitch: this.bikePitch,
      bikeBoosting: this.bikeBoostingLive,
      bikeTrickTimer: this.bikeTrickTimer,
      bikeTrickDuration: this.bikeTrickDuration,
      bikeTrickStyle: this.bikeTrickStyle,
      bikeTrickTurns: this.bikeTrickTurns,
      bikeTrickDir: this.bikeTrickDir,
    };
  }

  public async tryLoadOptionalGlbs(): Promise<number> {
    let loaded = 0;
    const dOk = await tryAttachDropInGlb(
      this.danteRig.proceduralBody,
      this.danteRig.externalModelSlot,
      'dante',
      2.06,
    );
    if (dOk) loaded += 1;
    const zOk = await tryAttachDropInGlb(
      this.zeferraRig.proceduralBody,
      this.zeferraRig.externalModelSlot,
      'zeferra',
      2.04,
    );
    if (zOk) loaded += 1;
    return loaded;
  }

  private addTrick(
    label: string,
    basePts: number,
    source: 'gear' | 'bike' = 'gear',
  ): void {
    this.pendingComboPoints += basePts;
    this.comboMultiplier = Math.min(8, this.comboMultiplier + 1);
    this.comboSource = source;
    this.currentTrickLabel = label;
    this.trickLabelTimer = 1.85;
    this.comboGraceTimer = this.comboGraceMax;
    this.trickFeed = [label, ...this.trickFeed].slice(0, 4);
    this.cb.onTrickScored?.(label, basePts, this.comboMultiplier);
  }

  private bankCombo(): void {
    if (this.pendingComboPoints <= 0) return;
    const banked = this.pendingComboPoints * this.comboMultiplier;
    this.totalTrickScore += banked;
    if (banked > this.bestCombo) this.bestCombo = banked;
    const bindingGain = clamp(Math.round(banked / 85), 5, 34);
    this.pendingComboPoints = 0;
    this.comboMultiplier = 1;
    this.trickFeed = [];
    this.comboBankedFlash = 1.35;
    this.currentTrickLabel = `BANKED +${banked.toLocaleString()}`;
    this.trickLabelTimer = 1.45;
    this.cb.onComboBanked?.(banked, bindingGain);
  }

  private startFighterFlip(spec: TrickSpec): void {
    this.flipDuration = spec.duration;
    this.flipAnimTimer = spec.duration;
    this.flipStyle = spec.style;
    this.flipTurns = spec.turns;
    this.flipAxis = this.trickCycleIdx % 2 === 0 ? 'z' : 'x';
  }

  private getDirectionalModifier(): { tag: string; prefix: string; bonusPts: number } | null {
    const up = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const down = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    if (up && !down) return { tag: 'W', prefix: 'FORWARD', bonusPts: 75 };
    if (down && !up) return { tag: 'S', prefix: 'BACK-TUCK', bonusPts: 75 };
    if (left && !right) return { tag: 'A', prefix: 'TWEAKED', bonusPts: 85 };
    if (right && !left) return { tag: 'D', prefix: 'STYLISH', bonusPts: 85 };
    return null;
  }

  private executeTrickModeMove(
    keysUsed: TrickKey[],
    inputNotation: string,
    isChordOrSequence: boolean,
  ): void {
    const onRail = this.grindingRailIdx >= 0;
    const isSkates = this.activeCharacter === 'zeferra';
    const stanceColor = ELEMENT_CONFIGS[this.activeElement].colorHex;
    const dirMod = this.getDirectionalModifier();

    let moveDef: TrickModeMoveDef;
    if (isChordOrSequence && keysUsed.length === 2) {
      const pairKey = [...keysUsed].sort().join('+');
      const pairEntry = COMBO_PAIR_TRICKS[pairKey];
      if (pairEntry) {
        moveDef = onRail
          ? isSkates
            ? pairEntry.zeferraRail
            : pairEntry.danteRail
          : isSkates
            ? pairEntry.zeferraAir
            : pairEntry.danteAir;
      } else {
        const k = keysUsed[keysUsed.length - 1];
        moveDef = onRail
          ? isSkates
            ? ZEFERRA_RAIL_KEY_TRICKS[k]
            : DANTE_RAIL_KEY_TRICKS[k]
          : isSkates
            ? ZEFERRA_AIR_KEY_TRICKS[k]
            : DANTE_AIR_KEY_TRICKS[k];
      }
    } else {
      const k = keysUsed[0];
      moveDef = onRail
        ? isSkates
          ? ZEFERRA_RAIL_KEY_TRICKS[k]
          : DANTE_RAIL_KEY_TRICKS[k]
        : isSkates
          ? ZEFERRA_AIR_KEY_TRICKS[k]
          : DANTE_AIR_KEY_TRICKS[k];
    }

    const label =
      dirMod && !isChordOrSequence ? `${dirMod.prefix} ${moveDef.label}` : moveDef.label;
    const totalPts = moveDef.points + (dirMod ? dirMod.bonusPts : 0);
    this.lastTrickInput = dirMod && !isChordOrSequence ? `${dirMod.tag}+${inputNotation}` : inputNotation;
    this.trickPoseStyle = moveDef.pose;
    this.trickPoseTimer = isChordOrSequence ? 0.56 : 0.42;
    this.trickCooldown = 0.24;

    if (onRail) {
      this.railTrickUsedDuringHold = true;
      this.trickModeActive = true;
      this.trickModeContext = 'rail';
    } else {
      // Subtle lift kick in glide mode so chaining air combos feels crisp & buoyant
      this.velocity.y = Math.max(this.velocity.y, 1.8);
    }

    if (moveDef.style && !onRail) {
      this.startFighterFlip({
        label,
        points: totalPts,
        style: moveDef.style,
        turns: moveDef.turns ?? 1,
        duration: isChordOrSequence ? 0.52 : 0.42,
      });
    } else if (onRail && isChordOrSequence) {
      this.flipAnimTimer = 0.36;
      this.flipDuration = 0.36;
      this.flipStyle = 'spin';
      this.flipTurns = 1;
    }

    this.addTrick(label, totalPts, 'gear');
    this.cb.onEmitSparks?.(
      this.position.x,
      this.position.y + 0.55,
      this.position.z,
      isChordOrSequence ? 24 : 13,
      isChordOrSequence ? '#ffe08a' : stanceColor,
      isChordOrSequence ? 16 : 11,
    );
  }

  private handleTrickModeKey(key: TrickKey): void {
    if (this.bailStumbleTimer > 0) return;

    // 1. Check simultaneous 2-key chord with a buffered pending key (within 65ms window)!
    if (this.pendingTrickKey && this.pendingTrickKey !== key && this.pendingTrickChordTimer > 0) {
      const k1 = this.pendingTrickKey;
      this.pendingTrickKey = null;
      this.pendingTrickChordTimer = 0;
      this.prevTrickKey = null;
      this.prevTrickSeqTimer = 0;
      this.executeTrickModeMove([k1, key], `${k1}+${key}`, true);
      return;
    }

    // 2. Check rapid 2-key sequence combo (e.g. tapped J then quickly tapped K within 380ms)!
    if (this.prevTrickKey && this.prevTrickKey !== key && this.prevTrickSeqTimer > 0) {
      const k1 = this.prevTrickKey;
      this.pendingTrickKey = null;
      this.pendingTrickChordTimer = 0;
      this.prevTrickKey = null;
      this.prevTrickSeqTimer = 0;
      this.executeTrickModeMove([k1, key], `${k1}→${key}`, true);
      return;
    }

    // 3. Buffer briefly (65ms) to allow simultaneous 2-key chord detection before firing single trick
    if (this.trickCooldown > 0) return;
    this.pendingTrickKey = key;
    this.pendingTrickChordTimer = 0.068;
  }

  private triggerHoverBikeAerialTrick(prefixLabel?: string, dirSign?: number): void {
    if (this.bikeTrickCooldown > 0) return;
    const tier = getTrickTier(this.comboMultiplier);
    const pool = BIKE_AIR_TIERS[tier];
    const spec = pool[this.trickCycleIdx++ % pool.length];
    this.bikeTrickCooldown = 0.52;
    this.bikeTrickDuration = spec.duration;
    this.bikeTrickTimer = spec.duration;
    this.bikeTrickStyle = spec.style;
    this.bikeTrickTurns = spec.turns;
    this.bikeTrickDir = dirSign ?? (this.trickCycleIdx % 2 === 0 ? 1 : -1);

    // Give crisp upward air pop + forward momentum surge!
    this.bikeVel.y = Math.max(this.bikeVel.y + 8.5, 18.0);
    const label = prefixLabel ? `${prefixLabel} · ${spec.label}` : spec.label;
    this.addTrick(label, spec.points, 'bike');
    this.cb.onOlliePop?.(true);
    this.cb.onEmitSparks?.(
      this.bikePos.x,
      this.bikePos.y + 0.5,
      this.bikePos.z,
      16 + tier * 6,
      tier >= 3 ? '#ffe08a' : '#7eeeff',
      16 + tier * 2,
    );
  }

  private parkBikeBesidePlayer(): void {
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const bx = this.position.x + rightX * 5.2;
    const bz = this.position.z + rightZ * 5.2;
    const by = Math.max(groundHeightAt(bx, bz), WATER_LEVEL) + 0.75;
    this.bikePos.set(bx, by, bz);
    this.bikeYaw = this.yaw;
    this.bikeBank = 0;
    this.bikePitch = 0;
    this.bikeVel.set(0, 0, 0);
    this.hoverBike.root.position.copy(this.bikePos);
    this.hoverBike.root.rotation.set(0, this.bikeYaw, 0);
    this.hoverBike.bodyPivot.rotation.set(0, 0, 0);
  }

  private readonly handleWindowBlur = () => {
    this.clearHeldInputs();
  };

  private readonly handleKeyDown = (e: KeyboardEvent) => {
    if (!this.inputEnabled) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const code = e.code;
    if (code === 'Space') e.preventDefault();
    this.keys.add(code);

    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      this.transition.active = false;
    }

    if (e.repeat) return;

    // Space-Hold Trick Mode Input Capture (Airborne Glide OR Rail Grinding):
    // Routes J / K / L / I / N cleanly into Trick Mode without firing attacks, lock-on, or Story Journal!
    const trickKey = TRICK_CODE_TO_KEY[code];
    if (trickKey && this.isTrickModeInputCaptured()) {
      e.preventDefault();
      this.handleTrickModeKey(trickKey);
      return;
    }

    if (code === 'KeyV') this.toggleCameraMode();
    if (code === 'KeyF' && (this.arenaConfineRadius <= 0 || this.arenaAllowsBike)) this.toggleHoverBike();
    if (code === 'KeyG') this.cb.onInteract?.();
    if (code === 'KeyB') {
      if (this.inMyceliumRave) this.toggleDanceMode();
      else if (!this.ridingBike && this.cameraMode === 'third-person') this.triggerHeavyBreak();
    }
    if (code === 'KeyX' && !this.ridingBike && this.cameraMode === 'third-person') {
      this.triggerDodgeDash();
    }
    if (code === 'Tab') {
      e.preventDefault();
      this.cb.onToggleLockOn?.();
    }
    if (code === 'KeyL') {
      this.cb.onToggleLockOn?.();
    }
    if (code === 'KeyO') {
      this.cb.onCycleLockTarget?.();
    }
    if (code === 'KeyC' && !this.ridingBike && this.cameraMode === 'third-person') {
      this.switchCharacter();
    }
    if (code === 'KeyQ' && !this.ridingBike && this.cameraMode === 'third-person') {
      this.toggleElementStance();
    }
    if (code === 'KeyJ' && this.cameraMode === 'third-person') {
      if (this.ridingBike) this.cb.onHoverBikeFire?.();
      else this.triggerPrimaryAttack();
    }
    if (code === 'KeyK' && !this.ridingBike && this.cameraMode === 'third-person') {
      this.triggerTechSkill();
    }
    if (code === 'KeyR' && !this.ridingBike && this.cameraMode === 'third-person') {
      this.cb.onFusionOverdrive?.();
    }
    if (code === 'KeyT') {
      this.cb.onStartTrial?.();
    }
    if (code === 'KeyY') {
      this.cb.onStartBossDuel?.();
    }
    if (code === 'Space' && this.cameraMode === 'third-person') {
      if (!this.ridingBike) {
        if (this.grindingRailIdx >= 0) {
          // On a rail: quick-tap Space = Rail Ollie Launch; hold Space = Rail Trick Mode!
          this.railSpaceHeld = true;
          this.railSpaceHoldTimer = 0;
          this.railTrickUsedDuringHold = false;
        } else {
          this.jumpBufferTimer = 0.13;
        }
      } else {
        // Hover Bike manual aerial flip when tapping Space with movement while airborne/moving fast!
        const hasMove =
          this.keys.has('KeyW') ||
          this.keys.has('KeyS') ||
          this.keys.has('KeyA') ||
          this.keys.has('KeyD') ||
          this.keys.has('ArrowUp') ||
          this.keys.has('ArrowDown') ||
          this.keys.has('ArrowLeft') ||
          this.keys.has('ArrowRight');
        if (hasMove && (this.altitude >= 2 || this.prevBikeHorizSpeed >= 38)) {
          const dir = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : -1;
          this.triggerHoverBikeAerialTrick(undefined, dir);
        }
      }
    }
    if (code === 'KeyE' && this.cameraMode === 'third-person') {
      if (!this.ridingBike) {
        this.trickBufferTimer = 0.14;
      } else if (this.altitude >= 2 || this.prevBikeHorizSpeed >= 24) {
        // Manual Hover Bike Aerial Trick on E!
        const dir = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : -1;
        this.triggerHoverBikeAerialTrick(undefined, dir);
      }
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'Space') {
      if (this.grindingRailIdx >= 0 && this.railSpaceHeld) {
        if (!this.railTrickUsedDuringHold && this.railSpaceHoldTimer < 0.18) {
          // Crisp quick-tap Space on a rail -> superpowered Rail Ollie Launch!
          this.jumpBufferTimer = 0.14;
        }
      }
      this.railSpaceHeld = false;
      this.railSpaceHoldTimer = 0;
      this.railTrickUsedDuringHold = false;
    }
  };

  private readonly handlePointerDown = (e: PointerEvent) => {
    if (!this.inputEnabled) return;
    if (e.button !== 0 && e.button !== 2) return;
    this.dragging = true;
    this.pointerDownButton = e.button;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.pointerMovedDist = 0;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.transition.active = false;
  };

  private readonly handlePointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerMovedDist += Math.hypot(dx, dy);

    const sens = 0.0046;
    this.yaw -= dx * sens;
    this.pitch = clamp(this.pitch - dy * sens, -1.12, 0.8);
    if (this.pointerMovedDist > 9) {
      this.manualOrbitCooldown = 1.15;
    }
  };

  private readonly handlePointerUp = (e: PointerEvent) => {
    if (this.dragging && this.inputEnabled && this.pointerMovedDist < 9 && this.cameraMode === 'third-person') {
      if (this.ridingBike) {
        if (this.pointerDownButton === 0 && e.button === 0) {
          this.cb.onHoverBikeFire?.();
        }
      } else if (this.pointerDownButton === 0 && e.button === 0) {
        this.triggerPrimaryAttack();
      } else if (this.pointerDownButton === 2 && e.button === 2) {
        this.triggerTechSkill();
      }
    }
    this.dragging = false;
    this.pointerDownButton = -1;
  };

  private readonly handleWheel = (e: WheelEvent) => {
    if (!this.inputEnabled) return;
    this.targetCameraDistance = clamp(
      this.targetCameraDistance + e.deltaY * 0.014,
      4.6,
      38.0,
    );
  };

  private readonly handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
    this.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  public triggerPrimaryAttack(): void {
    if (this.ridingBike || this.isDancing) return;
    if (this.bossLockTarget) {
      const ldx = this.bossLockTarget.x - this.position.x;
      const ldz = this.bossLockTarget.z - this.position.z;
      if (Math.hypot(ldx, ldz) > 0.6) this.avatarYaw = Math.atan2(-ldx, -ldz);
    }
    this.attackAnimTimer = 0.24;
    const isAir = !this.onGround && this.grindingRailIdx < 0 && !this.wallRiding;
    // Slight forward combat lunge
    const fwdX = -Math.sin(this.avatarYaw);
    const fwdZ = -Math.cos(this.avatarYaw);
    if (isAir) {
      this.velocity.y = Math.min(this.velocity.y, -15.5);
      this.addTrick(this.activeCharacter === 'dante' ? 'FLAME DROP SLAM' : 'PHASE DROP SLAM', 220);
    } else if (this.grindingRailIdx < 0) {
      this.velocity.x += fwdX * 6.5;
      this.velocity.z += fwdZ * 6.5;
    }
    this.cb.onPrimaryAttack?.(isAir);
  }

  public triggerTechSkill(): void {
    if (this.ridingBike || this.isDancing) return;
    if (this.bossLockTarget) {
      const ldx = this.bossLockTarget.x - this.position.x;
      const ldz = this.bossLockTarget.z - this.position.z;
      if (Math.hypot(ldx, ldz) > 0.6) this.avatarYaw = Math.atan2(-ldx, -ldz);
    }
    this.attackAnimTimer = 0.32;
    this.cb.onTechSkill?.();
  }

  public triggerHeavyBreak(): void {
    if (this.ridingBike || this.isDancing) return;
    if (this.bossLockTarget) {
      const ldx = this.bossLockTarget.x - this.position.x;
      const ldz = this.bossLockTarget.z - this.position.z;
      if (Math.hypot(ldx, ldz) > 0.6) this.avatarYaw = Math.atan2(-ldx, -ldz);
    }
    this.attackAnimTimer = 0.36;
    const isAir = !this.onGround && this.grindingRailIdx < 0 && !this.wallRiding;
    const fwdX = -Math.sin(this.avatarYaw);
    const fwdZ = -Math.cos(this.avatarYaw);
    if (isAir) {
      this.velocity.y = Math.min(this.velocity.y, -20.0);
      this.addTrick('SHATTER DROP SLAM', 280);
    } else if (this.grindingRailIdx < 0) {
      this.velocity.x += fwdX * 11.5;
      this.velocity.z += fwdZ * 11.5;
    }
    this.cb.onHeavyBreak?.(isAir);
  }

  public triggerDodgeDash(): void {
    if (this.ridingBike || this.isDancing) return;
    const isAirDodge = !this.onGround && this.grindingRailIdx < 0 && !this.wallRiding;
    this.grindingRailIdx = -1;
    this.wallRiding = false;
    this.railSpaceHeld = false;
    this.invulnTimer = Math.max(this.invulnTimer, 0.48);
    this.flipAnimTimer = 0.3;
    this.flipDuration = 0.3;
    this.flipStyle = 'spin';
    this.flipTurns = 1;
    this.flipAxis = 'y';
    // Air-parry levels out manual pitch smoothly so parrying mid-flip saves your landing!
    if (isAirDodge) {
      this.manualPitch = 0;
      this.manualRoll = 0;
      this.velocity.y = Math.max(this.velocity.y, 4.5);
    }
    const fwdX = -Math.sin(this.avatarYaw);
    const fwdZ = -Math.cos(this.avatarYaw);
    const dashSpeed = isAirDodge ? 26 : 32;
    this.velocity.x = fwdX * dashSpeed;
    this.velocity.z = fwdZ * dashSpeed;
    this.cb.onEmitSparks?.(
      this.position.x,
      this.position.y + 0.9,
      this.position.z,
      20,
      ELEMENT_CONFIGS[this.activeElement].secondaryHex,
      15,
    );
    this.cb.onDodgeParry?.();
  }

  public setCameraMode(mode: CameraMode): void {
    if (this.cameraMode === mode) return;
    this.cameraMode = mode;
    if (mode === 'free-cam') {
      this.freeCamPos.copy(this.smoothCamPos);
      this.avatar.visible = true;
    }
    this.cb.onStateChange?.();
  }

  public toggleCameraMode(): void {
    this.setCameraMode(this.cameraMode === 'third-person' ? 'free-cam' : 'third-person');
  }

  public setRidingBike(on: boolean): void {
    if (this.inMyceliumRave && on) return;
    if (this.ridingBike === on) return;
    this.transition.active = false;
    this.grindingRailIdx = -1;
    this.wallRiding = false;

    if (on) {
      if (this.cameraMode === 'free-cam') this.cameraMode = 'third-person';
      const dist = Math.hypot(this.bikePos.x - this.position.x, this.bikePos.z - this.position.z);
      const dy = Math.abs(this.bikePos.y - this.position.y);
      if (dist > 12 || dy > 8) {
        const minY = Math.max(groundHeightAt(this.position.x, this.position.z), WATER_LEVEL) + 1.35;
        this.bikePos.set(this.position.x, Math.max(this.position.y + 0.8, minY), this.position.z);
        this.bikeYaw = this.yaw;
      } else {
        const minY = Math.max(groundHeightAt(this.bikePos.x, this.bikePos.z), WATER_LEVEL) + 1.35;
        if (this.bikePos.y < minY) this.bikePos.y = minY;
      }
      this.ridingBike = true;
      this.rideState = 'hoverbike';
      this.isGliding = false;
      this.onGround = false;
      this.bikeVel.set(0, 0, 0);
      this.velocity.set(0, 0, 0);
      this.activeRig.contactShadow.visible = false;
      this.activeRig.gliderWing.visible = false;
      this.activeRig.setGearVisible(false);
    } else {
      const leftX = -Math.cos(this.bikeYaw);
      const leftZ = Math.sin(this.bikeYaw);
      const dx = this.bikePos.x + leftX * 2.4;
      const dz = this.bikePos.z + leftZ * 2.4;
      const groundY = Math.max(groundHeightAt(dx, dz), WATER_LEVEL + 0.12);
      const dismountY = this.bikePos.y - groundY < 3.2 ? groundY : this.bikePos.y;
      this.position.set(dx, dismountY, dz);
      this.velocity.set(0, 0, 0);
      this.onGround = dismountY <= groundY + 0.25;
      this.isGliding = false;
      this.ridingBike = false;
      this.rideState = this.onGround ? 'skating' : 'airborne';
      this.speedKmh = 0;
      this.altitude = Math.max(0, Math.round(dismountY - groundY));

      this.avatar.quaternion.identity();
      this.avatarYaw = this.bikeYaw;
      this.avatar.rotation.set(0, this.avatarYaw, 0);
      this.activeRig.contactShadow.visible = true;
      this.activeRig.setGearVisible(true);
    }
    this.cb.onStateChange?.();
  }

  public toggleHoverBike(): void {
    this.setRidingBike(!this.ridingBike);
  }

  public enterCavern(
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    camera?: THREE.PerspectiveCamera,
    center?: { x: number; y: number; z: number },
    radius?: number,
  ): void {
    if (this.ridingBike) this.setRidingBike(false);
    this.grindingRailIdx = -1;
    this.wallRiding = false;
    this.inMyceliumRave = true;
    if (center) {
      this.cavernCenter.set(center.x, center.y, center.z);
    } else {
      this.cavernCenter.set(
        MYCELIUM_CAVERN_CENTER.x,
        MYCELIUM_CAVERN_CENTER.y,
        MYCELIUM_CAVERN_CENTER.z,
      );
    }
    this.cavernRadius = radius ?? MYCELIUM_CAVERN_RADIUS;
    this.transition.active = false;
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.onGround = true;
    this.isGliding = false;
    this.yaw = yaw;
    this.pitch = clamp(pitch, -0.65, 0.55);
    this.avatarYaw = yaw;
    this.avatar.quaternion.identity();
    this.avatar.position.copy(this.position);
    this.avatar.rotation.set(0, this.avatarYaw, 0);

    const camDist = Math.min(this.cameraDistance, 11.5);
    const horiz = Math.cos(this.pitch) * camDist;
    const vert = -Math.sin(this.pitch) * camDist + 2.65;
    this.smoothCamPos.set(
      this.position.x + Math.sin(this.yaw) * horiz,
      clamp(this.position.y + vert, y + 1.8, y + 22),
      this.position.z + Math.cos(this.yaw) * horiz,
    );
    this.smoothLookTarget.set(
      this.position.x - Math.sin(this.yaw) * 4.2,
      this.position.y + 2.0,
      this.position.z - Math.cos(this.yaw) * 4.2,
    );

    if (this.cameraMode === 'free-cam') this.freeCamPos.set(x, y + 7, z);
    if (camera) {
      camera.position.copy(this.cameraMode === 'free-cam' ? this.freeCamPos : this.smoothCamPos);
      camera.lookAt(this.smoothLookTarget);
    }
    this.cb.onStateChange?.();
  }

  public setDancing(on: boolean): void {
    const next = this.inMyceliumRave ? on : false;
    if (this.isDancing === next) return;
    this.isDancing = next;
    this.rideState = next ? 'dancing' : 'skating';
    this.activeRig.setGearVisible(!next && !this.ridingBike);
    if (!next) {
      this.danceSpinOffset = 0;
      this.activeRig.bodyPivot.position.set(0, 0, 0);
      this.activeRig.bodyPivot.rotation.set(0, 0, 0);
      this.activeRig.danceAuraRing.visible = false;
    } else if (this.cameraMode === 'free-cam') {
      this.cameraMode = 'third-person';
    }
    this.cb.onStateChange?.();
  }

  public toggleDanceMode(): void {
    this.setDancing(!this.isDancing);
  }

  public applyKnockback(vx: number, vy: number, vz: number): void {
    this.transition.active = false;
    this.grindingRailIdx = -1;
    this.wallRiding = false;
    if (this.ridingBike) {
      this.bikeVel.x += vx * 1.1;
      this.bikeVel.y += Math.max(vy * 0.6, 8);
      this.bikeVel.z += vz * 1.1;
    } else {
      this.velocity.x = vx;
      this.velocity.y = Math.max(vy, 10.5);
      this.velocity.z = vz;
      this.onGround = false;
    }
  }

  public triggerCameraShake(intensity = 1.2): void {
    this.cameraShake = Math.max(this.cameraShake, intensity);
  }

  public exitCavern(
    x: number,
    z: number,
    yaw: number,
    pitch: number,
    camera?: THREE.PerspectiveCamera,
  ): void {
    this.setDancing(false);
    this.inMyceliumRave = false;
    this.teleportImmediate(x, z, yaw, pitch, camera);
    this.cb.onStateChange?.();
  }

  private getSurfaceOrCavernFloorY(x: number, z: number): number {
    if (this.inMyceliumRave) {
      const distToStage = Math.hypot(x - this.cavernCenter.x, z - this.cavernCenter.z);
      return this.cavernCenter.y + (distToStage < 12.2 ? 1.4 : 0);
    }
    return Math.max(groundHeightAt(x, z), WATER_LEVEL + 0.12);
  }

  public flyTo(x: number, z: number, yaw: number, pitch = -0.14): void {
    this.grindingRailIdx = -1;
    this.wallRiding = false;
    const gy = Math.max(groundHeightAt(x, z), WATER_LEVEL + 1.4);
    this.transition.active = true;
    this.transition.targetPos.set(x, this.ridingBike ? gy + 2.2 : gy, z);
    this.transition.targetYaw = yaw;
    this.transition.targetPitch = pitch;
    this.velocity.set(0, 0, 0);
    this.bikeVel.set(0, 0, 0);
  }

  public teleportImmediate(
    x: number,
    z: number,
    yaw = this.yaw,
    pitch = this.pitch,
    camera?: THREE.PerspectiveCamera,
  ): void {
    this.transition.active = false;
    this.grindingRailIdx = -1;
    this.wallRiding = false;
    const gy = Math.max(groundHeightAt(x, z), WATER_LEVEL + 1.4);
    this.yaw = yaw;
    this.pitch = clamp(pitch, -1.12, 0.8);
    this.velocity.set(0, 0, 0);
    this.bikeVel.set(0, 0, 0);

    if (this.ridingBike) {
      this.bikePos.set(x, gy + 1.8, z);
      this.bikeYaw = yaw;
      this.bikeBank = 0;
      this.bikePitch = 0;
      this.position.copy(this.bikePos);
      this.hoverBike.root.position.copy(this.bikePos);
      this.hoverBike.root.rotation.set(0, this.bikeYaw, 0);
      this.hoverBike.bodyPivot.rotation.set(0, 0, 0);
      this.hoverBike.root.updateMatrixWorld(true);
      this.hoverBike.seatAnchor.getWorldPosition(_seatWorldPos);
      this.hoverBike.seatAnchor.getWorldQuaternion(_seatWorldQuat);
      this.avatar.position.copy(_seatWorldPos);
      this.avatar.quaternion.copy(_seatWorldQuat);
    } else {
      this.position.set(x, gy, z);
      this.onGround = true;
      this.isGliding = false;
      this.rideState = 'skating';
      this.avatarYaw = yaw;
      this.avatar.quaternion.identity();
      this.avatar.position.copy(this.position);
      this.avatar.rotation.set(0, this.avatarYaw, 0);
      this.parkBikeBesidePlayer();
    }

    const camDist = this.ridingBike ? this.cameraDistance + 2.2 : this.cameraDistance;
    const horiz = Math.cos(this.pitch) * camDist;
    const vert = -Math.sin(this.pitch) * camDist + (this.ridingBike ? 3.0 : 2.65);
    this.smoothCamPos.set(
      this.position.x + Math.sin(this.yaw) * horiz,
      this.position.y + vert,
      this.position.z + Math.cos(this.yaw) * horiz,
    );
    const camGround = Math.max(groundHeightAt(this.smoothCamPos.x, this.smoothCamPos.z), WATER_LEVEL) + 1.6;
    if (this.smoothCamPos.y < camGround) this.smoothCamPos.y = camGround;
    const lookAhead = this.ridingBike ? 6.0 : 4.2;
    this.smoothLookTarget.set(
      this.position.x - Math.sin(this.yaw) * lookAhead,
      this.position.y + 2.05,
      this.position.z - Math.cos(this.yaw) * lookAhead,
    );

    if (this.cameraMode === 'free-cam') this.freeCamPos.set(x, gy + 18, z);

    if (camera) {
      camera.position.copy(this.cameraMode === 'free-cam' ? this.freeCamPos : this.smoothCamPos);
      camera.lookAt(this.smoothLookTarget);
    }
  }

  public update(
    dt: number,
    elapsed: number,
    camera: THREE.PerspectiveCamera,
    colliders: ColliderRegistry,
    trickPark: WorldTrickPark,
    ravePulse?: RavePulseEnvelope,
  ): void {
    const safeDt = Math.min(dt, 0.05);

    // Tick timers
    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - safeDt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - safeDt);
    if (this.trickBufferTimer > 0) this.trickBufferTimer = Math.max(0, this.trickBufferTimer - safeDt);
    if (this.trickCooldown > 0) this.trickCooldown = Math.max(0, this.trickCooldown - safeDt);
    if (this.railRegrabCooldown > 0) this.railRegrabCooldown = Math.max(0, this.railRegrabCooldown - safeDt);
    if (this.wallRegrabCooldown > 0) this.wallRegrabCooldown = Math.max(0, this.wallRegrabCooldown - safeDt);
    if (this.flipAnimTimer > 0) this.flipAnimTimer = Math.max(0, this.flipAnimTimer - safeDt);
    if (this.bikeTrickTimer > 0) this.bikeTrickTimer = Math.max(0, this.bikeTrickTimer - safeDt);
    if (this.bikeTrickCooldown > 0) this.bikeTrickCooldown = Math.max(0, this.bikeTrickCooldown - safeDt);
    if (this.bikeCrestCooldown > 0) this.bikeCrestCooldown = Math.max(0, this.bikeCrestCooldown - safeDt);
    if (this.attackAnimTimer > 0) this.attackAnimTimer = Math.max(0, this.attackAnimTimer - safeDt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - safeDt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - safeDt);
    if (this.railBoostTimer > 0) this.railBoostTimer = Math.max(0, this.railBoostTimer - safeDt);
    if (this.comboBankedFlash > 0) this.comboBankedFlash = Math.max(0, this.comboBankedFlash - safeDt);
    if (this.bailFlash > 0) {
      this.bailFlash = Math.max(0, this.bailFlash - safeDt);
      if (this.bailFlash === 0) this.bailMessage = '';
    }
    if (this.sentenceFlashTimer > 0) {
      this.sentenceFlashTimer = Math.max(0, this.sentenceFlashTimer - safeDt);
      if (this.sentenceFlashTimer === 0) this.sentenceFlashBanner = '';
    }
    if (this.landingGradeTimer > 0) {
      this.landingGradeTimer = Math.max(0, this.landingGradeTimer - safeDt);
      if (this.landingGradeTimer === 0) this.lastLandingGrade = null;
    }
    if (this.vehicleBounceCooldown > 0) {
      this.vehicleBounceCooldown = Math.max(0, this.vehicleBounceCooldown - safeDt);
    }
    if (this.landingCrouchTimer > 0) {
      this.landingCrouchTimer = Math.max(0, this.landingCrouchTimer - safeDt);
    }
    if (this.bailStumbleTimer > 0) this.bailStumbleTimer = Math.max(0, this.bailStumbleTimer - safeDt);
    if (this.trickPoseTimer > 0) this.trickPoseTimer = Math.max(0, this.trickPoseTimer - safeDt);
    if (this.prevTrickSeqTimer > 0) {
      this.prevTrickSeqTimer = Math.max(0, this.prevTrickSeqTimer - safeDt);
      if (this.prevTrickSeqTimer === 0) this.prevTrickKey = null;
    }
    if (this.pendingTrickChordTimer > 0 && this.pendingTrickKey) {
      this.pendingTrickChordTimer = Math.max(0, this.pendingTrickChordTimer - safeDt);
      if (this.pendingTrickChordTimer === 0) {
        const keyToFire = this.pendingTrickKey;
        this.pendingTrickKey = null;
        this.prevTrickKey = keyToFire;
        this.prevTrickSeqTimer = 0.38;
        this.executeTrickModeMove([keyToFire], keyToFire, false);
      }
    }
    if (this.manualOrbitCooldown > 0 && !this.dragging) {
      this.manualOrbitCooldown = Math.max(0, this.manualOrbitCooldown - safeDt);
    }
    if (this.trickLabelTimer > 0) {
      this.trickLabelTimer = Math.max(0, this.trickLabelTimer - safeDt);
      if (this.trickLabelTimer === 0 && this.pendingComboPoints === 0) {
        this.currentTrickLabel = '';
      }
    }

    // Visual shield & halo spin on active fighter rig
    this.activeRig.shieldMesh.visible = this.shieldTimer > 0;
    if (this.shieldTimer > 0) {
      this.activeRig.shieldMesh.rotation.y = elapsed * 2.5;
      this.activeRig.shieldMesh.rotation.x = elapsed * 1.4;
    }
    if (this.activeRig.haloRing) {
      this.activeRig.haloRing.rotation.z = elapsed * 1.6;
    }

    // Handle active region teleport flight
    if (this.transition.active) {
      const k = 4.2;
      const targetRef = this.ridingBike ? this.bikePos : this.position;
      targetRef.x = THREE.MathUtils.damp(targetRef.x, this.transition.targetPos.x, k, safeDt);
      targetRef.z = THREE.MathUtils.damp(targetRef.z, this.transition.targetPos.z, k, safeDt);
      const targetGround = Math.max(groundHeightAt(targetRef.x, targetRef.z), WATER_LEVEL + 1.4);
      targetRef.y = THREE.MathUtils.damp(
        targetRef.y,
        this.ridingBike ? targetGround + 2.0 : targetGround,
        6.0,
        safeDt,
      );
      const dYaw = Math.atan2(
        Math.sin(this.transition.targetYaw - this.yaw),
        Math.cos(this.transition.targetYaw - this.yaw),
      );
      this.yaw += dYaw * (1 - Math.exp(-k * safeDt));
      this.pitch = THREE.MathUtils.damp(this.pitch, this.transition.targetPitch, k, safeDt);
      if (this.ridingBike) this.bikeYaw = this.yaw;
      else this.avatarYaw = this.yaw;

      if (
        Math.hypot(targetRef.x - this.transition.targetPos.x, targetRef.z - this.transition.targetPos.z) < 0.8 &&
        Math.abs(dYaw) < 0.04
      ) {
        this.transition.active = false;
        if (!this.ridingBike) this.parkBikeBesidePlayer();
      }
    }

    const moveF =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const moveR =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    // --- Free Cam Mode ---
    if (this.cameraMode === 'free-cam') {
      const moveU =
        (this.keys.has('KeyE') || this.keys.has('Space') ? 1 : 0) -
        (this.keys.has('KeyQ') || this.keys.has('KeyC') || this.keys.has('ControlLeft') ? 1 : 0);
      _forward
        .set(
          -Math.sin(this.yaw) * Math.cos(this.pitch),
          Math.sin(this.pitch),
          -Math.cos(this.yaw) * Math.cos(this.pitch),
        )
        .normalize();
      _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();
      const flySpeed = boost ? 130 : 52;
      _move.set(0, 0, 0).addScaledVector(_forward, moveF).addScaledVector(_right, moveR);
      _move.y += moveU;
      if (_move.lengthSq() > 0.001) {
        _move.normalize().multiplyScalar(flySpeed * safeDt);
        this.freeCamPos.add(_move);
      }
      const rCam = Math.hypot(this.freeCamPos.x, this.freeCamPos.z);
      if (!this.inMyceliumRave && rCam > WORLD_PLAYABLE_RADIUS + 80) {
        const s = (WORLD_PLAYABLE_RADIUS + 80) / rCam;
        this.freeCamPos.x *= s;
        this.freeCamPos.z *= s;
      }
      camera.position.lerp(this.freeCamPos, 1 - Math.exp(-10 * safeDt));
      _camTarget.copy(camera.position).add(_forward);
      camera.lookAt(_camTarget);
      return;
    }

    // --- Hover Bike Flight Mode (with Manual & Automatic Crest/Ramp Aerial Tricks!) ---
    if (this.ridingBike) {
      this.updateHoverBike(safeDt, elapsed, moveF, moveR, boost, camera, colliders, trickPark);
      return;
    }

    // =========================================================================
    // SKATE 3 (Dante: Energy Skateboard) & JSRF (Zeferra: Kinetic Inline Skates)
    // =========================================================================
    const isSkates = this.activeCharacter === 'zeferra';
    const stanceColor = ELEMENT_CONFIGS[this.activeElement].colorHex;
    const isGrinding = this.grindingRailIdx >= 0;

    // 1. RAIL / WIRE / LEDGE / POLE-TOP GRINDING PHYSICS (Spec §6: slope-reactive + surface-class SFX)
    if (isGrinding && !this.inMyceliumRave) {
      const activeRail = trickPark.rails[this.grindingRailIdx];
      this.rideState = 'grinding';
      this.onGround = false;
      this.isGliding = false;
      this.coyoteTimer = TRAVERSAL_TUNING.coyoteTimeSec;
      this.comboGraceTimer = this.getActiveGraceMax();
      if (activeRail) {
        this.currentLayer = activeRail.layer;
        this.activeSurfaceClass = activeRail.surfaceClass;
      }
      this.markSentenceWord('grind');

      const sample = trickPark.sampleRail(this.grindingRailIdx, this.grindDist, _railPos, _railTan);
      const dirX = _railTan.x * this.grindDir;
      const dirY = _railTan.y * this.grindDir;
      const dirZ = _railTan.z * this.grindDir;

      // Spec §6: Downhill slopes gain speed; uphill gently bleeds (God Flow ignores uphill bleed!)
      const surfaceSpeedBonus = activeRail?.surfaceClass === 'wire' ? 4.5 : 0;
      const targetGrindSpeed =
        ((isSkates ? 31.5 : 27.5) + surfaceSpeedBonus) * (boost ? 1.24 : 1.0);
      this.grindSpeed = THREE.MathUtils.damp(this.grindSpeed, targetGrindSpeed, 3.2, safeDt);
      if (dirY < -0.04) {
        this.grindSpeed += -dirY * TRAVERSAL_TUNING.downhillSlopeGain * safeDt;
      } else if (dirY > 0.06 && !this.assists.godFlow) {
        this.grindSpeed -= dirY * TRAVERSAL_TUNING.uphillSlopeBleed * safeDt;
      }
      this.grindSpeed = clamp(
        this.grindSpeed,
        this.assists.godFlow ? 24.0 : TRAVERSAL_TUNING.minGrindSpeed,
        TRAVERSAL_TUNING.maxGrindSpeed,
      );

      this.grindDist += this.grindDir * this.grindSpeed * safeDt;
      const nextSample = trickPark.sampleRail(this.grindingRailIdx, this.grindDist, _railPos, _railTan);
      this.grindDist = nextSample.wrappedDist;
      this.position.set(_railPos.x, _railPos.y + 0.14, _railPos.z);

      this.velocity.set(
        _railTan.x * this.grindDir * this.grindSpeed,
        _railTan.y * this.grindDir * this.grindSpeed,
        _railTan.z * this.grindDir * this.grindSpeed,
      );
      this.avatarYaw = Math.atan2(-_railTan.x * this.grindDir, -_railTan.z * this.grindDir);

      // Continuous rail sparks + distinct surface-class SFX (rail / ledge / wire / pole_bar)
      this.grindSparkTimer -= safeDt;
      if (this.grindSparkTimer <= 0) {
        this.grindSparkTimer = 0.065;
        const sparkCol = activeRail?.surfaceClass === 'wire' ? '#7eeeff' : stanceColor;
        this.cb.onEmitSparks?.(this.position.x, this.position.y + 0.08, this.position.z, 5, sparkCol, 9);
        this.cb.onGrindSpark?.(clamp(this.grindSpeed / 36, 0, 1), activeRail?.surfaceClass ?? 'rail');
      }

      // Passive rail points every 0.45s
      this.grindTrickTimer += safeDt;
      if (this.grindTrickTimer >= 0.48) {
        this.grindTrickTimer = 0;
        this.pendingComboPoints += 65;
      }

      // Rail Trick Mode (Hold Space on rail to use J/K/L/I/N + directional balance modifiers!)
      if (this.railSpaceHeld && this.keys.has('Space')) {
        this.railSpaceHoldTimer += safeDt;
        if (this.railSpaceHoldTimer >= 0.16 || this.railTrickUsedDuringHold) {
          this.trickModeActive = true;
          this.trickModeContext = 'rail';
          this.railLeanDir = moveR;
          this.activeRotationLabel =
            moveR < 0
              ? 'RAIL LEAN LEFT'
              : moveR > 0
                ? 'RAIL LEAN RIGHT'
                : moveF > 0
                  ? 'NOSE BALANCE'
                  : moveF < 0
                    ? 'TAIL BALANCE'
                    : 'RAIL TRICK STANCE';
        }
      } else {
        this.trickModeActive = false;
        this.trickModeContext = 'none';
        this.railLeanDir = 0;
        this.activeRotationLabel = '';
      }

      // Tap E while grinding -> Quick Switch Grind Trick!
      if (this.trickBufferTimer > 0 && this.trickCooldown <= 0) {
        this.trickBufferTimer = 0;
        this.trickCooldown = 0.42;
        const pool = isSkates ? ZEFERRA_GRIND_TRICKS : DANTE_GRIND_TRICKS;
        const label = pool[this.trickCycleIdx++ % pool.length];
        this.addTrick(label, 190);
        this.flipAnimTimer = 0.36;
        this.flipAxis = 'y';
        this.cb.onEmitSparks?.(this.position.x, this.position.y + 0.3, this.position.z, 14, '#ffe08a', 13);
      }

      // Jump off rail (Space) -> SUPERPOWERED FLIP LAUNCH + TRANSFER READY + COOLDOWN RECHARGE!
      if (this.jumpBufferTimer > 0) {
        this.jumpBufferTimer = 0;
        this.lastGuideRailIdx = this.grindingRailIdx;
        this.lastGuideLayer = this.currentLayer;
        this.touchedGroundSinceGuide = false;
        this.grindingRailIdx = -1;
        this.activeSurfaceClass = null;
        this.railRegrabCooldown = 0.26;
        this.railBoostTimer = 0.95;
        this.markSentenceWord('launch');

        const curSpd = Math.hypot(this.velocity.x, this.velocity.z);
        const boostSpd = clamp(
          Math.max(curSpd * 1.18, (isSkates ? 30.0 : 27.5) * TRAVERSAL_TUNING.exitSpeedRetention),
          25.0,
          42.0,
        );
        const nx = curSpd > 0.1 ? this.velocity.x / curSpd : -Math.sin(this.avatarYaw);
        const nz = curSpd > 0.1 ? this.velocity.z / curSpd : -Math.cos(this.avatarYaw);
        this.velocity.x = nx * boostSpd;
        this.velocity.z = nz * boostSpd;
        this.velocity.y = isSkates ? 18.8 : 20.4;

        // Automatic escalating flip/trick animation on rail launch!
        const tier = getTrickTier(this.comboMultiplier);
        const exitSpec = RAIL_EXIT_TIERS[tier];
        this.startFighterFlip(exitSpec);

        this.cb.onOlliePop?.(isSkates);
        this.addTrick(exitSpec.label, exitSpec.points, 'gear');
        this.cb.onRailOrWallBoost?.('rail', exitSpec.label);
        this.cb.onEmitSparks?.(
          this.position.x,
          this.position.y + 0.35,
          this.position.z,
          24 + tier * 6,
          tier >= 3 ? '#ffe08a' : stanceColor,
          17 + tier * 2,
        );
      } else if (nextSample.reachedEnd) {
        this.lastGuideRailIdx = this.grindingRailIdx;
        this.lastGuideLayer = this.currentLayer;
        this.touchedGroundSinceGuide = false;
        this.grindingRailIdx = -1;
        this.activeSurfaceClass = null;
        this.railRegrabCooldown = 0.3;
        this.railBoostTimer = 0.65;
        this.markSentenceWord('launch');
        this.velocity.x *= 1.12;
        this.velocity.z *= 1.12;
        this.velocity.y = Math.max(this.velocity.y, 13.5);
        this.flipAnimTimer = 0.42;
        this.flipAxis = isSkates ? 'y' : 'x';
        this.addTrick('RAIL END LAUNCH', 200);
        this.cb.onRailOrWallBoost?.('rail', 'RAIL END LAUNCH');
      }
    }
    // 2. WALL-RIDE & WALL-JUMP PHYSICS
    else if (this.wallRiding && !this.inMyceliumRave) {
      this.rideState = 'wallriding';
      this.wallRideTimer += safeDt;
      this.comboGraceTimer = 1.6;

      const wallSpd = isSkates ? 28.5 : 26.0;
      const moveX = this.wallTangent.x * this.wallMoveSign;
      const moveZ = this.wallTangent.z * this.wallMoveSign;
      this.velocity.set(moveX * wallSpd, Math.max(-1.4, 2.4 - this.wallRideTimer * 2.2), moveZ * wallSpd);
      this.position.addScaledVector(this.velocity, safeDt);
      this.avatarYaw = Math.atan2(-moveX, -moveZ);

      this.grindSparkTimer -= safeDt;
      if (this.grindSparkTimer <= 0) {
        this.grindSparkTimer = 0.08;
        this.cb.onEmitSparks?.(this.position.x, this.position.y + 0.7, this.position.z, 5, this.wallColor, 9);
      }

      const stillOnWall = trickPark.findWallRideSurface(this.position, 2.4);

      // Wall-Jump! -> SUPERPOWERED HIGH FLIP LAUNCH + BOOST + COOLDOWN RECHARGE!
      if (this.jumpBufferTimer > 0) {
        this.jumpBufferTimer = 0;
        this.wallRiding = false;
        this.wallRegrabCooldown = 0.32;
        this.railBoostTimer = 1.05;
        this.velocity.x = this.wallNormal.x * 22.0 + moveX * 17.5;
        this.velocity.y = isSkates ? 19.6 : 21.0; // Explosive super-height wall kick!
        this.velocity.z = this.wallNormal.z * 22.0 + moveZ * 17.5;
        this.avatarYaw = Math.atan2(-this.velocity.x, -this.velocity.z);
        const tier = getTrickTier(this.comboMultiplier);
        const wallSpec: TrickSpec =
          tier >= 4
            ? { label: 'WALL-LAUNCH 720 CORKSCREW', points: 680, style: 'corkscrew', turns: 2, duration: 0.62 }
            : tier === 3
              ? { label: 'WALL-LAUNCH 540 MISTY FLIP', points: 490, style: 'corkscrew', turns: 1.5, duration: 0.56 }
              : tier === 2
                ? { label: 'WALL-RIDE BACKFLIP LAUNCH', points: 360, style: 'backflip', turns: 1, duration: 0.5 }
                : { label: 'WALL-RIDE SUPER FLIP', points: 290, style: 'spin', turns: 1, duration: 0.46 };
        this.startFighterFlip(wallSpec);
        this.addTrick(wallSpec.label, wallSpec.points, 'gear');
        this.cb.onWallJump?.();
        this.cb.onRailOrWallBoost?.('wall', wallSpec.label);
        this.cb.onEmitSparks?.(this.position.x, this.position.y + 1.0, this.position.z, 26 + tier * 5, this.wallColor, 18);
      } else if (!stillOnWall || this.wallRideTimer > 1.55) {
        this.wallRiding = false;
        this.wallRegrabCooldown = 0.35;
        this.velocity.x += this.wallNormal.x * 8.5;
        this.velocity.z += this.wallNormal.z * 8.5;
      }
    }
    // 3. STANDARD SKATING / BLADING & SPACE-HOLD AIRBORNE GLIDE + TRICK MODE PHYSICS
    else {
      const holdingSpaceAir =
        !this.onGround &&
        !this.inMyceliumRave &&
        this.bailStumbleTimer <= 0 &&
        this.keys.has('Space');
      this.trickModeActive = holdingSpaceAir;
      this.trickModeContext = holdingSpaceAir ? 'air' : 'none';
      this.railLeanDir = 0;

      if (holdingSpaceAir) {
        // SPACE-HOLD AIRBORNE TRICK + GLIDE MODE:
        // WASD / Arrows become 3D flip & spin rotation controls instead of horizontal steering!
        this.comboGraceTimer = Math.max(this.comboGraceTimer, 1.4);
        const pitchRate = 6.2; // rad/s (~355 deg/s frontflip/backflip)
        const spinRate = 7.4; // rad/s (~424 deg/s 360 spin)

        if (moveF !== 0) {
          const dPitch = moveF * pitchRate * safeDt;
          this.manualPitch += dPitch;
          this.accumPitchRad += dPitch;
        }
        if (moveR !== 0) {
          const dSpin = -moveR * spinRate * safeDt;
          this.manualSpin += dSpin;
          this.accumSpinRad += dSpin;
        }
        const targetRoll = moveR !== 0 && moveF !== 0 ? -moveR * 0.65 : -moveR * 0.28;
        this.manualRoll = THREE.MathUtils.damp(this.manualRoll, targetRoll, 9.5, safeDt);

        // Award live flip milestones every full 360° of manual pitch!
        const flipsNow = Math.floor(Math.abs(this.accumPitchRad) / (Math.PI * 2));
        if (flipsNow > this.completedFlips) {
          this.completedFlips = flipsNow;
          const isFront = this.accumPitchRad > 0;
          const flipName =
            flipsNow >= 3
              ? isFront
                ? 'TRIPLE FRONTFLIP'
                : 'TRIPLE BACKFLIP'
              : flipsNow === 2
                ? isFront
                  ? 'DOUBLE FRONTFLIP'
                  : 'DOUBLE BACKFLIP'
                : isFront
                  ? 'FRONTFLIP'
                  : 'BACKFLIP';
          this.lastTrickInput = isFront ? 'W FLIP' : 'S FLIP';
          this.addTrick(flipName, 260 + (flipsNow - 1) * 140, 'gear');
          this.cb.onEmitSparks?.(
            this.position.x,
            this.position.y + 0.5,
            this.position.z,
            18 + flipsNow * 5,
            flipsNow >= 2 ? '#ffe08a' : stanceColor,
            14,
          );
        }

        // Award live spin / corkscrew milestones every 180° of manual yaw spin!
        const halfSpinsNow = Math.floor(Math.abs(this.accumSpinRad) / Math.PI);
        if (halfSpinsNow > this.completedHalfSpins) {
          this.completedHalfSpins = halfSpinsNow;
          const deg = halfSpinsNow * 180;
          const isCork = Math.abs(this.accumPitchRad) > 1.2 || moveF !== 0;
          const spinLabel = isCork ? `CORKSCREW ${deg}°` : `AIR ${deg}° SPIN`;
          this.lastTrickInput = this.accumSpinRad > 0 ? `A ${deg}°` : `D ${deg}°`;
          this.addTrick(spinLabel, 175 + halfSpinsNow * 65, 'gear');
          this.cb.onEmitSparks?.(
            this.position.x,
            this.position.y + 0.5,
            this.position.z,
            12 + halfSpinsNow * 3,
            deg >= 540 ? '#ffe08a' : stanceColor,
            12,
          );
        }

        // Update crisp live HUD rotation label
        const pitchDeg = Math.round((Math.abs(this.accumPitchRad) * 180) / Math.PI);
        const spinDeg = Math.round((Math.abs(this.accumSpinRad) * 180) / Math.PI);
        if (moveF !== 0 && moveR !== 0) {
          this.activeRotationLabel = `CORKSCREW ${Math.max(pitchDeg, spinDeg)}°`;
        } else if (moveF > 0) {
          this.activeRotationLabel = `FRONTFLIP ${pitchDeg}°`;
        } else if (moveF < 0) {
          this.activeRotationLabel = `BACKFLIP ${pitchDeg}°`;
        } else if (moveR !== 0) {
          this.activeRotationLabel = `SPIN ${spinDeg}°`;
        } else {
          this.activeRotationLabel = 'GLIDE TRICK MODE';
        }

        // Gentle aerodynamic coast in Trick Glide Mode (no sudden air-steering fighting your flips)
        this.velocity.x = THREE.MathUtils.damp(this.velocity.x, this.velocity.x * 0.992, 0.55, safeDt);
        this.velocity.z = THREE.MathUtils.damp(this.velocity.z, this.velocity.z * 0.992, 0.55, safeDt);
        this.carveLean = THREE.MathUtils.damp(this.carveLean, 0, 8, safeDt);
      } else {
        // Not holding Space in air: smoothly level manual flip/roll angles back to upright!
        const shortestPitch = Math.atan2(Math.sin(this.manualPitch), Math.cos(this.manualPitch));
        const shortestSpin = Math.atan2(Math.sin(this.manualSpin), Math.cos(this.manualSpin));
        const levelDamp = this.onGround ? 18.0 : 9.5;
        this.manualPitch = THREE.MathUtils.damp(shortestPitch, 0, levelDamp, safeDt);
        this.manualSpin = THREE.MathUtils.damp(shortestSpin, 0, levelDamp, safeDt);
        this.manualRoll = THREE.MathUtils.damp(this.manualRoll, 0, levelDamp, safeDt);
        this.activeRotationLabel =
          !this.onGround && Math.abs(shortestPitch) > 0.35 ? 'LEVELING FOR LANDING' : '';

        _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        _move.set(0, 0, 0).addScaledVector(_forward, moveF).addScaledVector(_right, moveR);

        const isMoving = _move.lengthSq() > 0.001 && this.bailStumbleTimer <= 0;
        // Asymmetric tuning: Zeferra inline skates accelerate faster & hit higher carve speed;
        // Dante skateboard pumps smoothly with higher pop ollies!
        const baseSpeed = isSkates ? 18.5 : 16.5;
        const boostSpeed = isSkates ? 34.0 : 30.5;
        const targetSpeed = boost ? boostSpeed : baseSpeed;
        const accelDamp = this.onGround ? (isSkates ? 9.5 : 6.4) : 4.6;
        const coastDamp = this.onGround ? (isSkates ? 4.5 : 2.8) : 0.72;

        if (isMoving) {
          _move.normalize();
          this.velocity.x = THREE.MathUtils.damp(this.velocity.x, _move.x * targetSpeed, accelDamp, safeDt);
          this.velocity.z = THREE.MathUtils.damp(this.velocity.z, _move.z * targetSpeed, accelDamp, safeDt);
          const moveYaw = Math.atan2(-_move.x, -_move.z);
          const diff = Math.atan2(Math.sin(moveYaw - this.avatarYaw), Math.cos(moveYaw - this.avatarYaw));
          this.avatarYaw += diff * (1 - Math.exp(-(isSkates ? 13.5 : 9.5) * safeDt));
          this.carveLean = THREE.MathUtils.damp(this.carveLean, clamp(diff * 0.9, -0.42, 0.42), 9, safeDt);
        } else {
          this.velocity.x = THREE.MathUtils.damp(this.velocity.x, 0, coastDamp, safeDt);
          this.velocity.z = THREE.MathUtils.damp(this.velocity.z, 0, coastDamp, safeDt);
          this.carveLean = THREE.MathUtils.damp(this.carveLean, 0, 8, safeDt);
        }

        // Mark APPROACH & RECOVER words in the Movement Sentence when carving at speed on ground!
        const gSpd = Math.hypot(this.velocity.x, this.velocity.z);
        if (this.onGround && gSpd > 10.5) {
          this.markSentenceWord('approach');
          if (this.sentenceSteps.land) {
            this.markSentenceWord('recover');
          }
        }
      }

      // Spec §5: Coyote-time (0.115s) & Jump Input Buffer (0.125s) Ollie!
      if (this.onGround) {
        this.coyoteTimer = TRAVERSAL_TUNING.coyoteTimeSec;
      }
      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && this.bailStumbleTimer <= 0) {
        this.jumpBufferTimer = 0;
        this.coyoteTimer = 0;
        this.onGround = false;
        this.accumPitchRad = 0;
        this.accumSpinRad = 0;
        this.completedFlips = 0;
        this.completedHalfSpins = 0;
        this.markSentenceWord('launch');
        this.velocity.y = isSkates ? 14.5 : 15.8;
        this.cb.onOlliePop?.(isSkates);
        if (Math.hypot(this.velocity.x, this.velocity.z) > 10) {
          this.cb.onEmitSparks?.(this.position.x, this.position.y + 0.15, this.position.z, 8, stanceColor, 9);
        }
      }

      // Spec §6: Generous Guide Snap (Rails, Ledges, Overhead Wires, Pole-Top Perches) + Transfer & Layer Scoring!
      if (!this.inMyceliumRave && this.railRegrabCooldown <= 0) {
        const baseSnap = this.assists.godFlow
          ? TRAVERSAL_TUNING.godFlowRailCaptureDist
          : this.assists.wideGrindCapture
            ? TRAVERSAL_TUNING.wideRailCaptureDist
            : TRAVERSAL_TUNING.baseRailCaptureDist;
        const snapRadius =
          this.trickBufferTimer > 0
            ? baseSnap + 0.9
            : !this.onGround && this.velocity.y <= 5.5
              ? baseSnap
              : 0;
        if (snapRadius > 0) {
          const excludeIdx = !this.touchedGroundSinceGuide && this.railRegrabCooldown > -0.2 ? -1 : -1;
          const hit = trickPark.findNearestRail(this.position, snapRadius, excludeIdx);
          if (hit) {
            const isTransfer =
              !this.touchedGroundSinceGuide &&
              this.lastGuideRailIdx >= 0 &&
              this.lastGuideRailIdx !== hit.railIndex;
            const prevLayer = this.currentLayer;
            const nextLayer = hit.rail.layer;
            const layerDelta = nextLayer - prevLayer;

            this.grindingRailIdx = hit.railIndex;
            this.grindDist = hit.distAlong;
            this.currentLayer = nextLayer;
            this.activeSurfaceClass = hit.rail.surfaceClass;
            const dot = this.velocity.x * hit.tangent.x + this.velocity.z * hit.tangent.z;
            this.grindDir = dot >= -0.05 ? 1 : -1;
            this.grindSpeed = Math.max(
              isSkates ? 27.5 : 24.5,
              Math.hypot(this.velocity.x, this.velocity.z) * 1.15,
            );
            this.grindTrickTimer = 0;
            this.trickBufferTimer = 0;
            this.onGround = false;
            this.manualPitch = 0;
            this.manualRoll = 0;
            this.position.set(hit.point.x, hit.point.y + 0.14, hit.point.z);
            this.cb.onRailSnap?.();
            this.markSentenceWord('grind');

            if (isTransfer) {
              // Spec §6 & §7: True Rail-to-Rail Transfer steps up combo multiplier!
              this.transferChainCount += 1;
              this.comboMultiplier = Math.min(8, this.comboMultiplier + 1);
              this.markSentenceWord('transfer');
              const transferTitle =
                hit.rail.surfaceClass === 'wire'
                  ? 'SKY WIRE TRANSFER'
                  : hit.rail.surfaceClass === 'pole_bar'
                    ? 'POLE-TOP TRANSFER'
                    : 'RAIL TRANSFER';
              this.addTrick(transferTitle, TRAVERSAL_TUNING.transferBonusPts, 'gear');
              this.cb.onEmitSparks?.(hit.point.x, hit.point.y, hit.point.z, 26, '#ffe08a', 16);
            } else {
              const entryLabel =
                hit.rail.surfaceClass === 'wire'
                  ? 'OVERHEAD WIRE GRIND'
                  : hit.rail.surfaceClass === 'pole_bar'
                    ? 'POLE-TOP PERCH'
                    : hit.rail.surfaceClass === 'ledge'
                      ? 'UNDERPASS LEDGE GRIND'
                      : isSkates
                        ? 'SOUL GRIND'
                        : '50-50 GRIND';
              const entryPts =
                hit.rail.surfaceClass === 'wire'
                  ? TRAVERSAL_TUNING.wireGrindBonusPts
                  : hit.rail.surfaceClass === 'pole_bar'
                    ? TRAVERSAL_TUNING.polePerchBonusPts
                    : 185;
              this.addTrick(entryLabel, entryPts, 'gear');
              this.cb.onEmitSparks?.(hit.point.x, hit.point.y, hit.point.z, 18, hit.rail.color, 13);
            }

            // Spec §4: Clean Layer Change is a scored event!
            if (Math.abs(layerDelta) >= 1 && !this.touchedGroundSinceGuide) {
              this.addTrick(
                layerDelta > 0
                  ? `UP-TRANSFER · ${LAYER_LABELS[nextLayer]}`
                  : `DROP-TRANSFER · ${LAYER_LABELS[nextLayer]}`,
                TRAVERSAL_TUNING.layerChangeBonusPts,
                'gear',
              );
            }

            this.lastGuideRailIdx = hit.railIndex;
            this.lastGuideLayer = nextLayer;
            this.touchedGroundSinceGuide = false;
          }
        }
      }

      // Mid-air E Trick if we didn't just snap to a rail — ESCALATES WITH COMBO MULTIPLIER!
      if (this.grindingRailIdx < 0 && !this.onGround && this.trickBufferTimer > 0 && this.trickCooldown <= 0) {
        this.trickBufferTimer = 0;
        this.trickCooldown = 0.42;
        const tier = getTrickTier(this.comboMultiplier);
        const pool = isSkates ? ZEFERRA_AIR_TIERS[tier] : DANTE_AIR_TIERS[tier];
        const spec = pool[this.trickCycleIdx++ % pool.length];
        this.startFighterFlip(spec);
        this.velocity.y = Math.max(this.velocity.y, 4.4 + tier * 0.65);
        this.addTrick(spec.label, spec.points, 'gear');
        this.cb.onEmitSparks?.(
          this.position.x,
          this.position.y + 0.5,
          this.position.z,
          12 + tier * 5,
          tier >= 3 ? '#ffe08a' : stanceColor,
          11 + tier * 2,
        );
      }

      // Spec §5: 3-Phase JSRF Float Jump Gravity (0.85x rise, 0.58x apex float, 1.15x crisp fall) + Space-Hold Glide
      const holdingJump = this.keys.has('Space');
      this.isGliding = !this.onGround && this.velocity.y < -1.0 && holdingJump;
      let gravity: number;
      if (this.isGliding) {
        gravity = -5.0;
      } else if (this.velocity.y > TRAVERSAL_TUNING.apexVelBand) {
        gravity = -TRAVERSAL_TUNING.baseGravity * TRAVERSAL_TUNING.riseGravityMult;
      } else if (Math.abs(this.velocity.y) <= TRAVERSAL_TUNING.apexVelBand) {
        gravity = -TRAVERSAL_TUNING.baseGravity * TRAVERSAL_TUNING.apexFloatGravityMult;
      } else {
        gravity = -TRAVERSAL_TUNING.baseGravity * TRAVERSAL_TUNING.fallGravityMult;
      }

      this.prevYForVehicle = this.position.y;
      this.velocity.y += gravity * safeDt;
      if (this.isGliding && this.velocity.y < -3.4) this.velocity.y = -3.4;

      this.position.x += this.velocity.x * safeDt;
      this.position.y += this.velocity.y * safeDt;
      this.position.z += this.velocity.z * safeDt;

      // Spec §3.6 & US-6.3: Moving Street Vehicle Roof Bounce (Land) vs. Head-on Body Block!
      if (!this.inMyceliumRave && this.vehicleBounceCooldown <= 0) {
        const vehHit = trickPark.checkVehicleInteraction(
          this.position,
          this.prevYForVehicle,
          this.velocity.y,
          this.assists.vehicleRoofBounce || this.assists.godFlow,
        );
        if (vehHit) {
          if (vehHit.kind === 'roof_bounce') {
            this.vehicleBounceCooldown = 0.32;
            this.position.y = vehHit.topY + 0.1;
            const curH = Math.hypot(this.velocity.x, this.velocity.z);
            if (curH < 16) {
              this.velocity.x += vehHit.vx * 0.45;
              this.velocity.z += vehHit.vz * 0.45;
            }
            this.velocity.y = 16.6;
            this.onGround = false;
            this.manualPitch = 0;
            this.manualRoll = 0;
            this.markSentenceWord('land');
            this.markSentenceWord('launch');
            this.comboGraceTimer = this.getActiveGraceMax();
            this.addTrick('VEHICLE ROOF BOUNCE', TRAVERSAL_TUNING.vehicleRoofBouncePts, 'gear');
            this.cb.onVehicleBounce?.(vehHit.label);
            this.cb.onEmitSparks?.(this.position.x, vehHit.topY + 0.1, this.position.z, 20, '#7eeeff', 15);
          } else {
            this.vehicleBounceCooldown = 0.55;
            if (this.assists.godFlow) {
              // God Flow effortless roof-vault over street traffic
              this.position.y = vehHit.topY + 0.2;
              this.velocity.y = 15.0;
              this.onGround = false;
              this.addTrick('GOD FLOW VAULT', 220, 'gear');
              this.cb.onVehicleBounce?.(vehHit.label);
            } else {
              this.position.x += vehHit.normalX * 1.4;
              this.position.z += vehHit.normalZ * 1.4;
              this.velocity.x = vehHit.normalX * 10;
              this.velocity.z = vehHit.normalZ * 10;
              this.triggerBail('landing');
            }
          }
        }
      }

      // Check Wall-Ride entry when airborne at speed near any Multi-Role Billboard!
      const horizSpd = Math.hypot(this.velocity.x, this.velocity.z);
      if (!this.inMyceliumRave && !this.onGround && this.wallRegrabCooldown <= 0 && horizSpd > 8.5) {
        const wallHit = trickPark.findWallRideSurface(this.position, this.assists.wideGrindCapture ? 2.45 : 1.9);
        if (wallHit) {
          const isTransferFromGuide = !this.touchedGroundSinceGuide && this.lastGuideRailIdx >= 0;
          this.wallRiding = true;
          this.wallRideTimer = 0;
          this.wallSurfaceId = wallHit.surfaceId;
          this.wallNormal.copy(wallHit.normal);
          this.wallTangent.copy(wallHit.tangent);
          this.wallColor = wallHit.color;
          this.currentLayer = wallHit.layer;
          const tanDot = this.velocity.x * wallHit.tangent.x + this.velocity.z * wallHit.tangent.z;
          this.wallMoveSign = tanDot >= 0 ? 1 : -1;
          this.position.copy(wallHit.point);
          this.markSentenceWord('grind');
          if (isTransferFromGuide) {
            this.transferChainCount += 1;
            this.comboMultiplier = Math.min(8, this.comboMultiplier + 1);
            this.markSentenceWord('transfer');
            this.addTrick('BILLBOARD WALL TRANSFER', TRAVERSAL_TUNING.transferBonusPts, 'gear');
          } else {
            this.addTrick('BILLBOARD WALL RIDE', 195);
          }
          this.touchedGroundSinceGuide = false;
          this.lastGuideRailIdx = -2; // Mark wall-ride as a transfer source
          this.cb.onRailSnap?.();
        }
      }

      // Perimeter & Architectural Colliders
      if (this.inMyceliumRave) {
        const dx = this.position.x - this.cavernCenter.x;
        const dz = this.position.z - this.cavernCenter.z;
        const rCav = Math.hypot(dx, dz);
        if (rCav > this.cavernRadius - 5) {
          const s = (this.cavernRadius - 5) / rCav;
          this.position.x = this.cavernCenter.x + dx * s;
          this.position.z = this.cavernCenter.z + dz * s;
        }
      } else {
        if (this.arenaConfineRadius > 0) {
          const adx = this.position.x - this.arenaConfineCenter.x;
          const adz = this.position.z - this.arenaConfineCenter.z;
          const distFromArena = Math.hypot(adx, adz);
          if (distFromArena > this.arenaConfineRadius) {
            const scale = this.arenaConfineRadius / distFromArena;
            this.position.x = this.arenaConfineCenter.x + adx * scale;
            this.position.z = this.arenaConfineCenter.z + adz * scale;
          }
        } else {
          const distFromCenter = Math.hypot(this.position.x, this.position.z);
          if (distFromCenter > WORLD_PLAYABLE_RADIUS) {
            const scale = WORLD_PLAYABLE_RADIUS / distFromCenter;
            this.position.x *= scale;
            this.position.z *= scale;
          }
        }
        colliders.resolvePosition(this.position, 0.85);
      }

      // Ground + Elevated Building Rooftop Deck + Launch Ramp Support
      let supportY = this.getSurfaceOrCavernFloorY(this.position.x, this.position.z);
      if (!this.inMyceliumRave) {
        const deckY = trickPark.sampleElevatedDecks(this.position.x, this.position.z, this.position.y);
        if (deckY !== null && deckY > supportY) {
          supportY = deckY;
        }
      }
      const ramp = !this.inMyceliumRave ? trickPark.sampleRamps(this.position.x, this.position.z, this.position.y) : null;
      if (ramp && ramp.onRamp && ramp.height > supportY) {
        supportY = ramp.height;
        if (ramp.nearLip && horizSpd > 11.5 && this.velocity.y <= 5) {
          this.velocity.x = ramp.launchVx;
          this.velocity.y = ramp.launchVy;
          this.velocity.z = ramp.launchVz;
          this.onGround = false;
          this.markSentenceWord('launch');
          this.addTrick('RAMP LAUNCH', 185);
          this.cb.onOlliePop?.(isSkates);
          this.cb.onEmitSparks?.(this.position.x, this.position.y + 0.3, this.position.z, 16, stanceColor, 14);
        }
      }

      if (this.position.y <= supportY) {
        const wasAirborne = !this.onGround;
        this.position.y = supportY;
        this.velocity.y = 0;
        this.onGround = true;
        this.isGliding = false;
        this.trickModeActive = false;
        this.trickModeContext = 'none';
        this.activeRotationLabel = '';
        this.activeSurfaceClass = null;
        this.rideState = this.isDancing ? 'dancing' : 'skating';

        if (wasAirborne) {
          this.touchedGroundSinceGuide = true;
          this.lastGuideRailIdx = -1;

          // Spec §6: Clean (<30°) vs Sketchy (30–60°) vs Bail (>60° or mid-flip) Landing Grading!
          const pitchErr = Math.abs(Math.atan2(Math.sin(this.manualPitch), Math.cos(this.manualPitch)));
          const rollErr = Math.abs(Math.atan2(Math.sin(this.manualRoll), Math.cos(this.manualRoll)));
          const landSpd = Math.hypot(this.velocity.x, this.velocity.z);

          let yawAlignDeg = 0;
          if (landSpd > 6.5) {
            const velYaw = Math.atan2(-this.velocity.x, -this.velocity.z);
            const yawDiff = Math.abs(
              Math.atan2(Math.sin(velYaw - this.avatarYaw), Math.cos(velYaw - this.avatarYaw)),
            );
            yawAlignDeg = (yawDiff * 180) / Math.PI;
          }

          if (!this.assists.godFlow && (pitchErr > 0.88 || rollErr > 1.05)) {
            this.triggerBail('landing');
          } else if (
            !this.assists.godFlow &&
            landSpd > 15.5 &&
            yawAlignDeg > TRAVERSAL_TUNING.sketchyLandingDeg &&
            pitchErr > 0.35
          ) {
            this.triggerBail('landing');
          } else if (
            !this.assists.godFlow &&
            landSpd > 8.0 &&
            (yawAlignDeg > TRAVERSAL_TUNING.cleanLandingDeg || pitchErr > 0.42)
          ) {
            // Sketchy landing: keeps 72% speed, longer crouch, trims combo grace
            this.velocity.x *= TRAVERSAL_TUNING.sketchySpeedRetention;
            this.velocity.z *= TRAVERSAL_TUNING.sketchySpeedRetention;
            this.landingCrouchTimer = 0.34;
            this.lastLandingGrade = 'sketchy';
            this.landingGradeTimer = 1.25;
            this.comboGraceTimer = Math.min(this.comboGraceTimer, this.getActiveGraceMax() * 0.62);
            this.markSentenceWord('land');
            this.cb.onLandingGrade?.('sketchy');
            this.manualPitch = 0;
            this.manualSpin = 0;
            this.manualRoll = 0;
            this.accumPitchRad = 0;
            this.accumSpinRad = 0;
            this.completedFlips = 0;
            this.completedHalfSpins = 0;
          } else {
            // Clean landing: 100% speed preserved, short crisp crouch, quiet confirmation tick!
            this.landingCrouchTimer = 0.2;
            this.lastLandingGrade = 'clean';
            this.landingGradeTimer = 1.25;
            this.comboGraceTimer = this.getActiveGraceMax();
            this.markSentenceWord('land');
            if (landSpd > 9.5) this.markSentenceWord('recover');
            this.cb.onLandingGrade?.('clean');
            this.manualPitch = 0;
            this.manualSpin = 0;
            this.manualRoll = 0;
            this.accumPitchRad = 0;
            this.accumSpinRad = 0;
            this.completedFlips = 0;
            this.completedHalfSpins = 0;
          }
        }
      } else if (this.position.y > supportY + 0.45) {
        this.onGround = false;
        this.rideState = 'airborne';
      }

      // Bank pending trick combo after ground grace window (paused in air/grind/God Flow!)
      if (this.onGround && this.pendingComboPoints > 0 && !this.assists.godFlow) {
        this.comboGraceTimer -= safeDt;
        if (this.comboGraceTimer <= 0) {
          this.transferChainCount = 0;
          this.bankCombo();
        }
      }
    }

    // Update live Vertical Layer classification (L0 Street -> L4 Rooftop + L2 Underpass)
    const groundFloor = this.getSurfaceOrCavernFloorY(this.position.x, this.position.z);
    const heightAboveTerrain = Math.max(0, this.position.y - groundFloor);
    if (this.grindingRailIdx < 0 && !this.wallRiding) {
      const inUnderpass = !this.inMyceliumRave && trickPark.isInUnderpass(this.position);
      this.currentLayer = inferVerticalLayer(heightAboveTerrain, inUnderpass);
    }

    // Spec §7: Update Next-Guide Line Preview Tint in 3D space (zero allocations!)
    const fwdLookX = -Math.sin(this.avatarYaw);
    const fwdLookZ = -Math.cos(this.avatarYaw);
    const showLinePreview =
      this.assists.linePreviewTint &&
      !this.inMyceliumRave &&
      (!this.onGround || this.grindingRailIdx >= 0 || this.wallRiding || Math.hypot(this.velocity.x, this.velocity.z) > 12);
    trickPark.updateLinePreview(
      this.position,
      fwdLookX,
      fwdLookZ,
      this.grindingRailIdx,
      showLinePreview,
    );

    // Update parked hover bike idle visuals
    const bikeGround = Math.max(groundHeightAt(this.bikePos.x, this.bikePos.z), WATER_LEVEL);
    this.bikeBank = THREE.MathUtils.damp(this.bikeBank, 0, 5.0, safeDt);
    this.bikePitch = THREE.MathUtils.damp(this.bikePitch, 0, 5.0, safeDt);
    this.hoverBike.root.position.copy(this.bikePos);
    this.hoverBike.root.rotation.set(0, this.bikeYaw, 0);
    this.hoverBike.bodyPivot.rotation.set(this.bikePitch, 0, this.bikeBank);
    this.hoverBike.updateVisuals(elapsed, 0, false, Math.max(0, this.bikePos.y - bikeGround), false);

    // Update active fighter animation (Skate 3 vs JSRF vs Dance Mode)
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.speedKmh = Math.round(horizSpeed * 3.6);
    this.altitude = Math.round(heightAboveTerrain);

    this.updateFighterAnimation(safeDt, elapsed, horizSpeed, boost, ravePulse);

    // Spec §7 & §8: Dynamic Speed FOV (+8.5° at top speed/grinds, toggleable in Assists)
    const speedFovTarget = !this.assists.dynamicSpeedFov
      ? TRAVERSAL_TUNING.baseFovDeg
      : this.railBoostTimer > 0
        ? TRAVERSAL_TUNING.baseFovDeg + TRAVERSAL_TUNING.maxSpeedFovBonusDeg
        : this.rideState === 'grinding' || this.rideState === 'wallriding'
          ? TRAVERSAL_TUNING.baseFovDeg + 6.5
          : TRAVERSAL_TUNING.baseFovDeg +
            clamp((horizSpeed - 12) * 0.42, 0, TRAVERSAL_TUNING.maxSpeedFovBonusDeg);
    this.currentFov = THREE.MathUtils.damp(this.currentFov, speedFovTarget, 6.5, safeDt);
    if (Math.abs(camera.fov - this.currentFov) > 0.05) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }

    // Camera Yaw Tracking:
    // - In Enemy Lock-On mode: orient smoothly toward the locked target.
    // - Otherwise: rotate smoothly behind the character's head so the camera turns with the character!
    if (this.bossLockTarget && !this.dragging) {
      const ldx = this.bossLockTarget.x - this.position.x;
      const ldz = this.bossLockTarget.z - this.position.z;
      if (Math.hypot(ldx, ldz) > 2.2) {
        const lockYaw = Math.atan2(-ldx, -ldz);
        const diff = Math.atan2(Math.sin(lockYaw - this.yaw), Math.cos(lockYaw - this.yaw));
        this.yaw += diff * (1 - Math.exp(-5.5 * safeDt));
      }
    } else if (!this.bossLockTarget && !this.dragging && !this.transition.active && !this.isDancing) {
      const onRailOrWall = this.rideState === 'grinding' || this.wallRiding;
      if (onRailOrWall || (this.manualOrbitCooldown <= 0 && moveF >= 0)) {
        if (onRailOrWall) this.manualOrbitCooldown = 0;
        const diff = Math.atan2(
          Math.sin(this.avatarYaw - this.yaw),
          Math.cos(this.avatarYaw - this.yaw),
        );
        const followRate = onRailOrWall
          ? 8.5
          : moveR !== 0
            ? 5.2
            : 6.4;
        this.yaw += diff * (1 - Math.exp(-followRate * safeDt));
      }
    }

    // Spec §8: Readability-First Chase Camera (Speed-scaled 5–10m Look-Ahead + L3/L4 Vertical Drop Look-Down)
    this.cameraDistance = THREE.MathUtils.damp(this.cameraDistance, this.targetCameraDistance, 7, safeDt);
    const horiz = Math.cos(this.pitch) * this.cameraDistance;
    const highLayerLift = this.currentLayer >= 3 && !this.onGround && this.velocity.y < -2 ? 1.45 : 0;
    const vert = -Math.sin(this.pitch) * this.cameraDistance + 2.65 + highLayerLift;
    _desiredCamPos.set(
      this.position.x + Math.sin(this.yaw) * horiz,
      this.position.y + vert,
      this.position.z + Math.cos(this.yaw) * horiz,
    );
    const camFloor = this.getSurfaceOrCavernFloorY(_desiredCamPos.x, _desiredCamPos.z) + 1.4;
    if (_desiredCamPos.y < camFloor) _desiredCamPos.y = camFloor;

    const camAlpha = 1 - Math.exp(-12.0 * safeDt);
    this.smoothCamPos.lerp(_desiredCamPos, camAlpha);
    if (this.bossLockTarget) {
      _camTarget.set(
        THREE.MathUtils.lerp(this.position.x, this.bossLockTarget.x, 0.34),
        THREE.MathUtils.lerp(this.position.y + 2.1, this.bossLockTarget.y + 3.2, 0.3),
        THREE.MathUtils.lerp(this.position.z, this.bossLockTarget.z, 0.34),
      );
    } else {
      const lookAheadDist = THREE.MathUtils.lerp(
        TRAVERSAL_TUNING.lookAheadMinM,
        TRAVERSAL_TUNING.lookAheadMaxM,
        clamp(horizSpeed / 30, 0, 1),
      );
      const dropTiltY =
        this.currentLayer >= 3 && !this.onGround && this.velocity.y < -2.5
          ? -TRAVERSAL_TUNING.highLayerDropLookDownM
          : 0;
      _camTarget.set(
        this.position.x - Math.sin(this.yaw) * lookAheadDist,
        this.position.y + 1.95 + dropTiltY,
        this.position.z - Math.cos(this.yaw) * lookAheadDist,
      );
    }
    this.smoothLookTarget.lerp(_camTarget, camAlpha);

    camera.position.copy(this.smoothCamPos);
    if (this.cameraShake > 0.01) {
      this.cameraShake = Math.max(0, this.cameraShake - safeDt * 1.85);
      camera.position.x += Math.sin(elapsed * 54) * this.cameraShake * 0.72;
      camera.position.y += Math.cos(elapsed * 63) * this.cameraShake * 0.52;
    }
    camera.lookAt(this.smoothLookTarget);
  }

  private updateFighterAnimation(
    safeDt: number,
    elapsed: number,
    horizSpeed: number,
    boost: boolean,
    ravePulse?: RavePulseEnvelope,
  ): void {
    const rig = this.activeRig;
    const isSkates = this.activeCharacter === 'zeferra';
    this.avatar.position.copy(this.position);
    rig.gliderWing.visible = this.isGliding;

    if (this.isDancing && this.inMyceliumRave && this.onGround) {
      const pulse = ravePulse ?? {
        beat: Math.exp(-(((elapsed * 140) / 60) % 1) * 7),
        bass: 0.6,
        mid: 0.5,
        high: 0.4,
        phase: (elapsed * 140) / 60,
      };
      const beatWave = Math.sin(pulse.phase * Math.PI);
      this.danceSpinOffset += safeDt * (Math.floor(pulse.phase / 8) % 3 === 2 ? 4.2 : 0);
      rig.bodyPivot.position.y = pulse.beat * 0.34;
      rig.bodyPivot.rotation.set(pulse.beat * 0.1, 0, beatWave * 0.22);
      rig.leftArm.rotation.set(-2.3 + beatWave * 0.65, 0, 0.42);
      rig.rightArm.rotation.set(-2.3 - beatWave * 0.65, 0, -0.42);
      rig.danceAuraRing.visible = true;
      const auraScale = 0.92 + pulse.beat * 0.48;
      rig.danceAuraRing.scale.set(auraScale, auraScale, 1);
      rig.danceAuraRing.rotation.z = elapsed * 2.2;
      rig.danceAuraMat.color.setHSL((0.82 + elapsed * 0.14) % 1, 0.92, 0.62);
      this.avatar.rotation.set(0, this.avatarYaw + this.danceSpinOffset, 0);
      return;
    }

    rig.danceAuraRing.visible = false;
    this.danceSpinOffset = 0;

    // Bail stumble animation (clear wipeout/recovery visual feedback!)
    if (this.bailStumbleTimer > 0) {
      const stumblePhase = this.bailStumbleTimer / 0.62;
      rig.bodyPivot.rotation.set(
        0.52 * stumblePhase,
        Math.sin(stumblePhase * Math.PI * 3) * 0.45,
        Math.sin(stumblePhase * Math.PI * 4) * 0.58,
      );
      rig.bodyPivot.position.y = -0.18 * stumblePhase;
      rig.leftArm.rotation.set(-0.9, 0, 1.35);
      rig.rightArm.rotation.set(-0.9, 0, -1.35);
      this.avatar.rotation.set(0, this.avatarYaw, 0);
      return;
    }

    // Wall-ride dramatic 42-deg tilt away from wall
    const wallRoll = this.wallRiding ? this.wallMoveSign * 0.68 : 0;
    const railTrickRoll = this.rideState === 'grinding' ? -this.railLeanDir * 0.42 : 0;
    const targetRoll = this.wallRiding ? wallRoll : this.rideState === 'grinding' ? railTrickRoll : this.carveLean;
    const targetPitch =
      this.rideState === 'grinding'
        ? -0.14
        : boost && horizSpeed > 14
          ? 0.22
          : clamp(horizSpeed * 0.008, 0, 0.16);

    const hasManualAirRotation =
      !this.onGround &&
      this.rideState !== 'grinding' &&
      !this.wallRiding &&
      (this.trickModeActive || Math.abs(this.manualPitch) > 0.02 || Math.abs(this.manualSpin) > 0.02);

    if (hasManualAirRotation) {
      // Apply real-time manual Space-Hold Trick Mode pitch/spin/roll rotations!
      rig.bodyPivot.rotation.x = this.manualPitch;
      rig.bodyPivot.rotation.y = this.manualSpin;
      rig.bodyPivot.rotation.z = this.manualRoll;
    } else {
      rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, targetRoll, 11, safeDt);
      rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, targetPitch, 10, safeDt);
    }

    // Escalating Mid-Air / Rail Trick Animation (Kickflips -> Backflips -> 360/540 -> 720 Corkscrews & Double Backflips!)
    if (this.flipAnimTimer > 0) {
      const p = clamp(1 - this.flipAnimTimer / Math.max(0.1, this.flipDuration), 0, 1);
      const totalRad = Math.PI * 2 * this.flipTurns;
      if (this.flipStyle === 'backflip' || this.flipStyle === 'double_backflip') {
        rig.bodyPivot.rotation.x = (hasManualAirRotation ? this.manualPitch : 0) - p * totalRad;
        if (!hasManualAirRotation) rig.bodyPivot.rotation.y = 0;
        rig.leftArm.rotation.set(-1.35, 0, 0.78);
        rig.rightArm.rotation.set(-1.35, 0, -0.78);
      } else if (this.flipStyle === 'corkscrew') {
        rig.bodyPivot.rotation.x =
          (hasManualAirRotation ? this.manualPitch : 0) -
          p * Math.PI * 2 * Math.max(1, Math.floor(this.flipTurns));
        rig.bodyPivot.rotation.y = (hasManualAirRotation ? this.manualSpin : 0) + p * totalRad;
        rig.bodyPivot.rotation.z = Math.sin(p * Math.PI) * 0.65;
        rig.leftArm.rotation.set(-1.2, 0, 1.05);
        rig.rightArm.rotation.set(-1.2, 0, -1.05);
      } else if (this.flipStyle === 'spin' || isSkates) {
        rig.bodyPivot.rotation.y = (hasManualAirRotation ? this.manualSpin : 0) + p * totalRad;
        rig.leftArm.rotation.set(-1.05, 0, 0.92);
        rig.rightArm.rotation.set(-1.05, 0, -0.92);
      } else {
        // Dante's Energy Skateboard flips sharply beneath his boots (Kickflip / Heelflip / Laser Flip)
        if (!hasManualAirRotation) rig.bodyPivot.rotation.y = Math.sin(p * Math.PI) * 0.55;
        if (this.flipAxis === 'z') rig.boardPivot.rotation.set(0, 0, p * totalRad);
        else if (this.flipAxis === 'x') rig.boardPivot.rotation.set(p * totalRad, 0, 0);
        else rig.boardPivot.rotation.set(0, p * totalRad, 0);
        rig.boardPivot.position.y = 0.17 + Math.sin(p * Math.PI) * 0.38;
      }
    } else {
      if (!hasManualAirRotation) {
        rig.bodyPivot.rotation.y = THREE.MathUtils.damp(
          rig.bodyPivot.rotation.y,
          this.rideState === 'grinding' && !isSkates ? 0.58 : 0, // Boardslide/side-stance for Dante!
          10,
          safeDt,
        );
      }
      if (!isSkates) {
        rig.boardPivot.rotation.set(
          this.trickPoseTimer > 0 && this.trickPoseStyle === 'tweak' ? 0.45 : 0,
          this.rideState === 'grinding' ? 0.65 : 0,
          this.trickPoseTimer > 0 && this.trickPoseStyle === 'stall' ? 0.72 : 0,
        );
        rig.boardPivot.position.y =
          this.trickPoseTimer > 0 && this.trickPoseStyle === 'grab' ? 0.36 : 0.17;
      }
    }

    // Locomotion stance: Dante stands side-stance on Energy Skateboard; Zeferra carves alternating inline skate strides!
    this.walkCycle += safeDt * (horizSpeed * 0.58 + 1.5);
    const swing = Math.sin(this.walkCycle) * clamp(horizSpeed / 18, 0, 1);

    if (this.attackAnimTimer > 0) {
      const slashSwing = Math.sin((this.attackAnimTimer / 0.24) * Math.PI) * 1.85;
      rig.rightArm.rotation.set(-1.45 - slashSwing * 0.5, 0, -0.85);
      rig.leftArm.rotation.set(-0.65, 0, 0.55);
    } else if (this.trickPoseTimer > 0) {
      // Expressive J/K/L/I/N Grab, Handplant, Stall & Elemental Trick Poses!
      if (this.trickPoseStyle === 'stall') {
        // Christ Air / Quantum Starfish wide T-pose
        rig.leftArm.rotation.set(-0.1, 0, 1.55);
        rig.rightArm.rotation.set(-0.1, 0, -1.55);
      } else if (this.trickPoseStyle === 'grab') {
        rig.leftArm.rotation.set(0.95, 0, 0.35);
        rig.rightArm.rotation.set(-1.25, 0, -0.95);
      } else if (this.trickPoseStyle === 'handplant') {
        rig.leftArm.rotation.set(-2.55, 0, 0.28);
        rig.rightArm.rotation.set(0.85, 0, -0.65);
      } else {
        rig.leftArm.rotation.set(-1.15, 0, 1.15);
        rig.rightArm.rotation.set(-1.15, 0, -1.15);
      }
      rig.bodyPivot.position.y = 0.16;
    } else if (this.rideState === 'grinding') {
      // Wide balance-arms grind pose!
      const bal = Math.sin(elapsed * 7.5) * 0.22;
      rig.leftArm.rotation.set(-0.35, 0, 1.15 + bal);
      rig.rightArm.rotation.set(-0.35, 0, -1.15 + bal);
      rig.bodyPivot.position.y = 0.08 + Math.abs(Math.sin(elapsed * 12)) * 0.05;
    } else if (isSkates) {
      // JSRF rhythmic inline skating strides
      rig.leftBoot.position.set(-0.22 - swing * 0.12, 0.34 + Math.max(0, swing) * 0.14, swing * 0.36);
      rig.rightBoot.position.set(0.22 - swing * 0.12, 0.34 + Math.max(0, -swing) * 0.14, -swing * 0.36);
      rig.leftArm.rotation.set(-swing * 0.85, 0, 0.35);
      rig.rightArm.rotation.set(swing * 0.85, 0, -0.35);
      rig.bodyPivot.position.y = Math.abs(swing) * 0.1;
    } else {
      // Skate 3 deck stance (front/back boots planted cleanly on the Energy Skateboard)
      rig.leftBoot.position.set(-0.08, 0.42, -0.38);
      rig.rightBoot.position.set(0.08, 0.42, 0.38);
      rig.leftArm.rotation.set(-0.25, 0, 0.52 + this.carveLean * 0.6);
      rig.rightArm.rotation.set(-0.25, 0, -0.52 + this.carveLean * 0.6);
      rig.bodyPivot.position.y = Math.sin(elapsed * 4.2) * 0.03;
    }

    rig.cloakMesh.rotation.x = 0.12 + clamp(horizSpeed * 0.015, 0, 0.42);
    rig.scarfOrRibbons.rotation.x = -0.25 - clamp(horizSpeed * 0.025, 0, 0.65) - Math.sin(elapsed * 10) * 0.12;
    this.avatar.rotation.set(0, this.avatarYaw, 0);
  }

  private updateHoverBike(
    safeDt: number,
    elapsed: number,
    moveF: number,
    moveR: number,
    sprint: boolean,
    camera: THREE.PerspectiveCamera,
    colliders: ColliderRegistry,
    trickPark: WorldTrickPark,
  ): void {
    const moveU =
      (this.keys.has('Space') ? 1 : 0) -
      (this.keys.has('KeyC') || this.keys.has('KeyQ') || this.keys.has('ControlLeft') ? 1 : 0);

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _move.set(0, 0, 0).addScaledVector(_forward, moveF).addScaledVector(_right, moveR);

    const isMovingHoriz = _move.lengthSq() > 0.001;
    const maxSpeed = sprint ? 260.0 : 95.0;

    let yawDelta = 0;
    if (isMovingHoriz) {
      _move.normalize();
      this.bikeVel.x = THREE.MathUtils.damp(this.bikeVel.x, _move.x * maxSpeed, sprint ? 5.8 : 5.0, safeDt);
      this.bikeVel.z = THREE.MathUtils.damp(this.bikeVel.z, _move.z * maxSpeed, sprint ? 5.8 : 5.0, safeDt);
      const desiredYaw = Math.atan2(-_move.x, -_move.z);
      yawDelta = Math.atan2(Math.sin(desiredYaw - this.bikeYaw), Math.cos(desiredYaw - this.bikeYaw));
      this.bikeYaw += yawDelta * (1 - Math.exp(-7.5 * safeDt));
    } else {
      this.bikeVel.x = THREE.MathUtils.damp(this.bikeVel.x, 0, 3.8, safeDt);
      this.bikeVel.z = THREE.MathUtils.damp(this.bikeVel.z, 0, 3.8, safeDt);
    }

    const verticalSpeed = sprint ? 78.0 : 46.0;
    this.bikeVel.y = THREE.MathUtils.damp(this.bikeVel.y, moveU * verticalSpeed, moveU !== 0 ? 6.8 : 5.4, safeDt);
    this.bikePos.addScaledVector(this.bikeVel, safeDt);

    if (this.arenaConfineRadius > 0 && this.arenaAllowsBike) {
      const bdx = this.bikePos.x - this.arenaConfineCenter.x;
      const bdz = this.bikePos.z - this.arenaConfineCenter.z;
      const bDist = Math.hypot(bdx, bdz);
      if (bDist > this.arenaConfineRadius + 4) {
        const s = (this.arenaConfineRadius + 4) / bDist;
        this.bikePos.x = this.arenaConfineCenter.x + bdx * s;
        this.bikePos.z = this.arenaConfineCenter.z + bdz * s;
      }
    } else {
      const distFromCenter = Math.hypot(this.bikePos.x, this.bikePos.z);
      if (distFromCenter > WORLD_PLAYABLE_RADIUS) {
        const s = WORLD_PLAYABLE_RADIUS / distFromCenter;
        this.bikePos.x *= s;
        this.bikePos.z *= s;
      }
    }
    colliders.resolvePosition(this.bikePos, 1.35);

    let groundY = Math.max(groundHeightAt(this.bikePos.x, this.bikePos.z), WATER_LEVEL);
    const bikeDeckY = trickPark.sampleElevatedDecks(this.bikePos.x, this.bikePos.z, this.bikePos.y);
    if (bikeDeckY !== null && bikeDeckY > groundY) {
      groundY = bikeDeckY;
    }
    const minHoverY = groundY + 1.35;
    if (this.bikePos.y < minHoverY) {
      this.bikePos.y = minHoverY;
      if (this.bikeVel.y < 0) this.bikeVel.y = 0;
    } else if (this.bikePos.y > 380) {
      this.bikePos.y = 380;
      if (this.bikeVel.y > 0) this.bikeVel.y = 0;
    }

    const horizSpeed = Math.hypot(this.bikeVel.x, this.bikeVel.z);
    this.prevBikeHorizSpeed = horizSpeed;
    const speedRatio = clamp(horizSpeed / 120, 0, 2.0);
    this.speedKmh = Math.round(horizSpeed * 3.6);
    const altitudeRaw = Math.max(0, this.bikePos.y - groundY);
    this.altitude = Math.round(altitudeRaw);

    // AUTOMATIC HOVER BIKE TRICKS: Boosting over ramps or terrain crests launches into aerial stunts!
    const groundDrop = this.prevBikeGroundY - groundY;
    this.prevBikeGroundY = groundY;
    if (sprint && horizSpeed > 52 && this.bikeCrestCooldown <= 0 && this.bikeTrickCooldown <= 0) {
      const ramp = trickPark.sampleRamps(this.bikePos.x, this.bikePos.z, this.bikePos.y);
      if (ramp && ramp.onRamp && ramp.nearLip) {
        this.bikeCrestCooldown = 1.4;
        this.bikeVel.y = Math.max(this.bikeVel.y, 32.0);
        this.triggerHoverBikeAerialTrick('RAMP BOOST');
      } else if (groundDrop > 0.38 && altitudeRaw > 2.4 && altitudeRaw < 24) {
        this.bikeCrestCooldown = 1.65;
        this.bikeVel.y = Math.max(this.bikeVel.y, 24.0);
        this.triggerHoverBikeAerialTrick('CREST LAUNCH');
      }
    }

    // Bank Hover Bike combo after grace timer when cruising low & not actively tricking
    if (this.pendingComboPoints > 0 && this.bikeTrickTimer <= 0 && altitudeRaw < 4.5) {
      this.comboGraceTimer -= safeDt;
      if (this.comboGraceTimer <= 0) {
        this.bankCombo();
      }
    }

    this.bikeBank = THREE.MathUtils.damp(
      this.bikeBank,
      clamp(-yawDelta * 1.15 - moveR * 0.24 * Math.min(1, speedRatio + 0.25), -0.56, 0.56),
      7.5,
      safeDt,
    );
    this.bikePitch = THREE.MathUtils.damp(
      this.bikePitch,
      clamp((this.bikeVel.y / 52) * 0.34 - (moveF > 0 ? 0.08 * Math.min(1, speedRatio) : 0), -0.38, 0.44),
      7.5,
      safeDt,
    );

    // Apply escalating Hover Bike aerial flip / barrel roll / 720 corkscrew rotation!
    let trickPitch = 0;
    let trickYaw = 0;
    let trickRoll = 0;
    if (this.bikeTrickTimer > 0) {
      const p = clamp(1 - this.bikeTrickTimer / Math.max(0.1, this.bikeTrickDuration), 0, 1);
      const totalRad = Math.PI * 2 * this.bikeTrickTurns;
      if (this.bikeTrickStyle === 'backflip' || this.bikeTrickStyle === 'double_backflip') {
        trickPitch = -p * totalRad;
      } else if (this.bikeTrickStyle === 'spin') {
        trickYaw = p * totalRad * this.bikeTrickDir;
      } else if (this.bikeTrickStyle === 'corkscrew') {
        trickPitch = -p * Math.PI * 2 * Math.max(1, Math.floor(this.bikeTrickTurns));
        trickRoll = p * totalRad * this.bikeTrickDir;
      } else {
        trickRoll = p * totalRad * this.bikeTrickDir;
      }
    }

    this.hoverBike.root.position.copy(this.bikePos);
    this.hoverBike.root.rotation.set(0, this.bikeYaw, 0);
    this.hoverBike.bodyPivot.rotation.set(
      this.bikePitch + trickPitch,
      trickYaw,
      this.bikeBank + trickRoll,
    );
    this.bikeBoostingLive =
      (sprint && (horizSpeed > 12 || Math.abs(this.bikeVel.y) > 4)) || this.bikeTrickTimer > 0;
    this.hoverBike.updateVisuals(
      elapsed,
      speedRatio,
      this.bikeBoostingLive,
      altitudeRaw,
      true,
    );

    this.hoverBike.root.updateMatrixWorld(true);
    this.hoverBike.seatAnchor.getWorldPosition(_seatWorldPos);
    this.hoverBike.seatAnchor.getWorldQuaternion(_seatWorldQuat);
    this.avatar.position.copy(_seatWorldPos);
    this.avatar.quaternion.copy(_seatWorldQuat);
    this.position.copy(this.bikePos);

    const targetFov = sprint && horizSpeed > 28 ? 74 : 56 + Math.min(7.5, speedRatio * 4.2);
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 5.5, safeDt);
    if (Math.abs(camera.fov - this.currentFov) > 0.05) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }

    if (this.bossLockTarget && !this.dragging) {
      const ldx = this.bossLockTarget.x - this.bikePos.x;
      const ldz = this.bossLockTarget.z - this.bikePos.z;
      if (Math.hypot(ldx, ldz) > 3.2) {
        const lockYaw = Math.atan2(-ldx, -ldz);
        const diff = Math.atan2(Math.sin(lockYaw - this.yaw), Math.cos(lockYaw - this.yaw));
        this.yaw += diff * (1 - Math.exp(-4.2 * safeDt));
      }
    } else if (!this.bossLockTarget && !this.dragging && !this.transition.active && this.manualOrbitCooldown <= 0 && moveF >= 0) {
      const diff = Math.atan2(
        Math.sin(this.bikeYaw - this.yaw),
        Math.cos(this.bikeYaw - this.yaw),
      );
      const bikeFollowRate = isMovingHoriz ? 6.0 : 4.5;
      this.yaw += diff * (1 - Math.exp(-bikeFollowRate * safeDt));
    }

    const desiredDist = this.targetCameraDistance + 2.0 + (sprint && horizSpeed > 28 ? 3.2 : 0);
    this.cameraDistance = THREE.MathUtils.damp(this.cameraDistance, desiredDist, 6.5, safeDt);
    const horiz = Math.cos(this.pitch) * this.cameraDistance;
    const vert = -Math.sin(this.pitch) * this.cameraDistance + 3.0;
    _desiredCamPos.set(
      this.bikePos.x + Math.sin(this.yaw) * horiz,
      this.bikePos.y + vert,
      this.bikePos.z + Math.cos(this.yaw) * horiz,
    );
    const camFloor = Math.max(groundHeightAt(_desiredCamPos.x, _desiredCamPos.z), WATER_LEVEL) + 1.5;
    if (_desiredCamPos.y < camFloor) _desiredCamPos.y = camFloor;
    const camAlpha = 1 - Math.exp(-10.5 * safeDt);
    this.smoothCamPos.lerp(_desiredCamPos, camAlpha);
    if (this.bossLockTarget) {
      _camTarget.set(
        THREE.MathUtils.lerp(this.bikePos.x, this.bossLockTarget.x, 0.28),
        THREE.MathUtils.lerp(this.bikePos.y + 2.2, this.bossLockTarget.y + 2.4, 0.25),
        THREE.MathUtils.lerp(this.bikePos.z, this.bossLockTarget.z, 0.28),
      );
    } else {
      _camTarget.set(
        this.bikePos.x - Math.sin(this.yaw) * 6.0,
        this.bikePos.y + 2.15,
        this.bikePos.z - Math.cos(this.yaw) * 6.0,
      );
    }
    this.smoothLookTarget.lerp(_camTarget, camAlpha);

    camera.position.copy(this.smoothCamPos);
    if (this.cameraShake > 0.01) {
      this.cameraShake = Math.max(0, this.cameraShake - safeDt * 1.45);
      camera.position.x += Math.sin(elapsed * 54) * this.cameraShake * 0.85;
      camera.position.y += Math.cos(elapsed * 63) * this.cameraShake * 0.65;
    }
    camera.lookAt(this.smoothLookTarget);
  }

  public dispose(): void {
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.domElement.removeEventListener('wheel', this.handleWheel);
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
