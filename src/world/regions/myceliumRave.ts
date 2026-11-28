import * as THREE from 'three';
import { ColliderRegistry } from '../colliders';
import { mulberry32 } from '../noise';
import { applyPainterlyUplift, createContactShadow, PainterlyUniforms } from '../painterly';
import { groundHeightAt } from '../terrain';
import { ProceduralTextures } from '../textures';

export const MYCELIUM_ENTRANCE_POS = { x: 1015, z: -1025 };
export const MYCELIUM_CAVERN_CENTER = { x: 1150, y: -180, z: -1150 };
export const MYCELIUM_CAVERN_RADIUS = 62;
export const MYCELIUM_CAVERN_SPAWN = {
  x: MYCELIUM_CAVERN_CENTER.x - 30,
  y: MYCELIUM_CAVERN_CENTER.y,
  z: MYCELIUM_CAVERN_CENTER.z + 30,
  yaw: -Math.PI * 0.75,
  pitch: -0.06,
};
export const MYCELIUM_EXIT_POS = {
  x: MYCELIUM_CAVERN_CENTER.x - 39,
  z: MYCELIUM_CAVERN_CENTER.z + 39,
};

export interface RavePulseEnvelope {
  beat: number; // 0..1 sharp kick pulse
  bass: number; // 0..1 low frequency energy
  mid: number; // 0..1 synth & arpeggio energy
  high: number; // 0..1 shimmer/hat energy
  phase: number; // continuous beat count
}

export interface MyceliumRaveBuildResult {
  entranceGroup: THREE.Group;
  cavernGroup: THREE.Group;
  setCavernVisible: (visible: boolean) => void;
  update: (dt: number, elapsed: number, pulse: RavePulseEnvelope, inCavern: boolean) => void;
}

const _tmpColor = new THREE.Color();

/**
 * Generates a procedural radial mycelium vein network texture for the subterranean dancefloor.
 */
function createMyceliumFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.fillStyle = '#0c0b16';
  ctx.fillRect(0, 0, size, size);

  // Organic damp cavern soil mottling
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 4 + Math.random() * 18;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(26, 20, 44, 0.35)' : 'rgba(12, 24, 34, 0.3)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing branching mycelium filaments radiating from the stage
  const branchColors = ['#a855f7', '#22d3ee', '#f43f8e', '#38bdf8'];
  for (let b = 0; b < 36; b++) {
    const baseAngle = (b / 36) * Math.PI * 2;
    ctx.strokeStyle = branchColors[b % branchColors.length];
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = b % 3 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(half, half);
    let ang = baseAngle;
    let dist = 16;
    while (dist < half - 14) {
      dist += 14 + Math.random() * 18;
      ang += (Math.random() - 0.5) * 0.22;
      ctx.lineTo(half + Math.cos(ang) * dist, half + Math.sin(ang) * dist);
    }
    ctx.stroke();
  }

  // Concentric mycelial resonance rings
  ctx.globalAlpha = 0.65;
  for (const r of [56, 112, 168, 220]) {
    ctx.beginPath();
    ctx.arc(half, half, r, 0, Math.PI * 2);
    ctx.strokeStyle = r === 112 ? '#22d3ee' : '#c084fc';
    ctx.lineWidth = r === 112 ? 3 : 1.8;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a glowing spore sprite texture for subterranean particles.
 */
function createSporeTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(216, 180, 254, 0.85)');
  grad.addColorStop(0.7, 'rgba(56, 189, 248, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds both:
 * 1) The Hidden Mycelium Vault Entrance tucked into The Citadel's terraced stonework (318, -328)
 * 2) The full Underground Mycelium Rave subterranean cavern directly beneath The Citadel (y = -180)
 *    with pulse-reactive lighting, giant LatheGeometry bioluminescent mushrooms, sweeping volumetric
 *    rave beams, central Mycelium Sound Altar with animated equalizer pillars, dancing revelers,
 *    and a glowing exit archway back to the surface.
 */
