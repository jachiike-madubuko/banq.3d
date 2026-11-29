import * as THREE from 'three';
import {
  BANQ_REGIONS,
  RegionId,
  STORY_LOCATIONS,
  StoryStateId,
} from '../canon/wiki';
import { WorldAtmosphere } from './atmosphere';
import { GeneratedRegionTrack, WorldAmbientAudio } from './audio';
import { ChunkManager } from './chunks';
import { ColliderRegistry } from './colliders';
import { BanqCombatSystem, CombatEvents } from './combatSystem';
import {
  CharacterId,
  comboDamageMultiplier,
  CombatHudSnapshot,
  ElementStanceId,
  GameShellMode,
  getTrickTier,
} from './combatTypes';
import { WorldEnvironment } from './environment';
import { clamp } from './noise';
import { ActiveNpcDialog, WorldNpcManager } from './npcs';
import { createPainterlyUniforms, PainterlyUniforms } from './painterly';
import { CameraMode, WorldPlayer } from './player';
import { CanonSquadManager } from './squadSystem';
import { buildAirDominion } from './regions/airDominion';
import { buildCitadel } from './regions/citadel';
import { buildCollective } from './regions/collective';
import { buildColosseum, ColosseumBuildResult } from './regions/colosseum';
import { buildGenesisSeam, RegionBuildResult } from './regions/genesisSeam';
import { buildHive } from './regions/hive';
import {
  buildMyceliumRave,
  MYCELIUM_CAVERN_SPAWN,
  MYCELIUM_ENTRANCE_POS,
  MYCELIUM_EXIT_POS,
  MyceliumRaveBuildResult,
} from './regions/myceliumRave';
import { groundHeightAt, regionAt } from './terrain';
import { createProceduralTextures, ProceduralTextures } from './textures';
import { WorldTrickPark } from './trickPark';
import { WorldWater } from './water';

export type PortalPrompt = 'enter-rave' | 'exit-rave' | null;

export interface HudSnapshot {
  region: RegionId;
  storyState: StoryStateId;
  nearbyLandmark: string;
  x: number;
  y: number;
  z: number;
  timeOfDay: number;
  cameraMode: CameraMode;
  isGliding: boolean;
  ridingBike: boolean;
  speedKmh: number;
  altitude: number;
  inMyceliumRave: boolean;
  isDancing: boolean;
  nearPortal: PortalPrompt;
  audioActive: boolean;
  weatherLabel: string;
  fusionBanner: boolean;
  npcDialog: ActiveNpcDialog | null;
  combat: CombatHudSnapshot;
}

export interface MinimapPose {
  x: number;
  z: number;
  yaw: number;
  bikeX: number;
  bikeZ: number;
  ridingBike: boolean;
  region: RegionId;
  inMyceliumRave: boolean;
}

export interface BanqDebugHandle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  player: WorldPlayer;
  hoverBike: THREE.Group;
  env: WorldEnvironment;
  colosseum: THREE.Group;
  zephyra: THREE.Group;
  seamIsland: THREE.Group;
  city: THREE.Group;
  landmark: THREE.Group;
  hiveCity: THREE.Group;
  hiveCore: THREE.Group;
  collective: THREE.Group;
  airDominion: THREE.Group;
  myceliumRave: THREE.Group;
  trickPark: THREE.Group;
  chunks: ChunkManager;
  teleport: (x: number, z: number, yaw?: number, pitch?: number) => void;
  teleportToStoryLocation: (locationId: string) => void;
  setStoryState: (state: StoryStateId) => void;
  enterMyceliumRave: () => void;
  exitMyceliumRave: () => void;
  switchCharacter: () => void;
  startGame: (starter?: CharacterId) => void;
  startColosseumTrial: () => void;
}

declare global {
  interface Window {
    __banq?: BanqDebugHandle;
  }
}

