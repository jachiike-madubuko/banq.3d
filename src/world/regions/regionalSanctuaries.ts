import * as THREE from 'three';
import { RegionId, SEAM_ISLAND_CENTER } from '../../canon/wiki';
import { ColliderRegistry } from '../colliders';
import { mulberry32 } from '../noise';
import { applyPainterlyUplift, createContactShadow, PainterlyUniforms } from '../painterly';
import { groundHeightAt } from '../terrain';
import { ProceduralTextures } from '../textures';
import {
  buildMyceliumRave,
  MYCELIUM_CAVERN_CENTER,
  MYCELIUM_CAVERN_RADIUS,
  MYCELIUM_CAVERN_SPAWN,
  MYCELIUM_ENTRANCE_POS,
  MYCELIUM_EXIT_POS,
  RavePulseEnvelope,
} from './myceliumRave';

export interface RegionalSanctuarySpec {
  id: RegionId;
  name: string;
  subtitle: string;
  musicLabel: string;
  accentHex: string;
  secondaryHex: string;
  tertiaryHex: string;
  domeColor: string;
  entranceX: number;
  entranceZ: number;
  entranceFacingYaw: number;
  resurfaceX: number;
  resurfaceZ: number;
  cavernCenter: { x: number; y: number; z: number };
  cavernRadius: number;
  spawn: { x: number; y: number; z: number; yaw: number; pitch: number };
  exitPos: { x: number; z: number };
  seed: number;
  pillarStyle: 'mycelium' | 'magma' | 'reef' | 'prism' | 'arena' | 'genesis';
}

