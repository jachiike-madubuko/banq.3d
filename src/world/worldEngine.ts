import * as THREE from 'three';
import {
  DraftStoryManager,
  StoryModeHudSnapshot,
  StoryRewardEvent,
} from '../canon/storyCampaign';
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
  CHARACTER_CONFIGS,
  CharacterId,
  comboDamageMultiplier,
  CombatHudSnapshot,
  ElementStanceId,
  GameShellMode,
  getTrickTier,
  RivalCrewMinimapMarker,
} from './combatTypes';
import { WorldEnvironment } from './environment';
import { clamp } from './noise';
import { ActiveNpcDialog, WorldNpcManager } from './npcs';
import { createPainterlyUniforms, PainterlyUniforms } from './painterly';
import { CameraMode, WorldPlayer } from './player';
import {
  BanqProgressionSystem,
  EffectiveCombatBonuses,
  ProgressionHudSnapshot,
  ProgressionUnitId,
} from './progressionSystem';
import { CanonSquadManager } from './squadSystem';
import { buildAirDominion } from './regions/airDominion';
import { buildCitadel } from './regions/citadel';
import { buildCollective } from './regions/collective';
import { buildColosseum, ColosseumBuildResult } from './regions/colosseum';
import { buildGenesisSeam, RegionBuildResult } from './regions/genesisSeam';
import { buildHive } from './regions/hive';
import {
  buildAllRegionalSanctuaries,
  REGIONAL_SANCTUARIES,
  RegionalSanctuarySystem,
} from './regions/regionalSanctuaries';
import { groundHeightAt, regionAt } from './terrain';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  DEFAULT_TRAVERSAL_ASSISTS,
  LAYER_LABELS,
  loadTraversalAssists,
  saveTraversalAssists,
  TraversalAssistsState,
} from './traversalTuning';
import { WorldTrickPark } from './trickPark';
import { WorldWater } from './water';

export type PortalPrompt = 'enter-rave' | 'exit-rave' | null;

export interface ActiveSanctuaryHudInfo {
  id: RegionId;
  name: string;
  subtitle: string;
  musicLabel: string;
  accentHex: string;
}

