import * as THREE from 'three';
import { ColliderRegistry } from './colliders';
import { HoverBikeMesh } from './hoverBike';
import { clamp } from './noise';
import { applyPainterlyUplift, createContactShadow, PainterlyUniforms } from './painterly';
import {
  MYCELIUM_CAVERN_CENTER,
  MYCELIUM_CAVERN_RADIUS,
  RavePulseEnvelope,
} from './regions/myceliumRave';
import { groundHeightAt, WATER_LEVEL, WORLD_PLAYABLE_RADIUS } from './terrain';
import { ProceduralTextures } from './textures';

export type CameraMode = 'third-person' | 'free-cam';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _seatWorldPos = new THREE.Vector3();
const _seatWorldQuat = new THREE.Quaternion();

/**
 * Dual-mode explorer controller (Third-Person Avatar + Flyable Hover Bike + Free-Cam via key V)
 * with composite 7-part articulated traveler avatar, 11-part Hover Bike with vertical flight,
 * wind-glide, smooth exponential damping, and instant teleport support for window.__banq.teleport().
 */
export class WorldPlayer {
  public readonly avatar = new THREE.Group();
  public readonly hoverBike: HoverBikeMesh;

  public readonly position = new THREE.Vector3(0, 2.4, 48);
  public readonly velocity = new THREE.Vector3();
  public yaw = Math.PI; // Looking toward -Z (Genesis Seam monument)
  public pitch = -0.14;
  public cameraDistance = 12.5;
  public targetCameraDistance = 12.5;
  public cameraMode: CameraMode = 'third-person';
  public onGround = true;
  public isGliding = false;

  // Hover Bike flight & ride state
  public ridingBike = false;
  public inMyceliumRave = false;
  public isDancing = false;
  public readonly bikePos = new THREE.Vector3(4.5, 4.0, 48);
  public bikeYaw = Math.PI;
  public readonly bikeVel = new THREE.Vector3();
  public speedKmh = 0;
  public altitude = 0;
  private bikeBank = 0;
  private bikePitch = 0;
  private avatarYaw = Math.PI;
  private currentFov = 56;

  // Free-cam state
  public readonly freeCamPos = new THREE.Vector3(0, 24, 62);
  private readonly smoothCamPos = new THREE.Vector3(0, 12, 60);
  private readonly smoothLookTarget = new THREE.Vector3(0, 5, 0);

  // Scripted smooth camera/player flight transition (cancelled on any user input)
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

  // Articulated avatar parts
  private readonly bodyPivot = new THREE.Group();
  private readonly cloakMesh: THREE.Mesh;
  private readonly scarfTail: THREE.Mesh;
  private readonly leftBoot: THREE.Mesh;
  private readonly rightBoot: THREE.Mesh;
  private readonly leftArm: THREE.Mesh;
  private readonly rightArm: THREE.Mesh;
  private readonly danceAuraRing: THREE.Mesh;
  private readonly danceAuraMat: THREE.MeshBasicMaterial;
  private readonly gliderWing: THREE.Group;
  private readonly avatarContactShadow: THREE.Mesh;
  private walkCycle = 0;
  private danceSpinOffset = 0;
  private cameraShake = 0;

  // Input state
  private readonly keys = new Set<string>();
  private dragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private readonly domElement: HTMLElement;
  private readonly onStateChange?: () => void;
  private readonly onInteract?: () => void;