export const REGIONAL_SANCTUARIES: Record<RegionId, RegionalSanctuarySpec> = {
  citadel: {
    id: 'citadel',
    name: 'Underground Mycelium Rave',
    subtitle: 'Beneath The Citadel · 140 BPM Spore Acid',
    musicLabel: 'Subterranean Spore Acid · 140 BPM',
    accentHex: '#c084fc',
    secondaryHex: '#22d3ee',
    tertiaryHex: '#f43f8e',
    domeColor: '#171326',
    entranceX: MYCELIUM_ENTRANCE_POS.x,
    entranceZ: MYCELIUM_ENTRANCE_POS.z,
    entranceFacingYaw: Math.PI * 0.25,
    resurfaceX: MYCELIUM_ENTRANCE_POS.x - 5.5,
    resurfaceZ: MYCELIUM_ENTRANCE_POS.z + 5.5,
    cavernCenter: MYCELIUM_CAVERN_CENTER,
    cavernRadius: MYCELIUM_CAVERN_RADIUS,
    spawn: MYCELIUM_CAVERN_SPAWN,
    exitPos: MYCELIUM_EXIT_POS,
    seed: 7734,
    pillarStyle: 'mycelium',
  },
  hive: {
    id: 'hive',
    name: 'Caldera Sub-Bass Forge',
    subtitle: 'Beneath The Hive · 140 BPM Magma Synth',
    musicLabel: 'Volcanic Sub-Bass Forge · 140 BPM',
    accentHex: '#ff6b35',
    secondaryHex: '#ffba42',
    tertiaryHex: '#ef4444',
    domeColor: '#1f1210',
    entranceX: 1055,
    entranceZ: 1085,
    entranceFacingYaw: -Math.PI * 0.25,
    resurfaceX: 1048,
    resurfaceZ: 1078,
    cavernCenter: { x: 1150, y: -180, z: 1150 },
    cavernRadius: 58,
    spawn: { x: 1150 - 28, y: -180, z: 1150 - 28, yaw: -Math.PI * 0.25, pitch: -0.06 },
    exitPos: { x: 1150 - 36, z: 1150 - 36 },
    seed: 8812,
    pillarStyle: 'magma',
  },
  collective: {
    id: 'collective',
    name: 'Abyssal Hydro Club',
    subtitle: 'Beneath The Collective · 140 BPM Reef Pulse',
    musicLabel: 'Abyssal Nanite Hydro · 140 BPM',
    accentHex: '#2dd4e8',
    secondaryHex: '#38bdf8',
    tertiaryHex: '#34d399',
    domeColor: '#0c1c26',
    entranceX: -1035,
    entranceZ: 1088,
    entranceFacingYaw: Math.PI * 0.25,
    resurfaceX: -1028,
    resurfaceZ: 1080,
    cavernCenter: { x: -1150, y: -180, z: 1150 },
    cavernRadius: 58,
    spawn: { x: -1150 + 28, y: -180, z: 1150 - 28, yaw: Math.PI * 0.25, pitch: -0.06 },
    exitPos: { x: -1150 + 36, z: 1150 - 36 },
    seed: 9124,
    pillarStyle: 'reef',
  },
  air: {
    id: 'air',
    name: 'Cloudline Frequency Vault',
    subtitle: 'Inside Air Dominion · 140 BPM Quantum Chime',
    musicLabel: 'Quantum Cloudline Frequency · 140 BPM',
    accentHex: '#8e9cff',
    secondaryHex: '#6cb8f5',
    tertiaryHex: '#e0f2fe',
    domeColor: '#12182b',
    entranceX: -1085,
    entranceZ: -1038,
    entranceFacingYaw: Math.PI * 0.75,
    resurfaceX: -1078,
    resurfaceZ: -1030,
    cavernCenter: { x: -1150, y: -180, z: -1150 },
    cavernRadius: 58,
    spawn: { x: -1150 + 28, y: -180, z: -1150 + 28, yaw: Math.PI * 0.75, pitch: -0.06 },
    exitPos: { x: -1150 + 36, z: -1150 + 36 },
    seed: 6419,
    pillarStyle: 'prism',
  },
  colosseum: {
    id: 'colosseum',
    name: 'Under-Arena Resonance Vault',
    subtitle: 'Beneath Grand Arena · Fifth-Door Afterparty',
    musicLabel: 'Fifth-Door Hydrogen Afterparty · 140 BPM',
    accentHex: '#f0b85a',
    secondaryHex: '#7eeeff',
    tertiaryHex: '#ff6b35',
    domeColor: '#171724',
    entranceX: 54,
    entranceZ: -64,
    entranceFacingYaw: -Math.PI * 0.75,
    resurfaceX: 48,
    resurfaceZ: -58,
    cavernCenter: { x: 0, y: -180, z: 0 },
    cavernRadius: 58,
    spawn: { x: 26, y: -180, z: -26, yaw: -Math.PI * 0.75, pitch: -0.06 },
    exitPos: { x: 34, z: -34 },
    seed: 5120,
    pillarStyle: 'arena',
  },
  seam: {
    id: 'seam',
    name: 'Atomic Genesis Sound Chamber',
    subtitle: 'Beneath Genesis Seam · Binding-Energy Cavern',
    musicLabel: 'Genesis Binding Harmonics · 140 BPM',
    accentHex: '#ffe08a',
    secondaryHex: '#7eeeff',
    tertiaryHex: '#ff8a4c',
    domeColor: '#131824',
    entranceX: SEAM_ISLAND_CENTER[0] + 34,
    entranceZ: SEAM_ISLAND_CENTER[1] + 24,
    entranceFacingYaw: -Math.PI * 0.25,
    resurfaceX: SEAM_ISLAND_CENTER[0] + 26,
    resurfaceZ: SEAM_ISLAND_CENTER[1] + 30,
    cavernCenter: { x: SEAM_ISLAND_CENTER[0], y: -180, z: SEAM_ISLAND_CENTER[1] },
    cavernRadius: 56,
    spawn: {
      x: SEAM_ISLAND_CENTER[0] + 24,
      y: -180,
      z: SEAM_ISLAND_CENTER[1] + 24,
      yaw: Math.PI * 0.25,
      pitch: -0.06,
    },
    exitPos: {
      x: SEAM_ISLAND_CENTER[0] + 32,
      z: SEAM_ISLAND_CENTER[1] + 32,
    },
    seed: 4096,
    pillarStyle: 'genesis',
  },
};

