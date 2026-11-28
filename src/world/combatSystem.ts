import * as THREE from 'three';
import {
  BossHudInfo,
  BossStageMarker,
  CharacterId,
  ELEMENT_CONFIGS,
  ElementStanceId,
} from './combatTypes';
import { clamp, mulberry32 } from './noise';
import { applyPainterlyUplift, createContactShadow, PainterlyUniforms } from './painterly';
import { groundHeightAt } from './terrain';
import { ProceduralTextures } from './textures';

export interface CombatEvents {
  hitstopSec: number;
  cameraShake: number;
  scoreDelta: number;
  bindingDelta: number;
  playerDamageTaken: number;
  enemyKilled: number;
  waveClearedBanner: string;
  trialVictory: boolean;
  sfxHits: number;
  sfxHeavyHit: boolean;
  surgeCollected: boolean;
  surgeLabel: string;
  bossStaggered: boolean;
}

type EnemyArchetype = 'hive_drone' | 'nano_sentinel' | 'ledger_warden' | 'phase_weaver' | 'colossus_boss';

interface CombatEnemy {
  id: number;
  archetype: EnemyArchetype;
  element: ElementStanceId;
  isBoss: boolean;
  isTrialEnemy: boolean;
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
  root: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  telegraphMesh: THREE.Mesh;
  telegraphMat: THREE.MeshBasicMaterial;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
}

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
  element: ElementStanceId;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  damage: number;
  radius: number;
  homing: boolean;
  slowTarget: boolean;
  pullTarget: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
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

const MAX_PARTICLES = 420;
const MAX_PROJECTILES = 36;
const MAX_RINGS = 14;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _color = new THREE.Color();

export class BanqCombatSystem {
  public readonly group = new THREE.Group();

  // Trial & Confined Boss Arena state
  public trialActive = false;
  public bossDuelActive = false;
  public waveIndex = 0;
  public readonly totalWaves = 5;
  public trialElapsedSec = 0;
  public enemiesDefeated = 0;
  public waveBanner = '';
  public stageBanner = '';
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

  // Pooled projectiles & shockwave rings
  private readonly projectiles: PooledProjectile[] = [];
  private readonly rings: PooledShockRing[] = [];

  // Reusable player melee arc slash
  private readonly slashMesh: THREE.Mesh;
  private readonly slashMat: THREE.MeshBasicMaterial;
  private slashTimer = 0;
  private slashDuration = 0.22;
  private slashComboStep = 0;

  // Temporary Earth/Blockchain Pillar meshes (5 pooled pillars for Zeferra's Ledger Pillar Slam)
  private readonly ledgerPillars: Array<{ mesh: THREE.Mesh; timer: number }> = [];

  private readonly textures: ProceduralTextures;
  private readonly painterly: PainterlyUniforms;
  private readonly rand = mulberry32(4242);