  constructor(
    domElement: HTMLElement,
    textures: ProceduralTextures,
    painterly: PainterlyUniforms,
    onStateChange?: () => void,
    onInteract?: () => void,
  ) {
    this.domElement = domElement;
    this.onStateChange = onStateChange;
    this.onInteract = onInteract;
    this.avatar.name = 'DanteAvatar';
    this.hoverBike = new HoverBikeMesh(textures, painterly);

    // Build 12-part composite Dante avatar (atomic golden-crimson half of Dante & Zephyra, bottom-center pivot at y=0)
    const coatMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#9e2228', roughness: 0.72, metalness: 0.08 }),
      painterly,
    );
    const tunicMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#1c222e', roughness: 0.76, metalness: 0.14 }),
      painterly,
    );
    const scarfMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#e85d2a', roughness: 0.65, metalness: 0.08 }),
      painterly,
    );
    const bootMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#242024', roughness: 0.52, metalness: 0.28 }),
      painterly,
    );
    const skinMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#f2d9c2', roughness: 0.78, metalness: 0.02 }),
      painterly,
    );
    const hairMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#edeef4', roughness: 0.55, metalness: 0.1 }),
      painterly,
    );
    const goldMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#f0bc4d', roughness: 0.22, metalness: 0.88 }),
      painterly,
    );
    const fusionCoreMat = new THREE.MeshStandardMaterial({
      color: '#fff4c4',
      emissive: '#ffaa2b',
      emissiveIntensity: 1.85,
      roughness: 0.14,
      metalness: 0.25,
    });

    // 1 & 2. Armored obsidian boots with gilded shin guards
    const bootGeo = new THREE.CapsuleGeometry(0.16, 0.38, 4, 8);
    this.leftBoot = new THREE.Mesh(bootGeo, bootMat);
    this.leftBoot.position.set(-0.22, 0.33, 0);
    this.leftBoot.castShadow = true;

    this.rightBoot = new THREE.Mesh(bootGeo, bootMat);
    this.rightBoot.position.set(0.22, 0.33, 0);
    this.rightBoot.castShadow = true;

    // 3 & 4. Articulated arms with crimson-gold combat gauntlets
    const armGeo = new THREE.CapsuleGeometry(0.11, 0.46, 4, 8);
    armGeo.translate(0, -0.23, 0);
    this.leftArm = new THREE.Mesh(armGeo, coatMat);
    this.leftArm.position.set(-0.46, 1.42, 0);
    this.leftArm.rotation.z = 0.18;
    this.leftArm.castShadow = true;

    this.rightArm = new THREE.Mesh(armGeo, coatMat);
    this.rightArm.position.set(0.46, 1.42, 0);
    this.rightArm.rotation.z = -0.18;
    this.rightArm.castShadow = true;

    // 5. Charcoal-obsidian tactical torso + asymmetric brushed gold shoulder pauldron
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.96, 10), tunicMat);
    torso.position.y = 1.04;
    torso.castShadow = true;

    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      goldMat,
    );
    pauldron.position.set(-0.43, 1.5, 0);
    pauldron.rotation.z = 0.42;
    pauldron.castShadow = true;

    // 6. Flowing crimson battle coat hem & collar
    this.cloakMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.37, 0.64, 0.92, 10, 1, false),
      coatMat,
    );
    this.cloakMesh.position.y = 1.12;
    this.cloakMesh.castShadow = true;

    // 7. Glowing Golden Hydrogen Binding Energy Chest Core + Gilded Belt Buckle
    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), fusionCoreMat);
    chestCore.position.set(0, 1.36, -0.35);

    const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), goldMat);
    buckle.rotation.x = Math.PI / 2;
    buckle.position.set(0, 0.96, -0.39);

    // 8. Head + Iconic Spiky Windswept Silver-White Hair Locks & Amber Eye Glint
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 12), skinMat);
    head.position.y = 1.82;
    head.castShadow = true;

    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.315, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat,
    );
    hairCap.position.set(0, 1.85, 0.02);

    const hairSpikes = new THREE.Group();
    hairSpikes.position.set(0, 1.96, 0.04);
    const spikeGeo = new THREE.ConeGeometry(0.12, 0.42, 6);
    const spikeDefs = [
      { pos: [0, 0.14, 0.05], rot: [-0.35, 0, 0] },
      { pos: [-0.18, 0.08, 0.08], rot: [-0.28, 0, 0.55] },
      { pos: [0.18, 0.08, 0.08], rot: [-0.28, 0, -0.55] },
      { pos: [0, 0.05, 0.24], rot: [-0.82, 0, 0] },
      { pos: [-0.15, -0.02, 0.2], rot: [-0.7, 0, 0.45] },
      { pos: [0.15, -0.02, 0.2], rot: [-0.7, 0, -0.45] },
      { pos: [0, 0.06, -0.18], rot: [0.5, 0, 0] },
    ];
    for (const sd of spikeDefs) {
      const sp = new THREE.Mesh(spikeGeo, hairMat);
      sp.position.set(sd.pos[0], sd.pos[1], sd.pos[2]);
      sp.rotation.set(sd.rot[0], sd.rot[1], sd.rot[2]);
      sp.castShadow = true;
      hairSpikes.add(sp);
    }

    // Glowing amber eye accents facing forward (-Z)
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.04), fusionCoreMat);
    eyeL.position.set(-0.1, 1.82, -0.27);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.04), fusionCoreMat);
    eyeR.position.set(0.1, 1.82, -0.27);

    // 9. Flowing flame-orange & gold battle scarf collar & tail
    const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.095, 8, 16), scarfMat);
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.position.y = 1.54;

    this.scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 1.12), scarfMat);
    this.scarfTail.position.set(0, 1.44, 0.56);
    this.scarfTail.castShadow = true;

    // 10. Deployable golden-amber fusion glider wings (visible when holding Space mid-air on foot)
    this.gliderWing = new THREE.Group();
    this.gliderWing.position.set(0, 1.9, 0.25);
    const wingMat = new THREE.MeshStandardMaterial({
      color: '#ffdf9e',
      emissive: '#f59e0b',
      emissiveIntensity: 0.48,
      roughness: 0.28,
      metalness: 0.35,
      side: THREE.DoubleSide,
    });
    const wingGeo = new THREE.BoxGeometry(2.65, 0.06, 0.9);
    const wingMesh = new THREE.Mesh(wingGeo, wingMat);
    const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.75, 6), goldMat);
    spar.rotation.z = Math.PI / 2;
    this.gliderWing.add(wingMesh, spar);
    this.gliderWing.visible = false;

    // Bioluminescent Dance Mode foot aura ring (active only when dancing in the cavern)
    this.danceAuraMat = new THREE.MeshBasicMaterial({
      color: '#e879f9',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.danceAuraRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.45, 28), this.danceAuraMat);
    this.danceAuraRing.rotation.x = -Math.PI / 2;
    this.danceAuraRing.position.y = 0.09;
    this.danceAuraRing.visible = false;

    this.avatarContactShadow = createContactShadow(0.98, textures.contactShadow, 0.48);

    this.bodyPivot.add(
      this.leftBoot,
      this.rightBoot,
      this.leftArm,
      this.rightArm,
      torso,
      pauldron,
      this.cloakMesh,
      chestCore,
      buckle,
      head,
      hairCap,
      hairSpikes,
      eyeL,
      eyeR,
      scarfRing,
      this.scarfTail,
      this.gliderWing,
    );
    this.avatar.add(this.bodyPivot, this.danceAuraRing, this.avatarContactShadow);

    // Place initial ground position & park Hover Bike beside explorer
    this.position.y = Math.max(groundHeightAt(this.position.x, this.position.z), WATER_LEVEL + 0.2);
    this.avatar.position.copy(this.position);
    this.avatar.rotation.y = this.avatarYaw;
    this.parkBikeBesidePlayer();

    this.bindEvents();
  }

  private parkBikeBesidePlayer(): void {
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const bx = this.position.x + rightX * 4.2;
    const bz = this.position.z + rightZ * 4.2;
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

  private readonly handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const code = e.code;
    if (code === 'Space') {
      e.preventDefault();
    }
    this.keys.add(code);

    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'KeyE' ||
      code === 'KeyQ' ||
      code === 'KeyC'
    ) {
      this.transition.active = false;
    }

    if (code === 'KeyV' && !e.repeat) {
      this.toggleCameraMode();
    }

    if (code === 'KeyF' && !e.repeat) {
      this.toggleHoverBike();
    }

    if (code === 'KeyG' && !e.repeat) {
      this.onInteract?.();
    }

    if (code === 'KeyB' && !e.repeat && this.inMyceliumRave) {
      this.toggleDanceMode();
    }

    if (
      code === 'Space' &&
      !e.repeat &&
      !this.ridingBike &&
      this.cameraMode === 'third-person'
    ) {
      if (this.onGround) {
        this.velocity.y = 12.2;
        this.onGround = false;
      }
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private readonly handlePointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.button !== 2) return;
    this.dragging = true;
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

    const sens = 0.0046;
    this.yaw -= dx * sens;
    this.pitch = clamp(this.pitch - dy * sens, -1.15, 0.85);
  };

  private readonly handlePointerUp = () => {
    this.dragging = false;
  };

  private readonly handleWheel = (e: WheelEvent) => {
    this.targetCameraDistance = clamp(
      this.targetCameraDistance + e.deltaY * 0.014,
      6.0,
      46.0,
    );
  };

  private readonly handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
    this.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  public setCameraMode(mode: CameraMode): void {
    if (this.cameraMode === mode) return;
    this.cameraMode = mode;
    if (mode === 'free-cam') {
      this.freeCamPos.copy(this.smoothCamPos);
      this.avatar.visible = true;
    }
    this.onStateChange?.();
  }

  public toggleCameraMode(): void {
    this.setCameraMode(this.cameraMode === 'third-person' ? 'free-cam' : 'third-person');
  }

  public setRidingBike(on: boolean): void {
    if (this.inMyceliumRave && on) return;
    if (this.ridingBike === on) return;
    this.transition.active = false;

    if (on) {
      if (this.cameraMode === 'free-cam') {
        this.cameraMode = 'third-person';
      }
      const dist = Math.hypot(
        this.bikePos.x - this.position.x,
        this.bikePos.z - this.position.z,
      );
      const dy = Math.abs(this.bikePos.y - this.position.y);
      // Summon bike directly under the traveler if parked far away
      if (dist > 12 || dy > 8) {
        const minY = Math.max(groundHeightAt(this.position.x, this.position.z), WATER_LEVEL) + 1.35;
        this.bikePos.set(this.position.x, Math.max(this.position.y + 0.8, minY), this.position.z);
        this.bikeYaw = this.yaw;
      } else {
        const minY = Math.max(groundHeightAt(this.bikePos.x, this.bikePos.z), WATER_LEVEL) + 1.35;
        if (this.bikePos.y < minY) this.bikePos.y = minY;
      }

      this.ridingBike = true;
      this.isGliding = false;
      this.onGround = false;
      this.bikeVel.set(0, 0, 0);
      this.velocity.set(0, 0, 0);
      this.avatarContactShadow.visible = false;
      this.gliderWing.visible = false;
    } else {
      // Dismount smoothly to the left of the hover bike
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
      this.speedKmh = 0;
      this.altitude = Math.max(0, Math.round(dismountY - groundY));

      // Restore upright avatar pose
      this.avatar.quaternion.identity();
      this.avatarYaw = this.bikeYaw;
      this.avatar.rotation.set(0, this.avatarYaw, 0);
      this.leftBoot.position.set(-0.22, 0.32, 0);
      this.rightBoot.position.set(0.22, 0.32, 0);
      this.cloakMesh.rotation.x = 0;
      this.avatarContactShadow.visible = true;
    }

    this.onStateChange?.();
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
  ): void {
    if (this.ridingBike) {
      this.setRidingBike(false);
    }
    this.inMyceliumRave = true;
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

    const camDist = Math.min(this.cameraDistance, 14);
    const horiz = Math.cos(this.pitch) * camDist;
    const vert = -Math.sin(this.pitch) * camDist + 3.2;
    this.smoothCamPos.set(
      this.position.x + Math.sin(this.yaw) * horiz,
      clamp(this.position.y + vert, y + 1.8, y + 22),
      this.position.z + Math.cos(this.yaw) * horiz,
    );
    this.smoothLookTarget.set(this.position.x, this.position.y + 2.4, this.position.z);

    if (this.cameraMode === 'free-cam') {
      this.freeCamPos.set(x, y + 7, z);
    }
    if (camera) {
      camera.position.copy(this.cameraMode === 'free-cam' ? this.freeCamPos : this.smoothCamPos);
      camera.lookAt(this.smoothLookTarget);
    }
    this.onStateChange?.();
  }

  public setDancing(on: boolean): void {
    const next = this.inMyceliumRave ? on : false;
    if (this.isDancing === next) return;
    this.isDancing = next;
    if (!next) {
      this.danceSpinOffset = 0;
      this.bodyPivot.position.set(0, 0, 0);
      this.bodyPivot.rotation.set(0, 0, 0);
      this.leftArm.rotation.set(0, 0, 0.18);
      this.rightArm.rotation.set(0, 0, -0.18);
      this.danceAuraRing.visible = false;
    } else if (this.cameraMode === 'free-cam') {
      this.cameraMode = 'third-person';
    }
    this.onStateChange?.();
  }

  public toggleDanceMode(): void {
    this.setDancing(!this.isDancing);
  }

  public applyKnockback(vx: number, vy: number, vz: number): void {
    this.transition.active = false;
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
    this.onStateChange?.();
  }

  private getSurfaceOrCavernFloorY(x: number, z: number): number {
    if (this.inMyceliumRave) {
      const distToStage = Math.hypot(
        x - MYCELIUM_CAVERN_CENTER.x,
        z - MYCELIUM_CAVERN_CENTER.z,
      );
      return MYCELIUM_CAVERN_CENTER.y + (distToStage < 12.2 ? 1.4 : 0);
    }
    return Math.max(groundHeightAt(x, z), WATER_LEVEL + 0.12);
  }

  /**
   * Smooth damped transition to a destination region (cancelled on arrival or user input).
   */
  public flyTo(x: number, z: number, yaw: number, pitch = -0.14): void {
    const gy = Math.max(groundHeightAt(x, z), WATER_LEVEL + 1.4);
    this.transition.active = true;
    this.transition.targetPos.set(x, this.ridingBike ? gy + 2.2 : gy, z);
    this.transition.targetYaw = yaw;
    this.transition.targetPitch = pitch;
    this.velocity.set(0, 0, 0);
    this.bikeVel.set(0, 0, 0);
  }

  /**
   * Instant deterministic teleport (used by window.__banq.teleport and startup).
   */
  public teleportImmediate(
    x: number,
    z: number,
    yaw = this.yaw,
    pitch = this.pitch,
    camera?: THREE.PerspectiveCamera,
  ): void {
    this.transition.active = false;
    const gy = Math.max(groundHeightAt(x, z), WATER_LEVEL + 1.4);
    this.yaw = yaw;
    this.pitch = clamp(pitch, -1.15, 0.85);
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
      this.avatarYaw = yaw;
      this.avatar.quaternion.identity();
      this.avatar.position.copy(this.position);
      this.avatar.rotation.set(0, this.avatarYaw, 0);
      this.parkBikeBesidePlayer();
    }

    // Snap camera immediately behind player so screenshots capture exact view
    const camDist = this.ridingBike ? this.cameraDistance + 3.0 : this.cameraDistance;
    const horiz = Math.cos(this.pitch) * camDist;
    const vert = -Math.sin(this.pitch) * camDist + 3.6;
    this.smoothCamPos.set(
      this.position.x + Math.sin(this.yaw) * horiz,
      this.position.y + vert,
      this.position.z + Math.cos(this.yaw) * horiz,
    );
    const camGround = Math.max(groundHeightAt(this.smoothCamPos.x, this.smoothCamPos.z), WATER_LEVEL) + 1.6;
    if (this.smoothCamPos.y < camGround) this.smoothCamPos.y = camGround;
    this.smoothLookTarget.set(this.position.x, this.position.y + 2.4, this.position.z);

    if (this.cameraMode === 'free-cam') {
      this.freeCamPos.set(x, gy + 18, z);
    }

    if (camera) {
      camera.position.copy(this.cameraMode === 'free-cam' ? this.freeCamPos : this.smoothCamPos);
      if (this.cameraMode === 'free-cam') {
        _forward.set(
          -Math.sin(this.yaw) * Math.cos(this.pitch),
          Math.sin(this.pitch),
          -Math.cos(this.yaw) * Math.cos(this.pitch),
        );
        camera.lookAt(
          camera.position.x + _forward.x,
          camera.position.y + _forward.y,
          camera.position.z + _forward.z,
        );
      } else {
        camera.lookAt(this.smoothLookTarget);
      }
    }
  }

  public update(
    dt: number,
    elapsed: number,
    camera: THREE.PerspectiveCamera,
    colliders: ColliderRegistry,
    ravePulse?: RavePulseEnvelope,
  ): void {
    const safeDt = Math.min(dt, 0.05);

    // Handle active smooth region transition
    if (this.transition.active) {
      const k = 4.2;
      const targetRef = this.ridingBike ? this.bikePos : this.position;
      targetRef.x = THREE.MathUtils.damp(targetRef.x, this.transition.targetPos.x, k, safeDt);
      targetRef.z = THREE.MathUtils.damp(targetRef.z, this.transition.targetPos.z, k, safeDt);
      const targetGround = Math.max(
        groundHeightAt(targetRef.x, targetRef.z),
        WATER_LEVEL + 1.4,
      );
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
      if (this.ridingBike) {
        this.bikeYaw = this.yaw;
      } else {
        this.avatarYaw = this.yaw;
      }

      if (
        Math.hypot(
          targetRef.x - this.transition.targetPos.x,
          targetRef.z - this.transition.targetPos.z,
        ) < 0.8 &&
        Math.abs(dYaw) < 0.04
      ) {
        this.transition.active = false;
        if (!this.ridingBike) {
          this.parkBikeBesidePlayer();
        }
      }
    }

    // Gather movement input
    const moveF =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const moveR =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    if (this.cameraMode === 'free-cam') {
      // Free-Cam Cinematic Fly Mode (scaled for 10x BANQ regions)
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

      const flySpeed = sprint ? 130 : 52;
      _move
        .set(0, 0, 0)
        .addScaledVector(_forward, moveF)
        .addScaledVector(_right, moveR);
      _move.y += moveU;
      if (_move.lengthSq() > 0.001) {
        _move.normalize().multiplyScalar(flySpeed * safeDt);
        this.freeCamPos.add(_move);
      }

      if (this.inMyceliumRave) {
        const dx = this.freeCamPos.x - MYCELIUM_CAVERN_CENTER.x;
        const dz = this.freeCamPos.z - MYCELIUM_CAVERN_CENTER.z;
        const rCav = Math.hypot(dx, dz);
        if (rCav > MYCELIUM_CAVERN_RADIUS - 3) {
          const s = (MYCELIUM_CAVERN_RADIUS - 3) / rCav;
          this.freeCamPos.x = MYCELIUM_CAVERN_CENTER.x + dx * s;
          this.freeCamPos.z = MYCELIUM_CAVERN_CENTER.z + dz * s;
        }
        this.freeCamPos.y = clamp(
          this.freeCamPos.y,
          MYCELIUM_CAVERN_CENTER.y + 1.8,
          MYCELIUM_CAVERN_CENTER.y + 25,
        );
      } else {
        const rCam = Math.hypot(this.freeCamPos.x, this.freeCamPos.z);
        if (rCam > WORLD_PLAYABLE_RADIUS + 80) {
          const s = (WORLD_PLAYABLE_RADIUS + 80) / rCam;
          this.freeCamPos.x *= s;
          this.freeCamPos.z *= s;
        }
        const minCamY =
          Math.max(groundHeightAt(this.freeCamPos.x, this.freeCamPos.z), WATER_LEVEL) + 2.5;
        this.freeCamPos.y = clamp(this.freeCamPos.y, minCamY, 270);
      }

      // Keep parked bike idling smoothly even in free-cam
      const parkedGround = Math.max(groundHeightAt(this.bikePos.x, this.bikePos.z), WATER_LEVEL);
      this.hoverBike.updateVisuals(elapsed, 0, false, Math.max(0, this.bikePos.y - parkedGround), this.ridingBike);

      camera.position.lerp(this.freeCamPos, 1 - Math.exp(-10 * safeDt));
      _camTarget.copy(camera.position).add(_forward);
      camera.lookAt(_camTarget);
      return;
    }

    // --- Hover Bike Riding & Vertical Flight Physics ---
    if (this.ridingBike) {
      const moveU =
        (this.keys.has('Space') || this.keys.has('KeyE') ? 1 : 0) -
        (this.keys.has('KeyC') || this.keys.has('KeyQ') || this.keys.has('ControlLeft') ? 1 : 0);

      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      _move.set(0, 0, 0).addScaledVector(_forward, moveF).addScaledVector(_right, moveR);

      const isMovingHoriz = _move.lengthSq() > 0.001;
      const maxSpeed = sprint ? 115.0 : 48.0;

      let yawDelta = 0;
      if (isMovingHoriz) {
        _move.normalize();
        this.bikeVel.x = THREE.MathUtils.damp(this.bikeVel.x, _move.x * maxSpeed, 4.8, safeDt);
        this.bikeVel.z = THREE.MathUtils.damp(this.bikeVel.z, _move.z * maxSpeed, 4.8, safeDt);

        const desiredYaw = Math.atan2(-_move.x, -_move.z);
        yawDelta = Math.atan2(
          Math.sin(desiredYaw - this.bikeYaw),
          Math.cos(desiredYaw - this.bikeYaw),
        );
        this.bikeYaw += yawDelta * (1 - Math.exp(-7.5 * safeDt));
      } else {
        this.bikeVel.x = THREE.MathUtils.damp(this.bikeVel.x, 0, 3.6, safeDt);
        this.bikeVel.z = THREE.MathUtils.damp(this.bikeVel.z, 0, 3.6, safeDt);
      }

      // Smooth vertical flight (Space/E climbs, C/Q/Ctrl descends, neutral hovers cleanly in air)
      const verticalSpeed = sprint ? 48.0 : 30.0;
      const targetVy = moveU * verticalSpeed;
      this.bikeVel.y = THREE.MathUtils.damp(
        this.bikeVel.y,
        targetVy,
        moveU !== 0 ? 6.5 : 5.2,
        safeDt,
      );

      this.bikePos.x += this.bikeVel.x * safeDt;
      this.bikePos.y += this.bikeVel.y * safeDt;
      this.bikePos.z += this.bikeVel.z * safeDt;

      // World playable perimeter soft clamp
      const distFromCenter = Math.hypot(this.bikePos.x, this.bikePos.z);
      if (distFromCenter > WORLD_PLAYABLE_RADIUS) {
        const s = WORLD_PLAYABLE_RADIUS / distFromCenter;
        this.bikePos.x *= s;
        this.bikePos.z *= s;
      }

      // Architectural colliders (flying higher than a tower clears its collider cleanly!)
      colliders.resolvePosition(this.bikePos, 1.35);

      // Ground / water anti-grav cushion + flight ceiling
      const groundY = Math.max(groundHeightAt(this.bikePos.x, this.bikePos.z), WATER_LEVEL);
      const minHoverY = groundY + 1.35;
      if (this.bikePos.y < minHoverY) {
        this.bikePos.y = minHoverY;
        if (this.bikeVel.y < 0) this.bikeVel.y = 0;
      } else if (this.bikePos.y > 240) {
        this.bikePos.y = 240;
        if (this.bikeVel.y > 0) this.bikeVel.y = 0;
      }

      const horizSpeed = Math.hypot(this.bikeVel.x, this.bikeVel.z);
      const speedRatio = clamp(horizSpeed / 65, 0, 1.5);
      this.speedKmh = Math.round(horizSpeed * 3.6);
      this.altitude = Math.max(0, Math.round(this.bikePos.y - groundY));

      // Expressive hover bike banking & climb/dive pitch
      const targetBank = clamp(
        -yawDelta * 1.15 - moveR * 0.24 * Math.min(1, speedRatio + 0.25),
        -0.52,
        0.52,
      );
      const targetPitch = clamp(
        (this.bikeVel.y / 38) * 0.34 - (moveF > 0 ? 0.075 * Math.min(1, speedRatio) : 0),
        -0.36,
        0.42,
      );
      this.bikeBank = THREE.MathUtils.damp(this.bikeBank, targetBank, 7.5, safeDt);
      this.bikePitch = THREE.MathUtils.damp(this.bikePitch, targetPitch, 7.5, safeDt);

      this.hoverBike.root.position.copy(this.bikePos);
      this.hoverBike.root.rotation.set(0, this.bikeYaw, 0);
      this.hoverBike.bodyPivot.rotation.set(this.bikePitch, 0, this.bikeBank);
      this.hoverBike.updateVisuals(
        elapsed,
        speedRatio,
        sprint && (horizSpeed > 8 || Math.abs(this.bikeVel.y) > 4),
        Math.max(0, this.bikePos.y - groundY),
        true,
      );

      // Sync seated traveler avatar to the Hover Bike's saddle anchor
      this.hoverBike.root.updateMatrixWorld(true);
      this.hoverBike.seatAnchor.getWorldPosition(_seatWorldPos);
      this.hoverBike.seatAnchor.getWorldQuaternion(_seatWorldQuat);
      this.avatar.position.copy(_seatWorldPos);
      this.avatar.quaternion.copy(_seatWorldQuat);
      this.leftBoot.position.set(-0.34, 0.36, -0.34);
      this.rightBoot.position.set(0.34, 0.36, -0.34);
      this.cloakMesh.rotation.x = 0.24 + Math.min(0.34, speedRatio * 0.26);
      this.scarfTail.rotation.x =
        -0.48 - Math.min(0.45, speedRatio * 0.35) - Math.sin(elapsed * 10) * 0.14;

      // Sync primary position for chunks, sky, audio, and HUD
      this.position.copy(this.bikePos);

      // Dynamic boost chase FOV
      const targetFov = sprint && horizSpeed > 18 ? 68 : 56 + Math.min(5.5, speedRatio * 4.0);
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 5.5, safeDt);
      if (Math.abs(camera.fov - this.currentFov) > 0.05) {
        camera.fov = this.currentFov;
        camera.updateProjectionMatrix();
      }

      // Smooth damped Hover Bike chase camera
      const desiredDist = this.targetCameraDistance + 3.2 + (sprint && horizSpeed > 18 ? 2.6 : 0);
      this.cameraDistance = THREE.MathUtils.damp(this.cameraDistance, desiredDist, 6.5, safeDt);

      const horiz = Math.cos(this.pitch) * this.cameraDistance;
      const vert = -Math.sin(this.pitch) * this.cameraDistance + 3.8;

      _desiredCamPos.set(
        this.bikePos.x + Math.sin(this.yaw) * horiz,
        this.bikePos.y + vert,
        this.bikePos.z + Math.cos(this.yaw) * horiz,
      );
      const camFloor =
        Math.max(groundHeightAt(_desiredCamPos.x, _desiredCamPos.z), WATER_LEVEL) + 1.6;
      if (_desiredCamPos.y < camFloor) _desiredCamPos.y = camFloor;

      const camAlpha = 1 - Math.exp(-9.0 * safeDt);
      this.smoothCamPos.lerp(_desiredCamPos, camAlpha);

      _camTarget.set(this.bikePos.x, this.bikePos.y + 2.2, this.bikePos.z);
      this.smoothLookTarget.lerp(_camTarget, camAlpha);

      camera.position.copy(this.smoothCamPos);
      if (this.cameraShake > 0.01) {
        this.cameraShake = Math.max(0, this.cameraShake - safeDt * 1.45);
        camera.position.x += Math.sin(elapsed * 54) * this.cameraShake * 0.85;
        camera.position.y += Math.cos(elapsed * 63) * this.cameraShake * 0.65;
      }
      camera.lookAt(this.smoothLookTarget);
      return;
    }

    // --- On-Foot Third-Person Explorer Physics ---
    // Smoothly restore standard 56° FOV if returning from Hover Bike boost
    if (Math.abs(this.currentFov - 56) > 0.05) {
      this.currentFov = THREE.MathUtils.damp(this.currentFov, 56, 6.0, safeDt);
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _move.set(0, 0, 0).addScaledVector(_forward, moveF).addScaledVector(_right, moveR);

    const isMoving = _move.lengthSq() > 0.001;
    const speed = sprint ? 26.0 : 13.5;

    if (isMoving) {
      _move.normalize();
      this.velocity.x = THREE.MathUtils.damp(this.velocity.x, _move.x * speed, 10, safeDt);
      this.velocity.z = THREE.MathUtils.damp(this.velocity.z, _move.z * speed, 10, safeDt);

      const moveYaw = Math.atan2(-_move.x, -_move.z);
      const diff = Math.atan2(
        Math.sin(moveYaw - this.avatarYaw),
        Math.cos(moveYaw - this.avatarYaw),
      );
      this.avatarYaw += diff * (1 - Math.exp(-11 * safeDt));
    } else {
      this.velocity.x = THREE.MathUtils.damp(this.velocity.x, 0, 12, safeDt);
      this.velocity.z = THREE.MathUtils.damp(this.velocity.z, 0, 12, safeDt);
    }

    // Gravity & Air-Dominion Wind-Glide when holding Space in mid-air
    const holdingJump = this.keys.has('Space');
    this.isGliding = !this.onGround && this.velocity.y < 0 && holdingJump;
    const gravity = this.isGliding ? -4.8 : -27.0;
    this.velocity.y += gravity * safeDt;
    if (this.isGliding && this.velocity.y < -3.2) {
      this.velocity.y = -3.2;
    }

    this.position.x += this.velocity.x * safeDt;
    this.position.y += this.velocity.y * safeDt;
    this.position.z += this.velocity.z * safeDt;

    // World or Subterranean Cavern perimeter soft clamp
    if (this.inMyceliumRave) {
      const dx = this.position.x - MYCELIUM_CAVERN_CENTER.x;
      const dz = this.position.z - MYCELIUM_CAVERN_CENTER.z;
      const rCav = Math.hypot(dx, dz);
      if (rCav > MYCELIUM_CAVERN_RADIUS - 5) {
        const s = (MYCELIUM_CAVERN_RADIUS - 5) / rCav;
        this.position.x = MYCELIUM_CAVERN_CENTER.x + dx * s;
        this.position.z = MYCELIUM_CAVERN_CENTER.z + dz * s;
      }
    } else {
      const distFromCenter = Math.hypot(this.position.x, this.position.z);
      if (distFromCenter > WORLD_PLAYABLE_RADIUS) {
        const scale = WORLD_PLAYABLE_RADIUS / distFromCenter;
        this.position.x *= scale;
        this.position.z *= scale;
      }
      // Resolve architectural colliders on surface
      colliders.resolvePosition(this.position, 0.85);
    }

    // Ground, cavern floor, or water surface support
    const supportY = this.getSurfaceOrCavernFloorY(this.position.x, this.position.z);
    if (this.position.y <= supportY) {
      this.position.y = supportY;
      this.velocity.y = 0;
      this.onGround = true;
      this.isGliding = false;
    } else if (this.position.y > supportY + 0.45) {
      this.onGround = false;
    }
    if (this.inMyceliumRave && this.position.y > MYCELIUM_CAVERN_CENTER.y + 24) {
      this.position.y = MYCELIUM_CAVERN_CENTER.y + 24;
      if (this.velocity.y > 0) this.velocity.y = 0;
    }

    // Update parked hover bike idling visuals
    const bikeGround = Math.max(groundHeightAt(this.bikePos.x, this.bikePos.z), WATER_LEVEL);
    this.bikeBank = THREE.MathUtils.damp(this.bikeBank, 0, 5.0, safeDt);
    this.bikePitch = THREE.MathUtils.damp(this.bikePitch, 0, 5.0, safeDt);
    this.hoverBike.root.position.copy(this.bikePos);
    this.hoverBike.root.rotation.set(0, this.bikeYaw, 0);
    this.hoverBike.bodyPivot.rotation.set(this.bikePitch, 0, this.bikeBank);
    this.hoverBike.updateVisuals(elapsed, 0, false, Math.max(0, this.bikePos.y - bikeGround), false);

    // Update avatar visuals & procedural walk / 140 BPM cavern Dance Mode animation
    this.avatar.position.copy(this.position);
    this.gliderWing.visible = this.isGliding;

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.speedKmh = Math.round(horizSpeed * 3.6);
    this.altitude = Math.max(0, Math.round(this.position.y - supportY));

    if (this.isDancing && this.inMyceliumRave && this.onGround) {
      const pulse = ravePulse ?? {
        beat: Math.exp(-((elapsed * 140) / 60 % 1) * 7),
        bass: 0.6,
        mid: 0.5,
        high: 0.4,
        phase: (elapsed * 140) / 60,
      };
      const moveIdx = Math.floor(pulse.phase / 8) % 3;
      const beatWave = Math.sin(pulse.phase * Math.PI);
      const halfBeatWave = Math.sin(pulse.phase * Math.PI * 0.5);

      if (moveIdx === 0) {
        // Move 0: Acid House Bounce & Overhead Alternating Arm Pumps
        this.danceSpinOffset = THREE.MathUtils.damp(this.danceSpinOffset, 0, 8, safeDt);
        this.bodyPivot.position.y = pulse.beat * 0.34;
        this.bodyPivot.rotation.z = halfBeatWave * 0.14;
        this.bodyPivot.rotation.x = pulse.beat * 0.1;
        this.leftArm.rotation.set(-2.35 + beatWave * 0.65, 0, 0.38);
        this.rightArm.rotation.set(-2.35 - beatWave * 0.65, 0, -0.38);
        this.leftBoot.position.set(-0.22 - halfBeatWave * 0.1, 0.32, beatWave * 0.24);
        this.rightBoot.position.set(0.22 + halfBeatWave * 0.1, 0.32, -beatWave * 0.24);
      } else if (moveIdx === 1) {
        // Move 1: Spore-Groove Torso Sway & Fluid Wave Sweeps
        this.danceSpinOffset = THREE.MathUtils.damp(this.danceSpinOffset, 0, 8, safeDt);
        this.bodyPivot.position.y = Math.abs(beatWave) * 0.26;
        this.bodyPivot.rotation.z = beatWave * 0.26;
        this.bodyPivot.rotation.x = Math.cos(pulse.phase * Math.PI) * 0.12;
        this.leftArm.rotation.set(-1.35 + Math.cos(pulse.phase * Math.PI) * 0.8, 0, 0.85 + beatWave * 0.4);
        this.rightArm.rotation.set(-1.35 - Math.cos(pulse.phase * Math.PI) * 0.8, 0, -0.85 + beatWave * 0.4);
        this.leftBoot.position.set(-0.26, 0.32 + Math.max(0, beatWave) * 0.14, beatWave * 0.18);
        this.rightBoot.position.set(0.26, 0.32 + Math.max(0, -beatWave) * 0.14, -beatWave * 0.18);
      } else {
        // Move 2: 360° Acid Drop Spin & Both Hands High
        this.danceSpinOffset += safeDt * 4.4;
        this.bodyPivot.position.y = pulse.beat * 0.42;
        this.bodyPivot.rotation.z = Math.sin(pulse.phase * Math.PI) * 0.12;
        this.bodyPivot.rotation.x = -0.08 - pulse.beat * 0.12;
        this.leftArm.rotation.set(-2.75 - pulse.beat * 0.3, 0, 0.42 + pulse.mid * 0.25);
        this.rightArm.rotation.set(-2.75 - pulse.beat * 0.3, 0, -0.42 - pulse.mid * 0.25);
        this.leftBoot.position.set(-0.22, 0.32, Math.sin(pulse.phase * Math.PI * 2) * 0.2);
        this.rightBoot.position.set(0.22, 0.32, -Math.sin(pulse.phase * Math.PI * 2) * 0.2);
      }

      this.cloakMesh.rotation.x = 0.15 + pulse.beat * 0.2;
      this.scarfTail.rotation.x = -0.35 - pulse.beat * 0.45 - Math.sin(elapsed * 12) * 0.18;
      this.avatar.rotation.set(0, this.avatarYaw + this.danceSpinOffset, 0);

      // Glowing bioluminescent dance aura ring under the traveler's boots
      this.danceAuraRing.visible = true;
      const auraScale = 0.92 + pulse.beat * 0.48 + pulse.bass * 0.22;
      this.danceAuraRing.scale.set(auraScale, auraScale, 1);
      this.danceAuraRing.rotation.z = elapsed * 2.2;
      this.danceAuraMat.color.setHSL((0.82 + elapsed * 0.14) % 1, 0.92, 0.62);
      this.danceAuraMat.opacity = 0.42 + pulse.beat * 0.48;

      // Subtle rhythmic FOV micro-breath on the 140 BPM kick
      const targetDanceFov = 56 + pulse.beat * 2.1;
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetDanceFov, 12, safeDt);
      if (Math.abs(camera.fov - this.currentFov) > 0.05) {
        camera.fov = this.currentFov;
        camera.updateProjectionMatrix();
      }
    } else {
      this.danceAuraRing.visible = false;
      this.danceSpinOffset = THREE.MathUtils.damp(this.danceSpinOffset, 0, 10, safeDt);
      this.bodyPivot.position.y = THREE.MathUtils.damp(this.bodyPivot.position.y, 0, 10, safeDt);
      this.bodyPivot.rotation.z = THREE.MathUtils.damp(this.bodyPivot.rotation.z, 0, 10, safeDt);
      this.bodyPivot.rotation.x = THREE.MathUtils.damp(this.bodyPivot.rotation.x, 0, 10, safeDt);
      this.avatar.rotation.set(0, this.avatarYaw + this.danceSpinOffset, 0);

      if (horizSpeed > 0.6 && this.onGround) {
        this.walkCycle += safeDt * horizSpeed * 0.95;
        const swing = Math.sin(this.walkCycle);
        this.leftBoot.position.set(-0.22, 0.32, swing * 0.28);
        this.rightBoot.position.set(0.22, 0.32, -swing * 0.28);
        this.leftArm.rotation.set(-swing * 0.42, 0, 0.18);
        this.rightArm.rotation.set(swing * 0.42, 0, -0.18);
        this.cloakMesh.rotation.x = Math.min(0.22, horizSpeed * 0.012);
      } else {
        this.leftBoot.position.set(
          -0.22,
          0.32,
          THREE.MathUtils.damp(this.leftBoot.position.z, 0, 10, safeDt),
        );
        this.rightBoot.position.set(
          0.22,
          0.32,
          THREE.MathUtils.damp(this.rightBoot.position.z, 0, 10, safeDt),
        );
        this.leftArm.rotation.set(THREE.MathUtils.damp(this.leftArm.rotation.x, 0, 10, safeDt), 0, 0.18);
        this.rightArm.rotation.set(THREE.MathUtils.damp(this.rightArm.rotation.x, 0, 10, safeDt), 0, -0.18);
        this.cloakMesh.rotation.x = THREE.MathUtils.damp(this.cloakMesh.rotation.x, 0, 8, safeDt);
      }
      this.scarfTail.rotation.x = -0.18 - Math.sin(elapsed * 4.2 + horizSpeed * 0.3) * 0.16;
    }

    // Smoothly damped third-person chase/orbit camera
    const maxDist = this.inMyceliumRave ? Math.min(this.targetCameraDistance, 18) : this.targetCameraDistance;
    this.cameraDistance = THREE.MathUtils.damp(
      this.cameraDistance,
      maxDist,
      8,
      safeDt,
    );

    const horiz = Math.cos(this.pitch) * this.cameraDistance;
    const vert = -Math.sin(this.pitch) * this.cameraDistance + 3.4;

    _desiredCamPos.set(
      this.position.x + Math.sin(this.yaw) * horiz,
      this.position.y + vert,
      this.position.z + Math.cos(this.yaw) * horiz,
    );

    if (this.inMyceliumRave) {
      const cdx = _desiredCamPos.x - MYCELIUM_CAVERN_CENTER.x;
      const cdz = _desiredCamPos.z - MYCELIUM_CAVERN_CENTER.z;
      const cr = Math.hypot(cdx, cdz);
      if (cr > MYCELIUM_CAVERN_RADIUS - 3.5) {
        const s = (MYCELIUM_CAVERN_RADIUS - 3.5) / cr;
        _desiredCamPos.x = MYCELIUM_CAVERN_CENTER.x + cdx * s;
        _desiredCamPos.z = MYCELIUM_CAVERN_CENTER.z + cdz * s;
      }
      _desiredCamPos.y = clamp(
        _desiredCamPos.y,
        MYCELIUM_CAVERN_CENTER.y + 1.6,
        MYCELIUM_CAVERN_CENTER.y + 24,
      );
    } else {
      const camFloor =
        Math.max(groundHeightAt(_desiredCamPos.x, _desiredCamPos.z), WATER_LEVEL) + 1.5;
      if (_desiredCamPos.y < camFloor) _desiredCamPos.y = camFloor;
    }

    const camAlpha = 1 - Math.exp(-9.5 * safeDt);
    this.smoothCamPos.lerp(_desiredCamPos, camAlpha);

    _camTarget.set(this.position.x, this.position.y + 2.35, this.position.z);
    this.smoothLookTarget.lerp(_camTarget, camAlpha);

    camera.position.copy(this.smoothCamPos);
    if (this.cameraShake > 0.01) {
      this.cameraShake = Math.max(0, this.cameraShake - safeDt * 1.45);
      camera.position.x += Math.sin(elapsed * 54) * this.cameraShake * 0.9;
      camera.position.y += Math.cos(elapsed * 63) * this.cameraShake * 0.7;
    }
    camera.lookAt(this.smoothLookTarget);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.domElement.removeEventListener('wheel', this.handleWheel);
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