export function buildMyceliumRave(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): MyceliumRaveBuildResult {
  const rand = mulberry32(7734);

  // =========================================================================
  // PART 1: HIDDEN ENTRANCE IN THE CITADEL (318, -328)
  // =========================================================================
  const entranceGroup = new THREE.Group();
  entranceGroup.name = 'CitadelMyceliumHiddenEntrance';
  const ex = MYCELIUM_ENTRANCE_POS.x;
  const ez = MYCELIUM_ENTRANCE_POS.z;
  const ey = groundHeightAt(ex, ez);
  entranceGroup.position.set(ex, ey, ez);
  // Face slightly toward the SW Ledger arrival road so explorers notice the subtle glow
  entranceGroup.rotation.y = Math.PI * 0.25;

  const mossyStoneMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.16,
      color: '#9b9687',
      roughness: 0.9,
      metalness: 0.04,
    }),
    painterly,
  );

  const ironGrateMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#2c313c',
      roughness: 0.48,
      metalness: 0.74,
    }),
    painterly,
  );

  const secretVioletGlowMat = new THREE.MeshStandardMaterial({
    color: '#e9d5ff',
    emissive: '#a855f7',
    emissiveIntensity: 1.9,
    roughness: 0.2,
    metalness: 0.1,
  });

  const secretCyanGlowMat = new THREE.MeshStandardMaterial({
    color: '#cffafe',
    emissive: '#22d3ee',
    emissiveIntensity: 1.85,
    roughness: 0.2,
    metalness: 0.1,
  });

  // 1. Recessed stone crypt mound & retaining buttresses (blends into Citadel terrace)
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 7.6, 5.2, 8), mossyStoneMat);
  mound.position.set(0, 1.8, -2.4);
  mound.scale.set(1.25, 1.0, 0.95);
  mound.castShadow = true;
  mound.receiveShadow = true;
  entranceGroup.add(mound);

  // 2. Cracked stone archway flanking the secret descent hatch
  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5.2, 2.2), mossyStoneMat);
  leftPillar.position.set(-2.5, 2.4, 0.8);
  leftPillar.rotation.z = 0.04;
  leftPillar.castShadow = true;

  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5.2, 2.2), mossyStoneMat);
  rightPillar.position.set(2.5, 2.4, 0.8);
  rightPillar.rotation.z = -0.05;
  rightPillar.castShadow = true;

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.35, 2.8), mossyStoneMat);
  lintel.position.set(0, 5.1, 0.8);
  lintel.rotation.z = -0.025;
  lintel.castShadow = true;
  entranceGroup.add(leftPillar, rightPillar, lintel);

  // 3. Dark subterranean tunnel interior + glowing violet portal recess
  const portalVoid = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 4.4),
    new THREE.MeshBasicMaterial({ color: '#0c0618' }),
  );
  portalVoid.position.set(0, 2.2, 0.15);
  entranceGroup.add(portalVoid);

  const entrancePortalRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.85, 0.14, 10, 28),
    secretVioletGlowMat,
  );
  entrancePortalRing.position.set(0, 2.25, 0.35);
  entranceGroup.add(entrancePortalRing);

  // 4. Ajar wrought-iron vault gate leaning open
  const gateGroup = new THREE.Group();
  gateGroup.position.set(-1.8, 0, 1.55);
  gateGroup.rotation.y = -0.95; // Creaked ajar!
  const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.8, 0.16), ironGrateMat);
  gateFrame.position.set(1.3, 1.9, 0);
  gateFrame.visible = false;
  for (let b = 0; b < 5; b++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.7, 6), ironGrateMat);
    bar.position.set(0.25 + b * 0.52, 1.9, 0);
    gateGroup.add(bar);
  }
  const crossTop = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 0.14), ironGrateMat);
  crossTop.position.set(1.3, 3.45, 0);
  const crossBot = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 0.14), ironGrateMat);
  crossBot.position.set(1.3, 0.55, 0);
  gateGroup.add(crossTop, crossBot, gateFrame);
  entranceGroup.add(gateGroup);

  // 5. Bioluminescent shelf-mushrooms & glowing mycelium root clues spilling out onto the terrace
  const entranceCapGeo = new THREE.SphereGeometry(0.65, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const entranceStalkGeo = new THREE.CylinderGeometry(0.11, 0.17, 0.9, 7);
  const entranceShroomCoords: Array<[number, number, number, number, boolean]> = [
    [-2.9, 0.1, 2.1, 1.15, true],
    [-2.2, 0.0, 2.9, 0.78, false],
    [2.7, 0.1, 2.2, 1.25, false],
    [3.3, 0.0, 3.2, 0.85, true],
    [-1.4, 4.9, 1.9, 0.7, true],
    [1.6, 5.2, 1.7, 0.85, false],
    [0.0, 0.05, 4.2, 0.65, true],
    [-0.9, 0.05, 5.8, 0.52, false],
    [0.8, 0.05, 7.6, 0.48, true],
  ];
  for (const [sx, sy, sz, sc, isViolet] of entranceShroomCoords) {
    const sh = new THREE.Group();
    sh.position.set(sx, sy, sz);
    sh.scale.setScalar(sc);
    const stalk = new THREE.Mesh(entranceStalkGeo, mossyStoneMat);
    stalk.position.y = 0.45;
    const cap = new THREE.Mesh(
      entranceCapGeo,
      isViolet ? secretVioletGlowMat : secretCyanGlowMat,
    );
    cap.position.y = 0.85;
    sh.add(stalk, cap);
    entranceGroup.add(sh);
  }

  // Subtle upward glowing mist cone leaking from the hidden vault
  const leakBeamMat = new THREE.MeshBasicMaterial({
    color: '#c084fc',
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const leakBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.4, 9.5, 14, 1, true), leakBeamMat);
  leakBeam.position.set(0, 4.6, 1.2);
  entranceGroup.add(leakBeam);

  const entranceBeaconLight = new THREE.PointLight('#b366ff', 14, 28, 1.6);
  entranceBeaconLight.position.set(0, 2.8, 2.1);
  entranceGroup.add(entranceBeaconLight);

  entranceGroup.add(createContactShadow(6.8, textures.contactShadow, 0.45));
  // Register collider only on the back mound so the player can walk right up to the glowing archway!
  colliders.addCylinder(ex - 2.2, ez - 2.2, 4.8, ey, 6.5);

  // =========================================================================
  // PART 2: SUBTERRANEAN UNDERGROUND MYCELIUM RAVE CAVERN (380, -180, -380)
  // =========================================================================
  const cavernGroup = new THREE.Group();
  cavernGroup.name = 'UndergroundMyceliumRave';
  cavernGroup.position.set(
    MYCELIUM_CAVERN_CENTER.x,
    MYCELIUM_CAVERN_CENTER.y,
    MYCELIUM_CAVERN_CENTER.z,
  );
  cavernGroup.visible = false;

  // Materials
  const cavernRockMat = new THREE.MeshStandardMaterial({
    bumpMap: textures.stoneBump,
    bumpScale: 0.45,
    color: '#171326',
    roughness: 0.92,
    metalness: 0.08,
    side: THREE.BackSide,
  });

  const darkPillarMat = new THREE.MeshStandardMaterial({
    bumpMap: textures.stoneBump,
    bumpScale: 0.22,
    color: '#1d1830',
    roughness: 0.85,
    metalness: 0.14,
  });

  const stageObsidianMat = new THREE.MeshStandardMaterial({
    color: '#1b182c',
    roughness: 0.34,
    metalness: 0.62,
  });

  const floorTex = createMyceliumFloorTexture();
  const cavernFloorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    emissiveMap: floorTex,
    emissive: new THREE.Color('#8b5cf6'),
    emissiveIntensity: 0.72,
    roughness: 0.62,
    metalness: 0.18,
  });

  // 1. Subterranean Cavern Dome Shell (organic displaced stone dome)
  const domeGeo = new THREE.SphereGeometry(MYCELIUM_CAVERN_RADIUS + 4, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const dPos = domeGeo.attributes.position;
  for (let i = 0; i < dPos.count; i++) {
    const vx = dPos.getX(i);
    const vy = dPos.getY(i);
    const vz = dPos.getZ(i);
    const ang = Math.atan2(vz, vx);
    const ripple =
      Math.sin(ang * 7 + vy * 0.15) * 2.2 +
      Math.cos(ang * 13 - vy * 0.22) * 1.3;
    const radScale = 1 + (ripple / (MYCELIUM_CAVERN_RADIUS + 4)) * (vy > 2 ? 1 : 0.2);
    dPos.setXYZ(i, vx * radScale, vy * 0.58, vz * radScale);
  }
  domeGeo.computeVertexNormals();
  const cavernDome = new THREE.Mesh(domeGeo, cavernRockMat);
  cavernDome.position.y = -2.0;
  cavernGroup.add(cavernDome);

  // 2. Bioluminescent Mycelium Dancefloor Disc
  const floorDisc = new THREE.Mesh(
    new THREE.CircleGeometry(MYCELIUM_CAVERN_RADIUS + 3, 64),
    cavernFloorMat,
  );
  floorDisc.rotation.x = -Math.PI / 2;
  floorDisc.position.y = 0;
  floorDisc.receiveShadow = true;
  cavernGroup.add(floorDisc);

  // Pulsing concentric energy rings flush above the floor
  const pulseFloorRings: THREE.Mesh[] = [];
  const floorRingColors = ['#f43f8e', '#22d3ee', '#a855f7'];
  const floorRingMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: floorRingColors[i],
      emissive: floorRingColors[i],
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.3,
    });
    floorRingMats.push(mat);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(15 + i * 13.5, 0.24, 8, 64),
      mat,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    cavernGroup.add(ring);
    pulseFloorRings.push(ring);
  }

  // 3. CENTRAL HERO STAGE: THE MYCELIUM SOUND ALTAR (10-part Composite Focal Sculpture)
  const stageGroup = new THREE.Group();
  stageGroup.name = 'MyceliumSoundAltar';
  cavernGroup.add(stageGroup);

  const stageBase = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 13.2, 1.4, 12), stageObsidianMat);
  stageBase.position.y = 0.7;
  stageGroup.add(stageBase);

  const stageTrimMat = new THREE.MeshStandardMaterial({
    color: '#f5d0fe',
    emissive: '#e879f9',
    emissiveIntensity: 1.8,
    roughness: 0.18,
    metalness: 0.4,
  });
  const stageTrim = new THREE.Mesh(new THREE.TorusGeometry(11.6, 0.24, 10, 48), stageTrimMat);
  stageTrim.rotation.x = Math.PI / 2;
  stageTrim.position.y = 1.42;
  stageGroup.add(stageTrim);

  // Colossal Mother Cap Mushroom arching above the DJ sound altar (LatheGeometry silhouette!)
  const motherStalkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.2, -5.8),
    new THREE.Vector3(0, 8.5, -7.2),
    new THREE.Vector3(0, 16.5, -4.4),
    new THREE.Vector3(0, 21.2, 0.0),
  ]);
  const motherStalk = new THREE.Mesh(
    new THREE.TubeGeometry(motherStalkCurve, 24, 1.65, 12, false),
    darkPillarMat,
  );
  stageGroup.add(motherStalk);

  const capProfile = [
    new THREE.Vector2(0.0, 4.8),
    new THREE.Vector2(3.6, 4.3),
    new THREE.Vector2(7.8, 2.8),
    new THREE.Vector2(11.6, 0.9),
    new THREE.Vector2(13.2, -0.4),
    new THREE.Vector2(11.2, -0.7),
    new THREE.Vector2(6.4, 0.6),
    new THREE.Vector2(1.4, 0.0),
  ];
  const motherCapGeo = new THREE.LatheGeometry(capProfile, 28);
  const motherCapMat = new THREE.MeshStandardMaterial({
    color: '#3b1566',
    emissive: '#a855f7',
    emissiveIntensity: 1.45,
    roughness: 0.36,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const motherCap = new THREE.Mesh(motherCapGeo, motherCapMat);
  motherCap.position.set(0, 20.4, 0);
  stageGroup.add(motherCap);

  // Glowing underside gill ring beneath the Mother Cap
  const motherGillMat = new THREE.MeshStandardMaterial({
    color: '#a5f3fc',
    emissive: '#22d3ee',
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const motherGillRing = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.32, 8, 36), motherGillMat);
  motherGillRing.rotation.x = Math.PI / 2;
  motherGillRing.position.set(0, 20.5, 0);
  stageGroup.add(motherGillRing);

  // Central Mycelial DJ Console + 8 Pulse-Reactive Equalizer Prisms
  const consoleDesk = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.5, 2.2), stageObsidianMat);
  consoleDesk.position.set(0, 2.15, 2.2);
  stageGroup.add(consoleDesk);

  const eqBars: THREE.Mesh[] = [];
  const eqColors = ['#22d3ee', '#38bdf8', '#818cf8', '#a855f7', '#e879f9', '#f43f8e', '#ec4899', '#22d3ee'];
  for (let i = 0; i < 8; i++) {
    const eqMat = new THREE.MeshStandardMaterial({
      color: eqColors[i],
      emissive: eqColors[i],
      emissiveIntensity: 2.0,
      roughness: 0.15,
    });
    const barGeo = new THREE.BoxGeometry(0.48, 1.0, 0.48);
    barGeo.translate(0, 0.5, 0);
    const bar = new THREE.Mesh(barGeo, eqMat);
    bar.position.set(-2.45 + i * 0.7, 2.9, 1.6);
    stageGroup.add(bar);
    eqBars.push(bar);
  }

  // Twin Spore-Resonator Bass Columns flanking the stage with oscillating acoustic rings
  const bassRings: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.65, 11.5, 10), darkPillarMat);
    col.position.set(side * 8.4, 6.8, -1.8);
    stageGroup.add(col);

    for (let r = 0; r < 4; r++) {
      const ringMat = new THREE.MeshStandardMaterial({
        color: r % 2 === 0 ? '#22d3ee' : '#f43f8e',
        emissive: r % 2 === 0 ? '#22d3ee' : '#f43f8e',
        emissiveIntensity: 1.9,
        roughness: 0.18,
      });
      const bRing = new THREE.Mesh(new THREE.TorusGeometry(1.85 + r * 0.25, 0.16, 8, 24), ringMat);
      bRing.rotation.x = Math.PI / 2;
      bRing.position.set(side * 8.4, 3.2 + r * 2.4, -1.8);
      stageGroup.add(bRing);
      bassRings.push(bRing);
    }
  }

  // 4. GIANT BIOLUMINESCENT MUSHROOM FOREST (26 Composite 3-Part Hero Mushrooms)
  const capPalette = ['#a855f7', '#22d3ee', '#f43f8e', '#84cc16', '#38bdf8', '#e879f9'];
  const capMats = capPalette.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 1.35,
        roughness: 0.34,
        metalness: 0.1,
        side: THREE.DoubleSide,
      }),
  );

  const heroShroomProfile = [
    new THREE.Vector2(0.0, 2.2),
    new THREE.Vector2(1.4, 2.0),
    new THREE.Vector2(2.8, 1.25),
    new THREE.Vector2(3.8, 0.25),
    new THREE.Vector2(3.3, -0.15),
    new THREE.Vector2(1.2, 0.35),
  ];
  const heroCapGeo = new THREE.LatheGeometry(heroShroomProfile, 18);
  const heroStalkGeo = new THREE.CylinderGeometry(0.42, 0.72, 1.0, 10);
  heroStalkGeo.translate(0, 0.5, 0);
  const heroGillGeo = new THREE.TorusGeometry(2.2, 0.14, 6, 18);
  heroGillGeo.rotateX(Math.PI / 2);

  const animatedCaps: Array<{ mesh: THREE.Group; baseY: number; phase: number; colorIdx: number }> = [];

  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + (rand() - 0.5) * 0.15;
    // Leave clear sightline corridor around the SW exit portal (angle ~ 3π/4)
    const exitDiff = Math.abs(Math.atan2(Math.sin(a - Math.PI * 0.75), Math.cos(a - Math.PI * 0.75)));
    if (exitDiff < 0.26) continue;

    const r = i % 2 === 0 ? 26 + rand() * 14 : 42 + rand() * 13;
    const mx = Math.cos(a) * r;
    const mz = Math.sin(a) * r;
    const h = 6.5 + rand() * 11.5;
    const capScale = 0.85 + rand() * 1.1;
    const colorIdx = i % capMats.length;

    const shroom = new THREE.Group();
    shroom.position.set(mx, 0, mz);
    shroom.rotation.y = rand() * Math.PI * 2;

    const stalk = new THREE.Mesh(heroStalkGeo, darkPillarMat);
    stalk.scale.set(capScale * 0.85, h, capScale * 0.85);
    shroom.add(stalk);

    const headGroup = new THREE.Group();
    headGroup.position.y = h;
    headGroup.scale.setScalar(capScale);
    const cap = new THREE.Mesh(heroCapGeo, capMats[colorIdx]);
    const gill = new THREE.Mesh(heroGillGeo, capMats[(colorIdx + 2) % capMats.length]);
    gill.position.y = 0.18;
    headGroup.add(cap, gill);
    shroom.add(headGroup);

    cavernGroup.add(shroom);
    animatedCaps.push({ mesh: headGroup, baseY: h, phase: i * 0.65, colorIdx });
  }

  // 5. 140 INSTANCED GLOWING FLOOR MUSHROOM CLUSTERS + HANGING STALACTITE ROOTS
  const miniCount = 140;
  const miniGeo = new THREE.ConeGeometry(0.65, 0.9, 8);
  miniGeo.translate(0, 0.85, 0);
  const miniMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#c084fc',
    emissiveIntensity: 1.25,
    roughness: 0.35,
  });
  const miniInst = new THREE.InstancedMesh(miniGeo, miniMat, miniCount);
  const dummy = new THREE.Object3D();
  const miniColors = capPalette.map((h) => new THREE.Color(h));

  for (let i = 0; i < miniCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 13.5 + rand() * 44;
    const s = 0.45 + rand() * 1.15;
    dummy.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    dummy.scale.set(s, s * (0.7 + rand() * 0.7), s);
    dummy.updateMatrix();
    miniInst.setMatrixAt(i, dummy.matrix);
    miniInst.setColorAt(i, miniColors[i % miniColors.length]);
  }
  miniInst.instanceMatrix.needsUpdate = true;
  if (miniInst.instanceColor) miniInst.instanceColor.needsUpdate = true;
  miniInst.computeBoundingSphere();
  cavernGroup.add(miniInst);

  // 6. SWEEPING VOLUMETRIC RAVE LIGHT BEAMS (6 Pivoting Translucent Cones)
  const beamGeo = new THREE.ConeGeometry(4.6, 34, 14, 1, true);
  beamGeo.translate(0, -17, 0);
  const beamColors = ['#22d3ee', '#f43f8e', '#a855f7', '#38bdf8', '#e879f9', '#84cc16'];
  const beams: Array<{ pivot: THREE.Group; mat: THREE.MeshBasicMaterial; baseAngle: number }> = [];

  for (let i = 0; i < 6; i++) {
    const pivot = new THREE.Group();
    const ba = (i / 6) * Math.PI * 2;
    pivot.position.set(Math.cos(ba) * 14, 24.5, Math.sin(ba) * 14);
    const bMat = new THREE.MeshBasicMaterial({
      color: beamColors[i],
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamMesh = new THREE.Mesh(beamGeo, bMat);
    pivot.add(beamMesh);
    cavernGroup.add(pivot);
    beams.push({ pivot, mat: bMat, baseAngle: ba });
  }

  // 7. 24 DANCING MYCELIAL REVELERS (Composite Stylized Figures Grooving on the Dancefloor)
  const dancers: Array<{ group: THREE.Group; baseY: number; phase: number; sway: number }> = [];
  const cloakMat = new THREE.MeshStandardMaterial({
    color: '#231f3b',
    roughness: 0.72,
    metalness: 0.15,
  });
  const dancerBodyGeo = new THREE.CylinderGeometry(0.28, 0.52, 1.35, 8);
  const dancerHeadGeo = new THREE.SphereGeometry(0.24, 10, 8);
  const dancerHaloGeo = new THREE.TorusGeometry(0.32, 0.045, 6, 14);
  dancerHaloGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + (rand() - 0.5) * 0.18;
    const r = 14.5 + rand() * 14.5;
    const dg = new THREE.Group();
    dg.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    dg.lookAt(0, 0, 0);

    const body = new THREE.Mesh(dancerBodyGeo, cloakMat);
    body.position.y = 0.72;
    const head = new THREE.Mesh(dancerHeadGeo, capMats[i % capMats.length]);
    head.position.y = 1.56;
    const halo = new THREE.Mesh(dancerHaloGeo, capMats[(i + 3) % capMats.length]);
    halo.position.y = 1.88;
    dg.add(body, head, halo);
    cavernGroup.add(dg);
    dancers.push({ group: dg, baseY: 0, phase: i * 0.52, sway: 0.08 + rand() * 0.07 });
  }

  // 8. FLOATING BIOLUMINESCENT SPORE CLOUD (420 Drifting Particles)
  const sporeCount = 420;
  const sporePositions = new Float32Array(sporeCount * 3);
  const sporeColors = new Float32Array(sporeCount * 3);
  const sporeSeeds = new Float32Array(sporeCount);

  for (let i = 0; i < sporeCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 4 + rand() * 54;
    sporePositions[i * 3] = Math.cos(a) * r;
    sporePositions[i * 3 + 1] = 0.6 + rand() * 24;
    sporePositions[i * 3 + 2] = Math.sin(a) * r;
    sporeSeeds[i] = rand() * Math.PI * 2;

    _tmpColor.set(capPalette[i % capPalette.length]);
    sporeColors[i * 3] = _tmpColor.r;
    sporeColors[i * 3 + 1] = _tmpColor.g;
    sporeColors[i * 3 + 2] = _tmpColor.b;
  }

  const sporeGeo = new THREE.BufferGeometry();
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePositions, 3));
  sporeGeo.setAttribute('color', new THREE.BufferAttribute(sporeColors, 3));

  const sporeMat = new THREE.PointsMaterial({
    size: 0.85,
    map: createSporeTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sporePoints = new THREE.Points(sporeGeo, sporeMat);
  sporePoints.frustumCulled = false;
  cavernGroup.add(sporePoints);

  // 9. EXIT ROOT ARCHWAY PORTAL BACK TO THE CITADEL (SW Rim at -39, +39)
  const exitGroup = new THREE.Group();
  exitGroup.position.set(
    MYCELIUM_EXIT_POS.x - MYCELIUM_CAVERN_CENTER.x,
    0,
    MYCELIUM_EXIT_POS.z - MYCELIUM_CAVERN_CENTER.z,
  );
  exitGroup.lookAt(0, 0, 0);

  const exitGoldMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f5b942',
    emissiveIntensity: 2.0,
    roughness: 0.18,
    metalness: 0.45,
  });
  const exitArch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.42, 10, 28, Math.PI), darkPillarMat);
  exitArch.position.y = 3.2;
  const exitRing = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.16, 10, 32), exitGoldMat);
  exitRing.position.y = 3.2;
  const exitSteps = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.55, 3.2), stageObsidianMat);
  exitSteps.position.set(0, 0.25, 0.4);
  const exitLight = new THREE.PointLight('#ffd275', 22, 26, 1.5);
  exitLight.position.set(0, 3.6, 1.4);
  exitGroup.add(exitArch, exitRing, exitSteps, exitLight);
  cavernGroup.add(exitGroup);

  // 10. PULSE-REACTIVE DYNAMIC LIGHTING RIG (4 Performance-Friendly PointLights)
  const stageKeyLight = new THREE.PointLight('#d946ef', 55, 85, 1.35);
  stageKeyLight.position.set(0, 14, 2);

  const cyanCanopyLight = new THREE.PointLight('#22d3ee', 42, 75, 1.4);
  cyanCanopyLight.position.set(-22, 11, -12);

  const magentaCanopyLight = new THREE.PointLight('#f43f8e', 42, 75, 1.4);
  magentaCanopyLight.position.set(22, 11, 12);

  const limeAccentLight = new THREE.PointLight('#84cc16', 28, 65, 1.5);
  limeAccentLight.position.set(16, 10, -22);

  cavernGroup.add(stageKeyLight, cyanCanopyLight, magentaCanopyLight, limeAccentLight);

  return {
    entranceGroup,
    cavernGroup,
    setCavernVisible: (visible: boolean) => {
      cavernGroup.visible = visible;
    },
    update: (dt, elapsed, pulse, inCavern) => {
      // Subtle ambient pulse on the hidden surface entrance so explorers spot the secret glow
      const surfPulse = 0.65 + 0.35 * Math.sin(elapsed * 3.1);
      secretVioletGlowMat.emissiveIntensity = 1.5 + surfPulse * 1.1;
      secretCyanGlowMat.emissiveIntensity = 1.4 + (1 - surfPulse) * 1.1;
      leakBeamMat.opacity = 0.12 + surfPulse * 0.1;
      entranceBeaconLight.intensity = 10 + surfPulse * 10;
      entrancePortalRing.rotation.z = elapsed * 0.45;

      if (!inCavern) return;

      const { beat, bass, mid, high, phase } = pulse;

      // 1. Pulse-reactive dynamic cavern lights (color cycle + bass intensity pump)
      const hueShift = (elapsed * 0.045) % 1;
      stageKeyLight.color.setHSL((0.83 + hueShift) % 1, 0.92, 0.58);
      stageKeyLight.intensity = 42 + beat * 78 + bass * 44;

      cyanCanopyLight.color.setHSL((0.52 + hueShift * 0.5) % 1, 0.9, 0.56);
      cyanCanopyLight.intensity = 30 + mid * 58 + beat * 24;
      cyanCanopyLight.position.x = Math.cos(elapsed * 0.65) * 24;
      cyanCanopyLight.position.z = Math.sin(elapsed * 0.65) * 24;

      magentaCanopyLight.color.setHSL((0.92 + hueShift * 0.4) % 1, 0.9, 0.56);
      magentaCanopyLight.intensity = 30 + bass * 60 + high * 25;
      magentaCanopyLight.position.x = Math.cos(elapsed * 0.65 + Math.PI) * 24;
      magentaCanopyLight.position.z = Math.sin(elapsed * 0.65 + Math.PI) * 24;

      limeAccentLight.intensity = 18 + high * 52 + beat * 22;

      // 2. Mycelium dancefloor & concentric floor ring energy surge
      cavernFloorMat.emissiveIntensity = 0.55 + bass * 0.85 + beat * 0.45;
      for (let i = 0; i < floorRingMats.length; i++) {
        const wave = 0.5 + 0.5 * Math.sin(phase * Math.PI * 0.5 - i * 1.1);
        floorRingMats[i].emissiveIntensity = 1.1 + beat * 2.2 + wave * 0.9;
        const sc = 1 + beat * 0.025 * (i + 1) * 0.45;
        pulseFloorRings[i].scale.set(sc, sc, 1);
      }

      // 3. Central Mother Cap & Stage Trim breathing with bass
      motherCapMat.emissiveIntensity = 1.0 + bass * 1.5 + beat * 1.1;
      motherGillMat.emissiveIntensity = 1.6 + mid * 2.1 + beat * 1.2;
      const capPulse = 1 + beat * 0.045 + bass * 0.03;
      motherCap.scale.set(capPulse, 1 + beat * 0.06, capPulse);
      motherCap.rotation.y = elapsed * 0.14;
      stageTrimMat.emissiveIntensity = 1.3 + beat * 2.4;

      // 4. Equalizer bars dancing on the Mycelium Synth Console
      for (let i = 0; i < eqBars.length; i++) {
        const band =
          i < 3 ? bass * 0.9 + beat * 0.6 : i < 6 ? mid * 1.1 + beat * 0.35 : high * 1.2 + beat * 0.25;
        const ripple = 0.4 + 0.6 * Math.abs(Math.sin(elapsed * 6.5 + i * 0.85));
        const h = Math.max(0.45, 0.7 + band * 3.8 * ripple);
        eqBars[i].scale.y = h;
      }

      // 5. Twin Spore-Resonator Bass Column rings pumping outward on kicks
      for (let i = 0; i < bassRings.length; i++) {
        const s = 1 + beat * 0.22 + bass * 0.12 * Math.sin(elapsed * 4 + i);
        bassRings[i].scale.set(s, s, 1);
      }

      // 6. Giant mushroom forest caps bobbing & pulsing
      for (let i = 0; i < capMats.length; i++) {
        const energy = i % 3 === 0 ? bass : i % 3 === 1 ? mid : high;
        capMats[i].emissiveIntensity = 0.95 + energy * 1.55 + beat * 0.9;
      }
      for (let i = 0; i < animatedCaps.length; i++) {
        const item = animatedCaps[i];
        item.mesh.position.y = item.baseY + Math.sin(elapsed * 2.2 + item.phase) * 0.22 + beat * 0.28;
      }

      // 7. Sweeping volumetric laser/spore beams across the cavern
      for (let i = 0; i < beams.length; i++) {
        const b = beams[i];
        const sweep = Math.sin(elapsed * 0.9 + i * 1.05) * 0.55;
        const tilt = 0.38 + Math.cos(elapsed * 0.65 + i * 1.4) * 0.22;
        b.pivot.rotation.set(tilt, b.baseAngle + sweep, 0);
        b.mat.opacity = 0.08 + beat * 0.16 + mid * 0.08;
      }

      // 8. Dancing mycelial revelers grooving in rhythm
      const bounce = Math.abs(Math.sin(phase * Math.PI));
      for (let i = 0; i < dancers.length; i++) {
        const d = dancers[i];
        d.group.position.y = d.baseY + bounce * 0.26 + beat * 0.18;
        d.group.rotation.z = Math.sin(phase * Math.PI * 0.5 + d.phase) * d.sway;
      }

      // 9. Rising bioluminescent spore cloud
      const posAttr = sporeGeo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const riseSpeed = 1.1 + bass * 2.4;
      for (let i = 0; i < sporeCount; i++) {
        const idx = i * 3;
        arr[idx + 1] += riseSpeed * dt;
        arr[idx] += Math.sin(elapsed * 0.8 + sporeSeeds[i]) * 0.45 * dt;
        arr[idx + 2] += Math.cos(elapsed * 0.7 + sporeSeeds[i]) * 0.45 * dt;
        if (arr[idx + 1] > 26) {
          arr[idx + 1] = 0.5;
        }
      }
      posAttr.needsUpdate = true;
      sporeMat.size = 0.78 + beat * 0.48 + high * 0.25;
      exitRing.rotation.z = -elapsed * 0.7;
    },
  };
}
