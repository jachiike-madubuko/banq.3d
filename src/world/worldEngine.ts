import * as THREE from 'three';
import { BANQ_REGIONS, RegionId } from '../canon/wiki';
import { WorldAtmosphere } from './atmosphere';
import { GeneratedRegionTrack, WorldAmbientAudio } from './audio';
import { ChunkManager } from './chunks';
import { ColliderRegistry } from './colliders';
import { WorldEnvironment } from './environment';
import { ActiveNpcDialog, WorldNpcManager } from './npcs';
import { createPainterlyUniforms, PainterlyUniforms } from './painterly';
import { CameraMode, WorldPlayer } from './player';
import { buildAirDominion } from './regions/airDominion';
import { buildCitadel } from './regions/citadel';
import { buildCollective } from './regions/collective';
import { buildColosseum, ColosseumBuildResult } from './regions/colosseum';
import { buildGenesisSeam } from './regions/genesisSeam';
import { buildHive } from './regions/hive';
import {
  buildMyceliumRave,
  MYCELIUM_CAVERN_SPAWN,
  MYCELIUM_ENTRANCE_POS,
  MYCELIUM_EXIT_POS,
  MyceliumRaveBuildResult,
} from './regions/myceliumRave';
import { regionAt } from './terrain';
import { createProceduralTextures, ProceduralTextures } from './textures';
import { WorldWater } from './water';

export type PortalPrompt = 'enter-rave' | 'exit-rave' | null;

export interface HudSnapshot {
  region: RegionId;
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
  chunks: ChunkManager;
  teleport: (x: number, z: number, yaw?: number, pitch?: number) => void;
  enterMyceliumRave: () => void;
  exitMyceliumRave: () => void;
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