export interface BuiltRegionalSanctuary {
  spec: RegionalSanctuarySpec;
  entranceGroup: THREE.Group;
  cavernGroup: THREE.Group;
  setCavernVisible: (visible: boolean) => void;
  update: (dt: number, elapsed: number, pulse: RavePulseEnvelope, isActive: boolean) => void;
}

export interface RegionalSanctuarySystem {
  entrancesGroup: THREE.Group;
  cavernsGroup: THREE.Group;
  sanctuaries: Record<RegionId, BuiltRegionalSanctuary>;
  setActiveSanctuary: (id: RegionId | null) => void;
  findNearbyEntrance: (pos: THREE.Vector3) => RegionalSanctuarySpec | null;
  isNearActiveExit: (pos: THREE.Vector3, activeId: RegionId) => boolean;
  update: (dt: number, elapsed: number, pulse: RavePulseEnvelope, activeId: RegionId | null) => void;
}

const _tmpColor = new THREE.Color();

function createThemedFloorTexture(
  accentHex: string,
  secondaryHex: string,
  tertiaryHex: string,
  baseHex: string,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const palette = [accentHex, secondaryHex, tertiaryHex];
  for (let b = 0; b < 32; b++) {
    const ang = (b / 32) * Math.PI * 2;
    ctx.strokeStyle = palette[b % palette.length];
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = b % 4 === 0 ? 2.8 : 1.4;
    ctx.beginPath();
    ctx.moveTo(half, half);
    ctx.lineTo(half + Math.cos(ang) * (half - 10), half + Math.sin(ang) * (half - 10));
    ctx.stroke();
  }

  ctx.globalAlpha = 0.7;
  for (const [r, col] of [
    [54, accentHex],
    [114, secondaryHex],
    [172, tertiaryHex],
    [224, accentHex],
  ] as Array<[number, string]>) {
    ctx.beginPath();
    ctx.arc(half, half, r, 0, Math.PI * 2);
    ctx.strokeStyle = col;
    ctx.lineWidth = r === 114 ? 3.2 : 1.8;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGlowMoteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildThemedSubterraneanLounge(
  spec: RegionalSanctuarySpec,
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
  moteTex: THREE.CanvasTexture,
): BuiltRegionalSanctuary {
  const rand = mulberry32(spec.seed);

  // ---------------------------------------------------------------------------
  // 1. SURFACE ENTRANCE PORTAL ARCHWAY (Region-matched stonework + glowing ring)
  // ---------------------------------------------------------------------------
  const entranceGroup = new THREE.Group();
  entranceGroup.name = `SanctuaryEntrance_${spec.id}`;
  const ey = groundHeightAt(spec.entranceX, spec.entranceZ);
  entranceGroup.position.set(spec.entranceX, ey, spec.entranceZ);
  entranceGroup.rotation.y = spec.entranceFacingYaw;

  const stoneMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.16,
      color:
        spec.id === 'hive'
          ? '#3a302e'
          : spec.id === 'collective'
            ? '#648592'
            : spec.id === 'air'
              ? '#dbe4f0'
              : '#9a9384',
      roughness: 0.85,
      metalness: spec.id === 'hive' ? 0.25 : 0.08,
    }),
    painterly,
  );

  const primaryGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: spec.accentHex,
    emissiveIntensity: 1.9,
    roughness: 0.2,
    metalness: 0.2,
  });
  const secondaryGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: spec.secondaryHex,
    emissiveIntensity: 1.7,
    roughness: 0.2,
    metalness: 0.2,
  });

  const mound = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 6.4, 4.6, 8), stoneMat);
  mound.position.set(0, 1.6, -2.0);
  mound.castShadow = true;
  mound.receiveShadow = true;
  entranceGroup.add(mound);

  const leftCol = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.9, 1.9), stoneMat);
  leftCol.position.set(-2.3, 2.3, 0.7);
  const rightCol = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.9, 1.9), stoneMat);
  rightCol.position.set(2.3, 2.3, 0.7);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.25, 2.4), stoneMat);
  lintel.position.set(0, 4.85, 0.7);
  entranceGroup.add(leftCol, rightCol, lintel);

  const voidPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.5, 4.1),
    new THREE.MeshBasicMaterial({ color: spec.domeColor }),
  );
  voidPlane.position.set(0, 2.1, 0.2);
  entranceGroup.add(voidPlane);

  const entranceRing = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.14, 10, 28), primaryGlowMat);
  entranceRing.position.set(0, 2.15, 0.42);
  entranceGroup.add(entranceRing);

  const crestOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), secondaryGlowMat);
  crestOrb.position.set(0, 6.0, 0.7);
  entranceGroup.add(crestOrb);

  const leakMat = new THREE.MeshBasicMaterial({
    color: spec.accentHex,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const leakCone = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 2.2, 8.8, 12, 1, true), leakMat);
  leakCone.position.set(0, 4.4, 1.0);
  entranceGroup.add(leakCone);

  const beaconLight = new THREE.PointLight(spec.accentHex, 13, 26, 1.6);
  beaconLight.position.set(0, 2.6, 2.0);
  entranceGroup.add(beaconLight);
  entranceGroup.add(createContactShadow(6.2, textures.contactShadow, 0.42));
  colliders.addCylinder(spec.entranceX - 1.8, spec.entranceZ - 1.8, 4.2, ey, 6.0);

  // ---------------------------------------------------------------------------
  // 2. SUBTERRANEAN SOUND SANCTUARY CAVERN
  // ---------------------------------------------------------------------------
  const cavernGroup = new THREE.Group();
  cavernGroup.name = `SanctuaryCavern_${spec.id}`;
  cavernGroup.position.set(spec.cavernCenter.x, spec.cavernCenter.y, spec.cavernCenter.z);
  cavernGroup.visible = false;

  const domeMat = new THREE.MeshStandardMaterial({
    bumpMap: textures.stoneBump,
    bumpScale: 0.38,
    color: spec.domeColor,
    roughness: 0.88,
    metalness: 0.14,
    side: THREE.BackSide,
  });
  const domeGeo = new THREE.SphereGeometry(
    spec.cavernRadius + 3.5,
    30,
    18,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.56,
  );
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.scale.set(1, 0.58, 1);
  dome.position.y = -1.8;
  cavernGroup.add(dome);

  const floorTex = createThemedFloorTexture(
    spec.accentHex,
    spec.secondaryHex,
    spec.tertiaryHex,
    spec.domeColor,
  );
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    emissiveMap: floorTex,
    emissive: new THREE.Color(spec.accentHex),
    emissiveIntensity: 0.68,
    roughness: 0.55,
    metalness: 0.24,
  });
  const floorDisc = new THREE.Mesh(new THREE.CircleGeometry(spec.cavernRadius + 2, 56), floorMat);
  floorDisc.rotation.x = -Math.PI / 2;
  cavernGroup.add(floorDisc);

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#181c28',
    roughness: 0.36,
    metalness: 0.62,
  });

  // Concentric pulsing floor rings
  const ringPalette = [spec.accentHex, spec.secondaryHex, spec.tertiaryHex];
  const floorRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }> = [];
  for (let i = 0; i < 3; i++) {
    const rMat = new THREE.MeshStandardMaterial({
      color: ringPalette[i],
      emissive: ringPalette[i],
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.3,
    });
    const rMesh = new THREE.Mesh(new THREE.TorusGeometry(14 + i * 13, 0.22, 8, 56), rMat);
    rMesh.rotation.x = Math.PI / 2;
    rMesh.position.y = 0.08;
    cavernGroup.add(rMesh);
    floorRings.push({ mesh: rMesh, mat: rMat });
  }

  // Central Sound Altar & Regional Focal Sculpture
  const stageBase = new THREE.Mesh(new THREE.CylinderGeometry(11.2, 12.8, 1.4, 12), darkTrimMat);
  stageBase.position.y = 0.7;
  cavernGroup.add(stageBase);

  const stageTrimMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: spec.accentHex,
    emissiveIntensity: 1.75,
    roughness: 0.2,
  });
  const stageTrim = new THREE.Mesh(new THREE.TorusGeometry(11.3, 0.22, 8, 42), stageTrimMat);
  stageTrim.rotation.x = Math.PI / 2;
  stageTrim.position.y = 1.42;
  cavernGroup.add(stageTrim);

  // Floating central harmonic core (shape customized per region!)
  const heroSculpture = new THREE.Group();
  heroSculpture.position.set(0, 11.5, 0);
  const heroCoreGeo =
    spec.pillarStyle === 'magma'
      ? new THREE.OctahedronGeometry(3.4, 0)
      : spec.pillarStyle === 'reef'
        ? new THREE.TorusKnotGeometry(2.5, 0.55, 48, 10)
        : spec.pillarStyle === 'prism'
          ? new THREE.IcosahedronGeometry(3.1, 0)
          : new THREE.DodecahedronGeometry(3.0, 0);
  const heroCoreMat = new THREE.MeshStandardMaterial({
    color: spec.accentHex,
    emissive: spec.accentHex,
    emissiveIntensity: 1.5,
    roughness: 0.24,
    metalness: 0.45,
  });
  const heroCore = new THREE.Mesh(heroCoreGeo, heroCoreMat);
  const orbitRingA = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.24, 8, 36), secondaryGlowMat);
  const orbitRingB = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.18, 8, 36), primaryGlowMat);
  orbitRingB.rotation.x = Math.PI * 0.35;
  heroSculpture.add(heroCore, orbitRingA, orbitRingB);
  cavernGroup.add(heroSculpture);

  // DJ Synth Console + 8 Equalizer Bars
  const desk = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.4, 2.0), darkTrimMat);
  desk.position.set(0, 2.1, 2.2);
  cavernGroup.add(desk);

  const eqBars: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const col = ringPalette[i % ringPalette.length];
    const eqMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    const bGeo = new THREE.BoxGeometry(0.46, 1.0, 0.46);
    bGeo.translate(0, 0.5, 0);
    const bar = new THREE.Mesh(bGeo, eqMat);
    bar.position.set(-2.45 + i * 0.7, 2.8, 1.6);
    cavernGroup.add(bar);
    eqBars.push(bar);
  }

  // Regional Perimeter Sculptural Columns (16 composite pillars)
  const exitLocalX = spec.exitPos.x - spec.cavernCenter.x;
  const exitLocalZ = spec.exitPos.z - spec.cavernCenter.z;
  const exitAngle = Math.atan2(exitLocalZ, exitLocalX);

  const colCaps: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const angDiff = Math.abs(Math.atan2(Math.sin(a - exitAngle), Math.cos(a - exitAngle)));
    if (angDiff < 0.32) continue;

    const r = i % 2 === 0 ? 28 : 42;
    const h = 7 + (i % 4) * 3.2;
    const col = new THREE.Group();
    col.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 1.15, h, 8),
      darkTrimMat,
    );
    shaft.position.y = h * 0.5;
    const crownMat = i % 2 === 0 ? primaryGlowMat : secondaryGlowMat;
    const crown = new THREE.Mesh(
      spec.pillarStyle === 'reef'
        ? new THREE.SphereGeometry(1.4, 12, 8)
        : new THREE.OctahedronGeometry(1.5, 0),
      crownMat,
    );
    crown.position.y = h + 1.2;
    col.add(shaft, crown);
    cavernGroup.add(col);
    colCaps.push({ mesh: crown, baseY: h + 1.2, phase: i * 0.6 });
  }

  // Sweeping Volumetric Light Beams (5 cones)
  const beamGeo = new THREE.ConeGeometry(4.2, 32, 12, 1, true);
  beamGeo.translate(0, -16, 0);
  const beams: Array<{ pivot: THREE.Group; mat: THREE.MeshBasicMaterial; baseAngle: number }> = [];
  for (let i = 0; i < 5; i++) {
    const pivot = new THREE.Group();
    const ba = (i / 5) * Math.PI * 2;
    pivot.position.set(Math.cos(ba) * 14, 23, Math.sin(ba) * 14);
    const bMat = new THREE.MeshBasicMaterial({
      color: ringPalette[i % ringPalette.length],
      transparent: true,
      opacity: 0.13,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    pivot.add(new THREE.Mesh(beamGeo, bMat));
    cavernGroup.add(pivot);
    beams.push({ pivot, mat: bMat, baseAngle: ba });
  }

  // 18 Dancing Local Revelers
  const dancers: Array<{ group: THREE.Group; phase: number; sway: number }> = [];
  const cloakMat = new THREE.MeshStandardMaterial({ color: '#202436', roughness: 0.72 });
  const bodyGeo = new THREE.CylinderGeometry(0.26, 0.48, 1.32, 8);
  const headGeo = new THREE.SphereGeometry(0.22, 8, 8);
  const haloGeo = new THREE.TorusGeometry(0.3, 0.04, 6, 12);
  haloGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    const r = 14.5 + rand() * 13;
    const dg = new THREE.Group();
    dg.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    dg.lookAt(0, 0, 0);
    const body = new THREE.Mesh(bodyGeo, cloakMat);
    body.position.y = 0.68;
    const head = new THREE.Mesh(headGeo, i % 2 === 0 ? primaryGlowMat : secondaryGlowMat);
    head.position.y = 1.5;
    const halo = new THREE.Mesh(haloGeo, i % 2 === 0 ? secondaryGlowMat : primaryGlowMat);
    halo.position.y = 1.82;
    dg.add(body, head, halo);
    cavernGroup.add(dg);
    dancers.push({ group: dg, phase: i * 0.58, sway: 0.08 + rand() * 0.06 });
  }

  // Drifting Ambient Particle Motes (260 points)
  const moteCount = 260;
  const motePositions = new Float32Array(moteCount * 3);
  const moteColors = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 4 + rand() * 50;
    motePositions[i * 3] = Math.cos(a) * r;
    motePositions[i * 3 + 1] = 0.6 + rand() * 22;
    motePositions[i * 3 + 2] = Math.sin(a) * r;
    moteSeeds[i] = rand() * Math.PI * 2;
    _tmpColor.set(ringPalette[i % ringPalette.length]);
    moteColors[i * 3] = _tmpColor.r;
    moteColors[i * 3 + 1] = _tmpColor.g;
    moteColors[i * 3 + 2] = _tmpColor.b;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.8,
    map: moteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  cavernGroup.add(motePoints);

  // Glowing Exit Archway Back to Surface
  const exitGroup = new THREE.Group();
  exitGroup.position.set(exitLocalX, 0, exitLocalZ);
  exitGroup.lookAt(0, 0, 0);
  const exitGoldMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f5b942',
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });
  const exitArch = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.38, 10, 26, Math.PI), darkTrimMat);
  exitArch.position.y = 3.1;
  const exitRing = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.15, 10, 30), exitGoldMat);
  exitRing.position.y = 3.1;
  const exitStep = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.5, 3.0), darkTrimMat);
  exitStep.position.set(0, 0.24, 0.4);
  const exitLight = new THREE.PointLight('#ffd275', 20, 25, 1.5);
  exitLight.position.set(0, 3.5, 1.2);
  exitGroup.add(exitArch, exitRing, exitStep, exitLight);
  cavernGroup.add(exitGroup);

  // Pulse-Reactive Dynamic Lights
  const keyLight = new THREE.PointLight(spec.accentHex, 52, 82, 1.35);
  keyLight.position.set(0, 14, 2);
  const fillLightA = new THREE.PointLight(spec.secondaryHex, 38, 72, 1.4);
  fillLightA.position.set(-20, 10, -10);
  const fillLightB = new THREE.PointLight(spec.tertiaryHex, 38, 72, 1.4);
  fillLightB.position.set(20, 10, 10);
  cavernGroup.add(keyLight, fillLightA, fillLightB);

  return {
    spec,
    entranceGroup,
    cavernGroup,
    setCavernVisible: (visible: boolean) => {
      cavernGroup.visible = visible;
    },
    update: (dt, elapsed, pulse, isActive) => {
      const surfPulse = 0.65 + 0.35 * Math.sin(elapsed * 3.1 + spec.seed * 0.01);
      entranceRing.rotation.z = elapsed * 0.5;
      crestOrb.rotation.y = elapsed * 1.1;
      crestOrb.position.y = 6.0 + Math.sin(elapsed * 2.5) * 0.24;
      leakMat.opacity = 0.11 + surfPulse * 0.09;
      beaconLight.intensity = 9 + surfPulse * 9;

      if (!isActive) return;

      const { beat, bass, mid, high, phase } = pulse;
      keyLight.intensity = 42 + beat * 72 + bass * 42;
      fillLightA.intensity = 28 + mid * 52 + beat * 22;
      fillLightA.position.x = Math.cos(elapsed * 0.62) * 22;
      fillLightA.position.z = Math.sin(elapsed * 0.62) * 22;
      fillLightB.intensity = 28 + bass * 54 + high * 24;
      fillLightB.position.x = Math.cos(elapsed * 0.62 + Math.PI) * 22;
      fillLightB.position.z = Math.sin(elapsed * 0.62 + Math.PI) * 22;

      floorMat.emissiveIntensity = 0.52 + bass * 0.8 + beat * 0.42;
      for (let i = 0; i < floorRings.length; i++) {
        const wave = 0.5 + 0.5 * Math.sin(phase * Math.PI * 0.5 - i * 1.1);
        floorRings[i].mat.emissiveIntensity = 1.1 + beat * 2.0 + wave * 0.8;
        const sc = 1 + beat * 0.025 * (i + 1) * 0.45;
        floorRings[i].mesh.scale.set(sc, sc, 1);
      }

      heroCore.rotation.y = elapsed * 0.7;
      heroCore.rotation.x = elapsed * 0.35;
      const coreScale = 1 + beat * 0.12 + bass * 0.08;
      heroCore.scale.setScalar(coreScale);
      orbitRingA.rotation.y = -elapsed * 0.9;
      orbitRingA.rotation.x = Math.sin(elapsed * 0.6) * 0.4;
      orbitRingB.rotation.z = elapsed * 0.75;
      stageTrimMat.emissiveIntensity = 1.3 + beat * 2.2;

      for (let i = 0; i < eqBars.length; i++) {
        const band = i < 3 ? bass + beat * 0.6 : i < 6 ? mid + beat * 0.35 : high + beat * 0.25;
        const ripple = 0.4 + 0.6 * Math.abs(Math.sin(elapsed * 6.4 + i * 0.85));
        eqBars[i].scale.y = Math.max(0.45, 0.7 + band * 3.6 * ripple);
      }

      for (let i = 0; i < colCaps.length; i++) {
        const c = colCaps[i];
        c.mesh.position.y = c.baseY + Math.sin(elapsed * 2.4 + c.phase) * 0.28 + beat * 0.25;
        c.mesh.rotation.y = elapsed * 0.8 + c.phase;
      }

      for (let i = 0; i < beams.length; i++) {
        const b = beams[i];
        b.pivot.rotation.set(
          0.38 + Math.cos(elapsed * 0.65 + i * 1.3) * 0.2,
          b.baseAngle + Math.sin(elapsed * 0.85 + i * 1.1) * 0.5,
          0,
        );
        b.mat.opacity = 0.08 + beat * 0.15 + mid * 0.07;
      }

      const bounce = Math.abs(Math.sin(phase * Math.PI));
      for (let i = 0; i < dancers.length; i++) {
        const d = dancers[i];
        d.group.position.y = bounce * 0.26 + beat * 0.16;
        d.group.rotation.z = Math.sin(phase * Math.PI * 0.5 + d.phase) * d.sway;
      }

      const posAttr = moteGeo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const riseSpeed = 1.0 + bass * 2.2;
      for (let i = 0; i < moteCount; i++) {
        const idx = i * 3;
        arr[idx + 1] += riseSpeed * dt;
        arr[idx] += Math.sin(elapsed * 0.8 + moteSeeds[i]) * 0.4 * dt;
        arr[idx + 2] += Math.cos(elapsed * 0.7 + moteSeeds[i]) * 0.4 * dt;
        if (arr[idx + 1] > 24) arr[idx + 1] = 0.5;
      }
      posAttr.needsUpdate = true;
      moteMat.size = 0.72 + beat * 0.44 + high * 0.22;
      exitRing.rotation.z = -elapsed * 0.7;
    },
  };
}

