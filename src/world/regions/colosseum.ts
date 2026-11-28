import * as THREE from 'three';
import { StoryStateId } from '../../canon/wiki';
import { ColliderRegistry } from '../colliders';
import { CharacterId } from '../combatTypes';
import { buildFighterRig } from '../fighterModels';
import { clamp, mulberry32 } from '../noise';
import { applyPainterlyUplift, createContactShadow, PainterlyUniforms } from '../painterly';
import {
  buildInstancedStreetLamps,
  buildRoadRibbonGeometry,
  createRoadMaterial,
  createStreetTexture,
  sampleRadialPoints,
  sampleRingPoints,
} from '../streets';
import { groundHeightAt } from '../terrain';
import { ProceduralTextures } from '../textures';

export interface ColosseumTickResult {
  fusionTriggered: boolean;
  flashIntensity: number;
  knockbackX: number;
  knockbackZ: number;
  zephyraPos: THREE.Vector3;
}

export interface ColosseumBuildResult {
  group: THREE.Group;
  landmark: THREE.Group;
  zephyra: THREE.Group;
  setStoryState: (state: StoryStateId) => void;
  update: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    ridingBike: boolean,
    inCavern: boolean,
    activeCharacter?: CharacterId,
  ) => ColosseumTickResult;
}

const EXPLOSION_PARTICLE_COUNT = 280;

/**
 * Neutral Civic Center (0, 0):
 * - Grand Arena (104m sand floor, 40,000-seat bowl, Kite & Zeferra boxes, live S1/S2/S3 Story States)
 * - Mirrored Under-Stand Twin Locker/Hallway/Staging/60m Tunnel Wings (West Dante vs East Zeferra)
 * - South Connecting Service Corridor + Water-rigged Bookmakers' Alcoves
 * - The Rotunda of Four (40m domed chamber, nursery wing, and the unopened Fifth Door) at (0, -290)
 * - Energy Board Seat & Regulated Nuclear Source (-220, -250) + four national power conduits
 * - Neutral Treaty Halls (+210, -250)
 * - Four 880m Express Diagonal Highways linking to the 4 Nations
 */
