import * as THREE from 'three';
import { ColliderRegistry } from '../colliders';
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
  update: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    ridingBike: boolean,
    inCavern: boolean,
  ) => ColosseumTickResult;
}

const EXPLOSION_PARTICLE_COUNT = 280;

/**
 * Build Zephyra — atomic counterpart to Dante (silver-white & luminous azure)
 * standing battle-ready inside the central Battle Colosseum.
 */
function buildZephyraModel(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
): {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  haloRing: THREE.Mesh;
  footAura: THREE.Mesh;
  footAuraMat: THREE.MeshBasicMaterial;
  coreGem: THREE.Mesh;
  ribbonL: THREE.Mesh;
  ribbonR: THREE.Mesh;
} {
  const root = new THREE.Group();
  root.name = 'ZephyraCharacter';

  const bodyPivot = new THREE.Group();

  const pearlMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#eef4fa', roughness: 0.65, metalness: 0.08 }),
    painterly,
  );
  const cobaltMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#1b355c', roughness: 0.72, metalness: 0.16 }),
    painterly,
  );
  const silverMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#c8d9eb', roughness: 0.22, metalness: 0.88 }),
    painterly,
  );
  const hairMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#d8f1ff', roughness: 0.48, metalness: 0.14 }),
    painterly,
  );
  const azureGlowMat = new THREE.MeshStandardMaterial({
    color: '#9ee8ff',
    emissive: '#38bdf8',
    emissiveIntensity: 1.9,
    roughness: 0.12,
    metalness: 0.25,
  });

  // 1 & 2. Slim armored greaves / boots
  const bootGeo = new THREE.CapsuleGeometry(0.14, 0.42, 4, 8);
  const leftBoot = new THREE.Mesh(bootGeo, cobaltMat);
  leftBoot.position.set(-0.19, 0.34, 0);
  leftBoot.castShadow = true;
  const rightBoot = new THREE.Mesh(bootGeo, cobaltMat);
  rightBoot.position.set(0.19, 0.34, 0);
  rightBoot.castShadow = true;

  // 3. Layered pearl-white & cobalt battle coat / skirt
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.64, 0.92, 12, 1, false),
    pearlMat,
  );
  skirt.position.y = 0.86;
  skirt.castShadow = true;

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.35, 0.76, 12),
    cobaltMat,
  );
  torso.position.y = 1.32;
  torso.castShadow = true;

  // 4. Brushed silver shoulder pauldrons & collar
  const pauldronGeo = new THREE.SphereGeometry(0.2, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6);
  const leftPauldron = new THREE.Mesh(pauldronGeo, silverMat);
  leftPauldron.position.set(-0.42, 1.56, 0);
  leftPauldron.rotation.z = 0.35;
  const rightPauldron = new THREE.Mesh(pauldronGeo, silverMat);
  rightPauldron.position.set(0.42, 1.56, 0);
  rightPauldron.rotation.z = -0.35;

  // 5. Luminous azure Binding Energy chest emblem
  const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), azureGlowMat);
  coreGem.position.set(0, 1.44, -0.32);

  // 6 & 7. Articulated arms with silver gauntlets
  const armGeo = new THREE.CapsuleGeometry(0.1, 0.48, 4, 8);
  armGeo.translate(0, -0.24, 0);
  const leftArm = new THREE.Mesh(armGeo, pearlMat);
  leftArm.position.set(-0.44, 1.54, 0);
  leftArm.rotation.set(-0.22, 0, 0.28);
  leftArm.castShadow = true;

  const rightArm = new THREE.Mesh(armGeo, pearlMat);
  rightArm.position.set(0.44, 1.54, 0);
  rightArm.rotation.set(-0.22, 0, -0.28);
  rightArm.castShadow = true;

  // 8. Head + flowing silver-azure hair & circlet
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), pearlMat);
  head.position.y = 1.94;
  head.castShadow = true;

  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), hairMat);
  hairCrown.position.set(0, 1.97, 0.03);

  const hairTail = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.15, 8), hairMat);
  hairTail.position.set(0, 1.46, 0.34);
  hairTail.rotation.x = 0.36;
  hairTail.castShadow = true;

  const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 8, 20), silverMat);
  circlet.rotation.x = Math.PI / 2 - 0.14;
  circlet.position.set(0, 2.04, -0.02);

  // 9 & 10. Twin flowing azure wind-ribbons
  const ribbonGeo = new THREE.BoxGeometry(0.14, 0.04, 1.35);
  ribbonGeo.translate(0, 0, 0.65);
  const ribbonL = new THREE.Mesh(ribbonGeo, azureGlowMat);
  ribbonL.position.set(-0.34, 1.52, 0.15);
  const ribbonR = new THREE.Mesh(ribbonGeo, azureGlowMat);
  ribbonR.position.set(0.34, 1.52, 0.15);

  // 11. Floating atomic halo ring behind Zephyra's shoulders
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.045, 10, 32), azureGlowMat);
  haloRing.position.set(0, 1.68, 0.42);

  // 12. Ground azure arena ring + contact shadow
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

  // Subtle azure personal point light so Zephyra reads vividly across the Colosseum floor
  const auraLight = new THREE.PointLight('#60d4ff', 10, 22, 1.6);
  auraLight.position.set(0, 1.7, 0);

  bodyPivot.add(
    leftBoot,
    rightBoot,
    skirt,
    torso,
    leftPauldron,
    rightPauldron,
    coreGem,
    leftArm,
    rightArm,
    head,
    hairCrown,
    hairTail,
    circlet,
    ribbonL,
    ribbonR,
    haloRing,
    auraLight,
  );

  // Scale slightly heroic (1.12x) so she reads clearly from across the grand arena
  bodyPivot.scale.setScalar(1.12);

  root.add(bodyPivot, footAura, createContactShadow(1.15, textures.contactShadow, 0.48));

  return {
    root,
    bodyPivot,
    leftArm,
    rightArm,
    haloRing,
    footAura,
    footAuraMat,
    coreGem,
    ribbonL,
    ribbonR,
  };
}

