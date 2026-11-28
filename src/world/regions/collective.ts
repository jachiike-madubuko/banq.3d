import * as THREE from 'three';
import { StoryStateId } from '../../canon/wiki';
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
import { groundHeightAt, WATER_LEVEL } from '../terrain';
import { ProceduralTextures } from '../textures';
import { RegionBuildResult } from './genesisSeam';

const CX = -1150;
const CZ = 1150;
const DECK_Y = WATER_LEVEL + 1.8;

/**
 * Water Nation · The Collective (-1150, +1150) — Strict Water / Nanotech Tech-Separation
 * Canon landmarks & walk-in set-pieces:
 * - Expanded 680m Nanobot Sea & 82m Swarm Nexus (-1150, +1150)
 * - Water Hospital (-930, +1020): rounded pale-glass pavilion, warm recovery ward, Wai's glowing nano-scan bay, mist channels
 * - Rationed Water Markets & Metered Cisterns (-1030, +1310): reactive to S2/S3 Water Deprivation Conspiracy lockdown!
 * - Cadet Corps & Police HQ (-1340, +1120): civic-brutalist teal-concrete fortress, 50m yard, walk-in drill hall, evidence vault & cell
 */
export function buildCollective(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): RegionBuildResult {
  const group = new THREE.Group();
  group.name = 'WaterNationTheCollective';
  const rand = mulberry32(7721);

  const pearlMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.pearlAlloy,
      bumpMap: textures.stoneBump,
      bumpScale: 0.06,
      color: '#dceced',
      roughness: 0.34,
      metalness: 0.52,
    }),
    painterly,
  );

  const paleGlassMat = new THREE.MeshStandardMaterial({
    color: '#d4f3f5',
    roughness: 0.12,
    metalness: 0.24,
    transparent: true,
    opacity: 0.5,
  });

  const deepTealMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#1b4f59',
      roughness: 0.58,
      metalness: 0.32,
    }),
    painterly,
  );

  const brutalTealConcreteMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.14,
      color: '#5b777d',
      roughness: 0.82,
      metalness: 0.12,
    }),
    painterly,
  );

  const chromeMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#b7dce0',
      roughness: 0.16,
      metalness: 0.9,
    }),
    painterly,
  );

  const nanoGlowMat = new THREE.MeshStandardMaterial({
    color: '#9bf5eb',
    emissive: '#2ec4b6',
    emissiveIntensity: 1.6,
    roughness: 0.14,
    metalness: 0.25,
  });

  const warmWardLightMat = new THREE.MeshStandardMaterial({
    color: '#fff2d8',
    emissive: '#f5cb86',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // =========================================================================
  // 1. ELEVATED PEARL HYDRO-CONCOURSE WATER STREETS (EXPANDED 4x SCALE)
  // =========================================================================
  const streetTex = createStreetTexture('#d3e6e8', '#1f5b66', '#2ec4b6');
  const streetMat = createRoadMaterial(streetTex, '#1a9e91', 0.42, 0.35);

  const ringRadii = [110, 215, 325];
  const lampPositions: Array<{ x: number; z: number; y?: number }> = [];

  for (const r of ringRadii) {
    const pts = sampleRingPoints(CX, CZ, r, 84);
    const waterRing = new THREE.Mesh(
      buildRoadRibbonGeometry({ points: pts, width: 13.5, minY: DECK_Y, yOffset: 0.2, closed: true }),
      streetMat,
    );
    waterRing.receiveShadow = true;
    group.add(waterRing);

    const lampCount = Math.floor(r / 13);
    for (let i = 0; i < lampCount; i++) {
      const a = (i / lampCount) * Math.PI * 2;
      const lx = CX + Math.cos(a) * (r + 8.0);
      const lz = CZ + Math.sin(a) * (r + 8.0);
      lampPositions.push({ x: lx, z: lz, y: Math.max(groundHeightAt(lx, lz), DECK_Y) });
    }
  }

  const radAngles = [
    -Math.PI * 0.25, // NE highway link to Neutral Center
    Math.PI * 0.08,
    Math.PI * 0.42,
    Math.PI * 0.75,
    -Math.PI * 0.92,
    -Math.PI * 0.58,
  ];
  for (const a of radAngles) {
    const rEnd = a === -Math.PI * 0.25 ? 465 : 355;
    const pts = sampleRadialPoints(CX, CZ, a, 46, rEnd, 42);
    const causeway = new THREE.Mesh(
      buildRoadRibbonGeometry({ points: pts, width: 13.5, minY: DECK_Y, yOffset: 0.2 }),
      streetMat,
    );
    causeway.receiveShadow = true;
    group.add(causeway);
  }
  group.add(buildInstancedStreetLamps(lampPositions, '#205963', '#52f0df', 6.4));

  // =========================================================================
  // 2. CANON DISTRICT A: WATER HOSPITAL & WAI'S NANO-SCANNING BAY (-930, +1020)
  // =========================================================================
  const hospital = new THREE.Group();
  hospital.name = 'WaterHospitalPavilion';
  const hospY = groundHeightAt(-930, 1020);
  hospital.position.set(-930, hospY, 1020);

  // Rounded serene courtyard terrace & reflecting mist channels
  const hospDeck = new THREE.Mesh(new THREE.CylinderGeometry(30, 32, 1.2, 40), pearlMat);
  hospDeck.position.y = -0.2;
  hospDeck.receiveShadow = true;
  hospital.add(hospDeck);

  const mistRing = new THREE.Mesh(new THREE.RingGeometry(23.5, 27.5, 40), nanoGlowMat);
  mistRing.rotation.x = -Math.PI / 2;
  mistRing.position.y = 0.44;
  hospital.add(mistRing);

  // Curved pale-glass translucent dome arches (wide open ground floor so player walks straight in!)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 11.0, 10), pearlMat);
    col.position.set(Math.cos(a) * 20.5, 5.8, Math.sin(a) * 20.5);
    col.castShadow = true;
    hospital.add(col);
  }
  const glassCanopy = new THREE.Mesh(
    new THREE.SphereGeometry(21.5, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
    paleGlassMat,
  );
  glassCanopy.position.y = 6.2;
  hospital.add(glassCanopy);

  // Warm Recovery Ward beds on the West half + Wai's Glowing Nano-Scanning Bay on the East half
  for (const bz of [-6.0, 0.0, 6.0]) {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 2.0), pearlMat);
    bed.position.set(-9.5, 0.9, bz);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 1.6), warmWardLightMat);
    pillow.position.set(-11.0, 1.45, bz);
    hospital.add(bed, pillow);
  }

  // Wai's Nano-Scanning Bay (central-east floating diagnostic torus rings over curved scanner bed)
  const scanBed = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.95, 2.4), chromeMat);
  scanBed.position.set(7.5, 0.95, 0);
  const scanRingA = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.16, 10, 32), nanoGlowMat);
  scanRingA.position.set(7.5, 3.6, 0);
  const scanRingB = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.12, 10, 28), chromeMat);
  scanRingB.position.set(7.5, 3.6, 0);
  const hospLight = new THREE.PointLight('#fff0d2', 26, 46, 1.5);
  hospLight.position.set(0, 9.0, 0);
  hospital.add(scanBed, scanRingA, scanRingB, hospLight);
  group.add(hospital);

  // =========================================================================
  // 3. CANON DISTRICT B: RATIONED WATER MARKETS & METERED CISTERNS (-1030, +1310)
  //    Story-State Reactive: S2/S3 Deprivation Lockdown Meters & Security Gates!
  // =========================================================================
  const markets = new THREE.Group();
  markets.name = 'WaterRationedMarkets';
  const mktY = groundHeightAt(-1030, 1310);
  markets.position.set(-1030, mktY, 1310);

  const mktPlaza = new THREE.Mesh(new THREE.CylinderGeometry(34, 36, 1.2, 32), pearlMat);
  mktPlaza.position.y = -0.2;
  mktPlaza.receiveShadow = true;
  markets.add(mktPlaza);

  const cisternMeterMat = new THREE.MeshStandardMaterial({
    color: '#9bf5eb',
    emissive: '#2ec4b6',
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });

  const lockdownBarriers: THREE.Mesh[] = [];
  const lockdownBarrierMat = new THREE.MeshStandardMaterial({
    color: '#ff6b4a',
    emissive: '#e83828',
    emissiveIntensity: 1.6,
    transparent: true,
    opacity: 0.72,
    roughness: 0.2,
  });

  // 4 Metered Public Water Cisterns + Surrounding Terraced Market Stalls
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const cx = Math.cos(a) * 14.5;
    const cz = Math.sin(a) * 14.5;

    const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.2, 6.2, 16), paleGlassMat);
    tank.position.set(cx, 3.5, cz);
    const coreWater = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.5, 5.2, 16), deepTealMat);
    coreWater.position.set(cx, 3.2, cz);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.0, 0.8, 16), chromeMat);
    cap.position.set(cx, 6.9, cz);
    const meterRing = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.24, 8, 28), cisternMeterMat);
    meterRing.rotation.x = Math.PI / 2;
    meterRing.position.set(cx, 2.4, cz);
    markets.add(tank, coreWater, cap, meterRing);

    // Rationing lockdown laser-grate cylinder (visible in S2 Aftermath & S3 Breach!)
    const lockGate = new THREE.Mesh(
      new THREE.CylinderGeometry(5.3, 5.3, 4.4, 12, 1, true),
      lockdownBarrierMat,
    );
    lockGate.position.set(cx, 2.6, cz);
    lockGate.visible = false;
    markets.add(lockGate);
    lockdownBarriers.push(lockGate);

    // Market stall canopy behind each cistern
    const sx = Math.cos(a) * 26.0;
    const sz = Math.sin(a) * 26.0;
    const stall = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.45, 5.0), pearlMat);
    stall.position.set(sx, 4.4, sz);
    stall.rotation.y = -a + Math.PI / 2;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.1, 1.6), deepTealMat);
    counter.position.set(sx, 0.9, sz);
    counter.rotation.y = -a + Math.PI / 2;
    markets.add(stall, counter);
  }
  group.add(markets);

  // =========================================================================
  // 4. CANON DISTRICT C: CADET CORPS & POLICE HQ (-1340, +1120)
  //    Brutalist Teal-Concrete Fortress, 50m Training Yard, Drill Hall, Evidence Vault & Holding Cell
  // =========================================================================
  const cadetHQ = new THREE.Group();
  cadetHQ.name = 'WaterCadetCorpsHQ';
  const cadY = groundHeightAt(-1340, 1120);
  cadetHQ.position.set(-1340, cadY, 1120);

  // Wide 50m open training yard concrete pad
  const yardPad = new THREE.Mesh(new THREE.BoxGeometry(66, 0.8, 66), brutalTealConcreteMat);
  yardPad.position.y = -0.1;
  yardPad.receiveShadow = true;
  cadetHQ.add(yardPad);

  // Brutalist HQ Fortress Main Block on the West edge (with open walk-in Drill Hall bay)
  const hqBack = new THREE.Mesh(new THREE.BoxGeometry(10, 18, 48), brutalTealConcreteMat);
  hqBack.position.set(-28, 9.0, 0);
  hqBack.castShadow = true;
  const hqRoof = new THREE.Mesh(new THREE.BoxGeometry(24, 1.8, 48), deepTealMat);
  hqRoof.position.set(-20, 18.2, 0);
  hqRoof.castShadow = true;
  cadetHQ.add(hqBack, hqRoof);

  for (const pz of [-21, -7, 7, 21]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(14, 18, 2.2), brutalTealConcreteMat);
    fin.position.set(-20, 9.0, pz);
    fin.castShadow = true;
    cadetHQ.add(fin);
  }

  // Evidence Vault (North Wing of HQ) with illuminated storage cabinets
  const vaultShelf = new THREE.Mesh(new THREE.BoxGeometry(12, 4.5, 2.4), chromeMat);
  vaultShelf.position.set(-18, 2.6, -15);
  const vaultTrim = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.35, 2.6), nanoGlowMat);
  vaultTrim.position.set(-18, 5.0, -15);
  cadetHQ.add(vaultShelf, vaultTrim);

  // Holding Cell Block (South Wing of HQ) with steel bars & bench
  for (let b = 0; b < 7; b++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 5.2, 6), chromeMat);
    bar.position.set(-12.5, 2.8, 10 + b * 1.4);
    cadetHQ.add(bar);
  }
  const cellBench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.65, 1.4), brutalTealConcreteMat);
  cellBench.position.set(-19, 0.65, 14.5);
  cadetHQ.add(cellBench);

  // Training Yard Obstacles (Hurdles & Brutalist Wall-Run Monoliths)
  for (const ox of [4, 14]) {
    const wallRun = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.2, 14), brutalTealConcreteMat);
    wallRun.position.set(ox, 2.8, -14);
    wallRun.castShadow = true;
    cadetHQ.add(wallRun);
  }
  group.add(cadetHQ);
  colliders.addCylinder(-1368, 1120, 10, cadY, 19);

  // =========================================================================
  // 5. AQUATIC HYDRO-DOMES, NANITE SPIRES & BIO-FILTRATION LABS
  // =========================================================================
  const createHydroDome = (scale: number): THREE.Group => {
    const dome = new THREE.Group();
    const r = 7.0 * scale;

    const piling = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.92, 14.0, 16), deepTealMat);
    piling.position.y = -5.5;
    dome.add(piling);

    const deck = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.28, r * 1.15, 1.0, 24), pearlMat);
    deck.position.y = 1.6;
    deck.receiveShadow = true;
    deck.castShadow = true;
    dome.add(deck);

    const glowTrim = new THREE.Mesh(new THREE.TorusGeometry(r * 1.24, 0.18, 8, 28), nanoGlowMat);
    glowTrim.rotation.x = Math.PI / 2;
    glowTrim.position.y = 2.1;
    dome.add(glowTrim);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 0.94, 3.4 * scale, 18), deepTealMat);
    drum.position.y = 2.0 + 1.7 * scale;
    dome.add(drum);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.92, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      pearlMat,
    );
    cap.position.y = 2.0 + 3.2 * scale;
    cap.castShadow = true;
    dome.add(cap);

    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.96, 0.18 * scale, 8, 24, Math.PI),
        chromeMat,
      );
      rib.position.y = 2.0 + 3.1 * scale;
      rib.rotation.y = (i * Math.PI) / 3;
      dome.add(rib);
    }

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.3, 4.8 * scale, 8), chromeMat);
    spire.position.y = 2.0 + 3.2 * scale + r * 0.92 + 1.8 * scale;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.7 * scale, 12, 12), nanoGlowMat);
    orb.position.y = spire.position.y + 2.6 * scale;
    dome.add(spire, orb);
    return dome;
  };

  const assemblyOrbs: THREE.Mesh[] = [];
  const createNaniteSpire = (scale: number): THREE.Group => {
    const sp = new THREE.Group();
    const h = 32 * scale;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(5.2 * scale, 6.6 * scale, 12, 12), deepTealMat);
    base.position.y = -4.0;
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(6.0 * scale, 5.6 * scale, 1.1, 16), pearlMat);
    platform.position.y = 2.0;
    sp.add(base, platform);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 4.8 * scale, 2.2, Math.sin(a) * 4.8 * scale),
        new THREE.Vector3(Math.cos(a + 0.3) * 3.6 * scale, h * 0.5, Math.sin(a + 0.3) * 3.6 * scale),
        new THREE.Vector3(Math.cos(a + 0.6) * 1.5 * scale, h, Math.sin(a + 0.6) * 1.5 * scale),
      ]);
      const fin = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.58 * scale, 6, false), chromeMat);
      fin.castShadow = true;
      sp.add(fin);
    }

    const coreOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3 * scale, 1), nanoGlowMat);
    coreOrb.position.y = h * 0.66;
    sp.add(coreOrb);
    assemblyOrbs.push(coreOrb);
    return sp;
  };

  const createFiltrationLab = (scale: number): THREE.Group => {
    const lab = new THREE.Group();
    const s = scale;
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(9.2 * s, 10.2 * s, 10, 18), deepTealMat);
    hull.position.y = -3.4;
    lab.add(hull);
    for (let tier = 0; tier < 3; tier++) {
      const r = (9.0 - tier * 1.9) * s;
      const y = 2.0 + tier * 3.8 * s;
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.06, 1.2 * s, 20), pearlMat);
      deck.position.y = y;
      deck.castShadow = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.96, 0.24, 8, 28), nanoGlowMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y + 0.78 * s;
      lab.add(deck, ring);
    }
    return lab;
  };

  const aquaticRings = [
    { radius: 162, count: 18 },
    { radius: 268, count: 24 },
    { radius: 375, count: 22 },
  ];

  for (const ring of aquaticRings) {
    for (let i = 0; i < ring.count; i++) {
      const angle = (i / ring.count) * Math.PI * 2 + ring.radius * 0.014;
      let nearRoad = false;
      for (const ra of radAngles) {
        if (Math.abs(Math.atan2(Math.sin(angle - ra), Math.cos(angle - ra))) < 0.13) nearRoad = true;
      }
      if (nearRoad) continue;

      const rr = ring.radius + (rand() - 0.5) * 20;
      const bx = CX + Math.cos(angle) * rr;
      const bz = CZ + Math.sin(angle) * rr;
      // Keep Hospital, Ration Markets, and Cadet HQ clear!
      if (Math.hypot(bx - -930, bz - 1020) < 62) continue;
      if (Math.hypot(bx - -1030, bz - 1310) < 64) continue;
      if (Math.hypot(bx - -1340, bz - 1120) < 76) continue;

      const baseH = ring.radius > 330 ? Math.max(groundHeightAt(bx, bz), WATER_LEVEL) : WATER_LEVEL;
      const pick = (i + Math.floor(ring.radius)) % 4;
      if (pick === 0) {
        const sp = createNaniteSpire(0.92 + rand() * 0.45);
        sp.position.set(bx, baseH, bz);
        group.add(sp);
        colliders.addCylinder(bx, bz, 5.8, baseH, 32);
      } else if (pick === 2) {
        const lab = createFiltrationLab(0.88 + rand() * 0.35);
        lab.position.set(bx, baseH, bz);
        group.add(lab);
        colliders.addCylinder(bx, bz, 9.0, baseH, 16);
      } else {
        const sc = 0.88 + rand() * 0.42;
        const dome = createHydroDome(sc);
        dome.position.set(bx, baseH, bz);
        if (ring.radius > 330) {
          dome.add(createContactShadow(7.0 * sc, textures.contactShadow, 0.34));
        }
        group.add(dome);
        colliders.addCylinder(bx, bz, 7.2 * sc, baseH, 18);
      }
    }
  }

  // =========================================================================
  // 6. GRAND HERO LANDMARK: THE SWARM NEXUS (-1150, +1150)
  // =========================================================================
  const landmark = new THREE.Group();
  landmark.name = 'TheSwarmNexus';
  landmark.position.set(CX, WATER_LEVEL, CZ);

  const harborBase = new THREE.Mesh(new THREE.CylinderGeometry(42, 46, 12, 40), deepTealMat);
  harborBase.position.y = -4.2;
  harborBase.receiveShadow = true;
  const harborDeck = new THREE.Mesh(new THREE.CylinderGeometry(40, 41, 1.5, 40), pearlMat);
  harborDeck.position.y = 2.0;
  harborDeck.receiveShadow = true;
  const deckGlow = new THREE.Mesh(new THREE.TorusGeometry(38.5, 0.36, 10, 64), nanoGlowMat);
  deckGlow.rotation.x = Math.PI / 2;
  deckGlow.position.y = 2.9;
  landmark.add(harborBase, harborDeck, deckGlow);

  for (let i = 0; i < 2; i++) {
    const rot = (i * Math.PI) / 2 + Math.PI / 4;
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-48, -2, 0),
      new THREE.Vector3(-38, 42, 0),
      new THREE.Vector3(0, 84, 0),
      new THREE.Vector3(38, 42, 0),
      new THREE.Vector3(48, -2, 0),
    ]);
    const archMesh = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 36, 2.8, 10, false), pearlMat);
    archMesh.rotation.y = rot;
    archMesh.castShadow = true;
    const trimArch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 32, 0.88, 8, false), chromeMat);
    trimArch.scale.set(0.93, 0.94, 0.93);
    trimArch.rotation.y = rot;
    landmark.add(archMesh, trimArch);
  }

  const swarmCore = new THREE.Group();
  swarmCore.position.y = 46;
  const naniteSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(11.0, 2), chromeMat);
  const innerPulse = new THREE.Mesh(new THREE.IcosahedronGeometry(9.0, 1), nanoGlowMat);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(19.5, 0.45, 10, 56), nanoGlowMat);
  ring1.rotation.x = Math.PI / 2.2;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(24.5, 0.35, 10, 56), chromeMat);
  ring2.rotation.y = Math.PI / 3;
  swarmCore.add(naniteSphere, innerPulse, ring1, ring2);

  const droneCount = 96;
  const droneGeo = new THREE.OctahedronGeometry(0.95, 0);
  const droneInst = new THREE.InstancedMesh(droneGeo, nanoGlowMat, droneCount);
  droneInst.frustumCulled = false;
  swarmCore.add(droneInst);

  const nexusLight = new THREE.PointLight('#4de8d9', 80, 200, 1.4);
  swarmCore.add(nexusLight);
  landmark.add(swarmCore);
  colliders.addCylinder(CX, CZ, 22, WATER_LEVEL, 68);
  group.add(landmark);

  // --- 7. 220 INSTANCED FLOATING NANITE COLLECTOR BUOYS ---
  const buoyCount = 220;
  const buoyGeo = new THREE.CylinderGeometry(1.7, 0.85, 0.9, 8);
  const buoyMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, metalness: 0.65 }),
    painterly,
  );
  const buoyInst = new THREE.InstancedMesh(buoyGeo, buoyMat, buoyCount);
  const dummy = new THREE.Object3D();
  const buoyColors = [
    new THREE.Color('#7ee8dc'),
    new THREE.Color('#b6e8e4'),
    new THREE.Color('#39b8ae'),
  ];
  for (let i = 0; i < buoyCount; i++) {
    const r = 52 + rand() * 290;
    const a = rand() * Math.PI * 2;
    const bx = CX + Math.cos(a) * r;
    const bz = CZ + Math.sin(a) * r;
    const s = 0.85 + rand() * 0.8;
    dummy.position.set(bx, WATER_LEVEL + 0.24, bz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    buoyInst.setMatrixAt(i, dummy.matrix);
    buoyInst.setColorAt(i, buoyColors[i % buoyColors.length]);
  }
  buoyInst.instanceMatrix.needsUpdate = true;
  if (buoyInst.instanceColor) buoyInst.instanceColor.needsUpdate = true;
  buoyInst.computeBoundingSphere();
  group.add(buoyInst);

  let isLockdownState = false;
  const applyStoryState = (state: StoryStateId) => {
    isLockdownState = state === 's2_aftermath' || state === 's3_merkle_breach';
    cisternMeterMat.color.set(isLockdownState ? '#ffb299' : '#9bf5eb');
    cisternMeterMat.emissive.set(isLockdownState ? '#ff3d2e' : '#2ec4b6');
    for (const gate of lockdownBarriers) {
      gate.visible = isLockdownState;
    }
  };

  const _droneDummy = new THREE.Object3D();

  return {
    group,
    landmark,
    setStoryState: applyStoryState,
    update: (_dt, elapsed) => {
      swarmCore.position.y = 46 + Math.sin(elapsed * 1.1) * 2.2;
      naniteSphere.rotation.y = elapsed * 0.32;
      naniteSphere.rotation.x = elapsed * 0.18;
      innerPulse.scale.setScalar(1.0 + Math.sin(elapsed * 2.5) * 0.08);
      ring1.rotation.z = elapsed * 0.48;
      ring1.rotation.y = elapsed * 0.22;
      ring2.rotation.x = -elapsed * 0.36;
      ring2.rotation.z = -elapsed * 0.28;

      scanRingA.rotation.x = elapsed * 0.85;
      scanRingA.rotation.y = elapsed * 0.55;
      scanRingB.rotation.z = -elapsed * 1.1;

      if (isLockdownState) {
        cisternMeterMat.emissiveIntensity = 1.4 + Math.abs(Math.sin(elapsed * 5.0)) * 2.1;
      } else {
        cisternMeterMat.emissiveIntensity = 1.6 + Math.sin(elapsed * 2.0) * 0.3;
      }

      for (let i = 0; i < assemblyOrbs.length; i++) {
        assemblyOrbs[i].rotation.y = elapsed * 0.9 + i;
      }

      for (let i = 0; i < droneCount; i++) {
        const theta = (i / droneCount) * Math.PI * 2 + elapsed * (0.4 + (i % 4) * 0.1);
        const rad = 15 + (i % 6) * 2.8;
        const yOff = Math.sin(elapsed * 1.5 + i * 0.7) * 7.5;
        _droneDummy.position.set(Math.cos(theta) * rad, yOff, Math.sin(theta) * rad);
        _droneDummy.rotation.set(elapsed + i, elapsed * 0.8, 0);
        _droneDummy.scale.setScalar(0.75 + (i % 3) * 0.25);
        _droneDummy.updateMatrix();
        droneInst.setMatrixAt(i, _droneDummy.matrix);
      }
      droneInst.instanceMatrix.needsUpdate = true;
    },
  };
}