  private readonly textures: ProceduralTextures;
  private readonly atmosphere: WorldAtmosphere;
  private readonly colliders: ColliderRegistry;
  private readonly surfaceRoot = new THREE.Group();
  private readonly colosseum: ColosseumBuildResult;
  private readonly myceliumRave: MyceliumRaveBuildResult;
  private readonly npcs: WorldNpcManager;
  private readonly updaters: Array<(dt: number, elapsed: number) => void> = [];
  private readonly isSoftwareGl: boolean;
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snap: HudSnapshot) => void;
  private readonly onContextStatus?: (lost: boolean) => void;
  private readonly poseListeners = new Set<(pose: MinimapPose) => void>();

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
    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.35, 3400);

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

    // WebGL context loss/restore resilience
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

    this.surfaceRoot.name = 'BanqSurfaceWorld';
    this.surfaceRoot.add(this.chunks.group);
    this.surfaceRoot.add(this.water.mesh);
    this.surfaceRoot.add(this.atmosphere.points);
    this.scene.add(this.surfaceRoot);

    // Build Central Battle Colosseum (with Zephyra), all 4 BANQ Regions, and Distant Genesis Seam Island
    this.colosseum = buildColosseum(this.textures, this.painterly, this.colliders);
    const seamRes = buildGenesisSeam(this.textures, this.painterly, this.colliders);
    const citadelRes = buildCitadel(this.textures, this.painterly, this.colliders);
    const hiveRes = buildHive(this.textures, this.painterly, this.colliders);
    const collectiveRes = buildCollective(this.textures, this.painterly, this.colliders);
    const airRes = buildAirDominion(this.textures, this.painterly, this.colliders);
    this.myceliumRave = buildMyceliumRave(this.textures, this.painterly, this.colliders);
    this.npcs = new WorldNpcManager(this.textures, this.painterly);

    this.surfaceRoot.add(
      this.colosseum.group,
      seamRes.group,
      citadelRes.group,
      hiveRes.group,
      collectiveRes.group,
      airRes.group,
      this.myceliumRave.entranceGroup,
      this.npcs.surfaceGroup,
    );
    this.npcs.cavernGroup.visible = false;
    this.scene.add(this.myceliumRave.cavernGroup, this.npcs.cavernGroup);

    this.updaters.push(
      seamRes.update,
      citadelRes.update,
      hiveRes.update,
      collectiveRes.update,
      airRes.update,
    );

    // Dante avatar & dual-camera rig
    this.player = new WorldPlayer(
      this.renderer.domElement,
      this.textures,
      this.painterly,
      () => this.pushHudSnapshot(),
      () => this.triggerPortalAction(),
    );
    this.scene.add(this.player.avatar);
    this.surfaceRoot.add(this.player.hoverBike.root);

    // Spawn Dante inside the Central Battle Colosseum directly facing Zephyra
    const start = BANQ_REGIONS.colosseum.spawn;
    this.chunks.forceBuildAround(start.x, start.z);
    this.player.teleportImmediate(start.x, start.z, start.yaw, start.pitch, this.camera);
    this.atmosphere.update(0, 0, this.player.position, 'colosseum');
    this.env.update(0, 0, this.player.position, this.painterly, 0, this.atmosphere.lightingMod, 0);
    this.water.update(0, this.env.sunDir, this.env.sunLight.color, this.env.fog.color);

    // Pre-warm shaders on hardware GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Expose debug API on window.__banq
    window.__banq = {
      scene: this.scene,
      camera: this.camera,
      player: this.player,
      hoverBike: this.player.hoverBike.root,
      env: this.env,
      colosseum: this.colosseum.group,
      zephyra: this.colosseum.zephyra,
      seamIsland: seamRes.group,
      city: citadelRes.group,
      landmark: citadelRes.landmark,
      hiveCity: hiveRes.group,
      hiveCore: hiveRes.landmark,
      collective: collectiveRes.group,
      airDominion: airRes.group,
      myceliumRave: this.myceliumRave.cavernGroup,
      chunks: this.chunks,
      teleport: (x: number, z: number, yaw?: number, pitch?: number) => {
        this.teleportInstant(x, z, yaw, pitch);
      },
      enterMyceliumRave: () => this.enterMyceliumRave(),
      exitMyceliumRave: () => this.exitMyceliumRave(true),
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

  public teleportToRegion(id: RegionId, instant = false): void {
    if (this.player.inMyceliumRave) {
      this.exitMyceliumRave(false);
    }
    const sp = BANQ_REGIONS[id].spawn;
    this.chunks.forceBuildAround(sp.x, sp.z);
    // Use instant travel for far-off Genesis Seam Island so ocean crossing feels crisp
    const dist = Math.hypot(sp.x - this.player.position.x, sp.z - this.player.position.z);
    if (instant || dist > 950) {
      this.player.teleportImmediate(sp.x, sp.z, sp.yaw, sp.pitch, this.camera);
    } else {
      this.player.flyTo(sp.x, sp.z, sp.yaw, sp.pitch);
    }
    this.pushHudSnapshot();
  }

  public teleportInstant(x: number, z: number, yaw?: number, pitch?: number): void {
    if (this.player.inMyceliumRave) {
      this.exitMyceliumRave(false);
    }
    this.chunks.forceBuildAround(x, z);
    this.player.teleportImmediate(
      x,
      z,
      yaw ?? this.player.yaw,
      pitch ?? this.player.pitch,
      this.camera,
    );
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
    if (!this.audio.isEnabled()) {
      this.audio.setEnabled(true);
    }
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
    if (prompt === 'enter-rave') {
      this.enterMyceliumRave();
    } else if (prompt === 'exit-rave' || this.player.inMyceliumRave) {
      this.exitMyceliumRave(true);
    }
  }

  private computePortalPrompt(): PortalPrompt {
    const pos = this.getFocusPosition();
    if (this.player.inMyceliumRave) {
      const distExit = Math.hypot(pos.x - MYCELIUM_EXIT_POS.x, pos.z - MYCELIUM_EXIT_POS.z);
      return distExit < 16 ? 'exit-rave' : null;
    }
    const distEnter = Math.hypot(pos.x - MYCELIUM_ENTRANCE_POS.x, pos.z - MYCELIUM_ENTRANCE_POS.z);
    return distEnter < 18 ? 'enter-rave' : null;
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

  public cycleWeather(): void {
    this.atmosphere.cycleWeatherNow();
    this.pushHudSnapshot();
  }

  public dismissNpcDialog(): void {
    this.npcs.dismissCurrentDialog();
    this.activeNpcDialog = null;
    this.pushHudSnapshot();
  }

  public setAudioEnabled(on: boolean): void {
    this.audio.setEnabled(on);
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

  private pushHudSnapshot(): void {
    const focus = this.getFocusPosition();
    const reg = this.player.inMyceliumRave ? 'citadel' : regionAt(focus.x, focus.z);
    if (reg !== this.lastRegion) {
      this.lastRegion = reg;
      this.audio.setRegion(reg);
    }
    this.onHudUpdate({
      region: reg,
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
      const dt = Math.min((now - this.lastTimestamp) / 1000, 0.1);
      this.lastTimestamp = now;
      this.elapsed += dt;

      if (this.fusionBannerTimer > 0) {
        this.fusionBannerTimer = Math.max(0, this.fusionBannerTimer - dt);
      }

      const ravePulse = this.audio.getRavePulse(this.elapsed);
      this.player.update(dt, this.elapsed, this.camera, this.colliders, ravePulse);
      const focus = this.getFocusPosition();

      const nextDialog = this.npcs.update(
        dt,
        this.elapsed,
        this.player.position,
        this.player.inMyceliumRave,
        ravePulse,
      );
      const prevNpcId = this.activeNpcDialog?.npcId ?? null;
      const nextNpcId = nextDialog?.npcId ?? null;
      this.activeNpcDialog = nextDialog;
      if (prevNpcId !== nextNpcId) {
        this.pushHudSnapshot();
      }

      if (this.player.inMyceliumRave) {
        this.env.update(dt, this.elapsed, focus, this.painterly, ravePulse.beat);
        this.myceliumRave.update(dt, this.elapsed, ravePulse, true);
      } else {
        const activeRegion = regionAt(focus.x, focus.z);
        this.chunks.update(focus.x, focus.z);

        // Update Battle Colosseum, Zephyra, and Dante × Zephyra fusion collision explosion
        const colRes = this.colosseum.update(
          dt,
          this.elapsed,
          this.player.position,
          this.player.ridingBike,
          false,
        );
        if (colRes.fusionTriggered) {
          this.player.applyKnockback(colRes.knockbackX, 11.5, colRes.knockbackZ);
          this.player.triggerCameraShake(1.45);
          this.audio.playFusionExplosion();
          this.fusionBannerTimer = 3.4;
          this.pushHudSnapshot();
        }

        // Periodic Regional Weather System + Dynamic Regional Lighting Intensity
        this.atmosphere.update(dt, this.elapsed, focus, activeRegion);
        this.env.update(
          dt,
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
        this.myceliumRave.update(dt, this.elapsed, ravePulse, false);

        for (let i = 0; i < this.updaters.length; i++) {
          this.updaters[i](dt, this.elapsed);
        }
      }

      this.renderer.render(this.scene, this.camera);
      this.emitPose();

      // Push HUD snapshot ~6 times/sec to avoid unnecessary React re-renders
      this.hudTimer += dt;
      if (this.hudTimer >= 0.16) {
        this.hudTimer = 0;
        this.pushHudSnapshot();
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.lastTimestamp = performance.now();
    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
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
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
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