  constructor(textures: ProceduralTextures, painterly: PainterlyUniforms) {
    this.textures = textures;
    this.painterly = painterly;
    this.group.name = 'BanqCombatSystem';
    this.colosseumBaseY = groundHeightAt(0, 0) + 0.22;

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

    // 2. Pooled Projectiles
    const projGeo = new THREE.OctahedronGeometry(0.58, 1);
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ff6b35',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(projGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.projectiles.push({
        active: false,
        fromPlayer: true,
        element: 'fire_ai',
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 2.2,
        damage: 14,
        radius: 1.4,
        homing: false,
        slowTarget: false,
        pullTarget: false,
        mesh,
        mat,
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

    // 7. Spawn 8 Open-World Roaming Constructs around the 4 regional trick-rail hubs
    this.spawnOpenWorldRoamingEnemies();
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

  private spawnProjectile(opts: {
    fromPlayer: boolean;
    element: ElementStanceId;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    damage: number;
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
    slot.element = opts.element;
    slot.pos.copy(opts.pos);
    slot.vel.copy(opts.vel);
    slot.age = 0;
    slot.maxAge = opts.maxAge ?? 2.4;
    slot.damage = opts.damage;
    slot.radius = opts.radius;
    slot.homing = Boolean(opts.homing);
    slot.slowTarget = Boolean(opts.slowTarget);
    slot.pullTarget = Boolean(opts.pullTarget);
    slot.mat.color.set(opts.colorHex);
    slot.mesh.position.copy(opts.pos);
    slot.mesh.scale.setScalar(opts.fromPlayer ? 1.15 : 0.92);
    slot.mesh.visible = true;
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

  public getActiveBossPosition(out: THREE.Vector3): boolean {
    const boss = this.enemies.find((e) => e.isBoss && !e.dead);
    if (!boss) return false;
    out.copy(boss.pos);
    return true;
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
    if (!this.isBossEncounterActive()) return [];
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
   */
  public performPrimaryAttack(
    playerPos: THREE.Vector3,
    playerYaw: number,
    stance: ElementStanceId,
    isAirborne: boolean,
    comboMultiplier: number,
  ): CombatEvents {
    const ev = this.blankEvents();
    const cfg = ELEMENT_CONFIGS[stance];
    const fwdX = -Math.sin(playerYaw);
    const fwdZ = -Math.cos(playerYaw);

    this.slashComboStep = (this.slashComboStep + 1) % 3;
    this.slashTimer = this.slashDuration;
    this.slashMat.color.set(cfg.colorHex);
    this.slashMat.opacity = 0.92;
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
    const range = isAirborne ? 9.5 : 6.4;
    this.slashMesh.scale.setScalar(isAirborne ? 1.55 : 1.15);
    this.slashMesh.visible = true;

    if (isAirborne) {
      this.spawnShockRing(playerPos.x, playerPos.y + 0.3, playerPos.z, cfg.colorHex, 1.2, 10.5, 0.45);
      this.emitSparks(playerPos.x, playerPos.y + 0.8, playerPos.z, 26, cfg.colorHex, 16, 6);
    } else {
      this.emitSparks(
        playerPos.x + fwdX * 2.5,
        playerPos.y + 1.3,
        playerPos.z + fwdZ * 2.5,
        14,
        cfg.colorHex,
        12,
        3.5,
      );
    }

    const baseDmg = isAirborne ? 34 : this.slashComboStep === 2 ? 26 : 19;
    const multBoost = 1 + (comboMultiplier - 1) * 0.14;
    const finalDmg = Math.round(baseDmg * multBoost);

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

      this.damageEnemy(enemy, finalDmg, dx, dz, isAirborne ? 18 : 11, stance, ev);
    }

    if (ev.sfxHits > 0) {
      ev.hitstopSec = isAirborne || this.slashComboStep === 2 ? 0.055 : 0.032;
      ev.cameraShake = isAirborne ? 0.72 : 0.36;
      ev.sfxHeavyHit = isAirborne || this.slashComboStep === 2;
    }

    return ev;
  }

  /**
   * Player Canon Element/Tech Skill (RMB / K):
   * - Dante Fire/AI: Reasoning Flame Salvo (4 homing thermal seeker bolts)
   * - Dante Water/Nano: Nanite Origami Wave (wide slowing living-mist burst + 3 spheres)
   * - Zeferra Air/Quantum: Phase Collapse Vortex (pulling vacuum singularity + blades)
   * - Zeferra Earth/Blockchain: Ledger Pillar Slam (5 stone blocks erupting forward + bastion shield)
   */
  public performTechSkill(
    playerPos: THREE.Vector3,
    playerYaw: number,
    stance: ElementStanceId,
    comboMultiplier: number,
  ): { events: CombatEvents; grantShieldSec: number; grantAirLift: number } {
    const ev = this.blankEvents();
    const cfg = ELEMENT_CONFIGS[stance];
    const fwdX = -Math.sin(playerYaw);
    const fwdZ = -Math.cos(playerYaw);
    const rightX = Math.cos(playerYaw);
    const rightZ = -Math.sin(playerYaw);
    const dmgScale = 1 + (comboMultiplier - 1) * 0.15;

    let grantShieldSec = 0;
    let grantAirLift = 0;

    if (stance === 'fire_ai') {
      // 4 branching AI-homing thermal bolts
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
          radius: 1.7,
          colorHex: cfg.colorHex,
          homing: true,
        });
      }
      this.emitSparks(playerPos.x + fwdX * 1.6, playerPos.y + 1.5, playerPos.z + fwdZ * 1.6, 28, cfg.colorHex, 16, 4);
      this.spawnShockRing(playerPos.x, playerPos.y + 0.5, playerPos.z, cfg.colorHex, 1.0, 7.5, 0.38);
      ev.cameraShake = 0.42;
    } else if (stance === 'water_nano') {
      // Wide silver-cyan Nanite Origami Wave + 3 rapid nanite spheres
      this.spawnShockRing(playerPos.x, playerPos.y + 0.6, playerPos.z, cfg.colorHex, 1.4, 14.5, 0.52);
      this.emitSparks(playerPos.x, playerPos.y + 1.3, playerPos.z, 34, cfg.colorHex, 18, 5);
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
          radius: 2.0,
          colorHex: cfg.colorHex,
          slowTarget: true,
        });
      }
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.pos.x - playerPos.x, e.pos.z - playerPos.z);
        if (d < 13.5 + e.radius) {
          e.slowTimer = 4.2;
          this.damageEnemy(e, Math.round(26 * dmgScale), e.pos.x - playerPos.x, e.pos.z - playerPos.z, 10, stance, ev);
        }
      }
      ev.cameraShake = 0.48;
    } else if (stance === 'air_quantum') {
      // Quantum Collapse Vortex ahead of Zeferra — pulls enemies inward + slashes + air lift!
      const vx = playerPos.x + fwdX * 10.5;
      const vz = playerPos.z + fwdZ * 10.5;
      const vy = groundHeightAt(vx, vz) + 1.2;
      this.spawnShockRing(vx, vy, vz, cfg.colorHex, 12.5, 1.4, 0.55);
      this.emitSparks(vx, vy + 0.8, vz, 36, cfg.colorHex, 19, 8);
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dx = vx - e.pos.x;
        const dz = vz - e.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 15.5) {
          // Pull toward vortex center
          e.vel.x += (dx / Math.max(0.5, d)) * 24;
          e.vel.z += (dz / Math.max(0.5, d)) * 24;
          this.damageEnemy(e, Math.round(32 * dmgScale), -dx, -dz, 6, stance, ev);
        }
      }
      grantAirLift = 11.5;
      ev.cameraShake = 0.45;
    } else {
      // Zeferra Earth/Blockchain: 5 Ledger-Stone Pillars erupting forward + Bastion Shield!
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
        this.emitSparks(px, py + 1.8, pz, 10, cfg.colorHex, 12, 9);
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
          this.damageEnemy(e, Math.round(38 * dmgScale), fwdX, fwdZ, 18, stance, ev);
        }
      }
      ev.cameraShake = 0.65;
    }

    if (ev.sfxHits > 0) {
      ev.hitstopSec = 0.05;
      ev.sfxHeavyHit = true;
    }

    return { events: ev, grantShieldSec, grantAirLift };
  }

  /**
   * Boss-Mode Heavy Guard Break / Aerial Shatter Slam (B / HUD button).
   * Deals heavy Boss Stagger Gauge damage; breaking stagger stuns the boss for 3.5s (1.6x damage!).
   */
  public performHeavyBreak(
    playerPos: THREE.Vector3,
    playerYaw: number,
    stance: ElementStanceId,
    isAirborne: boolean,
    comboMultiplier: number,
  ): CombatEvents {
    const ev = this.blankEvents();
    const cfg = ELEMENT_CONFIGS[stance];
    const fwdX = -Math.sin(playerYaw);
    const fwdZ = -Math.cos(playerYaw);

    const impactX = playerPos.x + fwdX * (isAirborne ? 1.5 : 3.2);
    const impactZ = playerPos.z + fwdZ * (isAirborne ? 1.5 : 3.2);
    const impactY = groundHeightAt(impactX, impactZ) + 0.45;
    this.spawnShockRing(impactX, impactY, impactZ, cfg.secondaryHex, 1.2, isAirborne ? 14.5 : 11.0, 0.52);
    this.emitSparks(impactX, impactY + 0.8, impactZ, 38, cfg.colorHex, 18, 9);

    const baseDmg = isAirborne ? 60 : 46;
    const multBoost = 1 + (comboMultiplier - 1) * 0.16;
    const finalDmg = Math.round(baseDmg * multBoost);
    const range = isAirborne ? 13.0 : 9.8;

    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const dx = enemy.pos.x - impactX;
      const dz = enemy.pos.z - impactZ;
      const dist = Math.hypot(dx, dz);
      if (dist > range + enemy.radius) continue;
      this.damageEnemy(enemy, finalDmg, dx, dz, 22, stance, ev, isAirborne ? 44 : 34);
    }

    ev.hitstopSec = ev.sfxHits > 0 ? 0.068 : 0.025;
    ev.cameraShake = ev.sfxHits > 0 ? 0.92 : 0.45;
    ev.sfxHeavyHit = true;
    return ev;
  }

  /**
   * Timed Dodge / Perfect Parry Counter (X / Boss HUD button).
   * If triggered while a Boss is telegraphing or near an active hazard, triggers a counter-parry!
   */
  public tryPerfectParry(
    playerPos: THREE.Vector3,
    stance: ElementStanceId,
  ): { parried: boolean; events: CombatEvents } {
    const ev = this.blankEvents();
    let parried = false;

    // 1. Check nearby hostile projectiles or shockwaves
    for (const p of this.projectiles) {
      if (!p.active || p.fromPlayer) continue;
      if (p.pos.distanceTo(playerPos) < 8.5) {
        p.active = false;
        p.mesh.visible = false;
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

    // 2. Check telegraphing Boss within counter distance
    const boss = this.enemies.find((e) => e.isBoss && !e.dead);
    if (boss && boss.windupTimer > 0 && boss.pos.distanceTo(playerPos) < 30) {
      parried = true;
    }

    if (parried) {
      this.spawnShockRing(playerPos.x, playerPos.y + 0.9, playerPos.z, '#ffe08a', 0.8, 13.0, 0.48);
      this.emitSparks(playerPos.x, playerPos.y + 1.4, playerPos.z, 46, '#ffe08a', 20, 8);
      ev.bindingDelta += 22;
      ev.scoreDelta += 650;
      ev.hitstopSec = 0.065;
      ev.cameraShake = 0.8;
      ev.sfxHits += 1;
      ev.sfxHeavyHit = true;

      if (boss) {
        this.damageEnemy(
          boss,
          38,
          boss.pos.x - playerPos.x,
          boss.pos.z - playerPos.z,
          12,
          stance,
          ev,
          45,
        );
      }
      this.stageBanner = 'PERFECT PARRY · +22% BINDING & BOSS STAGGER';
      this.stageBannerTimer = 2.4;
    }

    return { parried, events: ev };
  }

  /**
   * Shared Fifth-Element Hydrogen Fusion Overdrive (R at 100% Binding Resonance).
   */
  public performFusionOverdrive(
    playerPos: THREE.Vector3,
    _activeCharacter: CharacterId,
  ): CombatEvents {
    const ev = this.blankEvents();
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
        this.damageEnemy(e, 95, dx, dz, 26, 'fire_ai', ev, 50);
      }
    }

    ev.hitstopSec = 0.075;
    ev.cameraShake = 1.25;
    ev.sfxHeavyHit = true;
    return ev;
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
  ): void {
    const staggerMult = enemy.isBoss && enemy.staggerTimer > 0 ? 1.6 : 1.0;
    const finalDmg = Math.round(amount * staggerMult);
    enemy.hp -= finalDmg;
    enemy.hitFlashTimer = 0.16;

    if (enemy.isBoss && enemy.staggerTimer <= 0) {
      enemy.stagger = Math.min(enemy.maxStagger, enemy.stagger + staggerAmount);
      if (enemy.stagger >= enemy.maxStagger) {
        enemy.stagger = 0;
        enemy.staggerTimer = 3.6;
        enemy.windupTimer = 0;
        enemy.telegraphMesh.visible = false;
        ev.bossStaggered = true;
        this.stageBanner = 'BOSS GUARD BROKEN · 1.6× VULNERABILITY';
        this.stageBannerTimer = 3.2;
        this.spawnShockRing(enemy.pos.x, enemy.pos.y + 1.5, enemy.pos.z, '#ffe08a', 1.8, 15.0, 0.6);
      }
    }

    const len = Math.hypot(dirX, dirZ) || 1;
    const kbScale = enemy.isBoss ? 0.28 : 1.0;
    enemy.vel.x += (dirX / len) * knockback * kbScale;
    enemy.vel.z += (dirZ / len) * knockback * kbScale;

    const cfg = ELEMENT_CONFIGS[stance];
    this.emitSparks(enemy.pos.x, enemy.pos.y + 2.0, enemy.pos.z, 14, cfg.colorHex, 14, 5.5);

    ev.sfxHits += 1;
    ev.bindingDelta += enemy.isBoss ? 5 : 7;
    ev.scoreDelta += finalDmg * 4;

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.dead = true;
      enemy.root.visible = false;
      enemy.respawnTimer = enemy.isTrialEnemy ? 9999 : 22;
      ev.enemyKilled += 1;
      ev.scoreDelta += enemy.isBoss ? 3000 : 350;
      ev.bindingDelta += enemy.isBoss ? 40 : 14;
      this.enemiesDefeated += 1;
      this.spawnShockRing(enemy.pos.x, enemy.pos.y + 1.0, enemy.pos.z, cfg.colorHex, 1.0, enemy.isBoss ? 18 : 7.5, 0.55);
      this.emitSparks(enemy.pos.x, enemy.pos.y + 1.8, enemy.pos.z, enemy.isBoss ? 70 : 28, cfg.secondaryHex, 18, 9);
    }
  }

  private blankEvents(): CombatEvents {
    return {
      hitstopSec: 0,
      cameraShake: 0,
      scoreDelta: 0,
      bindingDelta: 0,
      playerDamageTaken: 0,
      enemyKilled: 0,
      waveClearedBanner: '',
      trialVictory: false,
      sfxHits: 0,
      sfxHeavyHit: false,
      surgeCollected: false,
      surgeLabel: '',
      bossStaggered: false,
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
  ): CombatEvents {
    const safeDt = Math.min(dt, 0.05);
    const ev = this.blankEvents();

    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer = Math.max(0, this.waveBannerTimer - safeDt);
      if (this.waveBannerTimer === 0) this.waveBanner = '';
    }
    if (this.stageBannerTimer > 0) {
      this.stageBannerTimer = Math.max(0, this.stageBannerTimer - safeDt);
      if (this.stageBannerTimer === 0) this.stageBanner = '';
    }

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

      // Homing steering for Dante's AI seekers
      if (p.fromPlayer && p.homing) {
        let bestEnemy: CombatEnemy | null = null;
        let bestD = 32;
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
      p.mesh.rotation.y += safeDt * 8;
      p.mesh.rotation.x += safeDt * 6;

      if (p.fromPlayer) {
        for (const e of this.enemies) {
          if (e.dead) continue;
          const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
          if (d < p.radius + e.radius && Math.abs(e.pos.y + 1.6 - p.pos.y) < 3.6) {
            if (p.slowTarget) e.slowTimer = 3.8;
            this.damageEnemy(e, p.damage, p.vel.x, p.vel.z, 9, p.element, ev);
            p.active = false;
            p.mesh.visible = false;
            break;
          }
        }
      } else if (!inCavern && !playerInvuln) {
        const d = Math.hypot(playerPos.x - p.pos.x, playerPos.z - p.pos.z);
        if (d < p.radius + 0.9 && Math.abs(playerPos.y + 1.1 - p.pos.y) < 2.2) {
          const dmg = playerShieldActive ? Math.round(p.damage * 0.35) : p.damage;
          ev.playerDamageTaken += dmg;
          ev.cameraShake = Math.max(ev.cameraShake, 0.45);
          this.emitSparks(playerPos.x, playerPos.y + 1.2, playerPos.z, 12, '#ef4444', 12, 4);
          p.active = false;
          p.mesh.visible = false;
        }
      }
    }

    // 6. Update Enemies & AI Telegraphs
    if (!inCavern) {
      for (const e of this.enemies) {
        if (e.dead) {
          if (!e.isTrialEnemy) {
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

        // Hit flash & status timers
        if (e.hitFlashTimer > 0) {
          e.hitFlashTimer = Math.max(0, e.hitFlashTimer - safeDt);
          e.bodyMat.emissive.set(e.hitFlashTimer > 0 ? '#ffffff' : '#000000');
          e.bodyMat.emissiveIntensity = e.hitFlashTimer > 0 ? 1.6 : 0;
        }
        if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - safeDt);
        if (e.staggerTimer > 0) e.staggerTimer = Math.max(0, e.staggerTimer - safeDt);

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
        const aggroRange = e.isTrialEnemy ? 85 : 52;
        const speedMul = e.slowTimer > 0 ? 0.52 : 1.0;

        // Damp velocity (knockback + dash)
        e.vel.x = THREE.MathUtils.damp(e.vel.x, 0, 5.2, safeDt);
        e.vel.z = THREE.MathUtils.damp(e.vel.z, 0, 5.2, safeDt);

        if (distPlayer < aggroRange && e.staggerTimer <= 0) {
          const desiredYaw = Math.atan2(-dx, -dz);
          const diff = Math.atan2(Math.sin(desiredYaw - e.yaw), Math.cos(desiredYaw - e.yaw));
          e.yaw += diff * (1 - Math.exp(-6 * safeDt));

          // Approach / orbit behavior when not winding up
          if (e.windupTimer <= 0) {
            const preferredDist =
              e.archetype === 'hive_drone' || e.archetype === 'phase_weaver'
                ? 14
                : e.isBoss
                  ? 12
                  : 5.5;
            const moveSpd = (e.isBoss ? 7.5 : e.archetype === 'ledger_warden' ? 6.5 : 10.2) * speedMul;
            if (distPlayer > preferredDist + 1.5) {
              e.pos.x += (dx / distPlayer) * moveSpd * safeDt;
              e.pos.z += (dz / distPlayer) * moveSpd * safeDt;
            } else if (distPlayer < preferredDist - 2.5) {
              // Strafe sideways
              e.pos.x += (-dz / distPlayer) * moveSpd * 0.65 * safeDt;
              e.pos.z += (dx / distPlayer) * moveSpd * 0.65 * safeDt;
            }

            e.attackCooldown -= safeDt * speedMul;
            if (e.attackCooldown <= 0 && distPlayer < (e.isBoss ? 34 : 26)) {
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
              e.attackCooldown = e.isBoss ? 2.4 : 2.2 + this.rand() * 1.1;
              this.executeEnemyAttack(e, playerPos, dx, dz, distPlayer, playerShieldActive, playerInvuln, ev);
            }
          }
        } else {
          e.telegraphMesh.visible = false;
          e.windupTimer = 0;
        }

        e.pos.x += e.vel.x * safeDt;
        e.pos.z += e.vel.z * safeDt;

        // Keep trial enemies cleanly inside enlarged 104m Grand Arena bowl
        if (e.isTrialEnemy) {
          const rCol = Math.hypot(e.pos.x, e.pos.z);
          if (rCol > 48.0) {
            e.pos.x = (e.pos.x / rCol) * 48.0;
            e.pos.z = (e.pos.z / rCol) * 48.0;
          }
        }

        const gy = groundHeightAt(e.pos.x, e.pos.z) + 0.22;
        e.pos.y = gy;
        e.root.position.set(
          e.pos.x,
          e.pos.y + (e.archetype === 'hive_drone' || e.archetype === 'phase_weaver' ? Math.sin(elapsed * 3.2 + e.id) * 0.35 : 0),
          e.pos.z,
        );
        e.root.rotation.y = e.yaw;

        // Update HP bar orientation & fill
        if (!e.isBoss) {
          e.hpBarGroup.lookAt(cameraPos);
          const ratio = clamp(e.hp / e.maxHp, 0.001, 1);
          e.hpBarFill.scale.x = ratio;
          e.hpBarFill.position.x = -(1 - ratio) * 0.99;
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
          vel: new THREE.Vector3(bx * 21, -0.8, bz * 21),
          damage: 14,
          radius: 1.4,
          colorHex: cfg.colorHex,
          maxAge: 2.6,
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
      // Ranged elemental bolt
      _v2.set(dx * invD * 22, (playerPos.y + 1.0 - (e.pos.y + 2.0)) * 0.55, dz * invD * 22);
      this.spawnProjectile({
        fromPlayer: false,
        element: e.element,
        pos: new THREE.Vector3(e.pos.x, e.pos.y + 2.0, e.pos.z),
        vel: _v2.clone(),
        damage: 11,
        radius: 1.2,
        colorHex: cfg.colorHex,
      });
    }
  }
}
