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

const CX = -1150;
const CZ = -1150;

/**
 * Air Nation · Air Dominion (-1150, -1150) — Strict Air / Quantum Tech-Separation
 * Bright alabaster stone & Air-house blue trims high on the wind-carved plateau (y = 46m):
 * - Entanglement Spire (96m double-helix quantum spire) at (-1150, -1150)
 * - Noble Family House Gala Hall (-1020, -1040)
 * - Zeferra's Sunlit Walk-In Dance Studio (-1270, -1060): sprung-wood floor, mirrors, barres, tall sky windows
 * - Founding Night Recital Hall & Green Room (-1050, -1290)
 * - Air Parliament Sky-Chamber (-1270, -1270)
 * - 22 Floating Perimeter Sky-Isles & wide SE ascent sky-highway
 */
export function buildAirDominion(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): RegionBuildResult {
  const group = new THREE.Group();
  group.name = 'AirNationDominion';
  const rand = mulberry32(9091);

  const alabasterMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.alabaster,
      bumpMap: textures.stoneBump,
      bumpScale: 0.08,
      color: '#f4f4f0',
      roughness: 0.68,
      metalness: 0.08,
    }),
    painterly,
  );

  const airBlueMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#4a85c4',
      roughness: 0.44,
      metalness: 0.3,
    }),
    painterly,
  );

  const sprungWoodMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#cfa36e',
      roughness: 0.42,
      metalness: 0.06,
    }),
    painterly,
  );

  const acousticTimberMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#9c6e46',
      roughness: 0.58,
      metalness: 0.08,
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

  const mirrorMat = new THREE.MeshStandardMaterial({
    color: '#dceef8',
    roughness: 0.05,
    metalness: 0.96,
  });

  const skyGlassMat = new THREE.MeshStandardMaterial({
    color: '#d4ecff',
    roughness: 0.08,
    metalness: 0.22,
    transparent: true,
    opacity: 0.36,
  });

  const quantumMat = new THREE.MeshStandardMaterial({
    color: '#b8e3ff',
    emissive: '#4fa8f5',
    emissiveIntensity: 1.65,
    roughness: 0.12,
    metalness: 0.3,
  });

  // =========================================================================
  // 1. ALABASTER QUANTUM SKYWAY STREETS & SE GRAND ASCENT HIGHWAY
  // =========================================================================
  const streetTex = createStreetTexture('#e9e9e3', '#4a85c4', '#6cb8f5');
  const streetMat = createRoadMaterial(streetTex, '#2b7cc4', 0.64, 0.16);

  const ringRadii = [92, 184, 276];
  const lampPositions: Array<{ x: number; z: number }> = [];

  for (const r of ringRadii) {
    const pts = sampleRingPoints(CX, CZ, r, 84);
    const road = new THREE.Mesh(
      buildRoadRibbonGeometry({ points: pts, width: 13.5, closed: true }),
      streetMat,
    );
    road.receiveShadow = true;
    group.add(road);

    const lampCount = Math.floor(r / 12);
    for (let i = 0; i < lampCount; i++) {
      const a = (i / lampCount) * Math.PI * 2;
      lampPositions.push({ x: CX + Math.cos(a) * (r + 8.5), z: CZ + Math.sin(a) * (r + 8.5) });
    }
  }

  const radAngles = [Math.PI * 0.25, -Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.75];
  for (const a of radAngles) {
    const rEnd = a === Math.PI * 0.25 ? 510 : 290;
    const pts = sampleRadialPoints(CX, CZ, a, 46, rEnd, 46);
    const ave = new THREE.Mesh(buildRoadRibbonGeometry({ points: pts, width: 15 }), streetMat);
    ave.receiveShadow = true;
    group.add(ave);
  }
  group.add(buildInstancedStreetLamps(lampPositions, '#4a85c4', '#8fd6ff', 7.4));

  // =========================================================================
  // 2. CANON DISTRICT A: NOBLE FAMILY HOUSE GALA HALL (-1020, -1040)
  // =========================================================================
  const nobleHouse = new THREE.Group();
  nobleHouse.name = 'AirNobleFamilyHouse';
  const nhY = groundHeightAt(-1020, -1040);
  nobleHouse.position.set(-1020, nhY, -1040);

  const nhFloor = new THREE.Mesh(new THREE.BoxGeometry(36, 1.2, 28), alabasterMat);
  nhFloor.position.y = 0.0;
  nhFloor.receiveShadow = true;
  nobleHouse.add(nhFloor);

  // Tall alabaster colonnade & Air-house blue coffered upper frieze (open grand gala hall!)
  for (let i = -3; i <= 3; i++) {
    for (const sz of [-12.2, 12.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 15.0, 12), alabasterMat);
      col.position.set(i * 5.2, 7.8, sz);
      col.castShadow = true;
      nobleHouse.add(col);
    }
  }
  const nhBlueFrieze = new THREE.Mesh(new THREE.BoxGeometry(38, 2.2, 30), airBlueMat);
  nhBlueFrieze.position.y = 16.0;
  nhBlueFrieze.castShadow = true;
  const nhRoofPeak = new THREE.Mesh(new THREE.ConeGeometry(24, 6.5, 4), alabasterMat);
  nhRoofPeak.rotation.y = Math.PI / 4;
  nhRoofPeak.position.y = 20.2;
  nobleHouse.add(nhBlueFrieze, nhRoofPeak);

  // Hanging Quantum Crystal Gala Chandelier & banquet tables
  const galaChandelier = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.25, 10, 32), silverGoldMat);
  galaChandelier.rotation.x = Math.PI / 2;
  galaChandelier.position.y = 11.8;
  const galaLight = new THREE.PointLight('#d4eeff', 28, 48, 1.5);
  galaLight.position.y = 11.2;
  nobleHouse.add(galaChandelier, galaLight);
  group.add(nobleHouse);

  // =========================================================================
  // 3. CANON DISTRICT B: ZEFERRA'S SUNLIT DANCE STUDIO (-1270, -1060)
  //    Sprung-Wood Practice Floor, Full-Length Mirrors, Practice Barres, Tall Windows
  // =========================================================================
  const danceStudio = new THREE.Group();
  danceStudio.name = 'ZeferraDanceStudio';
  const dsY = groundHeightAt(-1270, -1060);
  danceStudio.position.set(-1270, dsY, -1060);

  const dsPlinth = new THREE.Mesh(new THREE.BoxGeometry(34, 1.0, 26), alabasterMat);
  dsPlinth.position.y = -0.1;
  dsPlinth.receiveShadow = true;
  // Gleaming sprung-wood practice floor
  const sprungFloor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.3, 22), sprungWoodMat);
  sprungFloor.position.y = 0.52;
  sprungFloor.receiveShadow = true;
  danceStudio.add(dsPlinth, sprungFloor);

  // North Mirror Wall (full-length gleaming mirrors + timber practice barre!)
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(32, 11.5, 1.1), alabasterMat);
  northWall.position.set(0, 6.0, -12.4);
  northWall.castShadow = true;
  const fullMirror = new THREE.Mesh(new THREE.PlaneGeometry(26, 7.2), mirrorMat);
  fullMirror.position.set(0, 4.4, -11.78);
  const barreRail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 25, 8), sprungWoodMat);
  barreRail.rotation.z = Math.PI / 2;
  barreRail.position.set(0, 1.75, -10.8);
  danceStudio.add(northWall, fullMirror, barreRail);

  // Tall Floor-to-Ceiling Sunlit Sky Windows framing East & West walls
  for (const sx of [-15.8, 15.8]) {
    for (const pz of [-10, -3.5, 3.5, 10]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.9, 11.5, 0.9), alabasterMat);
      mullion.position.set(sx, 6.0, pz);
      danceStudio.add(mullion);
    }
    const windowGlass = new THREE.Mesh(new THREE.BoxGeometry(0.24, 10.2, 22), skyGlassMat);
    windowGlass.position.set(sx, 5.8, 0);
    danceStudio.add(windowGlass);
  }
  // Open-beam skylight ceiling framed in Air-house blue
  const dsTrim = new THREE.Mesh(new THREE.BoxGeometry(34, 1.2, 26), airBlueMat);
  dsTrim.position.y = 12.2;
  for (let x = -12; x <= 12; x += 6) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 25), alabasterMat);
    beam.position.set(x, 11.5, 0);
    danceStudio.add(beam);
  }
  danceStudio.add(dsTrim);
  group.add(danceStudio);

  // =========================================================================
  // 4. CANON DISTRICT C: FOUNDING NIGHT RECITAL HALL & GREEN ROOM (-1050, -1290)
  // =========================================================================
  const recital = new THREE.Group();
  recital.name = 'FoundingNightRecitalHall';
  const recY = groundHeightAt(-1050, -1290);
  recital.position.set(-1050, recY, -1290);

  const recBase = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 1.2, 36), alabasterMat);
  recBase.position.y = -0.1;
  recBase.receiveShadow = true;
  // Acoustic warm timber stage
  const stageDeck = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 13.0, 1.4, 24, 1, false, -Math.PI * 0.5, Math.PI), acousticTimberMat);
  stageDeck.position.set(0, 1.1, -6.0);
  stageDeck.rotation.y = Math.PI;
  const acousticShell = new THREE.Mesh(
    new THREE.SphereGeometry(14.5, 24, 12, 0, Math.PI, 0, Math.PI * 0.5),
    acousticTimberMat,
  );
  acousticShell.position.set(0, 1.4, -12.0);
  acousticShell.rotation.y = Math.PI;
  (acousticShell.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  recital.add(recBase, stageDeck, acousticShell);

  // Stepped semicircular audience benches facing the stage
  for (let row = 0; row < 4; row++) {
    const r = 13.5 + row * 3.4;
    const tier = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.55, 8, 28, Math.PI * 0.78),
      alabasterMat,
    );
    tier.rotation.x = Math.PI / 2;
    tier.rotation.z = Math.PI * 0.11;
    tier.position.set(0, 0.9 + row * 0.75, 2.0);
    recital.add(tier);
  }

  // Walk-In Backstage Green Room tucked directly behind the acoustic shell (-1050, -1316)
  const greenRoom = new THREE.Group();
  greenRoom.position.set(0, 0, -24);
  const grFloor = new THREE.Mesh(new THREE.BoxGeometry(18, 0.8, 12), sprungWoodMat);
  grFloor.position.y = 0.2;
  const grWall = new THREE.Mesh(new THREE.BoxGeometry(18, 7.2, 0.9), alabasterMat);
  grWall.position.set(0, 3.8, -5.8);
  const grVanity = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.1, 1.4), alabasterMat);
  grVanity.position.set(0, 0.95, -4.6);
  const grMirror = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.6), mirrorMat);
  grMirror.position.set(0, 2.8, -5.28);
  greenRoom.add(grFloor, grWall, grVanity, grMirror);
  recital.add(greenRoom);
  group.add(recital);

  // =========================================================================
  // 5. CANON DISTRICT D: AIR PARLIAMENT SKY-CHAMBER (-1270, -1270)
  // =========================================================================
  const parl = new THREE.Group();
  parl.name = 'AirParliament';
  const parY = groundHeightAt(-1270, -1270);
  parl.position.set(-1270, parY, -1270);

  const parBase = new THREE.Mesh(new THREE.CylinderGeometry(26, 29, 4.2, 32), alabasterMat);
  parBase.position.y = 1.6;
  parBase.receiveShadow = true;
  parl.add(parBase);

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.82, 14.0, 10), alabasterMat);
    col.position.set(Math.cos(a) * 21.5, 10.5, Math.sin(a) * 21.5);
    col.castShadow = true;
    parl.add(col);
  }
  const parCrown = new THREE.Mesh(new THREE.TorusGeometry(21.5, 1.5, 10, 48), airBlueMat);
  parCrown.rotation.x = Math.PI / 2;
  parCrown.position.y = 17.8;
  const parRing = new THREE.Mesh(new THREE.TorusGeometry(11.5, 0.35, 10, 36), quantumMat);
  parRing.rotation.x = Math.PI / 2;
  parRing.position.y = 22.0;
  parl.add(parCrown, parRing);
  group.add(parl);

  // =========================================================================
  // 6. QUANTUM PAVILIONS, RING OBSERVATORIES & WIND-HARP SPIRES
  // =========================================================================
  const createAirPavilion = (scale: number): THREE.Group => {
    const pav = new THREE.Group();
    const r = 6.2 * scale;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.32, 4.6, 8), alabasterMat);
    base.position.y = -0.8;
    base.castShadow = true;
    pav.add(base);

    const colGeo = new THREE.CylinderGeometry(0.35 * scale, 0.44 * scale, 8.4 * scale, 8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const col = new THREE.Mesh(colGeo, alabasterMat);
      col.position.set(Math.cos(a) * r * 0.82, 1.5 + 4.2 * scale, Math.sin(a) * r * 0.82);
      col.castShadow = true;
      pav.add(col);
    }

    const cornice = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, 0.28 * scale, 8, 16), silverGoldMat);
    cornice.rotation.x = Math.PI / 2;
    cornice.position.y = 1.5 + 8.4 * scale;
    const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.34, 3.4 * scale, 8), airBlueMat);
    lowerRoof.position.y = 1.5 + 9.8 * scale;
    lowerRoof.castShadow = true;
    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(r * 0.72, 3.8 * scale, 8), alabasterMat);
    upperRoof.position.y = 1.5 + 12.6 * scale;
    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(1.2 * scale, 0), quantumMat);
    prism.position.y = 1.5 + 4.6 * scale;
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 4.0 * scale, 6), silverGoldMat);
    finial.position.y = 1.5 + 16.0 * scale;
    pav.add(cornice, lowerRoof, upperRoof, prism, finial);
    pav.add(createContactShadow(r * 1.25, textures.contactShadow, 0.34));
    return pav;
  };

  const superRings: THREE.Mesh[] = [];
  const createRingObservatory = (scale: number): THREE.Group => {
    const obs = new THREE.Group();
    const s = scale;
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(7.8 * s, 8.8 * s, 3.4, 16), alabasterMat);
    dais.position.y = -0.3;
    obs.add(dais);
    for (const sx of [-5.6 * s, 5.6 * s]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.6 * s, 24 * s, 2.4 * s), alabasterMat);
      pylon.position.set(sx, 1.4 + 12 * s, 0);
      pylon.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.48 * s, 24.6 * s, 2.7 * s), silverGoldMat);
      trim.position.set(sx, 1.4 + 12 * s, 0);
      obs.add(pylon, trim);
    }
    const qRing = new THREE.Mesh(new THREE.TorusGeometry(4.6 * s, 0.34 * s, 10, 28), quantumMat);
    qRing.position.y = 1.4 + 15.2 * s;
    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(1.6 * s, 0), silverGoldMat);
    coreGem.position.y = 1.4 + 15.2 * s;
    obs.add(qRing, coreGem);
    superRings.push(qRing);
    return obs;
  };

  const windSails: THREE.Group[] = [];
  const createWindHarpTower = (scale: number): THREE.Group => {
    const tower = new THREE.Group();
    const h = 34 * scale;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.6 * scale, 5.0 * scale, 5.2, 8), airBlueMat);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.7 * scale, 1.5 * scale, h, 8), alabasterMat);
    mast.position.y = 2.6 + h * 0.5;
    mast.castShadow = true;
    tower.add(base, mast);

    const sailGroup = new THREE.Group();
    sailGroup.position.y = 2.6 + h * 0.62;
    const bladeGeo = new THREE.BoxGeometry(0.3 * scale, 13.5 * scale, 2.6 * scale);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, alabasterMat);
      blade.position.set(Math.cos(a) * 3.8 * scale, 0, Math.sin(a) * 3.8 * scale);
      blade.rotation.y = -a + 0.35;
      blade.castShadow = true;
      sailGroup.add(blade);
    }
    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(3.8 * scale, 0.18, 8, 24), silverGoldMat);
    goldRing.rotation.x = Math.PI / 2;
    sailGroup.add(goldRing);
    tower.add(sailGroup);
    windSails.push(sailGroup);

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.3 * scale, 0), quantumMat);
    beacon.position.y = 2.6 + h + 1.5;
    tower.add(beacon);
    return tower;
  };

  const plateauRings = [
    { radius: 138, count: 16 },
    { radius: 232, count: 22 },
  ];
  for (const ring of plateauRings) {
    for (let i = 0; i < ring.count; i++) {
      const angle = (i / ring.count) * Math.PI * 2 + ring.radius * 0.02;
      let nearRoad = false;
      for (const ra of radAngles) {
        if (Math.abs(Math.atan2(Math.sin(angle - ra), Math.cos(angle - ra))) < 0.15) nearRoad = true;
      }
      if (nearRoad) continue;
      const rr = ring.radius + (rand() - 0.5) * 16;
      const px = CX + Math.cos(angle) * rr;
      const pz = CZ + Math.sin(angle) * rr;
      // Keep the 4 canon Air Nation story districts clear!
      if (Math.hypot(px - -1020, pz - -1040) < 48) continue;
      if (Math.hypot(px - -1270, pz - -1060) < 48) continue;
      if (Math.hypot(px - -1050, pz - -1290) < 54) continue;
      if (Math.hypot(px - -1270, pz - -1270) < 52) continue;

      const py = groundHeightAt(px, pz);
      if (py < 40) continue;

      const pick = (i + Math.floor(ring.radius)) % 5;
      if (pick === 0) {
        const obs = createRingObservatory(0.92 + rand() * 0.34);
        obs.position.set(px, py, pz);
        obs.rotation.y = -angle;
        group.add(obs);
        colliders.addCylinder(px, pz, 7.8, py, 26);
      } else if (pick === 2) {
        const harp = createWindHarpTower(0.88 + rand() * 0.45);
        harp.position.set(px, py, pz);
        group.add(harp);
        colliders.addCylinder(px, pz, 4.6, py, 36);
      } else {
        const sc = 0.88 + rand() * 0.36;
        const pav = createAirPavilion(sc);
        pav.position.set(px, py, pz);
        pav.rotation.y = angle;
        group.add(pav);
        colliders.addCylinder(px, pz, 6.2 * sc, py, 18 * sc);
      }
    }
  }

  // --- 7. 22 FLOATING PERIMETER SKY-ISLES RINGING THE PLATEAU CLIFF ---
  const floatingIslands: { mesh: THREE.Group; baseY: number; phase: number }[] = [];
  const turfMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#8ab87a', roughness: 0.85, metalness: 0.02 }),
    painterly,
  );
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2 + 0.12;
    const dist = 365 + (i % 3) * 34;
    const ix = CX + Math.cos(angle) * dist;
    const iz = CZ + Math.sin(angle) * dist;
    const iy = 54 + (i % 4) * 12;

    const island = new THREE.Group();
    const s = 1.1 + (i % 3) * 0.45;
    const underside = new THREE.Mesh(new THREE.ConeGeometry(9.5 * s, 16 * s, 7), alabasterMat);
    underside.rotation.x = Math.PI;
    underside.position.y = -8 * s;
    const turfCap = new THREE.Mesh(new THREE.CylinderGeometry(9.3 * s, 9.5 * s, 1.5, 7), turfMat);
    turfCap.position.y = 0.75;
    const harp = new THREE.Mesh(new THREE.BoxGeometry(1.3, 13.5 * s, 1.3), airBlueMat);
    harp.position.y = 7.2 * s;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.6 * s, 0), quantumMat);
    crystal.position.y = 15.6 * s;
    island.add(underside, turfCap, harp, crystal);
    island.position.set(ix, iy, iz);
    group.add(island);
    floatingIslands.push({ mesh: island, baseY: iy, phase: i * 0.72 });
  }

  // =========================================================================
  // 8. SOARING HERO LANDMARK: THE ENTANGLEMENT SPIRE (96m TALL)
  // =========================================================================
  const landmark = new THREE.Group();
  landmark.name = 'TheEntanglementSpire';
  const platY = groundHeightAt(CX, CZ);
  landmark.position.set(CX, platY, CZ);

  const sanctuaryBase = new THREE.Mesh(new THREE.CylinderGeometry(36, 40, 4.0, 32), alabasterMat);
  sanctuaryBase.position.y = 0.5;
  sanctuaryBase.receiveShadow = true;
  const compassBand = new THREE.Mesh(new THREE.CylinderGeometry(26, 27.5, 1.8, 32), airBlueMat);
  compassBand.position.y = 3.0;
  landmark.add(sanctuaryBase, compassBand);

  const buildHelixPoints = (phaseOffset: number): THREE.Vector3[] => {
    const pts: THREE.Vector3[] = [];
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * Math.PI * 3.6 + phaseOffset;
      const radius = 20.5 * (1 - t * 0.72) + Math.sin(t * Math.PI) * 3.6;
      const y = 3.4 + t * 92;
      pts.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
    }
    return pts;
  };

  const helixA = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(buildHelixPoints(0)), 76, 2.0, 8, false),
    alabasterMat,
  );
  helixA.castShadow = true;
  const helixB = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(buildHelixPoints(Math.PI)), 76, 2.0, 8, false),
    airBlueMat,
  );
  helixB.castShadow = true;
  const goldStrandA = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(buildHelixPoints(0.28)), 56, 0.5, 6, false),
    silverGoldMat,
  );
  const goldStrandB = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(buildHelixPoints(Math.PI + 0.28)), 56, 0.5, 6, false),
    silverGoldMat,
  );
  landmark.add(helixA, helixB, goldStrandA, goldStrandB);

  const quantumCrown = new THREE.Group();
  quantumCrown.position.y = 66;
  const phaseCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(8.2, 0), quantumMat);
  phaseCrystal.scale.set(0.78, 1.9, 0.78);
  const qRingA = new THREE.Mesh(new THREE.TorusGeometry(16.5, 0.45, 10, 48), silverGoldMat);
  qRingA.rotation.x = Math.PI / 2.2;
  const qRingB = new THREE.Mesh(new THREE.TorusGeometry(22.0, 0.35, 10, 48), quantumMat);
  qRingB.rotation.y = Math.PI / 3;
  const spireLight = new THREE.PointLight('#84ceff', 80, 200, 1.4);
  quantumCrown.add(phaseCrystal, qRingA, qRingB, spireLight);
  landmark.add(quantumCrown);
  colliders.addCylinder(CX, CZ, 22, platY, 92);
  group.add(landmark);

  // --- 9. 240 INSTANCED WIND-SWEPT ALPINE PINES ---
  const pineCount = 240;
  const pineTrunkGeo = new THREE.CylinderGeometry(0.28, 0.5, 4.0, 6);
  pineTrunkGeo.translate(0, 2.0, 0);
  const pineCrownGeo = new THREE.ConeGeometry(2.7, 7.6, 7);
  pineCrownGeo.translate(0, 6.2, 0);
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
  for (let i = 0; i < 1000 && placed < pineCount; i++) {
    const r = 56 + rand() * 255;
    if (Math.abs(r - 92) < 11 || Math.abs(r - 184) < 11 || Math.abs(r - 276) < 11) continue;
    const a = rand() * Math.PI * 2;
    const tx = CX + Math.cos(a) * r;
    const tz = CZ + Math.sin(a) * r;
    if (Math.hypot(tx - -1020, tz - -1040) < 42) continue;
    if (Math.hypot(tx - -1270, tz - -1060) < 42) continue;
    if (Math.hypot(tx - -1050, tz - -1290) < 46) continue;
    if (Math.hypot(tx - -1270, tz - -1270) < 44) continue;

    const ty = groundHeightAt(tx, tz);
    if (ty < 40.0) continue;

    const s = 0.8 + rand() * 0.55;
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
      quantumCrown.position.y = 66 + Math.sin(elapsed * 1.15) * 2.4;
      phaseCrystal.rotation.y = elapsed * 0.55;
      qRingA.rotation.z = elapsed * 0.48;
      qRingA.rotation.x = Math.PI / 2.2 + Math.sin(elapsed * 0.6) * 0.15;
      qRingB.rotation.y = -elapsed * 0.42;
      qRingB.rotation.z = elapsed * 0.32;
      parRing.rotation.z = elapsed * 0.35;
      galaChandelier.rotation.z = elapsed * 0.22;

      for (let i = 0; i < superRings.length; i++) {
        superRings[i].rotation.y = elapsed * 0.95 + i;
        superRings[i].rotation.x = Math.sin(elapsed * 0.7 + i) * 0.5;
      }
      for (let i = 0; i < windSails.length; i++) {
        windSails[i].rotation.y = elapsed * (1.8 + (i % 3) * 0.35);
      }
      for (let i = 0; i < floatingIslands.length; i++) {
        const isl = floatingIslands[i];
        isl.mesh.position.y = isl.baseY + Math.sin(elapsed * 0.8 + isl.phase) * 2.2;
        isl.mesh.rotation.y += 0.001;
      }
    },
  };
}