export interface NearbySanctuaryPrompt {
  kind: 'enter' | 'exit';
  regionId: RegionId;
  name: string;
  accentHex: string;
}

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
  activeSanctuary: ActiveSanctuaryHudInfo | null;
  nearSanctuaryPortal: NearbySanctuaryPrompt | null;
  isDancing: boolean;
  nearPortal: PortalPrompt;
  audioActive: boolean;
  weatherLabel: string;
  fusionBanner: boolean;
  npcDialog: ActiveNpcDialog | null;
  progression: ProgressionHudSnapshot;
  storyMode: StoryModeHudSnapshot;
  assists: TraversalAssistsState;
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
  rivalCrews: RivalCrewMinimapMarker[];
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
  public readonly progression: BanqProgressionSystem;
  public readonly story: DraftStoryManager;

  private readonly textures: ProceduralTextures;
  private readonly atmosphere: WorldAtmosphere;
  private readonly colliders: ColliderRegistry;
  private readonly surfaceRoot = new THREE.Group();
  private readonly colosseum: ColosseumBuildResult;
  private readonly citadelRes: RegionBuildResult;
  private readonly collectiveRes: RegionBuildResult;
  private readonly sanctuaries: RegionalSanctuarySystem;
  private activeSanctuaryId: RegionId | null = null;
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
  private bindingCharge = 45; // Start partially charged so players quickly experience Fusion!
  private squadSyncCharge = 55; // Charges via synced squad hits, tricks & parries — triggers G Tri-Convergence Finisher!
  private bikeFireCooldown = 0;
  private skillCooldown = 0;
  private readonly baseSkillMaxCooldown = 2.6;
  private heavyCooldown = 0;
  private readonly baseHeavyMaxCooldown = 3.8;
  private dodgeCooldown = 0;
  private readonly baseDodgeMaxCooldown = 1.5;
  private parryFlashTimer = 0;
  private enemyLockOn = false;
  private lockedEnemyId: number | null = null;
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
  private assists: TraversalAssistsState = loadTraversalAssists();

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
    this.progression = new BanqProgressionSystem();
    this.story = new DraftStoryManager();

    this.surfaceRoot.name = 'BanqSurfaceWorld';
    this.surfaceRoot.add(this.chunks.group);
    this.surfaceRoot.add(this.water.mesh);
    this.surfaceRoot.add(this.atmosphere.points);
    this.surfaceRoot.add(this.trickPark.group);
    this.surfaceRoot.add(this.combat.group);
    this.scene.add(this.surfaceRoot);
    // Keep Squad directly on scene root so squadmates stay visible & dance inside every regional underground sanctuary!
    this.scene.add(this.squad.group);

    // Build Battle Colosseum, all 4 BANQ Regions, Distant Genesis Seam Island, and all 6 Regional Underground Sanctuaries
    this.colosseum = buildColosseum(this.textures, this.painterly, this.colliders);
    const seamRes = buildGenesisSeam(this.textures, this.painterly, this.colliders);
    this.citadelRes = buildCitadel(this.textures, this.painterly, this.colliders);
    const hiveRes = buildHive(this.textures, this.painterly, this.colliders);
    this.collectiveRes = buildCollective(this.textures, this.painterly, this.colliders);
    const airRes = buildAirDominion(this.textures, this.painterly, this.colliders);
    this.sanctuaries = buildAllRegionalSanctuaries(this.textures, this.painterly, this.colliders);
    this.npcs = new WorldNpcManager(this.textures, this.painterly);

    this.surfaceRoot.add(
      this.colosseum.group,
      seamRes.group,
      this.citadelRes.group,
      hiveRes.group,
      this.collectiveRes.group,
      airRes.group,
      this.sanctuaries.entrancesGroup,
      this.npcs.surfaceGroup,
    );
    this.npcs.cavernGroup.visible = false;
    this.scene.add(this.sanctuaries.cavernsGroup, this.npcs.cavernGroup);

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
        onHoverBikeFire: () => this.handleHoverBikeFire(),
        onTechSkill: () => this.handleTechSkill(),
        onHeavyBreak: (isAir) => this.handleHeavyBreak(isAir),
        onDodgeParry: () => this.handleDodgeParry(),
        onToggleLockOn: () => this.toggleEnemyLockOn(),
        onCycleLockTarget: () => this.cycleEnemyLockTarget(),
        onFusionOverdrive: () => this.handleFusionOverdrive(),
        onCharacterSwitch: (nextChar) => {
          this.audio.playCharacterSwitch();
          const prevRatio = clamp(this.hp / this.getMaxHp(), 0.2, 1);
          if (this.player.inMyceliumRave) {
            this.squad.setActiveLeader(
              nextChar,
              this.player.position,
              this.player.avatarYaw,
            );
            this.squad.snapToLeaderInCavern(
              this.player.position,
              this.player.avatarYaw,
              this.player.cavernCenter,
              this.player.cavernRadius,
            );
          } else {
            this.squad.setActiveLeader(
              nextChar,
              this.player.position,
              this.player.avatarYaw,
              this.combat,
            );
          }
          this.hp = Math.round(prevRatio * this.getMaxHp());
          this.handleStoryReward(this.story.recordEvent('switch_char'));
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
        onGrindSpark: (p, surfaceClass) => this.audio.playGrindSpark(p, surfaceClass),
        onWallJump: () => this.audio.playWallJump(),
        onLandingGrade: (grade) => {
          if (grade === 'clean' || grade === 'sketchy') {
            this.audio.playLandingConfirm(grade);
          }
          this.pushHudSnapshot();
        },
        onSentenceComplete: () => {
          this.audio.playSentenceComplete();
          this.grantXp(45);
          this.pushHudSnapshot();
        },
        onVehicleBounce: () => {
          this.audio.playVehicleRoofBounce();
          this.pushHudSnapshot();
        },
        onRailOrWallBoost: () => {
          const b = this.getBonuses();
          this.skillCooldown = Math.max(0, this.skillCooldown - 1.15 * b.railChargeMult);
          this.heavyCooldown = Math.max(0, this.heavyCooldown - 0.95 * b.railChargeMult);
          this.dodgeCooldown = Math.max(0, this.dodgeCooldown - 0.65 * b.railChargeMult);
          this.bindingCharge = clamp(this.bindingCharge + 8 * b.railChargeMult, 0, 100);
          this.squadSyncCharge = clamp(this.squadSyncCharge + 10 * b.squadSyncGainMult, 0, 100);
          this.audio.playTrickChime(this.player.comboMultiplier);
          this.pushHudSnapshot();
        },
        onTrickScored: (_label, _pts, mult) => {
          const b = this.getBonuses();
          this.audio.playTrickChime(mult);
          this.skillCooldown = Math.max(0, this.skillCooldown - 0.35 * b.railChargeMult);
          this.heavyCooldown = Math.max(0, this.heavyCooldown - 0.3 * b.railChargeMult);
          this.squadSyncCharge = clamp(this.squadSyncCharge + 6 * b.squadSyncGainMult, 0, 100);
          this.handleStoryReward(this.story.recordEvent('combo_mult', { value: mult }));
          this.pushHudSnapshot();
        },
        onComboBanked: (banked, bindingGain) => {
          const b = this.getBonuses();
          const scaledBanked = Math.round(banked * b.trickScoreMult);
          this.totalScore += scaledBanked;
          this.bindingCharge = clamp(this.bindingCharge + bindingGain, 0, 100);
          this.squadSyncCharge = clamp(
            this.squadSyncCharge + Math.round(bindingGain * 0.8 * b.squadSyncGainMult),
            0,
            100,
          );
          const xpGain = Math.max(8, Math.round(scaledBanked / 26));
          this.grantXp(xpGain);
          this.audio.playComboBank();
          this.pushHudSnapshot();
        },
      },
    );
    this.player.assists = { ...this.assists };
    this.player.inputEnabled = false; // Enabled when leaving Title Screen
    this.scene.add(this.player.avatar);
    this.surfaceRoot.add(this.player.hoverBike.root);
    this.hp = this.getMaxHp();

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
      myceliumRave: this.sanctuaries.sanctuaries.citadel.cavernGroup,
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
      enterMyceliumRave: () => this.enterSanctuary('citadel'),
      exitMyceliumRave: () => this.exitSanctuary(true),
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

  private getBonuses(): EffectiveCombatBonuses {
    return this.progression.getEffectiveBonuses(this.player.activeCharacter);
  }

  private getMaxHp(): number {
    return this.getBonuses().maxHp;
  }

  private grantXp(baseXp: number): void {
    const leveled = this.progression.grantSquadXp(this.player.activeCharacter, baseXp);
    if (leveled) {
      this.hp = Math.min(this.getMaxHp(), this.hp + 20);
      this.audio.playWaveFanfare(false);
    }
  }

  private handleStoryReward(reward: StoryRewardEvent | null): void {
    if (!reward) return;
    this.totalScore += reward.score;
    this.grantXp(reward.xp);
    if (reward.nextStoryState) {
      this.setStoryState(reward.nextStoryState);
    }
    this.audio.playWaveFanfare(true);
    this.pushHudSnapshot();
  }

  // ===========================================================================
  // SKILL TREE, DRAFT STORY MODE & LOCK-ON PUBLIC API
  // ===========================================================================
  public unlockSkill(skillId: string): boolean {
    const prevMax = this.getMaxHp();
    const ok = this.progression.unlockSkill(skillId);
    if (ok) {
      const nextMax = this.getMaxHp();
      if (nextMax > prevMax) {
        this.hp = Math.min(nextMax, this.hp + (nextMax - prevMax));
      }
      this.audio.playComboBank();
      this.pushHudSnapshot();
    }
    return ok;
  }

  public respecUnit(unitId: ProgressionUnitId): boolean {
    const ok = this.progression.respecUnit(unitId);
    if (ok) {
      this.hp = Math.min(this.hp, this.getMaxHp());
      this.audio.playCharacterSwitch();
      this.pushHudSnapshot();
    }
    return ok;
  }

  public setStoryModeActive(on: boolean): void {
    this.story.setStoryModeActive(on);
    this.pushHudSnapshot();
  }

  public selectStoryChapter(chapterIdx: number): void {
    const ch = this.story.selectChapter(chapterIdx);
    this.setStoryState(ch.storyState);
    this.pushHudSnapshot();
  }

  public resetStoryCampaign(): void {
    const ch = this.story.resetCampaign();
    this.setStoryState(ch.storyState);
    this.pushHudSnapshot();
  }

  public completeStoryChapterNow(): void {
    const reward = this.story.completeCurrentChapterManually();
    this.handleStoryReward(reward);
    this.pushHudSnapshot();
  }

  public teleportToStoryWaypoint(): void {
    const ch = this.story.getCurrentChapter();
    this.setStoryState(ch.storyState);
    this.teleportInstant(ch.waypointX, ch.waypointZ, ch.waypointYaw, -0.09);
  }

  public toggleEnemyLockOn(): void {
    this.enemyLockOn = !this.enemyLockOn;
    if (!this.enemyLockOn) {
      this.lockedEnemyId = null;
      this.player.bossLockTarget = null;
    } else {
      const refPos = this.player.ridingBike ? this.player.bikePos : this.player.position;
      this.lockedEnemyId = this.combat.resolveLockedEnemy(refPos, null, true, this.bossPosVec);
    }
    this.audio.playRailSnap();
    this.pushHudSnapshot();
  }

  public cycleEnemyLockTarget(): void {
    const refPos = this.player.ridingBike ? this.player.bikePos : this.player.position;
    const nextId = this.combat.cycleLockedEnemy(refPos, this.lockedEnemyId);
    if (nextId !== null) {
      this.enemyLockOn = true;
      this.lockedEnemyId = nextId;
      this.audio.playTrickChime(2);
      this.pushHudSnapshot();
    }
  }

  public isTrickModeActive(): boolean {
    return this.player.isTrickModeInputCaptured() || this.player.trickModeActive;
  }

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
    this.hp = this.getMaxHp();
    this.bindingCharge = 45;
    this.squadSyncCharge = 55;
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
    if (this.player.inMyceliumRave) this.exitSanctuary(false);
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
    this.hp = this.getMaxHp();
    this.shellMode = 'playing';
    this.player.inputEnabled = true;
    this.pushHudSnapshot();
  }

  public startColosseumTrial(): void {
    if (this.player.inMyceliumRave) this.exitSanctuary(false);
    if (this.player.ridingBike) this.player.setRidingBike(false);
    const sp = BANQ_REGIONS.colosseum.spawn;
    if (!this.isPlayerInColosseum()) {
      this.chunks.forceBuildAround(sp.x, sp.z);
      this.player.teleportImmediate(sp.x, sp.z, sp.yaw, sp.pitch, this.camera);
    }
    this.hp = this.getMaxHp();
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
    if (this.player.inMyceliumRave) this.exitSanctuary(false);
    if (this.player.ridingBike) this.player.setRidingBike(false);
    const sp = BANQ_REGIONS.colosseum.spawn;
    this.chunks.forceBuildAround(sp.x, sp.z);
    this.player.teleportImmediate(sp.x, sp.z, 0, -0.1, this.camera);
    this.squad.snapToLeader(this.player.position, this.player.avatarYaw);
    this.hp = this.getMaxHp();
    this.skillCooldown = 0;
    this.heavyCooldown = 0;
    this.dodgeCooldown = 0;
    this.enemyLockOn = true;
    this.lockedEnemyId = null;
    this.shellMode = 'playing';
    this.player.inputEnabled = true;
    this.combat.startBossDuel();
    this.audio.playWaveFanfare(false);
    this.pushHudSnapshot();
  }

  public exitBossArena(): void {
    this.combat.stopColosseumTrial();
    this.combat.leaveRivalEncounter();
    this.player.arenaConfineRadius = 0;
    this.player.arenaAllowsBike = false;
    this.player.bossLockTarget = null;
    this.lockedEnemyId = null;
    this.hp = this.getMaxHp();
    this.pushHudSnapshot();
  }

  public engageNearbyRival(crewId: string): void {
    if (this.shellMode !== 'playing' || this.player.inMyceliumRave) return;
    if (this.combat.engageRivalCrew(crewId)) {
      this.enemyLockOn = true;
      this.lockedEnemyId = null;
      this.audio.playWaveFanfare(false);
      this.pushHudSnapshot();
    }
  }

  public teleportToRivalCrew(crewId: string): void {
    const sp = this.combat.getRivalCrewSpawn(crewId);
    if (!sp) return;
    if (this.player.inMyceliumRave) this.exitSanctuary(false);
    if (this.combat.trialActive || this.combat.bossDuelActive) {
      this.combat.stopColosseumTrial();
    }
    this.combat.leaveRivalEncounter();
    this.chunks.forceBuildAround(sp.x, sp.z);
    this.player.teleportImmediate(sp.x, sp.z, sp.yaw, -0.1, this.camera);
    this.squad.snapToLeader(this.player.position, this.player.avatarYaw);
    this.emitPose();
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
    if (this.player.ridingBike) {
      this.handleHoverBikeFire();
      return;
    }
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
    this.toggleEnemyLockOn();
  }

  public triggerFusionOverdrive(): void {
    if (this.shellMode !== 'playing') return;
    this.handleFusionOverdrive();
  }

  public triggerTeamFinisher(): void {
    if (this.shellMode !== 'playing' || this.player.inMyceliumRave) return;
    this.handleTeamFinisher();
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
  // COMBAT HANDLERS — Unified Engine-Linked comboDamageMult, comboTier & RPG Skills
  // ===========================================================================
  private getActiveComboDamageState(): { mult: number; tier: ReturnType<typeof getTrickTier> } {
    const b = this.getBonuses();
    const baseCombo = comboDamageMultiplier(this.player.comboMultiplier) + b.bonusComboMult;
    const mult = Number((baseCombo * b.playerDamageMult).toFixed(2));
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

  private handleHoverBikeFire(): void {
    if (this.shellMode !== 'playing' || !this.player.ridingBike || this.bikeFireCooldown > 0) return;
    this.bikeFireCooldown = 0.24;
    this.audio.playElementAttack(this.player.activeElement, false);
    const { mult, tier } = this.getActiveComboDamageState();
    const fireYaw = this.player.bossLockTarget
      ? Math.atan2(
          -(this.player.bossLockTarget.x - this.player.bikePos.x),
          -(this.player.bossLockTarget.z - this.player.bikePos.z),
        )
      : this.player.bikeYaw;
    const ev = this.combat.performHoverBikeFire(
      this.player.bikePos,
      fireYaw,
      this.player.activeElement,
      this.player.comboMultiplier,
      mult,
      tier,
    );
    this.applyCombatEvents(ev);
  }

  private handleTechSkill(): void {
    if (this.skillCooldown > 0) return;
    const b = this.getBonuses();
    this.skillCooldown = Number((this.baseSkillMaxCooldown * b.cooldownScale).toFixed(2));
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
    const b = this.getBonuses();
    this.heavyCooldown = Number((this.baseHeavyMaxCooldown * b.cooldownScale).toFixed(2));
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
    const b = this.getBonuses();
    this.dodgeCooldown = Number((this.baseDodgeMaxCooldown * b.cooldownScale).toFixed(2));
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
      if (b.parryHealFlat > 0) {
        this.hp = Math.min(this.getMaxHp(), this.hp + b.parryHealFlat);
      }
      this.grantXp(16);
      this.audio.playComboBank();
      this.applyCombatEvents(res.events);
    } else {
      this.audio.playWallJump();
    }
    this.pushHudSnapshot();
  }

  private handleFusionOverdrive(): void {
    if (this.bindingCharge < 100) return;
    const b = this.getBonuses();
    this.bindingCharge = 0;
    this.hp = Math.min(this.getMaxHp(), this.hp + 20);
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.9);
    this.fusionBannerTimer = 2.6;
    this.audio.playFusionExplosion();
    const { mult, tier } = this.getActiveComboDamageState();
    const ev = this.combat.performFusionOverdrive(
      this.player.position,
      this.player.activeCharacter,
      this.player.comboMultiplier,
      mult * b.fusionDamageMult,
      tier,
    );
    this.handleStoryReward(this.story.recordEvent('fusion_or_finisher'));
    this.applyCombatEvents(ev);
    this.pushHudSnapshot();
  }

  private handleTeamFinisher(): void {
    if (this.squadSyncCharge < 100) return;
    const b = this.getBonuses();
    const originPos = this.player.ridingBike ? this.player.bikePos : this.player.position;
    const playerName = CHARACTER_CONFIGS[this.player.activeCharacter].name;
    const attackers = this.squad.getActiveSquadAttackers();
    const { mult, tier } = this.getActiveComboDamageState();
    const res = this.combat.performManualTeamFinisher(
      originPos,
      playerName,
      this.player.activeElement,
      attackers,
      this.player.comboMultiplier,
      mult * b.fusionDamageMult,
      tier,
    );
    if (!res.triggered || !res.targetPos) return;
    this.squadSyncCharge = 0;
    this.hp = Math.min(this.getMaxHp(), this.hp + 15);
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.85);
    this.squad.triggerFinisherVisuals(res.targetPos, this.combat);
    this.audio.playFusionExplosion();
    this.handleStoryReward(this.story.recordEvent('fusion_or_finisher'));
    this.applyCombatEvents(res.events);
    this.pushHudSnapshot();
  }

  private applyCombatEvents(ev: CombatEvents): void {
    const b = this.getBonuses();
    const maxHp = b.maxHp;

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
    if (ev.squadSyncDelta > 0) {
      this.squadSyncCharge = clamp(
        this.squadSyncCharge + ev.squadSyncDelta * b.squadSyncGainMult,
        0,
        100,
      );
    }
    if (ev.playerHeal > 0) {
      this.hp = Math.min(maxHp, this.hp + ev.playerHeal);
    }
    if (ev.cooldownShaveSec > 0) {
      this.skillCooldown = Math.max(0, this.skillCooldown - ev.cooldownShaveSec);
      this.heavyCooldown = Math.max(0, this.heavyCooldown - ev.cooldownShaveSec);
    }
    if (ev.enemyKilled > 0) {
      this.grantXp(ev.enemyKilled * 38);
      this.handleStoryReward(this.story.recordEvent('enemy_kill', { value: ev.enemyKilled }));
    }
    if (ev.teamComboTriggered) {
      this.grantXp(24);
      this.audio.playComboBank();
      this.pushHudSnapshot();
    }
    if (ev.surgeCollected) {
      this.skillCooldown = 0;
      this.heavyCooldown = 0;
      this.hp = Math.min(maxHp, this.hp + 15);
      this.audio.playComboBank();
      this.pushHudSnapshot();
    }
    if (ev.bossStaggered) {
      this.audio.playWaveFanfare(false);
    }
    if (ev.rivalCrewDefeatedName) {
      this.grantXp(220);
      this.handleStoryReward(this.story.recordEvent('rival_defeated'));
      this.audio.playWaveFanfare(true);
      this.pushHudSnapshot();
    }
    if (ev.playerDamageTaken > 0 && this.shellMode === 'playing') {
      const scaledDmg = Math.max(1, Math.round(ev.playerDamageTaken * b.damageTakenScale));
      this.hp = Math.max(0, this.hp - scaledDmg);
      this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.55);
      const isAirborne =
        !this.player.onGround && !this.player.ridingBike && this.player.rideState === 'airborne';
      if (isAirborne) {
        this.player.triggerBail('midair_hit');
      } else {
        this.player.breakCombo();
      }
      this.audio.playPlayerHurt();
      if (this.hp <= 0) {
        if (this.combat.trialActive || this.combat.bossDuelActive) {
          this.shellMode = 'defeat';
          this.player.inputEnabled = false;
          this.player.clearHeldInputs();
        } else {
          if (this.combat.isRivalEncounterActive()) {
            this.combat.leaveRivalEncounter();
          }
          this.hp = maxHp;
        }
      }
      this.pushHudSnapshot();
    }
    if (ev.waveClearedBanner && !ev.trialVictory && !ev.rivalCrewDefeatedName) {
      this.hp = Math.min(maxHp, this.hp + 25);
      this.grantXp(75);
      this.audio.playWaveFanfare(false);
      this.pushHudSnapshot();
    }
    if (ev.trialVictory && this.shellMode === 'playing') {
      this.grantXp(420);
      this.handleStoryReward(this.story.recordEvent('boss_defeated'));
      this.shellMode = 'victory';
      this.player.inputEnabled = false;
      this.player.clearHeldInputs();
      this.audio.playWaveFanfare(true);
      this.pushHudSnapshot();
    }
  }

  // ===========================================================================
  // WORLD NAVIGATION, REGIONAL SUBTERRANEAN SANCTUARIES & PRESERVED SYSTEMS
  // ===========================================================================
  public teleportToRegion(id: RegionId, instant = false): void {
    if (this.player.inMyceliumRave) this.exitSanctuary(false);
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
    if (this.player.inMyceliumRave) this.exitSanctuary(false);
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

  public enterSanctuary(id: RegionId): void {
    if (this.player.inMyceliumRave) return;
    const spec = REGIONAL_SANCTUARIES[id];
    if (!spec) return;
    this.activeSanctuaryId = id;
    this.surfaceRoot.visible = false;
    this.sanctuaries.setActiveSanctuary(id);
    this.npcs.cavernGroup.visible = id === 'citadel';
    this.env.setCavernMode(true);
    this.player.enterCavern(
      spec.spawn.x,
      spec.spawn.y,
      spec.spawn.z,
      spec.spawn.yaw,
      spec.spawn.pitch,
      this.camera,
      spec.cavernCenter,
      spec.cavernRadius,
    );
    // Bring your active 3-person squad right into the underground sanctuary with you!
    this.squad.snapToLeaderInCavern(
      this.player.position,
      this.player.avatarYaw,
      this.player.cavernCenter,
      this.player.cavernRadius,
    );
    this.audio.setSubzone('mycelium-rave');
    if (!this.audio.isEnabled()) this.audio.setEnabled(true);
    this.handleStoryReward(this.story.recordEvent('enter_sanctuary', { regionId: id }));
    this.emitPose();
    this.pushHudSnapshot();
  }

  public exitSanctuary(resurfaceAtEntrance = true): void {
    if (!this.player.inMyceliumRave) return;
    const prevId = this.activeSanctuaryId ?? 'citadel';
    const spec = REGIONAL_SANCTUARIES[prevId];
    this.activeSanctuaryId = null;
    this.sanctuaries.setActiveSanctuary(null);
    this.npcs.cavernGroup.visible = false;
    this.surfaceRoot.visible = true;
    this.env.setCavernMode(false);
    this.audio.setSubzone('surface');
    if (resurfaceAtEntrance) {
      this.chunks.forceBuildAround(spec.resurfaceX, spec.resurfaceZ);
      this.player.exitCavern(
        spec.resurfaceX,
        spec.resurfaceZ,
        spec.entranceFacingYaw,
        -0.1,
        this.camera,
      );
      this.squad.snapToLeader(this.player.position, this.player.avatarYaw);
    } else {
      this.player.setDancing(false);
      this.player.inMyceliumRave = false;
    }
    this.emitPose();
    this.pushHudSnapshot();
  }

  public enterMyceliumRave(): void {
    this.enterSanctuary('citadel');
  }

  public exitMyceliumRave(resurfaceAtEntrance = true): void {
    this.exitSanctuary(resurfaceAtEntrance);
  }

  public triggerPortalAction(): void {
    const sanctuaryPrompt = this.computeSanctuaryPrompt();
    if (sanctuaryPrompt?.kind === 'enter') {
      this.enterSanctuary(sanctuaryPrompt.regionId);
      return;
    }
    if (sanctuaryPrompt?.kind === 'exit' || this.player.inMyceliumRave) {
      this.exitSanctuary(true);
      return;
    }
    // Otherwise G triggers the Manual Tri-Convergence Squad Finisher when Squad Sync is 100%!
    this.triggerTeamFinisher();
  }

  private computeSanctuaryPrompt(): NearbySanctuaryPrompt | null {
    const pos = this.getFocusPosition();
    if (this.player.inMyceliumRave) {
      const id = this.activeSanctuaryId ?? 'citadel';
      const spec = REGIONAL_SANCTUARIES[id];
      return this.sanctuaries.isNearActiveExit(pos, id)
        ? { kind: 'exit', regionId: id, name: spec.name, accentHex: spec.accentHex }
        : null;
    }
    const nearby = this.sanctuaries.findNearbyEntrance(pos);
    if (!nearby) return null;
    return {
      kind: 'enter',
      regionId: nearby.id,
      name: nearby.name,
      accentHex: nearby.accentHex,
    };
  }

  private computePortalPrompt(): PortalPrompt {
    const p = this.computeSanctuaryPrompt();
    if (!p) return null;
    return p.kind === 'enter' ? 'enter-rave' : 'exit-rave';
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
      region: this.player.inMyceliumRave
        ? (this.activeSanctuaryId ?? 'citadel')
        : regionAt(focus.x, focus.z),
      inMyceliumRave: this.player.inMyceliumRave,
      rivalCrews: this.combat.getRivalMinimapMarkers(),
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
    const reg = this.player.inMyceliumRave
      ? (this.activeSanctuaryId ?? 'citadel')
      : regionAt(focus.x, focus.z);
    if (reg !== this.lastRegion) {
      this.lastRegion = reg;
      this.audio.setRegion(reg);
      if (this.shellMode === 'playing') {
        const reward = this.story.recordEvent('visit_region', { regionId: reg });
        if (reward) {
          this.totalScore += reward.score;
          this.grantXp(reward.xp);
          if (reward.nextStoryState) this.setStoryState(reward.nextStoryState);
          this.audio.playWaveFanfare(true);
        }
      }
    }
    const bonuses = this.getBonuses();
    const bossLive = this.combat.isBossEncounterActive() && !this.player.inMyceliumRave;
    const rivalLive = this.combat.isRivalEncounterActive() && !this.player.inMyceliumRave;
    const bossArenaActive = bossLive || rivalLive;
    const bossHud = bossLive
      ? this.combat.getBossHud(this.player.position, this.player.yaw)
      : null;
    const rivalEncounter = rivalLive
      ? this.combat.getRivalEncounterHud(
          this.player.ridingBike ? this.player.bikePos : this.player.position,
          this.player.ridingBike ? this.player.bikeYaw : this.player.yaw,
        )
      : null;
    const stageMarkers = bossArenaActive
      ? this.combat.getProjectedStageMarkers(
          this.player.ridingBike ? this.player.bikePos : this.player.position,
          this.camera,
        )
      : [];
    const playerRefPos = this.player.ridingBike ? this.player.bikePos : this.player.position;
    const playerRefYaw = this.player.ridingBike ? this.player.bikeYaw : this.player.yaw;
    const rivalStats = this.combat.getRivalCrewStats();
    const nearbyRivalPrompt =
      !bossArenaActive && !this.player.inMyceliumRave
        ? this.combat.getNearbyRivalPrompt(playerRefPos)
        : null;
    const rivalTracker =
      !bossArenaActive && !this.player.inMyceliumRave
        ? this.combat.getRivalTrackerEntries(playerRefPos, playerRefYaw)
        : [];
    const lockedTarget =
      this.enemyLockOn && !this.player.inMyceliumRave
        ? this.combat.getLockedTargetHud(playerRefPos, this.camera, this.lockedEnemyId)
        : null;
    const activeSanctuarySpec =
      this.player.inMyceliumRave && this.activeSanctuaryId
        ? REGIONAL_SANCTUARIES[this.activeSanctuaryId]
        : null;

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
      activeSanctuary: activeSanctuarySpec
        ? {
            id: activeSanctuarySpec.id,
            name: activeSanctuarySpec.name,
            subtitle: activeSanctuarySpec.subtitle,
            musicLabel: activeSanctuarySpec.musicLabel,
            accentHex: activeSanctuarySpec.accentHex,
          }
        : null,
      nearSanctuaryPortal: this.computeSanctuaryPrompt(),
      isDancing: this.player.isDancing,
      nearPortal: this.computePortalPrompt(),
      audioActive: this.audio.isEnabled(),
      weatherLabel: this.atmosphere.getWeatherLabel(),
      fusionBanner: this.fusionBannerTimer > 0,
      npcDialog: this.activeNpcDialog,
      progression: this.progression.getSnapshot(this.player.activeCharacter),
      storyMode: this.story.getSnapshot(),
      assists: { ...this.assists },
      combat: {
        shellMode: this.shellMode,
        activeCharacter: this.player.activeCharacter,
        activeElement: this.player.activeElement,
        rideState: this.player.rideState,
        hp: Math.round(this.hp),
        maxHp: bonuses.maxHp,
        bindingCharge: Math.round(this.bindingCharge),
        squadSyncCharge: Math.round(this.squadSyncCharge),
        skillCooldown: Number(this.skillCooldown.toFixed(1)),
        skillMaxCooldown: Number((this.baseSkillMaxCooldown * bonuses.cooldownScale).toFixed(2)),
        heavyCooldown: Number(this.heavyCooldown.toFixed(1)),
        heavyMaxCooldown: Number((this.baseHeavyMaxCooldown * bonuses.cooldownScale).toFixed(2)),
        dodgeCooldown: Number(this.dodgeCooldown.toFixed(1)),
        dodgeMaxCooldown: Number((this.baseDodgeMaxCooldown * bonuses.cooldownScale).toFixed(2)),
        shieldActive: this.player.shieldTimer > 0,
        railBoostActive: this.player.railBoostTimer > 0,
        parryFlash: this.parryFlashTimer,
        totalScore: this.totalScore,
        bestCombo: this.player.bestCombo,
        pendingComboPoints: this.player.pendingComboPoints,
        comboMultiplier: this.player.comboMultiplier,
        comboTier: getTrickTier(this.player.comboMultiplier),
        comboDamageMult: Number(
          (comboDamageMultiplier(this.player.comboMultiplier) + bonuses.bonusComboMult).toFixed(2),
        ),
        comboGraceRatio: this.player.getComboGraceRatio(),
        comboSource: this.player.comboSource,
        currentTrickLabel: this.player.currentTrickLabel,
        trickFeed: this.player.trickFeed,
        comboBankedFlash: this.player.comboBankedFlash,
        trickModeActive: this.player.trickModeActive,
        trickModeContext: this.player.trickModeContext,
        activeRotationLabel: this.player.activeRotationLabel,
        lastTrickInput: this.player.lastTrickInput,
        bailFlash: this.player.bailFlash,
        bailMessage: this.player.bailMessage,
        currentLayer: this.player.currentLayer,
        currentLayerLabel: LAYER_LABELS[this.player.currentLayer],
        sentenceSteps: { ...this.player.sentenceSteps },
        sentenceCompletedCount: this.player.sentenceCompletedCount,
        sentenceFlashBanner: this.player.sentenceFlashBanner,
        lastLandingGrade: this.player.lastLandingGrade,
        landingGradeTimer: this.player.landingGradeTimer,
        transferChainCount: this.player.transferChainCount,
        activeSurfaceClass: this.player.activeSurfaceClass,
        godFlowActive: this.assists.godFlow,
        incomingProjectile: !this.player.inMyceliumRave
          ? this.combat.getIncomingProjectileThreat(
              this.player.ridingBike ? this.player.bikePos : this.player.position,
            )
          : null,
        squadName: this.squad.getSquadName(),
        squadMembers: this.squad.getSquadHud(),
        teamComboCallout: this.combat.teamComboCallout,
        trialActive: this.combat.trialActive,
        bossArenaActive,
        bossLockOn: this.enemyLockOn,
        enemyLockOn: this.enemyLockOn,
        lockedTarget,
        inColosseumZone: this.isPlayerInColosseum(),
        waveIndex: this.combat.waveIndex,
        totalWaves: this.combat.totalWaves,
        enemiesRemaining: this.combat.getTrialEnemiesRemaining(),
        trialElapsedSec: Math.floor(this.combat.trialElapsedSec),
        enemiesDefeated: this.combat.enemiesDefeated,
        waveBanner: this.combat.waveBanner,
        stageBanner: this.combat.stageBanner,
        boss: bossHud,
        rivalEncounter,
        rivalCrewsDefeated: rivalStats.defeated,
        rivalCrewsTotal: rivalStats.total,
        nearbyRivalPrompt,
        rivalTracker,
        stageMarkers,
        sfxMuted: this.audio.isSfxMuted(),
      },
    });
  }

  public setTraversalAssist<K extends keyof TraversalAssistsState>(
    key: K,
    value: TraversalAssistsState[K],
  ): void {
    this.assists = { ...this.assists, [key]: value };
    this.player.assists = { ...this.assists };
    saveTraversalAssists(this.assists);
    this.pushHudSnapshot();
  }

  public resetTraversalAssists(): void {
    this.assists = { ...DEFAULT_TRAVERSAL_ASSISTS };
    this.player.assists = { ...this.assists };
    saveTraversalAssists(this.assists);
    this.pushHudSnapshot();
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

        this.trickPark.update(this.elapsed, simDt);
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
      this.progression.tick(simDt);
      this.story.tick(simDt);
      if (this.fusionBannerTimer > 0) {
        this.fusionBannerTimer = Math.max(0, this.fusionBannerTimer - simDt);
      }
      if (this.parryFlashTimer > 0) {
        this.parryFlashTimer = Math.max(0, this.parryFlashTimer - simDt);
      }

      const liveBonuses = this.getBonuses();

      // Superpowered Rail Grinding & Wall-Riding accelerate skill cooldowns 2.6x & charge Binding!
      const onRailOrWall =
        this.player.rideState === 'grinding' || this.player.rideState === 'wallriding';
      const rechargeMult =
        (onRailOrWall ? 2.6 : this.player.railBoostTimer > 0 ? 1.85 : 1.0) *
        (onRailOrWall ? liveBonuses.railChargeMult : 1.0);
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
        this.bindingCharge = clamp(
          this.bindingCharge + simDt * 9.0 * liveBonuses.railChargeMult,
          0,
          100,
        );
      }

      if (this.bikeFireCooldown > 0) {
        this.bikeFireCooldown = Math.max(0, this.bikeFireCooldown - simDt);
      }

      // Sync Confined Boss Arena OR Portable 3v3 Rival Arena Bounds + Universal Enemy Lock-On!
      const arenaBounds = !this.player.inMyceliumRave ? this.combat.getActiveArenaBounds() : null;
      const bossActive = arenaBounds !== null && arenaBounds.active;
      if (arenaBounds && arenaBounds.active) {
        this.player.arenaConfineCenter.set(arenaBounds.centerX, 0, arenaBounds.centerZ);
        this.player.arenaConfineRadius = arenaBounds.radius;
        this.player.arenaAllowsBike = arenaBounds.allowsBike;
        if (!arenaBounds.allowsBike && this.player.ridingBike) {
          this.player.setRidingBike(false);
        }
      } else {
        this.player.arenaConfineRadius = 0;
        this.player.arenaAllowsBike = false;
      }

      // Universal Enemy Lock-On (works in Open World AND Boss/3v3 Arenas when toggled ON!)
      if (!this.player.inMyceliumRave && this.enemyLockOn) {
        const refPos = this.player.ridingBike ? this.player.bikePos : this.player.position;
        this.lockedEnemyId = this.combat.resolveLockedEnemy(
          refPos,
          this.lockedEnemyId,
          true,
          this.bossPosVec,
        );
        this.player.bossLockTarget = this.lockedEnemyId !== null ? this.bossPosVec : null;
      } else {
        this.lockedEnemyId = null;
        this.player.bossLockTarget = null;
      }
      this.combat.updateLockReticle(
        this.elapsed,
        this.lockedEnemyId,
        !this.player.inMyceliumRave && this.enemyLockOn,
      );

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
            this.player.inMyceliumRave && this.activeSanctuaryId === 'citadel',
            ravePulse,
          );
      const prevNpcId = this.activeNpcDialog?.npcId ?? null;
      const nextNpcId = nextDialog?.npcId ?? null;
      this.activeNpcDialog = nextDialog;
      if (prevNpcId !== nextNpcId) this.pushHudSnapshot();

      const { mult: liveDmgMult, tier: liveComboTier } = this.getActiveComboDamageState();
      const squadBonuses = {
        memberDamageMult: liveBonuses.squadMemberDamageMult,
        memberCooldownScale: liveBonuses.squadMemberCooldownScale,
        waiBonusHeal: liveBonuses.waiBonusHeal,
      };

      if (this.player.inMyceliumRave) {
        this.env.update(simDt, this.elapsed, focus, this.painterly, ravePulse.beat);
        this.sanctuaries.update(simDt, this.elapsed, ravePulse, this.activeSanctuaryId);
        // Squadmates stay inside every underground sanctuary and dance with you!
        this.squad.update(
          simDt,
          this.elapsed,
          this.player.position,
          this.player.avatarYaw,
          {
            inCavern: true,
            center: this.player.cavernCenter,
            radius: this.player.cavernRadius,
            playerDancing: this.player.isDancing,
            ravePulse,
          },
          false,
          this.hp / liveBonuses.maxHp,
          liveDmgMult,
          liveComboTier,
          this.combat,
          this.trickPark,
          this.player.getTraversalSync(),
          squadBonuses,
        );
      } else {
        const activeRegion = regionAt(focus.x, focus.z);
        this.chunks.update(focus.x, focus.z);
        this.trickPark.update(this.elapsed, simDt);

        const colRes = this.colosseum.update(
          simDt,
          this.elapsed,
          this.player.position,
          this.player.ridingBike,
          false,
          this.player.activeCharacter,
        );
        if (colRes.fusionTriggered) {
          this.player.applyKnockback(colRes.knockbackX, 11.5, colRes.knockbackZ);
          this.player.triggerCameraShake(1.45);
          this.audio.playFusionExplosion();
          this.bindingCharge = clamp(this.bindingCharge + 35, 0, 100);
          this.fusionBannerTimer = 3.2;
          const twinBlastEv = this.combat.triggerTwinCollisionExplosion(
            this.player.position,
            this.player.comboMultiplier,
            liveDmgMult * liveBonuses.fusionDamageMult,
            liveComboTier,
          );
          this.applyCombatEvents(twinBlastEv);
          this.pushHudSnapshot();
        }

        // Update auto-swapping 3-person Canon Tournament Squad (skating, rail grinding, wall-riding, hover bikes & combat!)
        const squadRes = this.squad.update(
          simDt,
          this.elapsed,
          this.player.position,
          this.player.avatarYaw,
          {
            inCavern: false,
            center: this.player.cavernCenter,
            radius: this.player.cavernRadius,
            playerDancing: false,
          },
          this.player.ridingBike,
          this.hp / liveBonuses.maxHp,
          liveDmgMult,
          liveComboTier,
          this.combat,
          this.trickPark,
          this.player.getTraversalSync(),
          squadBonuses,
        );
        if (squadRes.playerHealAmount > 0) {
          this.hp = Math.min(liveBonuses.maxHp, this.hp + squadRes.playerHealAmount);
        }
        if (squadRes.combatEvents) {
          this.applyCombatEvents(squadRes.combatEvents);
        }

        const combatEv = this.combat.update(
          simDt,
          this.elapsed,
          this.player.ridingBike ? this.player.bikePos : this.player.position,
          this.player.shieldTimer > 0,
          this.player.invulnTimer > 0,
          false,
          this.camera.position,
          this.player.ridingBike,
          this.trickPark,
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
        this.sanctuaries.update(simDt, this.elapsed, ravePulse, null);
        for (let i = 0; i < this.updaters.length; i++) this.updaters[i](simDt, this.elapsed);
      }

      this.renderer.render(this.scene, this.camera);
      this.emitPose();

      // Update projected Boss Arena & Enemy Lock-On markers smoothly (~30Hz when locked/in arena, 10Hz otherwise)
      this.hudTimer += rawDt;
      const hudInterval = bossActive || this.lockedEnemyId !== null ? 0.033 : 0.1;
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