/**
 * Central Battle Colosseum (0, 0) — Grand Convergence Amphitheater
 * Houses Zephyra on the arena floor, triggers a massive Hydrogen Fusion Explosion
 * whenever Dante collides with her, and connects the 4 grand regional highways.
 */
export function buildColosseum(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): ColosseumBuildResult {
  const group = new THREE.Group();
  group.name = 'BattleColosseum';

  const landmark = new THREE.Group();
  landmark.name = 'ConvergenceArenaStructure';
  const baseY = groundHeightAt(0, 0);
  landmark.position.set(0, baseY, 0);

  // Materials with strong PBR roughness/metalness contrast
  const stoneMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.1,
      color: '#e6d8be',
      roughness: 0.84,
      metalness: 0.04,
    }),
    painterly,
  );

  const sandFloorMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.06,
      color: '#dec392',
      roughness: 0.92,
      metalness: 0.02,
    }),
    painterly,
  );

  const slateMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#343b4a',
      roughness: 0.48,
      metalness: 0.36,
    }),
    painterly,
  );

  const goldMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#e9b752',
      emissive: '#8f4d10',
      emissiveIntensity: 0.28,
      roughness: 0.24,
      metalness: 0.88,
    }),
    painterly,
  );

  const azureMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#7ed5fa',
      emissive: '#1e6e9e',
      emissiveIntensity: 0.38,
      roughness: 0.2,
      metalness: 0.8,
    }),
    painterly,
  );

  // 1. Compacted Circular Arena Battle Floor (r = 39m) + inlaid combat rings
  const arenaFloor = new THREE.Mesh(new THREE.CylinderGeometry(39.5, 41, 0.7, 56), sandFloorMat);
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

  const outerCombatRing = new THREE.Mesh(new THREE.RingGeometry(31.5, 32.8, 64), goldInlayMat);
  outerCombatRing.rotation.x = -Math.PI / 2;
  outerCombatRing.position.y = 0.23;
  landmark.add(outerCombatRing);

  const innerCombatRing = new THREE.Mesh(new THREE.RingGeometry(11.8, 12.6, 48), azureInlayMat);
  innerCombatRing.rotation.x = -Math.PI / 2;
  innerCombatRing.position.y = 0.23;
  landmark.add(innerCombatRing);

  const centerEmblem = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.3, 32), goldInlayMat);
  centerEmblem.rotation.x = -Math.PI / 2;
  centerEmblem.position.y = 0.24;
  landmark.add(centerEmblem);

  // 2. Four Curved Grandstand Quadrants (leaving 4 open cardinal gateways at N, S, E, W!)
  // Cardinal openings sit at angles 0, PI/2, PI, 3PI/2 with ±0.22 rad clear width (~17m wide gates)
  const gateHalfAngle = 0.22;
  const quadSpan = Math.PI / 2 - gateHalfAngle * 2;

  const tiers = [
    { innerR: 39.5, outerR: 46.5, h: 4.5, y: 0, mat: slateMat },
    { innerR: 45.8, outerR: 53.0, h: 9.8, y: 0, mat: stoneMat },
    { innerR: 52.2, outerR: 59.8, h: 16.5, y: 0, mat: stoneMat },
    { innerR: 58.6, outerR: 62.2, h: 22.8, y: 0, mat: slateMat },
  ];

  // Helper to extrude a curved ring-sector wedge cleanly
  const buildArcWedge = (
    innerR: number,
    outerR: number,
    startA: number,
    endA: number,
    height: number,
    segs = 14,
  ) => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, startA, endA, false);
    shape.absarc(0, 0, innerR, endA, startA, true);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: 0.28,
      bevelSize: 0.22,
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

    // Add curved perimeter colliders along the solid grandstand arcs (never blocking the 4 gates)
    for (let c = 0; c < 4; c++) {
      const a = startA + ((c + 0.5) / 4) * quadSpan;
      const cx = Math.cos(a) * 51.0;
      const cz = -Math.sin(a) * 51.0; // ExtrudeGeometry rotateX(-PI/2) maps +Y shape to -Z world
      colliders.addCylinder(cx, cz, 11.2, baseY, 24);
    }
  }

  // 3. Instanced Colonnade of 64 Fluted Limestone Pillars + Upper Gallery Ring
  const pillarGeo = new THREE.CylinderGeometry(0.85, 1.05, 13.5, 10);
  const pillarCount = 64;
  const pillars = new THREE.InstancedMesh(pillarGeo, stoneMat, pillarCount);
  pillars.castShadow = true;
  pillars.receiveShadow = true;

  const dummy = new THREE.Object3D();
  let pIdx = 0;
  for (let i = 0; i < pillarCount; i++) {
    const a = (i / pillarCount) * Math.PI * 2;
    // Skip exact center of the 4 cardinal gates
    const modQuarter = ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    const nearGate = modQuarter < 0.16 || modQuarter > Math.PI / 2 - 0.16;
    if (nearGate) {
      dummy.position.set(0, -50, 0);
      dummy.scale.setScalar(0.001);
    } else {
      dummy.position.set(Math.cos(a) * 60.4, 23.0, Math.sin(a) * 60.4);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.setScalar(1);
    }
    dummy.updateMatrix();
    pillars.setMatrixAt(pIdx++, dummy.matrix);
  }
  pillars.instanceMatrix.needsUpdate = true;
  pillars.computeBoundingSphere();
  landmark.add(pillars);

  // Monumental Upper Cornice Ring crowning the entire amphitheater (continuous overhead arch ring!)
  const upperCornice = new THREE.Mesh(new THREE.TorusGeometry(60.4, 1.55, 12, 72), stoneMat);
  upperCornice.rotation.x = Math.PI / 2;
  upperCornice.position.y = 30.2;
  upperCornice.castShadow = true;
  landmark.add(upperCornice);

  const goldCrownTrim = new THREE.Mesh(new THREE.TorusGeometry(59.8, 0.42, 10, 72), goldMat);
  goldCrownTrim.rotation.x = Math.PI / 2;
  goldCrownTrim.position.y = 31.8;
  landmark.add(goldCrownTrim);

  // 4. Four Cardinal Arch Gateways (N, S, E, W) + Four Elemental Pillar Towers at Diagonals
  const cardinalAngles = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
  for (const ang of cardinalAngles) {
    const gate = new THREE.Group();
    const gx = Math.cos(ang) * 51.5;
    const gz = Math.sin(ang) * 51.5;
    gate.position.set(gx, 0, gz);
    gate.rotation.y = -ang + Math.PI / 2;

    const jamGeo = new THREE.BoxGeometry(3.6, 22.5, 16.5);
    const leftJam = new THREE.Mesh(jamGeo, stoneMat);
    leftJam.position.set(-10.2, 11.2, 0);
    leftJam.castShadow = true;
    leftJam.receiveShadow = true;

    const rightJam = new THREE.Mesh(jamGeo, stoneMat);
    rightJam.position.set(10.2, 11.2, 0);
    rightJam.castShadow = true;
    rightJam.receiveShadow = true;

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(25.2, 3.8, 17.5), slateMat);
    lintel.position.set(0, 22.8, 0);
    lintel.castShadow = true;

    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(2.0, 0), goldMat);
    crest.scale.set(0.8, 1.4, 0.8);
    crest.position.set(0, 27.2, 0);

    gate.add(leftJam, rightJam, lintel, crest);
    landmark.add(gate);
  }

  // Four Elemental Pillar Banner Towers + Brazier Flames at the 4 diagonals
  const pillarTowers = [
    { angle: -Math.PI * 0.25, color: '#d9a441' }, // Citadel NE
    { angle: Math.PI * 0.25, color: '#f06436' }, // Hive SE
    { angle: Math.PI * 0.75, color: '#2ec4b6' }, // Collective SW
    { angle: -Math.PI * 0.75, color: '#6cb8f5' }, // Air NW
  ];

  const brazierOrbs: THREE.Mesh[] = [];
  for (const pt of pillarTowers) {
    const tx = Math.cos(pt.angle) * 60.4;
    const tz = Math.sin(pt.angle) * 60.4;
    const tower = new THREE.Group();
    tower.position.set(tx, 22.5, tz);
    tower.rotation.y = -pt.angle;

    const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 12.5, 6), slateMat);
    spireBase.position.y = 6.2;
    spireBase.castShadow = true;

    const flameMat = new THREE.MeshStandardMaterial({
      color: pt.color,
      emissive: pt.color,
      emissiveIntensity: 1.65,
      roughness: 0.2,
      metalness: 0.3,
    });
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 1), flameMat);
    orb.position.y = 14.5;
    brazierOrbs.push(orb);

    const bannerMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({
        color: pt.color,
        roughness: 0.65,
        metalness: 0.15,
        side: THREE.DoubleSide,
      }),
      painterly,
    );
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 11.0), bannerMat);
    banner.position.set(-4.2, -3.5, 0);
    banner.rotation.y = Math.PI / 2;

    tower.add(spireBase, orb, banner);
    landmark.add(tower);
  }

  // 5. Suspended Golden-Azure Convergence Halo high above the arena sky (y = 42m)
  const skyHalo = new THREE.Group();
  skyHalo.position.set(0, 44, 0);
  const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(24, 0.36, 10, 64), goldMat);
  haloOuter.rotation.x = Math.PI / 2;
  const haloInner = new THREE.Mesh(new THREE.TorusGeometry(17, 0.26, 10, 56), azureMat);
  haloInner.rotation.x = Math.PI / 2;
  skyHalo.add(haloOuter, haloInner);
  landmark.add(skyHalo);

  // 6. Colosseum Outer Ring Boulevard (r = 74m) + Four Grand Regional Highways to the 4 Capitals
  const highwayTex = createStreetTexture('#5a606c', '#d8ccb2', '#f2c15a');
  const highwayMat = createRoadMaterial(highwayTex, '#a87c2a', 0.74, 0.12);

  const ringPts = sampleRingPoints(0, 0, 74, 72);
  const ringRoad = new THREE.Mesh(
    buildRoadRibbonGeometry({ points: ringPts, width: 13, closed: true }),
    highwayMat,
  );
  ringRoad.receiveShadow = true;
  group.add(ringRoad);

  const lampPositions: Array<{ x: number; z: number }> = [];
  for (const dir of pillarTowers) {
    const hwyPts = sampleRadialPoints(0, 0, dir.angle, 74, 310, 40);
    const hwyMesh = new THREE.Mesh(
      buildRoadRibbonGeometry({ points: hwyPts, width: 13 }),
      highwayMat,
    );
    hwyMesh.receiveShadow = true;
    group.add(hwyMesh);

    const gemMat = new THREE.MeshStandardMaterial({
      color: dir.color,
      emissive: dir.color,
      emissiveIntensity: 1.0,
      roughness: 0.2,
      metalness: 0.5,
    });

    for (const dist of [135, 245]) {
      const wx = Math.cos(dir.angle) * dist;
      const wz = Math.sin(dir.angle) * dist;
      const wy = groundHeightAt(wx, wz);

      const gate = new THREE.Group();
      gate.position.set(wx, wy, wz);
      gate.rotation.y = -dir.angle + Math.PI / 2;

      const pillarGeoGate = new THREE.BoxGeometry(1.8, 10.5, 1.8);
      const leftP = new THREE.Mesh(pillarGeoGate, stoneMat);
      leftP.position.set(-7.6, 5.0, 0);
      leftP.castShadow = true;
      const rightP = new THREE.Mesh(pillarGeoGate, stoneMat);
      rightP.position.set(7.6, 5.0, 0);
      rightP.castShadow = true;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(18.2, 1.4, 2.2), slateMat);
      lintel.position.set(0, 10.6, 0);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), gemMat);
      gem.position.set(0, 12.4, 0);

      gate.add(leftP, rightP, lintel, gem, createContactShadow(9.0, textures.contactShadow, 0.3));
      group.add(gate);
    }

    const perpX = -Math.sin(dir.angle) * 8.4;
    const perpZ = Math.cos(dir.angle) * 8.4;
    for (let r = 88; r <= 290; r += 36) {
      const bx = Math.cos(dir.angle) * r;
      const bz = Math.sin(dir.angle) * r;
      lampPositions.push({ x: bx + perpX, z: bz + perpZ });
      lampPositions.push({ x: bx - perpX, z: bz - perpZ });
    }
  }
  group.add(buildInstancedStreetLamps(lampPositions, '#3e4654', '#ffe29c', 7.2));

  // 7. Zephyra placed inside the Colosseum Arena
  const zephyraBuild = buildZephyraModel(textures, painterly);
  const arenaFloorY = baseY + 0.22;
  const zephyraPos = new THREE.Vector3(0, arenaFloorY, -8);
  zephyraBuild.root.position.copy(zephyraPos);
  group.add(zephyraBuild.root);

  // 8. Multi-Layer Procedural Hydrogen Fusion Explosion VFX Rig (pre-allocated, zero GC)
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

  const burstLight = new THREE.PointLight('#fff0c2', 0, 140, 1.35);
  burstLight.position.set(0, 3.0, 0);

  // 280-particle radial plasma burst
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

  // Explosion & Zephyra runtime state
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
    zephyra: zephyraBuild.root,
    update: (dt, elapsed, playerPos, ridingBike, inCavern) => {
      const safeDt = Math.min(dt, 0.05);
      result.fusionTriggered = false;
      result.flashIntensity = 0;
      result.knockbackX = 0;
      result.knockbackZ = 0;

      // Animate Colosseum floating crown & elemental braziers
      skyHalo.rotation.y = elapsed * 0.16;
      skyHalo.position.y = 44 + Math.sin(elapsed * 1.1) * 0.8;
      haloInner.rotation.z = Math.sin(elapsed * 0.5) * 0.22;
      for (let i = 0; i < brazierOrbs.length; i++) {
        brazierOrbs[i].rotation.y = elapsed * 0.9 + i;
        brazierOrbs[i].position.y = 14.5 + Math.sin(elapsed * 2.2 + i * 1.4) * 0.45;
      }

      // Animate Zephyra gliding gracefully in a poised battle figure-8 inside the arena
      const orbitT = elapsed * 0.42;
      const zx = Math.sin(orbitT) * 10.5;
      const zz = -6.0 + Math.sin(orbitT * 2) * 5.2;
      zephyraPos.set(zx, arenaFloorY, zz);
      zephyraBuild.root.position.copy(zephyraPos);

      // Face toward Dante when he is inside or near the Colosseum
      const dxP = playerPos.x - zx;
      const dzP = playerPos.z - zz;
      const distPlayer = Math.hypot(dxP, dzP);
      const desiredYaw =
        !inCavern && distPlayer < 65
          ? Math.atan2(-dxP, -dzP)
          : Math.atan2(-Math.cos(orbitT), -Math.cos(orbitT * 2));
      const dYaw = Math.atan2(
        Math.sin(desiredYaw - zephyraYaw),
        Math.cos(desiredYaw - zephyraYaw),
      );
      zephyraYaw += dYaw * (1 - Math.exp(-5.5 * safeDt));
      zephyraBuild.root.rotation.y = zephyraYaw;

      // Levitation hover bob, atomic halo spin, ribbons & recoil reaction
      if (zephyraRecoilTimer > 0) {
        zephyraRecoilTimer = Math.max(0, zephyraRecoilTimer - safeDt);
      }
      const hoverLift = 0.28 + Math.sin(elapsed * 2.6) * 0.14 + zephyraRecoilTimer * 0.55;
      zephyraBuild.bodyPivot.position.y = hoverLift;
      zephyraBuild.haloRing.rotation.z = elapsed * (1.2 + zephyraRecoilTimer * 4.5);
      zephyraBuild.coreGem.rotation.y = elapsed * 2.4;
      zephyraBuild.leftArm.rotation.x = -0.25 + Math.sin(elapsed * 2.4) * 0.12 - zephyraRecoilTimer * 0.9;
      zephyraBuild.rightArm.rotation.x = -0.25 - Math.sin(elapsed * 2.4) * 0.12 - zephyraRecoilTimer * 0.9;
      zephyraBuild.ribbonL.rotation.x = -0.22 + Math.sin(elapsed * 4.8) * 0.18;
      zephyraBuild.ribbonR.rotation.x = -0.22 + Math.cos(elapsed * 4.8) * 0.18;

      const auraPulse = 1 + Math.sin(elapsed * 3.4) * 0.08 + zephyraRecoilTimer * 0.45;
      zephyraBuild.footAura.scale.set(auraPulse, auraPulse, 1);
      zephyraBuild.footAuraMat.opacity = clamp(0.45 + Math.sin(elapsed * 3.4) * 0.12 + zephyraRecoilTimer * 0.35, 0.2, 0.95);

      // Dante × Zephyra Collision Check -> Hydrogen Fusion Explosion!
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
          result.knockbackX = (distPlayer > 0.05 ? dxP * invDist : 0) * 26;
          result.knockbackZ = (distPlayer > 0.05 ? dzP * invDist : 1) * 26;
        }
      }

      // Advance active Hydrogen Fusion Explosion VFX
      if (explosionAge < explosionDuration) {
        explosionAge += safeDt;
        const t = clamp(explosionAge / explosionDuration, 0, 1);
        const fast = 1 - Math.pow(1 - t, 3);

        // White-gold inner fusion sphere
        const coreScale = 0.8 + fast * 16.5;
        coreSphere.scale.setScalar(coreScale);
        coreMat.opacity = clamp((1 - t * 1.45) * 0.95, 0, 1);

        // Outer amber-azure plasma fireball
        const plasmaScale = 1.4 + fast * 25.0;
        plasmaSphere.scale.setScalar(plasmaScale);
        plasmaSphere.rotation.y += safeDt * 2.8;
        plasmaSphere.rotation.x += safeDt * 1.6;
        plasmaMat.opacity = clamp((1 - t) * 0.72, 0, 0.8);
        plasmaMat.color.setHSL(0.08 + t * 0.48, 0.95, 0.6);

        // Dual expanding shockwave rings
        const ringScale = 1.2 + Math.pow(t, 0.65) * 44.0;
        shockRing.scale.set(ringScale, ringScale, 1.4 + t * 2.0);
        shockRingMat.opacity = clamp((1 - t) * 0.9, 0, 1);

        const vertScale = 1.0 + Math.pow(t, 0.72) * 34.0;
        verticalRing.scale.setScalar(vertScale);
        verticalRing.rotation.y += safeDt * 2.2;
        verticalRingMat.opacity = clamp((1 - t * 1.1) * 0.85, 0, 1);

        // Dynamic explosion light flash
        const flash = Math.pow(1 - t, 2.4);
        burstLight.intensity = flash * 320;
        result.flashIntensity = flash;

        // Advect 280 radial plasma particles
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
        burstMat.size = 3.2 - t * 1.6;

        if (explosionAge >= explosionDuration) {
          explosionGroup.visible = false;
          burstLight.intensity = 0;
        }
      }

      return result;
    },
  };
}