function detectSoftwareWebGL(): boolean {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export class BanqWorldEngine {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly env: WorldEnvironment;
  public readonly chunks: ChunkManager;
  public readonly water: WorldWater;
  public readonly player: WorldPlayer;
  public readonly audio: WorldAmbientAudio;
  public readonly painterly: PainterlyUniforms;
  public readonly trickPark: WorldTrickPark;
  public readonly combat: BanqCombatSystem;
  public readonly squad: CanonSquadManager;

  private readonly textures: ProceduralTextures;
  private readonly atmosphere: WorldAtmosphere;
  private readonly colliders: ColliderRegistry;
  private readonly surfaceRoot = new THREE.Group();
  private readonly colosseum: ColosseumBuildResult;
  private readonly citadelRes: RegionBuildResult;
  private readonly collectiveRes: RegionBuildResult;
  private readonly myceliumRave: MyceliumRaveBuildResult;
  private readonly npcs: WorldNpcManager;
  private readonly updaters: Array<(dt: number, elapsed: number) => void> = [];
  private readonly isSoftwareGl: boolean;
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snap: HudSnapshot) => void;
  private readonly onContextStatus?: (lost: boolean) => void;
  private readonly poseListeners = new Set<(pose: MinimapPose) => void>();

  // Game Shell, Story State & Combat Resources
  private shellMode: GameShellMode = 'title';
  private storyState: StoryStateId = 's1_semifinals';
  private hp = 100;
  private readonly maxHp = 100;
  private bindingCharge = 45; // Start partially charged so players quickly experience Fusion!
  private skillCooldown = 0;
  private readonly skillMaxCooldown = 2.6;
  private heavyCooldown = 0;
  private readonly heavyMaxCooldown = 3.8;
  private dodgeCooldown = 0;
  private readonly dodgeMaxCooldown = 1.5;
  private parryFlashTimer = 0;
  private bossLockOn = true;
  private readonly bossPosVec = new THREE.Vector3();
  private totalScore = 0;
  private hitstopTimer = 0;

  private frameId = 0;
  private disposed = false;
  private lastTimestamp = performance.now();
  private elapsed = 0;
  private hudTimer = 0;
  private fusionBannerTimer = 0;
  private lastRegion: RegionId = 'colosseum';
  private activeNpcDialog: ActiveNpcDialog | null = null;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    onContextStatus?: (lost: boolean) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onContextStatus = onContextStatus;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.35, 6400);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    // Core painterly PBR & procedural asset systems
    this.painterly = createPainterlyUniforms();
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.colliders = new ColliderRegistry();
    this.env = new WorldEnvironment(this.scene, this.renderer, this.isSoftwareGl);
    this.chunks = new ChunkManager(this.painterly, this.textures.stoneBump);
    this.water = new WorldWater();
    this.atmosphere = new WorldAtmosphere(this.textures);
    this.audio = new WorldAmbientAudio();
    this.trickPark = new WorldTrickPark(this.textures, this.painterly);
    this.combat = new BanqCombatSystem(this.textures, this.painterly);
    this.squad = new CanonSquadManager(this.textures, this.painterly);

    this.surfaceRoot.name = 'BanqSurfaceWorld';
    this.surfaceRoot.add(this.chunks.group);
    this.surfaceRoot.add(this.water.mesh);
    this.surfaceRoot.add(this.atmosphere.points);
    this.surfaceRoot.add(this.trickPark.group);
    this.surfaceRoot.add(this.combat.group);
    this.surfaceRoot.add(this.squad.group);
    this.scene.add(this.surfaceRoot);

    // Build Battle Colosseum, all 4 BANQ Regions, Distant Genesis Seam Island, and Mycelium Rave
    this.colosseum = buildColosseum(this.textures, this.painterly, this.colliders);
    const seamRes = buildGenesisSeam(this.textures, this.painterly, this.colliders);
    this.citadelRes = buildCitadel(this.textures, this.painterly, this.colliders);
    const hiveRes = buildHive(this.textures, this.painterly, this.colliders);
    this.collectiveRes = buildCollective(this.textures, this.painterly, this.colliders);
    const airRes = buildAirDominion(this.textures, this.painterly, this.colliders);
    this.myceliumRave = buildMyceliumRave(this.textures, this.painterly, this.colliders);
    this.npcs = new WorldNpcManager(this.textures, this.painterly);

    this.surfaceRoot.add(
      this.colosseum.group,
      seamRes.group,
      this.citadelRes.group,
      hiveRes.group,
      this.collectiveRes.group,
      airRes.group,
      this.myceliumRave.entranceGroup,
      this.npcs.surfaceGroup,
    );
    this.npcs.cavernGroup.visible = false;
    this.scene.add(this.myceliumRave.cavernGroup, this.npcs.cavernGroup);

    this.updaters.push(
      seamRes.update,
      this.citadelRes.update,
      hiveRes.update,
      this.collectiveRes.update,
      airRes.update,
    );

    // Dual-Character Skate/Blade Action Player
    this.player = new WorldPlayer(
      this.renderer.domElement,
      this.textures,
      this.painterly,
      {
        onStateChange: () => this.pushHudSnapshot(),
        onInteract: () => this.triggerPortalAction(),
        onPrimaryAttack: (isAir) => this.handlePrimaryAttack(isAir),
        onTechSkill: () => this.handleTechSkill(),
        onHeavyBreak: (isAir) => this.handleHeavyBreak(isAir),
        onDodgeParry: () => this.handleDodgeParry(),
        onToggleLockOn: () => this.toggleBossLockOn(),
        onFusionOverdrive: () => this.handleFusionOverdrive(),
        onCharacterSwitch: (nextChar) => {
          this.audio.playCharacterSwitch();
          this.squad.setActiveLeader(
            nextChar,
            this.player.position,
            this.player.avatarYaw,
            this.combat,
          );
          this.pushHudSnapshot();
        },
        onElementSwitch: (stance) => {
          this.audio.playElementAttack(stance, false);
          this.pushHudSnapshot();
        },
        onStartTrial: () => {
          if (this.isPlayerInColosseum() && !this.combat.trialActive && !this.combat.bossDuelActive) {
            this.startColosseumTrial();
          }
        },
        onStartBossDuel: () => {
          if (!this.combat.isBossEncounterActive()) {
            this.startBossDuel();
          }
        },
        onEmitSparks: (x, y, z, count, colorHex, speed) => {
          this.combat.emitSparks(x, y, z, count, colorHex, speed);
        },
        onOlliePop: (isSkates) => this.audio.playOlliePop(isSkates),
        onRailSnap: () => this.audio.playRailSnap(),
        onGrindSpark: (p) => this.audio.playGrindSpark(p),
        onWallJump: () => this.audio.playWallJump(),
        onRailOrWallBoost: () => {
          // Superpowered rail jump-off & wall-jump boost recharges combat moves faster + feeds Binding!
          this.skillCooldown = Math.max(0, this.skillCooldown - 1.15);
          this.heavyCooldown = Math.max(0, this.heavyCooldown - 0.95);
          this.dodgeCooldown = Math.max(0, this.dodgeCooldown - 0.65);
          this.bindingCharge = clamp(this.bindingCharge + 8, 0, 100);
          this.audio.playTrickChime(this.player.comboMultiplier);
          this.pushHudSnapshot();
        },
        onTrickScored: (_label, _pts, mult) => {
          this.audio.playTrickChime(mult);
          // Tricks shave skill cooldown!
          this.skillCooldown = Math.max(0, this.skillCooldown - 0.35);
          this.heavyCooldown = Math.max(0, this.heavyCooldown - 0.3);
          this.pushHudSnapshot();
        },
        onComboBanked: (banked, bindingGain) => {
          this.totalScore += banked;
          this.bindingCharge = clamp(this.bindingCharge + bindingGain, 0, 100);
          this.audio.playComboBank();
          this.pushHudSnapshot();
        },
      },
    );
    this.player.inputEnabled = false; // Enabled when leaving Title Screen
    this.scene.add(this.player.avatar);
    this.surfaceRoot.add(this.player.hoverBike.root);

    const start = BANQ_REGIONS.colosseum.spawn;
    this.chunks.forceBuildAround(start.x, start.z);
    this.player.teleportImmediate(start.x, start.z, start.yaw, start.pitch, this.camera);
    this.squad.setActiveLeader(this.player.activeCharacter, this.player.position, this.player.avatarYaw);
    this.atmosphere.update(0, 0, this.player.position, 'colosseum');
    this.env.update(0, 0, this.player.position, this.painterly, 0, this.atmosphere.lightingMod, 0);
    this.water.update(0, this.env.sunDir, this.env.sunLight.color, this.env.fog.color);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.__banq = {
      scene: this.scene,
      camera: this.camera,
      player: this.player,
      hoverBike: this.player.hoverBike.root,
      env: this.env,
      colosseum: this.colosseum.group,
      zephyra: this.colosseum.zephyra,
      seamIsland: seamRes.group,
      city: this.citadelRes.group,
      landmark: this.citadelRes.landmark,
      hiveCity: hiveRes.group,
      hiveCore: hiveRes.landmark,
      collective: this.collectiveRes.group,
      airDominion: airRes.group,
      myceliumRave: this.myceliumRave.cavernGroup,
      trickPark: this.trickPark.group,
      chunks: this.chunks,
      teleport: (x: number, z: number, yaw?: number, pitch?: number) => {
        this.teleportInstant(x, z, yaw, pitch);
      },
      teleportToStoryLocation: (locationId: string) => {
        this.teleportToStoryLocation(locationId);
      },
      setStoryState: (state: StoryStateId) => {
        this.setStoryState(state);
      },
      enterMyceliumRave: () => this.enterMyceliumRave(),
      exitMyceliumRave: () => this.exitMyceliumRave(true),
      switchCharacter: () => this.switchCharacter(),
      startGame: (starter?: CharacterId) => this.startGame(starter ?? 'dante'),
      startColosseumTrial: () => this.startColosseumTrial(),
    };

    window.addEventListener('resize', this.handleResize);
    this.pushHudSnapshot();
    this.startLoop();
  }

  private readonly handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextStatus?.(true);
  };

  private readonly handleContextRestored = () => {
    this.onContextStatus?.(false);
  };

  private readonly handleResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  // ===========================================================================
  // GAME SHELL LIFECYCLE COMMANDS
  // ===========================================================================
  public previewStarterCharacter(char: CharacterId): void {
    this.player.setCharacter(char, true);
    this.squad.setActiveLeader(char, this.player.position, this.player.avatarYaw);
    this.pushHudSnapshot();
  }

  public startGame(starter: CharacterId, launchTrial = false): void {
    this.shellMode = 'playing';
    this.player.setCharacter(starter, true);
    this.player.inputEnabled = true;
    this.hp = this.maxHp;
    this.bindingCharge = 45;
    this.skillCooldown = 0;
    this.totalScore = 0;
    this.player.resetComboAndScores();

    const start = BANQ_REGIONS.colosseum.spawn;
    this.chunks.forceBuildAround(start.x, start.z);
    this.player.teleportImmediate(start.x, start.z, start.yaw, start.pitch, this.camera);
    this.squad.setActiveLeader(starter, this.player.position, this.player.avatarYaw);

    if (launchTrial) {
      this.startColosseumTrial();
    } else {
      this.combat.stopColosseumTrial();
    }
    this.pushHudSnapshot();
  }

  public async reloadOptionalGlbs(): Promise<number> {
    const [playerCount, squadCount] = await Promise.all([
      this.player.tryLoadOptionalGlbs(),
      this.squad.tryLoadOptionalGlbs(),
    ]);
    return playerCount + squadCount;
  }

  public setPaused(paused: boolean): void {
    if (this.shellMode !== 'playing' && this.shellMode !== 'paused') return;
    this.shellMode = paused ? 'paused' : 'playing';
    this.player.inputEnabled = !paused;
    if (paused) this.player.clearHeldInputs();
    this.pushHudSnapshot();
  }

  public returnToTitle(): void {
    this.combat.stopColosseumTrial();
    if (this.player.inMyceliumRave) this.exitMyceliumRave(false);
    if (this.player.ridingBike) this.player.setRidingBike(false);
    this.shellMode = 'title';
    this.player.inputEnabled = false;
    this.player.clearHeldInputs();
    const start = BANQ_REGIONS.colosseum.spawn;
    this.player.teleportImmediate(start.x, start.z, start.yaw, start.pitch, this.camera);
    this.pushHudSnapshot();
  }

  public continueFreeride(): void {
    this.combat.stopColosseumTrial();
    this.hp = this.maxHp;
    this.shellMode = 'playing';
    this.player.inputEnabled = true;
    this.pushHudSnapshot();
  }

  public startColosseumTrial(): void {
    if (this.player.inMyceliumRave) this.exitMyceliumRave(false);
    if (this.player.ridingBike) this.player.setRidingBike(false);
    const sp = BANQ_REGIONS.colosseum.spawn;
    if (!this.isPlayerInColosseum()) {
      this.chunks.forceBuildAround(sp.x, sp.z);
      this.player.teleportImmediate(sp.x, sp.z, sp.yaw, sp.pitch, this.camera);
    }
    this.hp = this.maxHp;
    this.skillCooldown = 0;
    this.heavyCooldown = 0;
    this.dodgeCooldown = 0;
    this.shellMode = 'playing';
    this.player.inputEnabled = true;
    this.combat.startColosseumTrial();
    this.audio.playWaveFanfare(false);
    this.pushHudSnapshot();
  }

  public startBossDuel(): void {
    if (this.player.inMyceliumRave) this.exitMyceliumRave(false);
    if (this.player.ridingBike) this.player.setRidingBike(false);
    const sp = BANQ_REGIONS.colosseum.spawn;
    this.chunks.forceBuildAround(sp.x, sp.z);
    this.player.teleportImmediate(sp.x, sp.z, 0, -0.1, this.camera);
    this.squad.snapToLeader(this.player.position, this.player.avatarYaw);
    this.hp = this.maxHp;
    this.skillCooldown = 0;
    this.heavyCooldown = 0;
    this.dodgeCooldown = 0;
    this.bossLockOn = true;
    this.shellMode = 'playing';
    this.player.inputEnabled = true;
    this.combat.startBossDuel();
    this.audio.playWaveFanfare(false);
    this.pushHudSnapshot();
  }

  public exitBossArena(): void {
    this.combat.stopColosseumTrial();
    this.player.arenaConfineRadius = 0;
    this.player.bossLockTarget = null;
    this.hp = this.maxHp;
    this.pushHudSnapshot();
  }

  public switchCharacter(): void {
    this.player.switchCharacter();
    this.pushHudSnapshot();
  }

  public setElementStance(stance: ElementStanceId): void {
    this.player.setElementStance(stance);
    this.pushHudSnapshot();
  }

  public toggleElementStance(): void {
    this.player.toggleElementStance();
    this.pushHudSnapshot();
  }

  public triggerPrimaryAttack(): void {
    if (this.shellMode !== 'playing') return;
    this.player.triggerPrimaryAttack();
  }

  public triggerTechSkill(): void {
    if (this.shellMode !== 'playing') return;
    this.player.triggerTechSkill();
  }

  public triggerHeavyBreak(): void {
    if (this.shellMode !== 'playing') return;
    this.player.triggerHeavyBreak();
  }

  public triggerDodgeParry(): void {
    if (this.shellMode !== 'playing') return;
    this.player.triggerDodgeDash();
  }

  public toggleBossLockOn(): void {
    this.bossLockOn = !this.bossLockOn;
    this.pushHudSnapshot();
  }

  public triggerFusionOverdrive(): void {
    if (this.shellMode !== 'playing') return;
    this.handleFusionOverdrive();
  }

  public toggleSfxMuted(): void {
    this.audio.setSfxMuted(!this.audio.isSfxMuted());
    this.pushHudSnapshot();
  }

  private isPlayerInColosseum(): boolean {
    if (this.player.inMyceliumRave) return false;
    return Math.hypot(this.player.position.x, this.player.position.z) < 82;
  }

  public setStoryState(state: StoryStateId): void {
    this.storyState = state;
    this.colosseum.setStoryState(state);
    this.collectiveRes.setStoryState?.(state);
    this.citadelRes.setStoryState?.(state);
    this.env.setStoryState(state);
    this.npcs.setStoryState(state);
    this.pushHudSnapshot();
  }

  public teleportToStoryLocation(locationId: string): void {
    const pin = STORY_LOCATIONS.find((loc) => loc.id === locationId);
    if (!pin) return;
    if (this.player.inMyceliumRave) this.exitMyceliumRave(false);
    if (this.combat.trialActive && pin.regionId !== 'colosseum') {
      this.combat.stopColosseumTrial();
    }
    this.chunks.forceBuildAround(pin.x, pin.z);
    this.player.teleportImmediate(pin.x, pin.z, pin.yaw, pin.pitch, this.camera);
    this.squad.snapToLeader(this.player.position, this.player.avatarYaw);
    this.emitPose();
    this.pushHudSnapshot();
  }

  // ===========================================================================
  // COMBAT HANDLERS — Unified Engine-Linked comboDamageMult & comboTier
  // ===========================================================================
  private getActiveComboDamageState(): { mult: number; tier: ReturnType<typeof getTrickTier> } {
    const mult = comboDamageMultiplier(this.player.comboMultiplier);
    const tier = getTrickTier(this.player.comboMultiplier);
    return { mult, tier };
  }

  private handlePrimaryAttack(isAirborne: boolean): void {
    this.audio.playElementAttack(this.player.activeElement, false);
    const { mult, tier } = this.getActiveComboDamageState();
    const ev = this.combat.performPrimaryAttack(
      this.player.position,
      this.player.avatarYaw,
      this.player.activeElement,
      isAirborne,
      this.player.comboMultiplier,
      mult,
      tier,
    );
    if (ev.sfxHits > 0) this.player.extendComboGrace(0.85);
    this.applyCombatEvents(ev);
  }

  private handleTechSkill(): void {
    if (this.skillCooldown > 0) return;
    this.skillCooldown = this.skillMaxCooldown;
    this.audio.playElementAttack(this.player.activeElement, true);
    const { mult, tier } = this.getActiveComboDamageState();
    const res = this.combat.performTechSkill(
      this.player.position,
      this.player.avatarYaw,
      this.player.activeElement,
      this.player.comboMultiplier,
      mult,
      tier,
    );
    if (res.grantShieldSec > 0) {
      this.player.shieldTimer = Math.max(this.player.shieldTimer, res.grantShieldSec);
    }
    if (res.grantAirLift > 0) {
      this.player.velocity.y = Math.max(this.player.velocity.y, res.grantAirLift);
      this.player.onGround = false;
    }
    if (res.events.sfxHits > 0) this.player.extendComboGrace(1.0);
    this.applyCombatEvents(res.events);
    this.pushHudSnapshot();
  }

  private handleHeavyBreak(isAirborne: boolean): void {
    if (this.heavyCooldown > 0) return;
    this.heavyCooldown = this.heavyMaxCooldown;
    this.audio.playElementAttack(this.player.activeElement, true);
    const { mult, tier } = this.getActiveComboDamageState();
    const ev = this.combat.performHeavyBreak(
      this.player.position,
      this.player.avatarYaw,
      this.player.activeElement,
      isAirborne,
      this.player.comboMultiplier,
      mult,
      tier,
    );
    if (ev.sfxHits > 0) this.player.extendComboGrace(1.0);
    this.applyCombatEvents(ev);
    this.pushHudSnapshot();
  }

  private handleDodgeParry(): void {
    if (this.dodgeCooldown > 0) return;
    this.dodgeCooldown = this.dodgeMaxCooldown;
    const { mult, tier } = this.getActiveComboDamageState();
    const res = this.combat.tryPerfectParry(
      this.player.position,
      this.player.activeElement,
      this.player.comboMultiplier,
      mult,
      tier,
    );
    if (res.parried) {
      this.parryFlashTimer = 0.75;
      this.skillCooldown = Math.max(0, this.skillCooldown - 1.5);
      this.heavyCooldown = Math.max(0, this.heavyCooldown - 1.5);
      this.audio.playComboBank();
      this.applyCombatEvents(res.events);
    } else {
      this.audio.playWallJump();
    }
    this.pushHudSnapshot();
  }

  private handleFusionOverdrive(): void {
    if (this.bindingCharge < 100) return;
    this.bindingCharge = 0;
    this.hp = Math.min(this.maxHp, this.hp + 20);
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.9);
    this.fusionBannerTimer = 2.6;
    this.audio.playFusionExplosion();
    const { mult, tier } = this.getActiveComboDamageState();
    const ev = this.combat.performFusionOverdrive(
      this.player.position,
      this.player.activeCharacter,
      this.player.comboMultiplier,
      mult,
      tier,
    );
    this.applyCombatEvents(ev);
    this.pushHudSnapshot();
  }

  private applyCombatEvents(ev: CombatEvents): void {
    if (ev.hitstopSec > 0) {
      this.hitstopTimer = Math.max(this.hitstopTimer, ev.hitstopSec);
    }
    if (ev.cameraShake > 0) {
      this.player.triggerCameraShake(ev.cameraShake);
    }
    if (ev.sfxHits > 0) {
      this.audio.playHitConfirm(ev.sfxHeavyHit);
    }
    if (ev.scoreDelta > 0) {
      this.totalScore += ev.scoreDelta;
    }
    if (ev.bindingDelta > 0) {
      this.bindingCharge = clamp(this.bindingCharge + ev.bindingDelta, 0, 100);
    }
    if (ev.surgeCollected) {
      this.skillCooldown = 0;
      this.heavyCooldown = 0;
      this.hp = Math.min(this.maxHp, this.hp + 15);
      this.audio.playComboBank();
      this.pushHudSnapshot();
    }
    if (ev.bossStaggered) {
      this.audio.playWaveFanfare(false);
    }
    if (ev.playerDamageTaken > 0 && this.shellMode === 'playing') {
      this.hp = Math.max(0, this.hp - ev.playerDamageTaken);
      this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.55);
      this.player.breakCombo();
      this.audio.playPlayerHurt();
      if (this.hp <= 0) {
        if (this.combat.trialActive || this.combat.bossDuelActive) {
          this.shellMode = 'defeat';
          this.player.inputEnabled = false;
          this.player.clearHeldInputs();
        } else {
          // Open-world freeride safety: auto-recover cleanly so exploration never dead-ends
          this.hp = this.maxHp;
        }
      }
      this.pushHudSnapshot();
    }
    if (ev.waveClearedBanner && !ev.trialVictory) {
      // Brief breather heal between Colosseum waves
      this.hp = Math.min(this.maxHp, this.hp + 25);
      this.audio.playWaveFanfare(false);
      this.pushHudSnapshot();
    }
    if (ev.trialVictory && this.shellMode === 'playing') {
      this.shellMode = 'victory';
      this.player.inputEnabled = false;
      this.player.clearHeldInputs();
      this.audio.playWaveFanfare(true);
      this.pushHudSnapshot();
    }
  }

  // ===========================================================================
  // WORLD NAVIGATION & PRESERVED SYSTEMS
  // ===========================================================================
  public teleportToRegion(id: RegionId, instant = false): void {
    if (this.player.inMyceliumRave) this.exitMyceliumRave(false);
    if (this.combat.trialActive && id !== 'colosseum') {
      this.combat.stopColosseumTrial();
    }
    const sp = BANQ_REGIONS[id].spawn;
    this.chunks.forceBuildAround(sp.x, sp.z);
    const dist = Math.hypot(sp.x - this.player.position.x, sp.z - this.player.position.z);
    if (instant || dist > 950) {
      this.player.teleportImmediate(sp.x, sp.z, sp.yaw, sp.pitch, this.camera);
      this.squad.snapToLeader(this.player.position, this.player.avatarYaw);
    } else {
      this.player.flyTo(sp.x, sp.z, sp.yaw, sp.pitch);
    }
    this.pushHudSnapshot();
  }

  public teleportInstant(x: number, z: number, yaw?: number, pitch?: number): void {
    if (this.player.inMyceliumRave) this.exitMyceliumRave(false);
    this.chunks.forceBuildAround(x, z);
    this.player.teleportImmediate(x, z, yaw ?? this.player.yaw, pitch ?? this.player.pitch, this.camera);
    this.squad.snapToLeader(this.player.position, this.player.avatarYaw);
    const focus = this.getFocusPosition();
    const reg = regionAt(focus.x, focus.z);
    this.atmosphere.update(0, this.elapsed, focus, reg);
    this.env.update(0, this.elapsed, focus, this.painterly, 0, this.atmosphere.lightingMod, 0);
    this.water.update(this.elapsed, this.env.sunDir, this.env.sunLight.color, this.env.fog.color);
    this.renderer.render(this.scene, this.camera);
    this.emitPose();
    this.pushHudSnapshot();
  }

  public enterMyceliumRave(): void {
    if (this.player.inMyceliumRave) return;
    this.surfaceRoot.visible = false;
    this.myceliumRave.setCavernVisible(true);
    this.npcs.cavernGroup.visible = true;
    this.env.setCavernMode(true);
    this.player.enterCavern(
      MYCELIUM_CAVERN_SPAWN.x,
      MYCELIUM_CAVERN_SPAWN.y,
      MYCELIUM_CAVERN_SPAWN.z,
      MYCELIUM_CAVERN_SPAWN.yaw,
      MYCELIUM_CAVERN_SPAWN.pitch,
      this.camera,
    );
    this.audio.setSubzone('mycelium-rave');
    if (!this.audio.isEnabled()) this.audio.setEnabled(true);
    this.emitPose();
    this.pushHudSnapshot();
  }

  public exitMyceliumRave(resurfaceAtEntrance = true): void {
    if (!this.player.inMyceliumRave) return;
    this.myceliumRave.setCavernVisible(false);
    this.npcs.cavernGroup.visible = false;
    this.surfaceRoot.visible = true;
    this.env.setCavernMode(false);
    this.audio.setSubzone('surface');
    if (resurfaceAtEntrance) {
      const rx = MYCELIUM_ENTRANCE_POS.x - 5.5;
      const rz = MYCELIUM_ENTRANCE_POS.z + 5.5;
      this.chunks.forceBuildAround(rx, rz);
      this.player.exitCavern(rx, rz, Math.PI * 0.25, -0.1, this.camera);
    } else {
      this.player.setDancing(false);
      this.player.inMyceliumRave = false;
    }
    this.emitPose();
    this.pushHudSnapshot();
  }

  public triggerPortalAction(): void {
    const prompt = this.computePortalPrompt();
    if (prompt === 'enter-rave') this.enterMyceliumRave();
    else if (prompt === 'exit-rave' || this.player.inMyceliumRave) this.exitMyceliumRave(true);
  }

  private computePortalPrompt(): PortalPrompt {
    const pos = this.getFocusPosition();
    if (this.player.inMyceliumRave) {
      return Math.hypot(pos.x - MYCELIUM_EXIT_POS.x, pos.z - MYCELIUM_EXIT_POS.z) < 16 ? 'exit-rave' : null;
    }
    return Math.hypot(pos.x - MYCELIUM_ENTRANCE_POS.x, pos.z - MYCELIUM_ENTRANCE_POS.z) < 18 ? 'enter-rave' : null;
  }

  public getCurrentPose(): MinimapPose {
    const focus = this.getFocusPosition();
    return {
      x: focus.x,
      z: focus.z,
      yaw: this.player.yaw,
      bikeX: this.player.bikePos.x,
      bikeZ: this.player.bikePos.z,
      ridingBike: this.player.ridingBike,
      region: this.player.inMyceliumRave ? 'citadel' : regionAt(focus.x, focus.z),
      inMyceliumRave: this.player.inMyceliumRave,
    };
  }

  public subscribePose(listener: (pose: MinimapPose) => void): () => void {
    this.poseListeners.add(listener);
    listener(this.getCurrentPose());
    return () => {
      this.poseListeners.delete(listener);
    };
  }

  private emitPose(): void {
    if (this.poseListeners.size === 0) return;
    const pose = this.getCurrentPose();
    this.poseListeners.forEach((fn) => fn(pose));
  }

  public setTimeOfDay(hours: number): void {
    this.env.setTimeOfDay(hours);
  }
  public setCycleRunning(running: boolean): void {
    this.env.cycleRunning = running;
  }
  public setPainterlyEnabled(enabled: boolean): void {
    this.painterly.uPainterlyStrength.value = enabled ? 1.0 : 0.0;
  }
  public setCameraMode(mode: CameraMode): void {
    this.player.setCameraMode(mode);
    this.pushHudSnapshot();
  }
  public toggleHoverBike(): void {
    this.player.toggleHoverBike();
    this.pushHudSnapshot();
  }
  public toggleDanceMode(): void {
    this.player.toggleDanceMode();
    this.pushHudSnapshot();
  }
  public dismissNpcDialog(): void {
    this.npcs.dismissCurrentDialog();
    this.activeNpcDialog = null;
    this.pushHudSnapshot();
  }
  public setAudioEnabled(on: boolean): void {
    this.audio.setEnabled(on);
    this.pushHudSnapshot();
  }
  public setAudioVolume(volume: number): void {
    this.audio.setVolume(volume);
  }
  public setPreferLyria(useLyria: boolean): void {
    this.audio.setPreferLyria(useLyria);
  }
  public setRegionLyriaTrack(track: GeneratedRegionTrack): void {
    this.audio.setRegionLyriaTrack(track);
  }

  private getFocusPosition(): THREE.Vector3 {
    return this.player.cameraMode === 'free-cam' ? this.player.freeCamPos : this.player.position;
  }

  private computeNearbyLandmark(x: number, z: number): string {
    if (this.player.inMyceliumRave) return '';
    let bestName = '';
    let bestDist = 78;
    for (let i = 0; i < STORY_LOCATIONS.length; i++) {
      const loc = STORY_LOCATIONS[i];
      const d = Math.hypot(loc.x - x, loc.z - z);
      if (d < bestDist) {
        bestDist = d;
        bestName = loc.name;
      }
    }
    return bestName;
  }

  private pushHudSnapshot(): void {
    const focus = this.getFocusPosition();
    const reg = this.player.inMyceliumRave ? 'citadel' : regionAt(focus.x, focus.z);
    if (reg !== this.lastRegion) {
      this.lastRegion = reg;
      this.audio.setRegion(reg);
    }
    const bossArenaActive = this.combat.isBossEncounterActive() && !this.player.inMyceliumRave;
    const bossHud = bossArenaActive
      ? this.combat.getBossHud(this.player.position, this.player.yaw)
      : null;
    const stageMarkers = bossArenaActive
      ? this.combat.getProjectedStageMarkers(this.player.position, this.camera)
      : [];

    this.onHudUpdate({
      region: reg,
      storyState: this.storyState,
      nearbyLandmark: this.computeNearbyLandmark(focus.x, focus.z),
      x: Math.round(focus.x),
      y: Math.round(focus.y),
      z: Math.round(focus.z),
      timeOfDay: this.env.timeOfDay,
      cameraMode: this.player.cameraMode,
      isGliding: this.player.isGliding,
      ridingBike: this.player.ridingBike,
      speedKmh: this.player.speedKmh,
      altitude: this.player.altitude,
      inMyceliumRave: this.player.inMyceliumRave,
      isDancing: this.player.isDancing,
      nearPortal: this.computePortalPrompt(),
      audioActive: this.audio.isEnabled(),
      weatherLabel: this.atmosphere.getWeatherLabel(),
      fusionBanner: this.fusionBannerTimer > 0,
      npcDialog: this.activeNpcDialog,
      combat: {
        shellMode: this.shellMode,
        activeCharacter: this.player.activeCharacter,
        activeElement: this.player.activeElement,
        rideState: this.player.rideState,
        hp: Math.round(this.hp),
        maxHp: this.maxHp,
        bindingCharge: Math.round(this.bindingCharge),
        skillCooldown: Number(this.skillCooldown.toFixed(1)),
        skillMaxCooldown: this.skillMaxCooldown,
        heavyCooldown: Number(this.heavyCooldown.toFixed(1)),
        heavyMaxCooldown: this.heavyMaxCooldown,
        dodgeCooldown: Number(this.dodgeCooldown.toFixed(1)),
        dodgeMaxCooldown: this.dodgeMaxCooldown,
        shieldActive: this.player.shieldTimer > 0,
        railBoostActive: this.player.railBoostTimer > 0,
        parryFlash: this.parryFlashTimer,
        totalScore: this.totalScore,
        bestCombo: this.player.bestCombo,
        pendingComboPoints: this.player.pendingComboPoints,
        comboMultiplier: this.player.comboMultiplier,
        comboTier: getTrickTier(this.player.comboMultiplier),
        comboDamageMult: comboDamageMultiplier(this.player.comboMultiplier),
        comboGraceRatio: this.player.getComboGraceRatio(),
        comboSource: this.player.comboSource,
        currentTrickLabel: this.player.currentTrickLabel,
        trickFeed: this.player.trickFeed,
        comboBankedFlash: this.player.comboBankedFlash,
        squadName: this.squad.getSquadName(),
        squadMembers: this.squad.getSquadHud(),
        trialActive: this.combat.trialActive,
        bossArenaActive,
        bossLockOn: this.bossLockOn,
        inColosseumZone: this.isPlayerInColosseum(),
        waveIndex: this.combat.waveIndex,
        totalWaves: this.combat.totalWaves,
        enemiesRemaining: this.combat.getTrialEnemiesRemaining(),
        trialElapsedSec: Math.floor(this.combat.trialElapsedSec),
        enemiesDefeated: this.combat.enemiesDefeated,
        waveBanner: this.combat.waveBanner,
        stageBanner: this.combat.stageBanner,
        boss: bossHud,
        stageMarkers,
        sfxMuted: this.audio.isSfxMuted(),
      },
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const rawDt = Math.min((now - this.lastTimestamp) / 1000, 0.05);
      this.lastTimestamp = now;

      // Freeze simulation cleanly during Pause / Victory / Defeat modals
      if (this.shellMode === 'paused' || this.shellMode === 'victory' || this.shellMode === 'defeat') {
        this.renderer.render(this.scene, this.camera);
        this.scheduleNextTick(tick);
        return;
      }

      // Hitstop freeze frames on heavy melee / Fusion impacts!
      let simDt = rawDt;
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
        simDt = 0;
      }

      this.elapsed += simDt;

      // TITLE SCREEN LIVE WORLD CAMERA ORBIT
      if (this.shellMode === 'title') {
        const orbitAng = this.elapsed * 0.14 + 0.45;
        const camR = 58.0;
        const baseY = groundHeightAt(0, 0);
        this.camera.position.set(
          Math.sin(orbitAng) * camR,
          baseY + 18.5 + Math.sin(this.elapsed * 0.35) * 1.6,
          Math.cos(orbitAng) * camR,
        );
        this.camera.lookAt(0, baseY + 4.0, 0);

        this.trickPark.update(this.elapsed);
        const colRes = this.colosseum.update(
          simDt,
          this.elapsed,
          this.player.position,
          false,
          false,
          this.player.activeCharacter,
        );
        this.atmosphere.update(simDt, this.elapsed, this.player.position, 'colosseum');
        this.env.update(simDt, this.elapsed, this.player.position, this.painterly, 0, this.atmosphere.lightingMod, colRes.flashIntensity);
        this.water.update(this.elapsed, this.env.sunDir, this.env.sunLight.color, this.env.fog.color);
        for (let i = 0; i < this.updaters.length; i++) this.updaters[i](simDt, this.elapsed);

        this.renderer.render(this.scene, this.camera);
        this.scheduleNextTick(tick);
        return;
      }

      // ACTIVE PLAYING LOOP
      if (this.fusionBannerTimer > 0) {
        this.fusionBannerTimer = Math.max(0, this.fusionBannerTimer - simDt);
      }
      if (this.parryFlashTimer > 0) {
        this.parryFlashTimer = Math.max(0, this.parryFlashTimer - simDt);
      }

      // Superpowered Rail Grinding & Wall-Riding accelerate skill cooldowns 2.6x & charge Binding!
      const onRailOrWall =
        this.player.rideState === 'grinding' || this.player.rideState === 'wallriding';
      const rechargeMult = onRailOrWall ? 2.6 : this.player.railBoostTimer > 0 ? 1.85 : 1.0;
      if (this.skillCooldown > 0) {
        this.skillCooldown = Math.max(0, this.skillCooldown - simDt * rechargeMult);
      }
      if (this.heavyCooldown > 0) {
        this.heavyCooldown = Math.max(0, this.heavyCooldown - simDt * rechargeMult);
      }
      if (this.dodgeCooldown > 0) {
        this.dodgeCooldown = Math.max(0, this.dodgeCooldown - simDt * (onRailOrWall ? 1.8 : 1.0));
      }
      if (onRailOrWall && simDt > 0) {
        this.bindingCharge = clamp(this.bindingCharge + simDt * 9.0, 0, 100);
      }

      // Sync Confined Boss Arena Mode bounds & Lock-On target
      const bossActive = this.combat.isBossEncounterActive() && !this.player.inMyceliumRave;
      if (bossActive) {
        this.player.arenaConfineRadius = 50.2;
        if (this.player.ridingBike) this.player.setRidingBike(false);
        if (this.bossLockOn && this.combat.getActiveBossPosition(this.bossPosVec)) {
          this.player.bossLockTarget = this.bossPosVec;
        } else {
          this.player.bossLockTarget = null;
        }
      } else {
        this.player.arenaConfineRadius = 0;
        this.player.bossLockTarget = null;
      }

      const ravePulse = this.audio.getRavePulse(this.elapsed);
      if (simDt > 0) {
        this.player.update(simDt, this.elapsed, this.camera, this.colliders, this.trickPark, ravePulse);
      }
      const focus = this.getFocusPosition();

      const nextDialog = bossActive
        ? null
        : this.npcs.update(
            simDt,
            this.elapsed,
            this.player.position,
            this.player.inMyceliumRave,
            ravePulse,
          );
      const prevNpcId = this.activeNpcDialog?.npcId ?? null;
      const nextNpcId = nextDialog?.npcId ?? null;
      this.activeNpcDialog = nextDialog;
      if (prevNpcId !== nextNpcId) this.pushHudSnapshot();

      if (this.player.inMyceliumRave) {
        this.env.update(simDt, this.elapsed, focus, this.painterly, ravePulse.beat);
        this.myceliumRave.update(simDt, this.elapsed, ravePulse, true);
      } else {
        const activeRegion = regionAt(focus.x, focus.z);
        this.chunks.update(focus.x, focus.z);
        this.trickPark.update(this.elapsed);

        const colRes = this.colosseum.update(
          simDt,
          this.elapsed,
          this.player.position,
          this.player.ridingBike,
          false,
          this.player.activeCharacter,
        );
        const { mult: liveDmgMult, tier: liveComboTier } = this.getActiveComboDamageState();
        if (colRes.fusionTriggered) {
          this.player.applyKnockback(colRes.knockbackX, 11.5, colRes.knockbackZ);
          this.player.triggerCameraShake(1.45);
          this.audio.playFusionExplosion();
          this.bindingCharge = clamp(this.bindingCharge + 35, 0, 100);
          this.fusionBannerTimer = 3.2;
          // Twin Collision Hydrogen Fusion Blast deals real AoE damage, knockback & Boss Stagger scaled by comboDamageMult!
          const twinBlastEv = this.combat.triggerTwinCollisionExplosion(
            this.player.position,
            this.player.comboMultiplier,
            liveDmgMult,
            liveComboTier,
          );
          this.applyCombatEvents(twinBlastEv);
          this.pushHudSnapshot();
        }

        // Update auto-swapping 3-person Canon Tournament Squad (skating, rail grinding, wall-riding, rooftop chaining & combat support!)
        const squadRes = this.squad.update(
          simDt,
          this.elapsed,
          this.player.position,
          this.player.avatarYaw,
          this.player.inMyceliumRave,
          this.player.ridingBike,
          this.hp / this.maxHp,
          liveDmgMult,
          liveComboTier,
          this.combat,
          this.trickPark,
          this.player.getTraversalSync(),
        );
        if (squadRes.playerHealAmount > 0) {
          this.hp = Math.min(this.maxHp, this.hp + squadRes.playerHealAmount);
        }
        if (squadRes.combatEvents) {
          this.applyCombatEvents(squadRes.combatEvents);
        }

        const combatEv = this.combat.update(
          simDt,
          this.elapsed,
          this.player.position,
          this.player.shieldTimer > 0,
          this.player.invulnTimer > 0,
          false,
          this.camera.position,
        );
        this.applyCombatEvents(combatEv);

        this.atmosphere.update(simDt, this.elapsed, focus, activeRegion);
        this.env.update(
          simDt,
          this.elapsed,
          focus,
          this.painterly,
          0,
          this.atmosphere.lightingMod,
          colRes.flashIntensity,
        );
        this.water.update(
          this.elapsed,
          this.env.sunDir,
          this.env.sunLight.color,
          this.env.fog.color,
        );
        this.myceliumRave.update(simDt, this.elapsed, ravePulse, false);
        for (let i = 0; i < this.updaters.length; i++) this.updaters[i](simDt, this.elapsed);
      }

      this.renderer.render(this.scene, this.camera);
      this.emitPose();

      // Update projected Boss Arena markers smoothly (~30Hz during Boss Mode, 10Hz in open world)
      this.hudTimer += rawDt;
      const hudInterval = bossActive ? 0.033 : 0.1;
      if (this.hudTimer >= hudInterval) {
        this.hudTimer = 0;
        this.pushHudSnapshot();
      }

      this.scheduleNextTick(tick);
    };

    this.lastTimestamp = performance.now();
    this.scheduleNextTick(tick);
  }

  private scheduleNextTick(tick: () => void): void {
    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.player.dispose();
    this.chunks.dispose();
    this.water.dispose();
    this.atmosphere.dispose();
    this.env.dispose();
    this.textures.dispose();
    this.audio.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material?.dispose();
      }
    });

    this.poseListeners.clear();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    delete window.__banq;
  }
}