export function buildColosseum(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): ColosseumBuildResult {
  const group = new THREE.Group();
  group.name = 'NeutralCivicCenter';

  const landmark = new THREE.Group();
  landmark.name = 'GrandArenaStructure';
  const baseY = groundHeightAt(0, 0);
  landmark.position.set(0, baseY, 0);

  // Neutral raw stone/concrete palette (strict tech-separation: no national tech in Neutral Center)
  const stoneMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.1,
      color: '#ddd5c5',
      roughness: 0.85,
      metalness: 0.04,
    }),
    painterly,
  );

  const rawConcreteMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.14,
      color: '#9c9b97',
      roughness: 0.9,
      metalness: 0.05,
    }),
    painterly,
  );

  const dampConcreteMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.18,
      color: '#6e6d68',
      roughness: 0.82,
      metalness: 0.08,
    }),
    painterly,
  );

  const cleanConcreteMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.alabaster,
      bumpMap: textures.stoneBump,
      bumpScale: 0.05,
      color: '#e6e8ea',
      roughness: 0.68,
      metalness: 0.06,
    }),
    painterly,
  );

  const sandFloorMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.06,
      color: '#dcc396',
      roughness: 0.92,
      metalness: 0.02,
    }),
    painterly,
  );

  const slateMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#343a46',
      roughness: 0.48,
      metalness: 0.36,
    }),
    painterly,
  );

  const glassMat = new THREE.MeshStandardMaterial({
    color: '#c9e6f5',
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.44,
  });

  const goldMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#e5b85c',
      emissive: '#8f4d10',
      emissiveIntensity: 0.22,
      roughness: 0.24,
      metalness: 0.86,
    }),
    painterly,
  );

  const azureMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#7ed5fa',
      emissive: '#1e6e9e',
      emissiveIntensity: 0.34,
      roughness: 0.2,
      metalness: 0.8,
    }),
    painterly,
  );

  const fireBannerMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#c93b2b',
      roughness: 0.66,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
    painterly,
  );

  const airBannerMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#4f9be8',
      roughness: 0.62,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
    painterly,
  );

  const waterBannerMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#259e96',
      roughness: 0.62,
      metalness: 0.12,
      side: THREE.DoubleSide,
    }),
    painterly,
  );

  const earthBannerMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#318a5b',
      roughness: 0.68,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
    painterly,
  );

  const charredBannerMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#2a2626',
      roughness: 0.94,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    painterly,
  );

  // =========================================================================
  // 1. GRAND ARENA (104m SAND FLOOR, 40,000-SEAT BOWL, KITE & ZEFERRA BOXES)
  // =========================================================================
  const arenaFloor = new THREE.Mesh(new THREE.CylinderGeometry(52.5, 54.0, 0.7, 64), sandFloorMat);
  arenaFloor.position.y = -0.15;
  arenaFloor.receiveShadow = true;
  landmark.add(arenaFloor);

  const goldInlayMat = goldMat.clone();
  goldInlayMat.polygonOffset = true;
  goldInlayMat.polygonOffsetFactor = -1;
  goldInlayMat.polygonOffsetUnits = -1;

  const azureInlayMat = azureMat.clone();
  azureInlayMat.polygonOffset = true;
  azureInlayMat.polygonOffsetFactor = -1;
  azureInlayMat.polygonOffsetUnits = -1;

  const outerCombatRing = new THREE.Mesh(new THREE.RingGeometry(43.5, 45.0, 64), goldInlayMat);
  outerCombatRing.rotation.x = -Math.PI / 2;
  outerCombatRing.position.y = 0.23;
  landmark.add(outerCombatRing);

  const innerCombatRing = new THREE.Mesh(new THREE.RingGeometry(15.2, 16.1, 48), azureInlayMat);
  innerCombatRing.rotation.x = -Math.PI / 2;
  innerCombatRing.position.y = 0.23;
  landmark.add(innerCombatRing);

  const centerEmblem = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.0, 32), goldInlayMat);
  centerEmblem.rotation.x = -Math.PI / 2;
  centerEmblem.position.y = 0.24;
  landmark.add(centerEmblem);

  // Four Curved 40,000-Seat Grandstand Quadrants (leaving 4 wide 18m cardinal gateways)
  const gateHalfAngle = 0.185;
  const quadSpan = Math.PI / 2 - gateHalfAngle * 2;

  const tiers = [
    { innerR: 52.5, outerR: 60.5, h: 5.2, y: 0, mat: rawConcreteMat },
    { innerR: 59.8, outerR: 68.0, h: 11.4, y: 0, mat: stoneMat },
    { innerR: 67.2, outerR: 75.8, h: 18.8, y: 0, mat: stoneMat },
    { innerR: 74.8, outerR: 81.8, h: 26.8, y: 0, mat: slateMat },
  ];

  const buildArcWedge = (
    innerR: number,
    outerR: number,
    startA: number,
    endA: number,
    height: number,
    segs = 16,
  ) => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, startA, endA, false);
    shape.absarc(0, 0, innerR, endA, startA, true);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: 0.3,
      bevelSize: 0.24,
      bevelSegments: 2,
      curveSegments: segs,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  };

  for (let q = 0; q < 4; q++) {
    const startA = q * (Math.PI / 2) + gateHalfAngle;
    const endA = startA + quadSpan;

    for (const tier of tiers) {
      const mesh = new THREE.Mesh(
        buildArcWedge(tier.innerR, tier.outerR, startA, endA, tier.h),
        tier.mat,
      );
      mesh.position.y = tier.y;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      landmark.add(mesh);
    }

    for (let c = 0; c < 5; c++) {
      const a = startA + ((c + 0.5) / 5) * quadSpan;
      const cx = Math.cos(a) * 67.0;
      const cz = -Math.sin(a) * 67.0;
      colliders.addCylinder(cx, cz, 14.5, baseY, 28);
    }
  }

  // Instanced Colonnade of 80 Limestone Pillars crowning the outer bowl
  const pillarGeo = new THREE.CylinderGeometry(0.95, 1.15, 15.0, 10);
  const pillarCount = 80;
  const pillars = new THREE.InstancedMesh(pillarGeo, stoneMat, pillarCount);
  pillars.castShadow = true;
  pillars.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < pillarCount; i++) {
    const a = (i / pillarCount) * Math.PI * 2;
    const modQuarter = ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    const nearGate = modQuarter < 0.14 || modQuarter > Math.PI / 2 - 0.14;
    if (nearGate) {
      dummy.position.set(0, -60, 0);
      dummy.scale.setScalar(0.001);
    } else {
      dummy.position.set(Math.cos(a) * 79.4, 27.5, Math.sin(a) * 79.4);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.setScalar(1);
    }
    dummy.updateMatrix();
    pillars.setMatrixAt(i, dummy.matrix);
  }
  pillars.instanceMatrix.needsUpdate = true;
  pillars.computeBoundingSphere();
  landmark.add(pillars);

  const upperCornice = new THREE.Mesh(new THREE.TorusGeometry(79.4, 1.8, 12, 84), stoneMat);
  upperCornice.rotation.x = Math.PI / 2;
  upperCornice.position.y = 35.5;
  upperCornice.castShadow = true;
  landmark.add(upperCornice);

  const goldCrownTrim = new THREE.Mesh(new THREE.TorusGeometry(78.6, 0.48, 10, 84), goldMat);
  goldCrownTrim.rotation.x = Math.PI / 2;
  goldCrownTrim.position.y = 37.3;
  landmark.add(goldCrownTrim);

  // Kite's High Private Box (SW upper rim) & Zeferra's Noble Family Box (NE upper rim)
  const buildPrivateBox = (angle: number, accentMat: THREE.MeshStandardMaterial) => {
    const box = new THREE.Group();
    const r = 73.5;
    box.position.set(Math.cos(angle) * r, 23.0, Math.sin(angle) * r);
    box.rotation.y = -angle - Math.PI / 2;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(15.0, 5.4, 7.2), slateMat);
    shell.position.y = 2.7;
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(13.6, 3.6, 0.35), glassMat);
    frontGlass.position.set(0, 2.8, 3.5);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.55, 7.6), accentMat);
    trim.position.y = 5.5;
    box.add(shell, frontGlass, trim);
    return box;
  };
  landmark.add(buildPrivateBox(Math.PI * 0.72, slateMat)); // Kite's grey private box
  landmark.add(buildPrivateBox(-Math.PI * 0.28, airBannerMat)); // Zeferra's Air family box

  // Four Cardinal Grand Gateways (N, S, E, W — wide 19m portals)
  const cardinalAngles = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
  for (const ang of cardinalAngles) {
    const gate = new THREE.Group();
    const gx = Math.cos(ang) * 67.0;
    const gz = Math.sin(ang) * 67.0;
    gate.position.set(gx, 0, gz);
    gate.rotation.y = -ang + Math.PI / 2;

    const jamGeo = new THREE.BoxGeometry(4.0, 26.5, 22.0);
    const leftJam = new THREE.Mesh(jamGeo, stoneMat);
    leftJam.position.set(-11.4, 13.2, 0);
    leftJam.castShadow = true;
    const rightJam = new THREE.Mesh(jamGeo, stoneMat);
    rightJam.position.set(11.4, 13.2, 0);
    rightJam.castShadow = true;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(27.5, 4.2, 23.0), slateMat);
    lintel.position.set(0, 26.8, 0);
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), goldMat);
    crest.scale.set(0.8, 1.4, 0.8);
    crest.position.set(0, 31.4, 0);

    gate.add(leftJam, rightJam, lintel, crest);
    landmark.add(gate);
  }

  // West Fire Red Banners + East Air Blue Banners (always mounted, charred in S2/S3)
  const fireAirBanners: Array<{ mesh: THREE.Mesh; origMat: THREE.MeshStandardMaterial }> = [];
  const waterEarthBanners: Array<{ mesh: THREE.Mesh; origMat: THREE.MeshStandardMaterial }> = [];

  for (let i = 0; i < 6; i++) {
    // West stands (Fire red)
    const aW = Math.PI + (i - 2.5) * 0.24;
    if (Math.abs(aW - Math.PI) > 0.16) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 12.5), fireBannerMat);
      b.position.set(Math.cos(aW) * 53.5, 16.5, Math.sin(aW) * 53.5);
      b.lookAt(0, 16.5, 0);
      landmark.add(b);
      fireAirBanners.push({ mesh: b, origMat: fireBannerMat });
    }
    // East stands (Air blue)
    const aE = (i - 2.5) * 0.24;
    if (Math.abs(aE) > 0.16) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 12.5), airBannerMat);
      b.position.set(Math.cos(aE) * 53.5, 16.5, Math.sin(aE) * 53.5);
      b.lookAt(0, 16.5, 0);
      landmark.add(b);
      fireAirBanners.push({ mesh: b, origMat: airBannerMat });
    }
  }

  // North/South additional banners unfurled for S1 Final Dusk (Water + Earth)
  for (let i = 0; i < 4; i++) {
    const aS = Math.PI * 0.5 + (i - 1.5) * 0.28;
    if (Math.abs(aS - Math.PI * 0.5) > 0.16) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 12.5), waterBannerMat);
      b.position.set(Math.cos(aS) * 53.5, 16.5, Math.sin(aS) * 53.5);
      b.lookAt(0, 16.5, 0);
      landmark.add(b);
      waterEarthBanners.push({ mesh: b, origMat: waterBannerMat });
    }
    const aN = -Math.PI * 0.5 + (i - 1.5) * 0.28;
    if (Math.abs(aN + Math.PI * 0.5) > 0.16) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 12.5), earthBannerMat);
      b.position.set(Math.cos(aN) * 53.5, 16.5, Math.sin(aN) * 53.5);
      b.lookAt(0, 16.5, 0);
      landmark.add(b);
      waterEarthBanners.push({ mesh: b, origMat: earthBannerMat });
    }
  }

  // Four Diagonal Pillar Towers & Elemental Braziers
  const pillarTowers = [
    { angle: -Math.PI * 0.25, color: '#34c986' }, // Earth NE
    { angle: Math.PI * 0.25, color: '#f06436' }, // Fire SE
    { angle: Math.PI * 0.75, color: '#2ec4b6' }, // Water SW
    { angle: -Math.PI * 0.75, color: '#6cb8f5' }, // Air NW
  ];

  const brazierOrbs: THREE.Mesh[] = [];
  for (const pt of pillarTowers) {
    const tx = Math.cos(pt.angle) * 79.4;
    const tz = Math.sin(pt.angle) * 79.4;
    const tower = new THREE.Group();
    tower.position.set(tx, 26.8, tz);
    tower.rotation.y = -pt.angle;

    const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.8, 14.0, 6), slateMat);
    spireBase.position.y = 7.0;
    spireBase.castShadow = true;

    const flameMat = new THREE.MeshStandardMaterial({
      color: pt.color,
      emissive: pt.color,
      emissiveIntensity: 1.65,
      roughness: 0.2,
      metalness: 0.3,
    });
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(2.3, 1), flameMat);
    orb.position.y = 16.2;
    brazierOrbs.push(orb);

    tower.add(spireBase, orb);
    landmark.add(tower);
  }

  // Suspended Convergence Halo above Arena
  const skyHalo = new THREE.Group();
  skyHalo.position.set(0, 52, 0);
  const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(30, 0.4, 10, 64), goldMat);
  haloOuter.rotation.x = Math.PI / 2;
  const haloInner = new THREE.Mesh(new THREE.TorusGeometry(21, 0.28, 10, 56), azureMat);
  haloInner.rotation.x = Math.PI / 2;
  skyHalo.add(haloOuter, haloInner);
  landmark.add(skyHalo);

  // --- STORY STATE REACTIVE ARENA GROUPS ---
  // (A) S1 Semifinals: Low humming obsidian-steel split wall dividing the sand floor into twin rings
  const splitWallGroup = new THREE.Group();
  splitWallGroup.name = 'SemifinalsSplitWall';
  const splitWallCore = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 2.2, 82.0),
    new THREE.MeshStandardMaterial({
      color: '#1b1d24',
      roughness: 0.28,
      metalness: 0.78,
    }),
  );
  splitWallCore.position.set(0, 1.3, 0);
  splitWallCore.castShadow = true;
  const splitSeamMat = new THREE.MeshStandardMaterial({
    color: '#ffe29c',
    emissive: '#f5a623',
    emissiveIntensity: 1.7,
    roughness: 0.15,
  });
  const splitSeam = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.28, 82.2), splitSeamMat);
  splitSeam.position.set(0, 2.38, 0);
  splitWallGroup.add(splitWallCore, splitSeam);

  // Twin semifinal ring inlays on West & East halves
  for (const sx of [-24, 24]) {
    const subRing = new THREE.Mesh(
      new THREE.RingGeometry(13.5, 14.3, 40),
      sx < 0 ? fireBannerMat : airBannerMat,
    );
    subRing.rotation.x = -Math.PI / 2;
    subRing.position.set(sx, 0.25, 0);
    splitWallGroup.add(subRing);
  }
  landmark.add(splitWallGroup);

  // (B) S2 Aftermath / S3 Breach: Scorched Glassy Fusion Crater + Cracked Tiers + Energy Board Seal Pylons
  const craterGroup = new THREE.Group();
  craterGroup.name = 'PostExplosionCrater';
  craterGroup.visible = false;

  const scorchDisc = new THREE.Mesh(
    new THREE.CircleGeometry(21.5, 48),
    new THREE.MeshStandardMaterial({
      color: '#1e1b20',
      roughness: 0.32,
      metalness: 0.55,
    }),
  );
  scorchDisc.rotation.x = -Math.PI / 2;
  scorchDisc.position.y = 0.26;
  craterGroup.add(scorchDisc);

  const glassCraterMat = new THREE.MeshStandardMaterial({
    color: '#6ec4d8',
    emissive: '#ff8a3d',
    emissiveIntensity: 0.52,
    roughness: 0.1,
    metalness: 0.72,
  });
  const glassCore = new THREE.Mesh(new THREE.RingGeometry(4.5, 14.5, 36), glassCraterMat);
  glassCore.rotation.x = -Math.PI / 2;
  glassCore.position.y = 0.29;
  craterGroup.add(glassCore);

  // Jagged fused glass crater rim shards & cracked fallen masonry blocks
  const randCrater = mulberry32(2044);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const shard = new THREE.Mesh(
      new THREE.ConeGeometry(1.1 + randCrater() * 1.1, 2.2 + randCrater() * 2.4, 5),
      glassCraterMat,
    );
    shard.position.set(Math.cos(a) * 16.5, 0.9, Math.sin(a) * 16.5);
    shard.rotation.set((randCrater() - 0.5) * 0.7, a, (randCrater() - 0.5) * 0.7);
    craterGroup.add(shard);
  }
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * 0.3 + i * 0.08;
    const rubble = new THREE.Mesh(
      new THREE.BoxGeometry(2.6 + randCrater() * 2.0, 1.5 + randCrater() * 1.6, 2.2),
      rawConcreteMat,
    );
    rubble.position.set(Math.cos(a) * (46 + randCrater() * 4), 1.0, Math.sin(a) * (46 + randCrater() * 4));
    rubble.rotation.set(randCrater() * 0.6, randCrater() * 2, randCrater() * 0.6);
    craterGroup.add(rubble);
  }

  // 8 Energy Board Caution Perimeter Seal Pylons ringing the crater
  const cautionBeaconMat = new THREE.MeshStandardMaterial({
    color: '#ff6b4a',
    emissive: '#ff3d2e',
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = Math.cos(a) * 26.5;
    const pz = Math.sin(a) * 26.5;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 3.6, 8), slateMat);
    post.position.set(px, 1.8, pz);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), cautionBeaconMat);
    bulb.position.set(px, 3.8, pz);
    craterGroup.add(post, bulb);
  }
  landmark.add(craterGroup);

  // =========================================================================
  // 2. MIRRORED UNDER-STAND TWIN SPACES (WEST DANTE vs EAST ZEFERRA)
  //    Walkable Locker Rooms -> Hallways -> Staging Rooms -> 60m Sloping Tunnels
  // =========================================================================
  const buildUnderStandWing = (side: -1 | 1) => {
    const wing = new THREE.Group();
    const isWest = side === -1;
    const wallMat = isWest ? dampConcreteMat : cleanConcreteMat;
    const roomWidth = isWest ? 13.5 : 17.0; // West (Dante) is tighter; East (Zeferra) is wider & cleaner
    const ceilH = 9.0; // Generous third-person camera headroom

    // Floor slab spanning from Locker Room (128m) through Tunnel to Arena Gate (52m)
    const floorLen = 76;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(floorLen, 0.5, roomWidth), wallMat);
    floor.position.set(side * 90, 0.0, 0);
    floor.receiveShadow = true;
    wing.add(floor);

    // Side concrete walls (open-top skylights along corridor so daylight & camera breathe cleanly)
    for (const zSide of [-1, 1]) {
      const sideWall = new THREE.Mesh(
        new THREE.BoxGeometry(floorLen, ceilH, 1.1),
        wallMat,
      );
      sideWall.position.set(side * 90, ceilH * 0.5, zSide * (roomWidth * 0.5 + 0.55));
      sideWall.castShadow = true;
      sideWall.receiveShadow = true;
      wing.add(sideWall);
    }

    // Back wall of Locker Room with wide rear exit arch (6.5m wide)
    const backX = side * 128;
    for (const zOff of [-roomWidth * 0.34, roomWidth * 0.34]) {
      const backCol = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, ceilH, roomWidth * 0.32),
        wallMat,
      );
      backCol.position.set(backX, ceilH * 0.5, zOff);
      wing.add(backCol);
    }

    // Overhead concrete ceiling ribs framing Locker Room, Hallway, Staging Room, and 60m Tunnel
    for (let xAbs = 58; xAbs <= 124; xAbs += 9) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, roomWidth + 1.2), slateMat);
      beam.position.set(side * xAbs, ceilH, 0);
      wing.add(beam);
    }

    // Lighting fixtures & canon set-dressing
    const bulbMat = new THREE.MeshStandardMaterial({
      color: isWest ? '#ffd494' : '#eef8ff',
      emissive: isWest ? '#e88b2a' : '#bfe8ff',
      emissiveIntensity: isWest ? 1.8 : 2.1,
      roughness: 0.2,
    });
    for (const xAbs of [118, 102, 86, 68]) {
      const fixture = new THREE.Mesh(
        isWest ? new THREE.SphereGeometry(0.42, 8, 8) : new THREE.BoxGeometry(3.2, 0.22, 0.8),
        bulbMat,
      );
      fixture.position.set(side * xAbs, ceilH - 0.55, 0);
      wing.add(fixture);
    }

    const lockerLight = new THREE.PointLight(isWest ? '#ff9d42' : '#d6f1ff', 18, 34, 1.5);
    lockerLight.position.set(side * 116, 6.5, 0);
    wing.add(lockerLight);

    // Locker benches along both side walls
    for (const zSide of [-1, 1]) {
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(11.0, 0.72, 1.25),
        isWest ? rawConcreteMat : cleanConcreteMat,
      );
      bench.position.set(side * 116, 0.62, zSide * (roomWidth * 0.5 - 1.5));
      wing.add(bench);
    }

    if (isWest) {
      // DANTE / FIRE SIDE: Damp concrete puddle sheen, roll of left-forearm cloth tape on bench, chalk marks in Staging Room
      const puddle = new THREE.Mesh(
        new THREE.CircleGeometry(2.6, 16),
        new THREE.MeshStandardMaterial({ color: '#383d44', roughness: 0.08, metalness: 0.65 }),
      );
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(-113, 0.27, 1.2);
      wing.add(puddle);

      // Roll of white cloth tape resting on the north bench
      const tapeRoll = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.09, 8, 16),
        new THREE.MeshStandardMaterial({ color: '#ece6d8', roughness: 0.9 }),
      );
      tapeRoll.rotation.x = Math.PI / 2;
      tapeRoll.position.set(-115, 1.06, -(roomWidth * 0.5 - 1.5));
      wing.add(tapeRoll);

      // Chalk stance marks on the West Staging Room floor (-88, 0)
      const chalkMat = new THREE.MeshBasicMaterial({ color: '#f3efe6' });
      for (const cz of [-2.4, 2.4]) {
        const mark = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.04, 0.16), chalkMat);
        mark.position.set(-88, 0.27, cz);
        wing.add(mark);
      }
    } else {
      // ZEFERRA / AIR SIDE: Ceramic vase of white lilies, speckled glass mirror, Staging Room chalkboard & tactical table
      const vase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.34, 0.88, 12),
        cleanConcreteMat,
      );
      vase.position.set(116, 1.42, -(roomWidth * 0.5 - 1.5));
      wing.add(vase);

      const lilyMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#e6f4ff',
        emissiveIntensity: 0.3,
        roughness: 0.4,
      });
      for (let l = 0; l < 5; l++) {
        const la = (l / 5) * Math.PI * 2;
        const lily = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 6), lilyMat);
        lily.position.set(
          116 + Math.cos(la) * 0.18,
          2.05 + (l % 2) * 0.14,
          -(roomWidth * 0.5 - 1.5) + Math.sin(la) * 0.18,
        );
        lily.rotation.set(Math.sin(la) * 0.35, 0, -Math.cos(la) * 0.35);
        wing.add(lily);
      }

      // Speckled tall wall mirror
      const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.4, 0.2), slateMat);
      mirrorFrame.position.set(116, 3.2, roomWidth * 0.5 - 0.15);
      const mirrorGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 4.0),
        new THREE.MeshStandardMaterial({ color: '#d7e2e8', roughness: 0.07, metalness: 0.94 }),
      );
      mirrorGlass.position.set(116, 3.2, roomWidth * 0.5 - 0.28);
      mirrorGlass.rotation.y = Math.PI;
      wing.add(mirrorFrame, mirrorGlass);

      // East Staging Room (+88, 0): Slate chalkboard + tactical table
      const chalkboard = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 2.8, 0.18),
        new THREE.MeshStandardMaterial({ color: '#1f2b29', roughness: 0.82 }),
      );
      chalkboard.position.set(88, 3.1, -(roomWidth * 0.5 - 0.2));
      const table = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.0, 2.2), cleanConcreteMat);
      table.position.set(88, 0.75, -3.5);
      wing.add(chalkboard, table);
    }

    return wing;
  };

  landmark.add(buildUnderStandWing(-1)); // West Wing (Dante / Fire)
  landmark.add(buildUnderStandWing(1)); // East Wing (Zeferra / Air)

  // =========================================================================
  // 3. SOUTH CONNECTING SERVICE CORRIDOR + BOOKMAKERS' ALCOVES (z = +94)
  // =========================================================================
  const serviceGroup = new THREE.Group();
  serviceGroup.position.set(0, 0, 94);
  const corrFloor = new THREE.Mesh(new THREE.BoxGeometry(116, 0.45, 11.0), rawConcreteMat);
  corrFloor.position.y = 0.0;
  corrFloor.receiveShadow = true;
  serviceGroup.add(corrFloor);

  // Back wall + arched openings so player can enter from any angle
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(116, 7.2, 1.0), rawConcreteMat);
  southWall.position.set(0, 3.6, 5.5);
  serviceGroup.add(southWall);

  // Security crates + backstage handoff alcove props
  for (const cx of [-10, -7.5, 8.5, 11.2]) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.7, 1.9), slateMat);
    crate.position.set(cx, 1.1, 3.1);
    crate.castShadow = true;
    serviceGroup.add(crate);
  }

  // Bookmakers' Alcoves (-42, +88) & (+42, +88) with Water-rigged odds boards
  const oddsBoardMat = new THREE.MeshStandardMaterial({
    color: '#9bf5eb',
    emissive: '#2ec4b6',
    emissiveIntensity: 1.45,
    roughness: 0.18,
  });
  for (const bx of [-42, 42]) {
    const counter = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.35, 2.0), slateMat);
    counter.position.set(bx, 0.9, 3.4);
    const board = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.8, 0.25), oddsBoardMat);
    board.position.set(bx, 4.1, 4.7);
    serviceGroup.add(counter, board);
  }
  landmark.add(serviceGroup);

  // =========================================================================
  // 4. THE ROTUNDA OF FOUR & THE FIFTH DOOR (0, -290)
  // =========================================================================
  const rotunda = new THREE.Group();
  rotunda.name = 'TheRotundaOfFour';
  const rotY = groundHeightAt(0, -290);
  rotunda.position.set(0, rotY, -290);

  const rotFloor = new THREE.Mesh(new THREE.CylinderGeometry(31, 33, 1.4, 40), stoneMat);
  rotFloor.position.y = -0.35;
  rotFloor.receiveShadow = true;
  rotunda.add(rotFloor);

  // Central elevated council dais
  const rotDais = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.8, 1.2, 32), slateMat);
  rotDais.position.y = 0.8;
  rotDais.receiveShadow = true;
  rotunda.add(rotDais);

  // Crescent advisor seating ring + 4 elemental keeper plinths
  const keeperColors = ['#34c986', '#f06436', '#2ec4b6', '#6cb8f5'];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 3.0, 8), stoneMat);
    plinth.position.set(Math.cos(a) * 14.5, 1.8, Math.sin(a) * 14.5);
    plinth.castShadow = true;
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({
        color: keeperColors[i],
        emissive: keeperColors[i],
        emissiveIntensity: 1.5,
        roughness: 0.2,
      }),
    );
    orb.position.set(Math.cos(a) * 14.5, 4.2, Math.sin(a) * 14.5);
    rotunda.add(plinth, orb);
  }

  // Rising perimeter wall arcs (leaving 10m open South, East, West entrances; SOLID North wall for the Fifth Door!)
  const rotWallSegments = [
    { start: 0.22, end: Math.PI * 0.5 - 0.22 }, // NW-N
    { start: Math.PI * 0.5 + 0.22, end: Math.PI - 0.22 }, // SW-W
    { start: Math.PI + 0.22, end: Math.PI * 1.5 - 0.22 }, // SE-S
    { start: Math.PI * 1.5 + 0.22, end: Math.PI * 2 - 0.22 }, // NE-E
  ];
  for (const seg of rotWallSegments) {
    const arc = new THREE.Mesh(buildArcWedge(26.5, 29.2, seg.start, seg.end, 22.0, 12), stoneMat);
    arc.castShadow = true;
    arc.receiveShadow = true;
    rotunda.add(arc);
  }

  // Solid North Wall closing the northern opening so THE FIFTH DOOR sits flush in unbroken limestone!
  const northSolidWall = new THREE.Mesh(new THREE.BoxGeometry(16.0, 22.0, 3.0), stoneMat);
  northSolidWall.position.set(0, 11.0, -27.5);
  northSolidWall.castShadow = true;
  northSolidWall.receiveShadow = true;
  rotunda.add(northSolidWall);

  // THE FIFTH DOOR — Carved stone arch flush in the unbroken North wall, opening onto nothing
  const fifthDoorFrame = new THREE.Group();
  fifthDoorFrame.position.set(0, 0.35, -25.8);
  const fdLeft = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.6, 0.9), slateMat);
  fdLeft.position.set(-2.4, 3.8, 0);
  const fdRight = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.6, 0.9), slateMat);
  fdRight.position.set(2.4, 3.8, 0);
  const fdArch = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.55, 10, 24, Math.PI), slateMat);
  fdArch.position.set(0, 7.5, 0);
  const fdSlab = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 7.5, 0.45),
    new THREE.MeshStandardMaterial({ color: '#c4bcb0', roughness: 0.92, metalness: 0.04 }),
  );
  fdSlab.position.set(0, 3.8, -0.15);
  const fdKeystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), goldMat);
  fdKeystone.position.set(0, 10.2, 0.2);
  fifthDoorFrame.add(fdLeft, fdRight, fdArch, fdSlab, fdKeystone);
  rotunda.add(fifthDoorFrame);

  // 40m Soaring Rotunda Dome with sunlit oculus
  const rotDome = new THREE.Mesh(
    new THREE.SphereGeometry(28.5, 32, 16, 0, Math.PI * 2, 0.24, Math.PI * 0.46),
    stoneMat,
  );
  rotDome.position.y = 20.5;
  rotDome.material = stoneMat.clone();
  (rotDome.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  rotunda.add(rotDome);

  const oculusTrim = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.55, 10, 36), goldMat);
  oculusTrim.rotation.x = Math.PI / 2;
  oculusTrim.position.y = 40.5;
  rotunda.add(oculusTrim);

  // Adjacent Glass-Roofed Nursery Wing (+38, -290)
  const nursery = new THREE.Group();
  nursery.position.set(38, 0, 0);
  const nFloor = new THREE.Mesh(new THREE.BoxGeometry(20, 0.8, 16), stoneMat);
  nFloor.position.y = 0.2;
  const nRoof = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.5, 16.6), glassMat);
  nRoof.position.y = 8.4;
  for (const sx of [-9.4, 9.4]) {
    for (const sz of [-7.4, 7.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 8.2, 8), stoneMat);
      post.position.set(sx, 4.2, sz);
      nursery.add(post);
    }
  }
  const planter = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.2, 0.85, 16),
    new THREE.MeshStandardMaterial({ color: '#4c8552', roughness: 0.85 }),
  );
  planter.position.y = 0.85;
  nursery.add(nFloor, nRoof, planter);
  rotunda.add(nursery);

  group.add(rotunda);
  colliders.addCylinder(0, -317, 6.0, rotY, 22);

  // =========================================================================
  // 5. ENERGY BOARD SEAT & REGULATED NUCLEAR SOURCE (-220, -250)
  // =========================================================================
  const energyBoard = new THREE.Group();
  energyBoard.name = 'EnergyBoardNuclearSeat';
  const ebY = groundHeightAt(-220, -250);
  energyBoard.position.set(-220, ebY, -250);

  const ebPlaza = new THREE.Mesh(new THREE.BoxGeometry(44, 1.2, 44), rawConcreteMat);
  ebPlaza.position.y = -0.2;
  ebPlaza.receiveShadow = true;
  energyBoard.add(ebPlaza);

  // Four corner structural glass-and-concrete towers framing the open nuclear atrium
  for (const sx of [-15, 15]) {
    for (const sz of [-15, 15]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(6.5, 34, 6.5), slateMat);
      col.position.set(sx, 17, sz);
      col.castShadow = true;
      energyBoard.add(col);
      colliders.addCylinder(-220 + sx, -250 + sz, 4.2, ebY, 34);
    }
  }
  const ebCrown = new THREE.Mesh(new THREE.BoxGeometry(38, 3.2, 38), rawConcreteMat);
  ebCrown.position.y = 35.2;
  energyBoard.add(ebCrown);

  // Regulated Nuclear Reactor Core (glowing Cherenkov blue-white vessel + shielding rings)
  const nuclearCoreMat = new THREE.MeshStandardMaterial({
    color: '#e0f7ff',
    emissive: '#38bdf8',
    emissiveIntensity: 2.3,
    roughness: 0.08,
    metalness: 0.2,
  });
  const reactorVessel = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 16.0, 20), glassMat);
  reactorVessel.position.y = 10.5;
  const nuclearCore = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 13.5, 16), nuclearCoreMat);
  nuclearCore.position.y = 10.5;
  const reactorRingA = new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.55, 10, 32), slateMat);
  reactorRingA.rotation.x = Math.PI / 2;
  reactorRingA.position.y = 10.5;
  const reactorRingB = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.35, 10, 32), nuclearCoreMat);
  reactorRingB.position.y = 10.5;
  const reactorLight = new THREE.PointLight('#60d4ff', 42, 75, 1.4);
  reactorLight.position.y = 12;
  energyBoard.add(reactorVessel, nuclearCore, reactorRingA, reactorRingB, reactorLight);

  // Public Rationing Notice Boards outside the Energy Board entrance
  for (const nx of [-9.5, 9.5]) {
    const noticeFrame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 0.5), slateMat);
    noticeFrame.position.set(nx, 2.8, 22.5);
    const noticeFace = new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.6, 0.56), oddsBoardMat);
    noticeFace.position.set(nx, 2.8, 22.5);
    energyBoard.add(noticeFrame, noticeFace);
  }
  group.add(energyBoard);

  // =========================================================================
  // 6. NEUTRAL TREATY HALLS (+210, -250)
  // =========================================================================
  const treaty = new THREE.Group();
  treaty.name = 'NeutralTreatyHalls';
  const trY = groundHeightAt(210, -250);
  treaty.position.set(210, trY, -250);

  const trBase = new THREE.Mesh(new THREE.BoxGeometry(38, 1.4, 28), stoneMat);
  trBase.position.y = -0.1;
  trBase.receiveShadow = true;
  treaty.add(trBase);

  for (let i = -3; i <= 3; i++) {
    for (const sz of [-11.5, 11.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.86, 12.0, 10), stoneMat);
      col.position.set(i * 5.2, 6.4, sz);
      col.castShadow = true;
      treaty.add(col);
    }
  }
  const trRoof = new THREE.Mesh(new THREE.BoxGeometry(40, 2.2, 30), slateMat);
  trRoof.position.y = 13.2;
  trRoof.castShadow = true;
  treaty.add(trRoof);

  // Four Tech-Separation Treaty Tablets inside the colonnade
  for (let i = 0; i < 4; i++) {
    const tab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.4, 0.6), slateMat);
    tab.position.set(-9 + i * 6, 2.8, 0);
    const inlay = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.65, 0.66),
      new THREE.MeshStandardMaterial({
        color: keeperColors[i],
        emissive: keeperColors[i],
        emissiveIntensity: 1.1,
      }),
    );
    inlay.position.set(-9 + i * 6, 4.1, 0);
    treaty.add(tab, inlay);
  }
  group.add(treaty);

  // =========================================================================
  // 7. CIVIC BOULEVARDS + 4 EXPRESS 880m HIGHWAYS + NUCLEAR CONDUIT LINES
  // =========================================================================
  const highwayTex = createStreetTexture('#5a606c', '#d8ccb2', '#f2c15a');
  const highwayMat = createRoadMaterial(highwayTex, '#a87c2a', 0.74, 0.12);

  const ringPts = sampleRingPoints(0, 0, 96, 84);
  const ringRoad = new THREE.Mesh(
    buildRoadRibbonGeometry({ points: ringPts, width: 14, closed: true }),
    highwayMat,
  );
  ringRoad.receiveShadow = true;
  group.add(ringRoad);

  // North civic avenue linking Grand Arena to Rotunda of Four
  const northAvePts = sampleRadialPoints(0, 0, -Math.PI * 0.5, 96, 260, 24);
  const northAve = new THREE.Mesh(
    buildRoadRibbonGeometry({ points: northAvePts, width: 15 }),
    highwayMat,
  );
  northAve.receiveShadow = true;
  group.add(northAve);

  // Cross-civic boulevard linking Energy Board (-220,-250) <-> Rotunda <-> Treaty Halls (+210,-250)
  const crossCivicPts: Array<[number, number]> = [];
  for (let i = 0; i <= 24; i++) {
    const x = -220 + (i / 24) * 430;
    const z = -222;
    crossCivicPts.push([x, z]);
  }
  const crossCivicRoad = new THREE.Mesh(
    buildRoadRibbonGeometry({ points: crossCivicPts, width: 12 }),
    highwayMat,
  );
  crossCivicRoad.receiveShadow = true;
  group.add(crossCivicRoad);

  const lampPositions: Array<{ x: number; z: number }> = [];
  const conduitMat = new THREE.MeshStandardMaterial({
    color: '#a8e8ff',
    emissive: '#38bdf8',
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });

  for (const dir of pillarTowers) {
    // Express highway spanning r = 96..880 toward each (±1150, ±1150) nation!
    const hwyPts = sampleRadialPoints(0, 0, dir.angle, 96, 880, 72);
    const hwyMesh = new THREE.Mesh(
      buildRoadRibbonGeometry({ points: hwyPts, width: 15 }),
      highwayMat,
    );
    hwyMesh.receiveShadow = true;
    group.add(hwyMesh);

    // Parallel glowing nuclear conduit ribbon running beside each highway from Neutral Center
    const conduitPts = sampleRadialPoints(0, 0, dir.angle, 96, 860, 64).map(([bx, bz]) => {
      const px = bx - Math.sin(dir.angle) * 9.8;
      const pz = bz + Math.cos(dir.angle) * 9.8;
      return new THREE.Vector3(px, groundHeightAt(px, pz) + 0.35, pz);
    });
    const conduitCurve = new THREE.CatmullRomCurve3(conduitPts);
    const conduitTube = new THREE.Mesh(
      new THREE.TubeGeometry(conduitCurve, 64, 0.38, 6, false),
      conduitMat,
    );
    group.add(conduitTube);

    const gemMat = new THREE.MeshStandardMaterial({
      color: dir.color,
      emissive: dir.color,
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.5,
    });

    for (const dist of [220, 480, 740]) {
      const wx = Math.cos(dir.angle) * dist;
      const wz = Math.sin(dir.angle) * dist;
      const wy = groundHeightAt(wx, wz);

      const gate = new THREE.Group();
      gate.position.set(wx, wy, wz);
      gate.rotation.y = -dir.angle + Math.PI / 2;

      const pillarGeoGate = new THREE.BoxGeometry(2.0, 12.0, 2.0);
      const leftP = new THREE.Mesh(pillarGeoGate, stoneMat);
      leftP.position.set(-9.0, 5.8, 0);
      leftP.castShadow = true;
      const rightP = new THREE.Mesh(pillarGeoGate, stoneMat);
      rightP.position.set(9.0, 5.8, 0);
      rightP.castShadow = true;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(21.2, 1.6, 2.4), slateMat);
      lintel.position.set(0, 12.2, 0);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0), gemMat);
      gem.position.set(0, 14.3, 0);

      gate.add(leftP, rightP, lintel, gem, createContactShadow(9.5, textures.contactShadow, 0.3));
      group.add(gate);
    }

    const perpX = -Math.sin(dir.angle) * 9.6;
    const perpZ = Math.cos(dir.angle) * 9.6;
    for (let r = 120; r <= 840; r += 72) {
      const bx = Math.cos(dir.angle) * r;
      const bz = Math.sin(dir.angle) * r;
      lampPositions.push({ x: bx + perpX, z: bz + perpZ });
      lampPositions.push({ x: bx - perpX, z: bz - perpZ });
    }
  }
  group.add(buildInstancedStreetLamps(lampPositions, '#3e4654', '#ffe29c', 7.6));

  // =========================================================================
  // 8. DUAL COUNTERPART ANCHOR + HYDROGEN FUSION EXPLOSION VFX
  // =========================================================================
  const counterpartRoot = new THREE.Group();
  counterpartRoot.name = 'ColosseumCounterpart';
  const counterpartZeferra = buildFighterRig('zeferra', textures, painterly, false);
  const counterpartDante = buildFighterRig('dante', textures, painterly, false);
  counterpartZeferra.bodyPivot.scale.setScalar(1.12);
  counterpartDante.bodyPivot.scale.setScalar(1.12);
  counterpartDante.root.visible = false;

  const footAuraMat = new THREE.MeshBasicMaterial({
    color: '#5ce1ff',
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const footAura = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.55, 32), footAuraMat);
  footAura.rotation.x = -Math.PI / 2;
  footAura.position.y = 0.08;
  const auraLight = new THREE.PointLight('#60d4ff', 10, 22, 1.6);
  auraLight.position.set(0, 1.7, 0);

  counterpartRoot.add(
    counterpartZeferra.root,
    counterpartDante.root,
    footAura,
    auraLight,
    createContactShadow(1.15, textures.contactShadow, 0.48),
  );
  const arenaFloorY = baseY + 0.22;
  const zephyraPos = new THREE.Vector3(0, arenaFloorY, -10);
  counterpartRoot.position.copy(zephyraPos);
  group.add(counterpartRoot);

  // Pre-allocated Hydrogen Fusion Explosion VFX Rig
  const explosionGroup = new THREE.Group();
  explosionGroup.name = 'HydrogenFusionExplosionVFX';
  explosionGroup.visible = false;

  const coreMat = new THREE.MeshBasicMaterial({
    color: '#fffef2',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), coreMat);

  const plasmaMat = new THREE.MeshBasicMaterial({
    color: '#ff9d3b',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const plasmaSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), plasmaMat);

  const shockRingMat = new THREE.MeshBasicMaterial({
    color: '#7eeeff',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shockRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.14, 12, 48), shockRingMat);
  shockRing.rotation.x = Math.PI / 2;

  const verticalRingMat = new THREE.MeshBasicMaterial({
    color: '#ffd166',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const verticalRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 10, 48), verticalRingMat);
  verticalRing.rotation.z = Math.PI / 5;

  const burstLight = new THREE.PointLight('#fff0c2', 0, 160, 1.35);
  burstLight.position.set(0, 3.0, 0);

  const burstPositions = new Float32Array(EXPLOSION_PARTICLE_COUNT * 3);
  const burstVelocities = new Float32Array(EXPLOSION_PARTICLE_COUNT * 3);
  const burstColors = new Float32Array(EXPLOSION_PARTICLE_COUNT * 3);
  const burstPalette = [
    new THREE.Color('#fff9dc'),
    new THREE.Color('#ffb732'),
    new THREE.Color('#ff5e2b'),
    new THREE.Color('#63e2ff'),
    new THREE.Color('#c084fc'),
  ];
  const rand = mulberry32(9901);
  for (let i = 0; i < EXPLOSION_PARTICLE_COUNT; i++) {
    const col = burstPalette[i % burstPalette.length];
    burstColors[i * 3] = col.r;
    burstColors[i * 3 + 1] = col.g;
    burstColors[i * 3 + 2] = col.b;
  }

  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPositions, 3));
  burstGeo.setAttribute('color', new THREE.BufferAttribute(burstColors, 3));

  const burstMat = new THREE.PointsMaterial({
    size: 2.8,
    map: textures.particleGlow,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;

  explosionGroup.add(coreSphere, plasmaSphere, shockRing, verticalRing, burstPoints, burstLight);
  group.add(explosionGroup);
  group.add(landmark);

  // Story State Switcher
  let activeStoryState: StoryStateId = 's1_semifinals';
  const applyStoryState = (state: StoryStateId) => {
    activeStoryState = state;
    const isSemis = state === 's1_semifinals';
    const isFinal = state === 's1_final_dusk';
    const isAftermath = state === 's2_aftermath' || state === 's3_merkle_breach';

    splitWallGroup.visible = isSemis;
    craterGroup.visible = isAftermath;

    for (const b of fireAirBanners) {
      b.mesh.material = isAftermath ? charredBannerMat : b.origMat;
    }
    for (const b of waterEarthBanners) {
      b.mesh.visible = isFinal || isAftermath;
      b.mesh.material = isAftermath ? charredBannerMat : b.origMat;
    }

    // Shift bookmakers' rigged odds board color by timeline state
    if (isSemis) {
      oddsBoardMat.emissive.set('#2ec4b6');
    } else if (isFinal) {
      oddsBoardMat.emissive.set('#f5a623');
    } else {
      oddsBoardMat.emissive.set('#e84a3c');
    }
  };
  applyStoryState('s1_semifinals');

  let explosionAge = 99;
  const explosionDuration = 2.6;
  let explosionCooldown = 0;
  let zephyraYaw = 0;
  let zephyraRecoilTimer = 0;

  const triggerFusionExplosion = (originX: number, originY: number, originZ: number) => {
    explosionAge = 0;
    explosionCooldown = 3.8;
    zephyraRecoilTimer = 1.6;
    explosionGroup.visible = true;
    explosionGroup.position.set(originX, originY + 1.4, originZ);

    const posAttr = burstGeo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < EXPLOSION_PARTICLE_COUNT; i++) {
      const idx = i * 3;
      arr[idx] = (rand() - 0.5) * 0.6;
      arr[idx + 1] = (rand() - 0.5) * 0.6;
      arr[idx + 2] = (rand() - 0.5) * 0.6;

      const theta = rand() * Math.PI * 2;
      const elev = (rand() - 0.18) * Math.PI * 0.65;
      const spd = 14 + rand() * 34;
      burstVelocities[idx] = Math.cos(theta) * Math.cos(elev) * spd;
      burstVelocities[idx + 1] = Math.abs(Math.sin(elev)) * spd + 4.0;
      burstVelocities[idx + 2] = Math.sin(theta) * Math.cos(elev) * spd;
    }
    posAttr.needsUpdate = true;
  };

  const result: ColosseumTickResult = {
    fusionTriggered: false,
    flashIntensity: 0,
    knockbackX: 0,
    knockbackZ: 0,
    zephyraPos,
  };

  return {
    group,
    landmark,
    zephyra: counterpartRoot,
    setStoryState: applyStoryState,
    update: (dt, elapsed, playerPos, ridingBike, inCavern, activeCharacter = 'dante') => {
      const safeDt = Math.min(dt, 0.05);
      result.fusionTriggered = false;
      result.flashIntensity = 0;
      result.knockbackX = 0;
      result.knockbackZ = 0;

      const showZeferra = activeCharacter === 'dante';
      counterpartZeferra.root.visible = showZeferra;
      counterpartDante.root.visible = !showZeferra;
      const activeCounterpart = showZeferra ? counterpartZeferra : counterpartDante;
      footAuraMat.color.set(showZeferra ? '#5ce1ff' : '#ff8c42');
      auraLight.color.set(showZeferra ? '#60d4ff' : '#ff7b3b');

      // Animate Grand Arena sky halo, braziers & Energy Board Regulated Nuclear Core
      skyHalo.rotation.y = elapsed * 0.16;
      skyHalo.position.y = 52 + Math.sin(elapsed * 1.1) * 0.9;
      haloInner.rotation.z = Math.sin(elapsed * 0.5) * 0.22;
      for (let i = 0; i < brazierOrbs.length; i++) {
        brazierOrbs[i].rotation.y = elapsed * 0.9 + i;
        brazierOrbs[i].position.y = 16.2 + Math.sin(elapsed * 2.2 + i * 1.4) * 0.45;
      }

      reactorRingA.rotation.z = elapsed * 0.6;
      reactorRingB.rotation.y = -elapsed * 0.85;
      reactorRingB.rotation.x = elapsed * 0.42;
      nuclearCoreMat.emissiveIntensity = 1.9 + Math.sin(elapsed * 3.1) * 0.55;

      if (activeStoryState === 's2_aftermath' || activeStoryState === 's3_merkle_breach') {
        cautionBeaconMat.emissiveIntensity = 1.2 + Math.abs(Math.sin(elapsed * 4.5)) * 2.0;
      } else if (activeStoryState === 's1_semifinals') {
        splitSeamMat.emissiveIntensity = 1.3 + Math.sin(elapsed * 3.8) * 0.45;
      }

      // Counterpart patrols gracefully on the arena floor (stays in East half during Semifinals split)
      const orbitT = elapsed * 0.4;
      const zx =
        activeStoryState === 's1_semifinals'
          ? 20.0 + Math.sin(orbitT) * 7.5
          : Math.sin(orbitT) * 14.5;
      const zz = -8.0 + Math.sin(orbitT * 2) * 7.0;
      zephyraPos.set(zx, arenaFloorY, zz);
      counterpartRoot.position.copy(zephyraPos);

      const dxP = playerPos.x - zx;
      const dzP = playerPos.z - zz;
      const distPlayer = Math.hypot(dxP, dzP);
      const desiredYaw =
        !inCavern && distPlayer < 76
          ? Math.atan2(-dxP, -dzP)
          : Math.atan2(-Math.cos(orbitT), -Math.cos(orbitT * 2));
      const dYaw = Math.atan2(
        Math.sin(desiredYaw - zephyraYaw),
        Math.cos(desiredYaw - zephyraYaw),
      );
      zephyraYaw += dYaw * (1 - Math.exp(-5.5 * safeDt));
      counterpartRoot.rotation.y = zephyraYaw;

      if (zephyraRecoilTimer > 0) {
        zephyraRecoilTimer = Math.max(0, zephyraRecoilTimer - safeDt);
      }
      const hoverLift = 0.24 + Math.sin(elapsed * 2.6) * 0.14 + zephyraRecoilTimer * 0.55;
      activeCounterpart.bodyPivot.position.y = hoverLift;
      if (activeCounterpart.haloRing) {
        activeCounterpart.haloRing.rotation.z = elapsed * (1.2 + zephyraRecoilTimer * 4.5);
      }
      activeCounterpart.leftArm.rotation.x =
        -0.25 + Math.sin(elapsed * 2.4) * 0.12 - zephyraRecoilTimer * 0.9;
      activeCounterpart.rightArm.rotation.x =
        -0.25 - Math.sin(elapsed * 2.4) * 0.12 - zephyraRecoilTimer * 0.9;
      activeCounterpart.scarfOrRibbons.rotation.x = -0.22 + Math.sin(elapsed * 4.8) * 0.18;

      const auraPulse = 1 + Math.sin(elapsed * 3.4) * 0.08 + zephyraRecoilTimer * 0.45;
      footAura.scale.set(auraPulse, auraPulse, 1);
      footAuraMat.opacity = clamp(
        0.45 + Math.sin(elapsed * 3.4) * 0.12 + zephyraRecoilTimer * 0.35,
        0.2,
        0.95,
      );

      // Dante × Zeferra Collision Check -> Hydrogen Fusion Explosion
      if (explosionCooldown > 0) {
        explosionCooldown = Math.max(0, explosionCooldown - safeDt);
      }

      if (!inCavern && explosionCooldown <= 0) {
        const dyP = Math.abs(playerPos.y - zephyraPos.y);
        const hitRadius = ridingBike ? 4.4 : 3.0;
        if (distPlayer < hitRadius && dyP < 4.5) {
          const midX = (playerPos.x + zx) * 0.5;
          const midY = (playerPos.y + zephyraPos.y) * 0.5;
          const midZ = (playerPos.z + zz) * 0.5;
          triggerFusionExplosion(midX, midY, midZ);
          result.fusionTriggered = true;

          const invDist = distPlayer > 0.05 ? 1 / distPlayer : 1;
          result.knockbackX = (distPlayer > 0.05 ? dxP * invDist : 0) * 28;
          result.knockbackZ = (distPlayer > 0.05 ? dzP * invDist : 1) * 28;
        }
      }

      if (explosionAge < explosionDuration) {
        explosionAge += safeDt;
        const t = clamp(explosionAge / explosionDuration, 0, 1);
        const fast = 1 - Math.pow(1 - t, 3);

        coreSphere.scale.setScalar(0.8 + fast * 18.0);
        coreMat.opacity = clamp((1 - t * 1.45) * 0.95, 0, 1);

        plasmaSphere.scale.setScalar(1.4 + fast * 28.0);
        plasmaSphere.rotation.y += safeDt * 2.8;
        plasmaSphere.rotation.x += safeDt * 1.6;
        plasmaMat.opacity = clamp((1 - t) * 0.72, 0, 0.8);
        plasmaMat.color.setHSL(0.08 + t * 0.48, 0.95, 0.6);

        const ringScale = 1.2 + Math.pow(t, 0.65) * 48.0;
        shockRing.scale.set(ringScale, ringScale, 1.4 + t * 2.0);
        shockRingMat.opacity = clamp((1 - t) * 0.9, 0, 1);

        verticalRing.scale.setScalar(1.0 + Math.pow(t, 0.72) * 38.0);
        verticalRing.rotation.y += safeDt * 2.2;
        verticalRingMat.opacity = clamp((1 - t * 1.1) * 0.85, 0, 1);

        const flash = Math.pow(1 - t, 2.4);
        burstLight.intensity = flash * 340;
        result.flashIntensity = flash;

        const posAttr = burstGeo.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const drag = Math.exp(-1.55 * safeDt);
        for (let i = 0; i < EXPLOSION_PARTICLE_COUNT; i++) {
          const idx = i * 3;
          burstVelocities[idx] *= drag;
          burstVelocities[idx + 1] = burstVelocities[idx + 1] * drag - 9.5 * safeDt;
          burstVelocities[idx + 2] *= drag;

          arr[idx] += burstVelocities[idx] * safeDt;
          arr[idx + 1] = Math.max(-1.0, arr[idx + 1] + burstVelocities[idx + 1] * safeDt);
          arr[idx + 2] += burstVelocities[idx + 2] * safeDt;
        }
        posAttr.needsUpdate = true;
        burstMat.opacity = clamp((1 - t) * 0.95, 0, 1);
        burstMat.size = 3.4 - t * 1.6;

        if (explosionAge >= explosionDuration) {
          explosionGroup.visible = false;
          burstLight.intensity = 0;
        }
      }

      return result;
    },
  };
}
