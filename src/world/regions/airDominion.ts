import * as THREE from 'three';
import { ColliderRegistry } from '../colliders';
import { mulberry32 } from '../noise';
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
import { RegionBuildResult } from './genesisSeam';

const CX = -380;
const CZ = -380;

/**
 * Air Dominion (-380, -380) — Air / Quantum (10x High Alabaster Plateau Metropolis)
 * Features:
 * - 3 concentric Alabaster Quantum Skyways + 4 radial wind-avenues + cliff ascent highway
 * - Archetype A: 7-part Quantum Resonance Pavilions
 * - Archetype B: Superposition Ring Observatories (twin pylons suspending rotating dual quantum rings)
 * - Archetype C: Wind-Harp Turbine Spires (aerodynamic vertical-axis wind sails + harmonic strings)
 * - 18 Floating Perimeter Sky-Isles + 86m Entanglement Spire + 210 alpine pines
 */
export function buildAirDominion(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): RegionBuildResult {
  const group = new THREE.Group();
  group.name = 'AirDominion';
  const rand = mulberry32(9091);

  const alabasterMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.alabaster,
      bumpMap: textures.stoneBump,
      bumpScale: 0.08,
      color: '#f2f1ec',
      roughness: 0.72,
      metalness: 0.08,
    }),
    painterly,
  );

  const skySlateMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#5a7694',
      roughness: 0.46,
      metalness: 0.34,
    }),
    painterly,
  );

  const silverGoldMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#e5d4a1',
      roughness: 0.2,
      metalness: 0.88,
    }),
    painterly,
  );

  const quantumMat = new THREE.MeshStandardMaterial({
    color: '#b8e3ff',
    emissive: '#4fa8f5',
    emissiveIntensity: 1.6,
    roughness: 0.12,
    metalness: 0.3,
  });

  // --- 1. ALABASTER QUANTUM SKYWAY STREETS ---
  const streetTex = createStreetTexture('#e6e5de', '#5a7694', '#6cb8f5');
  const streetMat = createRoadMaterial(streetTex, '#2b7cc4', 0.66, 0.16);

  const ringRadii = [60, 114, 158];
  const lampPositions: Array<{ x: number; z: number }> = [];

  for (const r of ringRadii) {
    const pts = sampleRingPoints(CX, CZ, r, 72);
    const road = new THREE.Mesh(
      buildRoadRibbonGeometry({ points: pts, width: 12, closed: true }),
      streetMat,
    );
    road.receiveShadow = true;
    group.add(road);

    const lampCount = Math.floor(r / 8);
    for (let i = 0; i < lampCount; i++) {
      const a = (i / lampCount) * Math.PI * 2;
      lampPositions.push({ x: CX + Math.cos(a) * (r + 7.5), z: CZ + Math.sin(a) * (r + 7.5) });
    }
  }

  // 4 Radial Wind-Avenues (+ SE Grand Ascent Highway descending to Genesis Seam!)
  const radAngles = [Math.PI * 0.25, -Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.75];
  for (const a of radAngles) {
    const rEnd = a === Math.PI * 0.25 ? 275 : 165;
    const pts = sampleRadialPoints(CX, CZ, a, 34, rEnd, 36);
    const ave = new THREE.Mesh(buildRoadRibbonGeometry({ points: pts, width: 13.5 }), streetMat);
    ave.receiveShadow = true;
    group.add(ave);
  }
  group.add(buildInstancedStreetLamps(lampPositions, '#5a7694', '#8fd6ff', 7.0));

  // --- 2. ARCHETYPE A: 7-PART QUANTUM RESONANCE PAVILION ---
  const createAirPavilion = (scale: number): THREE.Group => {
    const pav = new THREE.Group();
    const r = 5.4 * scale;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.32, 4.6, 8), alabasterMat);
    base.position.y = -0.8;
    base.castShadow = true;
    base.receiveShadow = true;
    pav.add(base);

    const colGeo = new THREE.CylinderGeometry(0.32 * scale, 0.4 * scale, 7.6 * scale, 8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const col = new THREE.Mesh(colGeo, alabasterMat);
      col.position.set(Math.cos(a) * r * 0.82, 1.5 + 3.8 * scale, Math.sin(a) * r * 0.82);
      col.castShadow = true;
      pav.add(col);
    }

    const cornice = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, 0.28 * scale, 8, 16), silverGoldMat);
    cornice.rotation.x = Math.PI / 2;
    cornice.position.y = 1.5 + 7.6 * scale;
    pav.add(cornice);

    const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.34, 3.2 * scale, 8), skySlateMat);
    lowerRoof.position.y = 1.5 + 9.0 * scale;
    lowerRoof.castShadow = true;
    pav.add(lowerRoof);

    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(r * 0.72, 3.6 * scale, 8), alabasterMat);
    upperRoof.position.y = 1.5 + 11.6 * scale;
    pav.add(upperRoof);

    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(1.1 * scale, 0), quantumMat);
    prism.position.y = 1.5 + 4.2 * scale;
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 3.8 * scale, 6), silverGoldMat);
    finial.position.y = 1.5 + 14.8 * scale;
    pav.add(prism, finial);

    pav.add(createContactShadow(r * 1.25, textures.contactShadow, 0.34));
    return pav;
  };

  // --- 3. ARCHETYPE B: SUPERPOSITION RING OBSERVATORY ---
  const superRings: THREE.Mesh[] = [];
  const createRingObservatory = (scale: number): THREE.Group => {
    const obs = new THREE.Group();
    const s = scale;

    const dais = new THREE.Mesh(new THREE.CylinderGeometry(7.2 * s, 8.2 * s, 3.4, 16), alabasterMat);
    dais.position.y = -0.3;
    dais.receiveShadow = true;
    obs.add(dais);

    // Twin soaring ivory framing pylons
    for (const sx of [-5.2 * s, 5.2 * s]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.5 * s, 21 * s, 2.2 * s), alabasterMat);
      pylon.position.set(sx, 1.4 + 10.5 * s, 0);
      pylon.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.45 * s, 21.6 * s, 2.5 * s), silverGoldMat);
      trim.position.set(sx, 1.4 + 10.5 * s, 0);
      obs.add(pylon, trim);
    }

    const qRing = new THREE.Mesh(new THREE.TorusGeometry(4.2 * s, 0.32 * s, 10, 28), quantumMat);
    qRing.position.y = 1.4 + 13.5 * s;
    obs.add(qRing);
    superRings.push(qRing);

    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(1.5 * s, 0), silverGoldMat);
    coreGem.position.y = 1.4 + 13.5 * s;
    obs.add(coreGem);

    return obs;
  };

  // --- 4. ARCHETYPE C: WIND-HARP TURBINE SPIRE ---
  const windSails: THREE.Group[] = [];
  const createWindHarpTower = (scale: number): THREE.Group => {
    const tower = new THREE.Group();
    const h = 30 * scale;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.4 * scale, 4.8 * scale, 5.2, 8), skySlateMat);
    base.position.y = 0.0;
    tower.add(base);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.65 * scale, 1.4 * scale, h, 8), alabasterMat);
    mast.position.y = 2.6 + h * 0.5;
    mast.castShadow = true;
    tower.add(mast);

    // Animated vertical-axis wind-harp sail assembly
    const sailGroup = new THREE.Group();
    sailGroup.position.y = 2.6 + h * 0.62;
    const bladeGeo = new THREE.BoxGeometry(0.28 * scale, 12.5 * scale, 2.4 * scale);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, alabasterMat);
      blade.position.set(Math.cos(a) * 3.4 * scale, 0, Math.sin(a) * 3.4 * scale);
      blade.rotation.y = -a + 0.35;
      blade.castShadow = true;
      sailGroup.add(blade);
    }
    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(3.4 * scale, 0.16, 8, 24), silverGoldMat);
    goldRing.rotation.x = Math.PI / 2;
    sailGroup.add(goldRing);
    tower.add(sailGroup);
    windSails.push(sailGroup);

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.2 * scale, 0), quantumMat);
    beacon.position.y = 2.6 + h + 1.4;
    tower.add(beacon);

    return tower;
  };

  // Populate the expansive 340m high alabaster plateau with quantum districts
  const plateauRings = [
    { radius: 86, count: 16 },
    { radius: 136, count: 22 },
  ];

  for (const ring of plateauRings) {
    for (let i = 0; i < ring.count; i++) {
      const angle = (i / ring.count) * Math.PI * 2 + ring.radius * 0.02;
      let nearRoad = false;
      for (const ra of radAngles) {
        if (Math.abs(Math.atan2(Math.sin(angle - ra), Math.cos(angle - ra))) < 0.15) nearRoad = true;
      }
      if (nearRoad) continue;

      const rr = ring.radius + (rand() - 0.5) * 12;
      const px = CX + Math.cos(angle) * rr;
      const pz = CZ + Math.sin(angle) * rr;
      const py = groundHeightAt(px, pz);
      if (py < 36) continue;

      const pick = (i + Math.floor(ring.radius)) % 5;
      if (pick === 0) {
        const obs = createRingObservatory(0.9 + rand() * 0.32);
        obs.position.set(px, py, pz);
        obs.rotation.y = -angle;
        group.add(obs);
        colliders.addCylinder(px, pz, 7.2, py, 24);
      } else if (pick === 2) {
        const harp = createWindHarpTower(0.85 + rand() * 0.45);
        harp.position.set(px, py, pz);
        group.add(harp);
        colliders.addCylinder(px, pz, 4.2, py, 34);
      } else {
        const sc = 0.85 + rand() * 0.35;
        const pav = createAirPavilion(sc);
        pav.position.set(px, py, pz);
        pav.rotation.y = angle;
        group.add(pav);
        colliders.addCylinder(px, pz, 5.4 * sc, py, 16 * sc);
      }
    }
  }

  // --- 5. 18 FLOATING PERIMETER SKY-ISLES RINGING THE PLATEAU CLIFF ---
  const floatingIslands: { mesh: THREE.Group; baseY: number; phase: number }[] = [];
  const turfMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#8ab87a', roughness: 0.85, metalness: 0.02 }),
    painterly,
  );

  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + 0.12;
    const dist = 205 + (i % 3) * 28;
    const ix = CX + Math.cos(angle) * dist;
    const iz = CZ + Math.sin(angle) * dist;
    const iy = 48 + (i % 4) * 11;

    const island = new THREE.Group();
    const s = 1.0 + (i % 3) * 0.42;
    const underside = new THREE.Mesh(new THREE.ConeGeometry(8.5 * s, 14 * s, 7), alabasterMat);
    underside.rotation.x = Math.PI;
    underside.position.y = -7 * s;
    underside.castShadow = true;
    island.add(underside);

    const turfCap = new THREE.Mesh(new THREE.CylinderGeometry(8.3 * s, 8.5 * s, 1.4, 7), turfMat);
    turfCap.position.y = 0.7;
    island.add(turfCap);

    const harp = new THREE.Mesh(new THREE.BoxGeometry(1.2, 12.5 * s, 1.2), skySlateMat);
    harp.position.y = 6.8 * s;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.4 * s, 0), quantumMat);
    crystal.position.y = 14.5 * s;
    island.add(harp, crystal);

    island.position.set(ix, iy, iz);
    group.add(island);
    floatingIslands.push({ mesh: island, baseY: iy, phase: i * 0.72 });
  }

  // --- 6. SOARING HERO LANDMARK: THE ENTANGLEMENT SPIRE (86m TALL) ---
  const landmark = new THREE.Group();
  landmark.name = 'TheEntanglementSpire';
  const platY = groundHeightAt(CX, CZ);
  landmark.position.set(CX, platY, CZ);

  const sanctuaryBase = new THREE.Mesh(new THREE.CylinderGeometry(30, 34, 4.0, 28), alabasterMat);
  sanctuaryBase.position.y = 0.5;
  sanctuaryBase.receiveShadow = true;
  landmark.add(sanctuaryBase);

  const compassBand = new THREE.Mesh(new THREE.CylinderGeometry(22, 23.5, 1.8, 28), skySlateMat);
  compassBand.position.y = 3.0;
  landmark.add(compassBand);

  const buildHelixPoints = (phaseOffset: number): THREE.Vector3[] => {
    const pts: THREE.Vector3[] = [];
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * Math.PI * 3.4 + phaseOffset;
      const radius = 17.5 * (1 - t * 0.72) + Math.sin(t * Math.PI) * 3.2;
      const y = 3.4 + t * 80;
      pts.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
    }
    return pts;
  };

  const helixA = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(buildHelixPoints(0)), 72, 1.8, 8, false),
    alabasterMat,
  );
  helixA.castShadow = true;

  const helixB = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(buildHelixPoints(Math.PI)), 72, 1.8, 8, false),
    skySlateMat,
  );
  helixB.castShadow = true;

  const goldStrandA = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(buildHelixPoints(0.28)), 56, 0.45, 6, false),
    silverGoldMat,
  );
  const goldStrandB = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(buildHelixPoints(Math.PI + 0.28)), 56, 0.45, 6, false),
    silverGoldMat,
  );
  landmark.add(helixA, helixB, goldStrandA, goldStrandB);

  const quantumCrown = new THREE.Group();
  quantumCrown.position.y = 58;

  const phaseCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(7.2, 0), quantumMat);
  phaseCrystal.scale.set(0.78, 1.9, 0.78);
  quantumCrown.add(phaseCrystal);

  const qRingA = new THREE.Mesh(new THREE.TorusGeometry(14.5, 0.42, 10, 48), silverGoldMat);
  qRingA.rotation.x = Math.PI / 2.2;
  const qRingB = new THREE.Mesh(new THREE.TorusGeometry(19.0, 0.32, 10, 48), quantumMat);
  qRingB.rotation.y = Math.PI / 3;
  quantumCrown.add(qRingA, qRingB);

  const spireLight = new THREE.PointLight('#84ceff', 65, 165, 1.4);
  quantumCrown.add(spireLight);
  landmark.add(quantumCrown);
  colliders.addCylinder(CX, CZ, 19, platY, 82);
  group.add(landmark);

  // --- 7. 210 INSTANCED WIND-SWEPT ALPINE PINES ---
  const pineCount = 210;
  const pineTrunkGeo = new THREE.CylinderGeometry(0.26, 0.48, 3.8, 6);
  pineTrunkGeo.translate(0, 1.9, 0);
  const pineCrownGeo = new THREE.ConeGeometry(2.5, 7.2, 7);
  pineCrownGeo.translate(0, 6.0, 0);

  const pineTrunkMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#645446', roughness: 0.9, metalness: 0.0 }),
    painterly,
  );
  const pineCrownMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78, metalness: 0.02 }),
    painterly,
    0.32,
  );

  const pineTrunkInst = new THREE.InstancedMesh(pineTrunkGeo, pineTrunkMat, pineCount);
  const pineCrownInst = new THREE.InstancedMesh(pineCrownGeo, pineCrownMat, pineCount);
  pineTrunkInst.castShadow = true;
  pineCrownInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const pineColors = [
    new THREE.Color('#4a876c'),
    new THREE.Color('#5a9c7a'),
    new THREE.Color('#6ca879'),
  ];
  let placed = 0;
  for (let i = 0; i < 800 && placed < pineCount; i++) {
    const r = 42 + rand() * 130;
    if (Math.abs(r - 60) < 9 || Math.abs(r - 114) < 9 || Math.abs(r - 158) < 9) continue;
    const a = rand() * Math.PI * 2;
    const tx = CX + Math.cos(a) * r;
    const tz = CZ + Math.sin(a) * r;
    const ty = groundHeightAt(tx, tz);
    if (ty < 38.0) continue;

    const s = 0.8 + rand() * 0.52;
    dummy.position.set(tx, ty - 0.2, tz);
    dummy.rotation.set(0.06, rand() * Math.PI * 2, -0.08);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    pineTrunkInst.setMatrixAt(placed, dummy.matrix);
    pineCrownInst.setMatrixAt(placed, dummy.matrix);
    pineCrownInst.setColorAt(placed, pineColors[placed % pineColors.length]);
    placed++;
  }
  pineTrunkInst.count = placed;
  pineCrownInst.count = placed;
  pineTrunkInst.instanceMatrix.needsUpdate = true;
  pineCrownInst.instanceMatrix.needsUpdate = true;
  if (pineCrownInst.instanceColor) pineCrownInst.instanceColor.needsUpdate = true;
  pineTrunkInst.computeBoundingSphere();
  pineCrownInst.computeBoundingSphere();
  group.add(pineTrunkInst, pineCrownInst);

  return {
    group,
    landmark,
    update: (_dt, elapsed) => {
      quantumCrown.position.y = 58 + Math.sin(elapsed * 1.15) * 2.2;
      phaseCrystal.rotation.y = elapsed * 0.55;
      qRingA.rotation.z = elapsed * 0.48;
      qRingA.rotation.x = Math.PI / 2.2 + Math.sin(elapsed * 0.6) * 0.15;
      qRingB.rotation.y = -elapsed * 0.42;
      qRingB.rotation.z = elapsed * 0.32;

      for (let i = 0; i < superRings.length; i++) {
        superRings[i].rotation.y = elapsed * 0.95 + i;
        superRings[i].rotation.x = Math.sin(elapsed * 0.7 + i) * 0.5;
      }
      for (let i = 0; i < windSails.length; i++) {
        windSails[i].rotation.y = elapsed * (1.8 + (i % 3) * 0.35);
      }
      for (let i = 0; i < floatingIslands.length; i++) {
        const isl = floatingIslands[i];
        isl.mesh.position.y = isl.baseY + Math.sin(elapsed * 0.8 + isl.phase) * 2.1;
        isl.mesh.rotation.y += 0.001;
      }
    },
  };
}