export function buildAllRegionalSanctuaries(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): RegionalSanctuarySystem {
  const entrancesGroup = new THREE.Group();
  entrancesGroup.name = 'AllRegionalSanctuaryEntrances';
  const cavernsGroup = new THREE.Group();
  cavernsGroup.name = 'AllRegionalSanctuaryCaverns';

  const moteTex = createGlowMoteTexture();

  // Preserve Earth Citadel's full signature Underground Mycelium Rave!
  const mycelium = buildMyceliumRave(textures, painterly, colliders);
  const citadelBuilt: BuiltRegionalSanctuary = {
    spec: REGIONAL_SANCTUARIES.citadel,
    entranceGroup: mycelium.entranceGroup,
    cavernGroup: mycelium.cavernGroup,
    setCavernVisible: mycelium.setCavernVisible,
    update: mycelium.update,
  };

  const sanctuaries: Record<RegionId, BuiltRegionalSanctuary> = {
    citadel: citadelBuilt,
    hive: buildThemedSubterraneanLounge(REGIONAL_SANCTUARIES.hive, textures, painterly, colliders, moteTex),
    collective: buildThemedSubterraneanLounge(
      REGIONAL_SANCTUARIES.collective,
      textures,
      painterly,
      colliders,
      moteTex,
    ),
    air: buildThemedSubterraneanLounge(REGIONAL_SANCTUARIES.air, textures, painterly, colliders, moteTex),
    colosseum: buildThemedSubterraneanLounge(
      REGIONAL_SANCTUARIES.colosseum,
      textures,
      painterly,
      colliders,
      moteTex,
    ),
    seam: buildThemedSubterraneanLounge(REGIONAL_SANCTUARIES.seam, textures, painterly, colliders, moteTex),
  };

  for (const id of Object.keys(sanctuaries) as RegionId[]) {
    entrancesGroup.add(sanctuaries[id].entranceGroup);
    cavernsGroup.add(sanctuaries[id].cavernGroup);
  }

  return {
    entrancesGroup,
    cavernsGroup,
    sanctuaries,
    setActiveSanctuary: (activeId: RegionId | null) => {
      for (const id of Object.keys(sanctuaries) as RegionId[]) {
        sanctuaries[id].setCavernVisible(id === activeId);
      }
    },
    findNearbyEntrance: (pos: THREE.Vector3): RegionalSanctuarySpec | null => {
      for (const id of Object.keys(sanctuaries) as RegionId[]) {
        const sp = sanctuaries[id].spec;
        if (Math.hypot(pos.x - sp.entranceX, pos.z - sp.entranceZ) < 18) {
          return sp;
        }
      }
      return null;
    },
    isNearActiveExit: (pos: THREE.Vector3, activeId: RegionId): boolean => {
      const sp = sanctuaries[activeId].spec;
      return Math.hypot(pos.x - sp.exitPos.x, pos.z - sp.exitPos.z) < 16;
    },
    update: (dt, elapsed, pulse, activeId) => {
      for (const id of Object.keys(sanctuaries) as RegionId[]) {
        sanctuaries[id].update(dt, elapsed, pulse, id === activeId);
      }
    },
  };
}
