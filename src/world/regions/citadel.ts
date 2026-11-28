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
import { groundHeightAt } from '../terrain';
import { ProceduralTextures } from '../textures';
import { RegionBuildResult } from './genesisSeam';

const CX = 1150;
const CZ = -1150;

/**
 * Earth Nation · The Citadel (+1150, -1150) — Strict Earth / Blockchain Tech-Separation
 * Dark wood, cut limestone, moss, bronze chains & emerald consensus glass:
 * - In-Forrest & The Merkle Root (+1150, -1150):
 *     * Walk-in Keyring Lobby (+1085, -1085)
 *     * Humming Stone-Block Archive (+1150, -1085)
 *     * Reference-Client Hall (+1215, -1150)
 *     * Circular 13-Booth Blind Ceremony Chamber (+1150, -1220)
 *     * Monumental 96m Merkle Root + High Crossing Balcony
 *     * Live Story State S3 Merkle Breach: sweeping crimson-emerald alarm beams, rattling overhead chains, cracked archive blocks, flickering core!
 * - Calex's Family Palace & 60m Empty West Wing (+950, -1240): tall door corridor & bedroom with cracking floor
 * - Earth City Ledger Gates & Hackers' Hangouts (+940, -960): chain-linked civic courts, timber bar & cellar hideout
 */
export function buildCitadel(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): RegionBuildResult {
  const group = new THREE.Group();
  group.name = 'EarthNationTheCitadel';
  const rand = mulberry32(1984);

  const stoneMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.14,
      color: '#d8cfb8',
      roughness: 0.85,
      metalness: 0.04,
    }),
    painterly,
  );

  const darkWoodMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#463225',
      roughness: 0.78,
      metalness: 0.06,
    }),
    painterly,
  );

  const mossStoneMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.16,
      color: '#5a7856',
      roughness: 0.9,
      metalness: 0.03,
    }),
    painterly,
  );

  const bronzeMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#a87d3e',
      roughness: 0.28,
      metalness: 0.86,
    }),
    painterly,
  );

  const slateMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#3e4749',
      roughness: 0.56,
      metalness: 0.28,
    }),
    painterly,
  );

  const emeraldGlowMat = new THREE.MeshStandardMaterial({
    color: '#9cf7cc',
    emissive: '#22c58b',
    emissiveIntensity: 1.75,
    roughness: 0.15,
    metalness: 0.22,
  });

  const goldBeaconMat = new THREE.MeshStandardMaterial({
    color: '#ffe8a8',
    emissive: '#e6a832',
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.25,
  });

  // =========================================================================
  // 1. CHAIN-LINKED LEDGER BOULEVARDS (4x EXPANDED FOOTPRINT)
  // =========================================================================
  const streetTex = createStreetTexture('#bfb399', '#6e6552', '#34c986');
  const streetMat = createRoadMaterial(streetTex, '#1f7a52', 0.78, 0.08);

  const ringRadii = [122, 226, 336];
  const lampPositions: Array<{ x: number; z: number }> = [];

  for (const r of ringRadii) {
    const pts = sampleRingPoints(CX, CZ, r, 84);
    const road = new THREE.Mesh(
      buildRoadRibbonGeometry({ points: pts, width: 13.5, closed: true }),
      streetMat,
    );
    road.receiveShadow = true;
    group.add(road);

    const lampCount = Math.floor(r / 13);
    for (let i = 0; i < lampCount; i++) {
      const a = (i / lampCount) * Math.PI * 2;
      lampPositions.push({ x: CX + Math.cos(a) * (r + 9.0), z: CZ + Math.sin(a) * (r + 9.0) });
    }
  }

  const radAngles = [Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.25, -Math.PI * 0.75];
  for (const a of radAngles) {
    const rEnd = a === Math.PI * 0.75 ? 465 : 365;
    const pts = sampleRadialPoints(CX, CZ, a, 86, rEnd, 42);
    const ave = new THREE.Mesh(buildRoadRibbonGeometry({ points: pts, width: 15 }), streetMat);
    ave.receiveShadow = true;
    group.add(ave);
  }
  group.add(buildInstancedStreetLamps(lampPositions, '#463225', '#9cf7cc', 7.4));

  // =========================================================================
  // 2. CANON DISTRICT A: IN-FORREST & THE MERKLE ROOT (+1150, -1150)
  //    Keyring Lobby, Stone Archive, Reference-Client Hall, 13-Booth Blind Ceremony,
  //    High Crossing Balcony + S3 MERKLE BREACH MODE!
  // =========================================================================
  const landmark = new THREE.Group();
  landmark.name = 'InForrestMerkleRoot';
  const sumY = groundHeightAt(CX, CZ);
  landmark.position.set(CX, sumY, CZ);

  // Broad terraced limestone-and-moss In-Forrest campus platform (r = 95m)
  const campusBase = new THREE.Mesh(new THREE.CylinderGeometry(92, 96, 2.0, 32), stoneMat);
  campusBase.position.y = -0.8;
  campusBase.receiveShadow = true;
  landmark.add(campusBase);

  // Central Monumental Merkle Root Dais & 96m Column
  const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(28, 32, 3.6, 8), slateMat);
  dais1.position.y = 0.6;
  dais1.receiveShadow = true;
  const dais2 = new THREE.Mesh(new THREE.CylinderGeometry(19, 21.5, 3.0, 8), stoneMat);
  dais2.position.y = 3.8;
  dais2.receiveShadow = true;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 8.2, 66, 8), darkWoodMat);
  trunk.position.y = 38;
  trunk.castShadow = true;
  landmark.add(dais1, dais2, trunk);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 24, 4.0, Math.sin(a) * 24),
      new THREE.Vector3(Math.cos(a) * 18, 34, Math.sin(a) * 18),
      new THREE.Vector3(Math.cos(a) * 10, 62, Math.sin(a) * 10),
      new THREE.Vector3(Math.cos(a) * 4.0, 80, Math.sin(a) * 4.0),
    ]);
    const branch = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 1.9, 6, false), stoneMat);
    branch.castShadow = true;
    const nodeBlock = new THREE.Mesh(new THREE.BoxGeometry(5.0, 5.0, 5.0), bronzeMat);
    nodeBlock.position.set(Math.cos(a) * 17.5, 35, Math.sin(a) * 17.5);
    nodeBlock.rotation.y = a;
    landmark.add(branch, nodeBlock);
  }

  for (const ry of [26, 48, 68]) {
    const rRadius = 15.0 - (ry - 26) * 0.14;
    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(rRadius, 0.75, 8, 8), bronzeMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = ry;
    landmark.add(ringMesh);
  }

  // High Crossing Balcony spanning across In-Forrest with clear sightlines to Archive & Ceremony Chamber
  const crossingBalcony = new THREE.Mesh(new THREE.BoxGeometry(118, 1.4, 7.2), darkWoodMat);
  crossingBalcony.position.set(0, 14.5, 0);
  crossingBalcony.castShadow = true;
  const balconyRail = new THREE.Mesh(new THREE.BoxGeometry(118, 0.4, 7.6), bronzeMat);
  balconyRail.position.set(0, 16.0, 0);
  landmark.add(crossingBalcony, balconyRail);

  const merkleCrown = new THREE.Group();
  merkleCrown.position.y = 88;
  const apexGem = new THREE.Mesh(new THREE.OctahedronGeometry(7.2, 0), emeraldGlowMat);
  apexGem.scale.set(0.85, 1.55, 0.85);
  const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(15.2, 0.48, 10, 40), bronzeMat);
  haloOuter.rotation.x = Math.PI / 2.4;
  const orbitingNodes: THREE.Mesh[] = [];
  const nodeGeo = new THREE.OctahedronGeometry(2.1, 0);
  for (let i = 0; i < 8; i++) {
    const nMesh = new THREE.Mesh(nodeGeo, bronzeMat);
    const a = (i / 8) * Math.PI * 2;
    nMesh.position.set(Math.cos(a) * 17.5, (i % 2 === 0 ? 1 : -1) * 3.5, Math.sin(a) * 17.5);
    merkleCrown.add(nMesh);
    orbitingNodes.push(nMesh);
  }
  const apexLight = new THREE.PointLight('#34e89e', 75, 170, 1.4);
  merkleCrown.add(apexGem, haloOuter, apexLight);
  landmark.add(merkleCrown);
  colliders.addCylinder(CX, CZ, 20, sumY, 80);

  // WING 1: WALK-IN KEYRING LOBBY (local -58, +58 => world ~ +1092, -1092)
  const lobby = new THREE.Group();
  lobby.position.set(-54, 0.2, 54);
  lobby.rotation.y = Math.PI * 0.25;
  const lobFloor = new THREE.Mesh(new THREE.BoxGeometry(26, 0.5, 18), stoneMat);
  const lobWall = new THREE.Mesh(new THREE.BoxGeometry(24, 9.2, 1.0), darkWoodMat);
  lobWall.position.set(0, 4.6, -8.5);
  // Iconic Keyring Wall: rows of hanging bronze keyrings!
  for (let row = 0; row < 3; row++) {
    for (let col = -5; col <= 5; col++) {
      const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 6, 12), bronzeMat);
      keyRing.position.set(col * 1.9, 2.5 + row * 1.8, -7.85);
      lobby.add(keyRing);
    }
  }
  const lobDesk = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.25, 2.2), darkWoodMat);
  lobDesk.position.set(0, 0.8, -3.5);
  lobby.add(lobFloor, lobWall, lobDesk);
  landmark.add(lobby);

  // WING 2: HUMMING STONE-BLOCK ARCHIVE (local 0, +62 => world +1150, -1088)
  const archiveGroup = new THREE.Group();
  archiveGroup.position.set(0, 0.2, 62);
  const archFloor = new THREE.Mesh(new THREE.BoxGeometry(36, 0.5, 24), stoneMat);
  archiveGroup.add(archFloor);
  const archiveBlocks: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3 }> = [];
  for (let r = -1; r <= 1; r++) {
    for (let c = -3; c <= 3; c++) {
      if (c === 0) continue; // Wide central walk-in aisle
      const blk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.4, 3.2), stoneMat);
      const bp = new THREE.Vector3(c * 4.8, 3.4, r * 7.2);
      blk.position.copy(bp);
      blk.castShadow = true;
      const hashLine = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.32, 3.32), emeraldGlowMat);
      hashLine.position.y = 1.4;
      blk.add(hashLine);
      archiveGroup.add(blk);
      archiveBlocks.push({ mesh: blk, basePos: bp });
    }
  }
  landmark.add(archiveGroup);

  // WING 3: REFERENCE-CLIENT HALL (local +62, 0 => world +1212, -1150)
  const refHall = new THREE.Group();
  refHall.position.set(62, 0.2, 0);
  const refFloor = new THREE.Mesh(new THREE.BoxGeometry(24, 0.5, 32), darkWoodMat);
  refHall.add(refFloor);
  for (const rz of [-10, -3.5, 3.5, 10]) {
    const consoleDesk = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.3, 2.6), stoneMat);
    consoleDesk.position.set(4.0, 0.9, rz);
    const ledgerScreen = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.6, 0.22), emeraldGlowMat);
    ledgerScreen.position.set(4.0, 2.4, rz);
    refHall.add(consoleDesk, ledgerScreen);
  }
  landmark.add(refHall);

  // WING 4: CIRCULAR 13-BOOTH BLIND CEREMONY CHAMBER (local 0, -68 => world +1150, -1218)
  const ceremony = new THREE.Group();
  ceremony.position.set(0, 0.2, -68);
  const cerFloor = new THREE.Mesh(new THREE.CylinderGeometry(24, 25, 0.8, 26), stoneMat);
  cerFloor.receiveShadow = true;
  ceremony.add(cerFloor);

  // Central sealed cryptographic plinth
  const cerPlinth = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.6, 2.8, 13), slateMat);
  cerPlinth.position.y = 1.6;
  const cerSeal = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), emeraldGlowMat);
  cerSeal.position.y = 4.2;
  ceremony.add(cerPlinth, cerSeal);

  // Exactly 13 Blind Ceremony Booths arranged around the circle (leaving South entry clear!)
  for (let b = 0; b < 13; b++) {
    const a = (b / 13) * Math.PI * 2 - Math.PI * 0.5;
    const bx = Math.cos(a) * 18.2;
    const bz = Math.sin(a) * 18.2;
    const booth = new THREE.Group();
    booth.position.set(bx, 0.4, bz);
    booth.lookAt(0, 0.4, 0);

    const bBack = new THREE.Mesh(new THREE.BoxGeometry(3.8, 5.2, 0.45), darkWoodMat);
    bBack.position.set(0, 2.6, -1.6);
    const bSideL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.2, 3.2), darkWoodMat);
    bSideL.position.set(-1.8, 2.6, 0);
    const bSideR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.2, 3.2), darkWoodMat);
    bSideR.position.set(1.8, 2.6, 0);
    const bLamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 0.35), emeraldGlowMat);
    bLamp.position.set(0, 4.9, 1.4);
    booth.add(bBack, bSideL, bSideR, bLamp);
    ceremony.add(booth);
  }
  landmark.add(ceremony);

  // --- S3 MERKLE BREACH ALARM RIG (Sweeping Crimson-Emerald Beams + Rattling Overhead Chains!) ---
  const breachGroup = new THREE.Group();
  breachGroup.name = 'S3MerkleBreachVFX';
  breachGroup.visible = false;

  const alarmBeamMat = new THREE.MeshBasicMaterial({
    color: '#ff384c',
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const alarmBeams: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 28, 28, Math.sin(a) * 28);
    const coneGeo = new THREE.ConeGeometry(8.5, 52, 14, 1, true);
    coneGeo.translate(0, -26, 0);
    const beam = new THREE.Mesh(coneGeo, alarmBeamMat);
    beam.rotation.z = 0.65;
    pivot.add(beam);
    breachGroup.add(pivot);
    alarmBeams.push(pivot);
  }

  // Overhead heavy bronze chains rattling violently during Breach!
  const breachChains: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 64, 6), bronzeMat);
    chain.position.set(Math.cos(a) * 32, 26, Math.sin(a) * 32);
    chain.rotation.z = Math.PI * 0.42;
    chain.rotation.y = a;
    breachGroup.add(chain);
    breachChains.push(chain);
  }
  const breachAlarmLight = new THREE.PointLight('#ff3040', 90, 180, 1.35);
  breachAlarmLight.position.set(0, 26, 0);
  breachGroup.add(breachAlarmLight);
  landmark.add(breachGroup);
  group.add(landmark);

  // =========================================================================
  // 3. CANON DISTRICT B: CALEX'S FAMILY PALACE & 60m EMPTY WEST WING (+950, -1240)
  // =========================================================================
  const palace = new THREE.Group();
  palace.name = 'CalexFamilyPalace';
  const palY = groundHeightAt(950, -1240);
  palace.position.set(950, palY, -1240);

  // Working Civic Hall (East side of Palace)
  const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(34, 1.0, 28), stoneMat);
  mainFloor.position.set(16, 0.0, 0);
  mainFloor.receiveShadow = true;
  const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(36, 2.0, 30), darkWoodMat);
  mainRoof.position.set(16, 13.5, 0);
  mainRoof.castShadow = true;
  for (const sx of [2, 16, 30]) {
    for (const sz of [-12, 12]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(2.0, 13, 2.0), stoneMat);
      p.position.set(sx, 6.6, sz);
      palace.add(p);
    }
  }
  palace.add(mainFloor, mainRoof);

  // 60m EMPTY WEST WING CORRIDOR (x = -62..-2, z = 0) lined with tall timber doors
  const westWingFloor = new THREE.Mesh(new THREE.BoxGeometry(62, 0.9, 12), stoneMat);
  westWingFloor.position.set(-31, 0.0, 0);
  westWingFloor.receiveShadow = true;
  const wwNorthWall = new THREE.Mesh(new THREE.BoxGeometry(62, 9.5, 1.0), stoneMat);
  wwNorthWall.position.set(-31, 4.8, -5.8);
  const wwSouthWall = new THREE.Mesh(new THREE.BoxGeometry(62, 9.5, 1.0), stoneMat);
  wwSouthWall.position.set(-31, 4.8, 5.8);
  palace.add(westWingFloor, wwNorthWall, wwSouthWall);

  // Tall closed timber doors marching down the eerily quiet 60m West Wing
  for (let dx = -54; dx <= -8; dx += 7.5) {
    for (const sz of [-5.2, 5.2]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.8, 6.2, 0.35), darkWoodMat);
      door.position.set(dx, 3.5, sz);
      palace.add(door);
    }
    const overheadRib = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 12.2), darkWoodMat);
    overheadRib.position.set(dx, 9.6, 0);
    palace.add(overheadRib);
  }

  // Bedroom Suite at far West end (-68, 0) with visibly cracking stone floor!
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(16, 0.9, 16), stoneMat);
  bedFloor.position.set(-68, 0.0, 0);
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.1, 3.6), darkWoodMat);
  bedFrame.position.set(-72, 0.95, -3.5);
  const crackMat = new THREE.MeshBasicMaterial({ color: '#1b1d1c' });
  for (let c = 0; c < 6; c++) {
    const crack = new THREE.Mesh(new THREE.BoxGeometry(5.5 + c * 0.8, 0.08, 0.28), crackMat);
    crack.position.set(-66 + (c - 3) * 1.4, 0.48, (c % 2 === 0 ? 1 : -1) * 2.2);
    crack.rotation.y = (c - 2.5) * 0.42;
    palace.add(crack);
  }
  palace.add(bedFloor, bedFrame);
  group.add(palace);

  // =========================================================================
  // 4. CANON DISTRICT C: LEDGER GATES & HACKERS' HANGOUTS (+940, -960)
  // =========================================================================
  const gatesGroup = new THREE.Group();
  gatesGroup.name = 'EarthLedgerGatesAndHackers';
  const gtY = groundHeightAt(940, -960);
  gatesGroup.position.set(940, gtY, -960);

  // Monumental Chain-Linked Ledger Gate spanning the SW entrance avenue
  const gatePillarL = new THREE.Mesh(new THREE.BoxGeometry(4.2, 22, 4.2), stoneMat);
  gatePillarL.position.set(-14, 11, 0);
  gatePillarL.castShadow = true;
  const gatePillarR = new THREE.Mesh(new THREE.BoxGeometry(4.2, 22, 4.2), stoneMat);
  gatePillarR.position.set(14, 11, 0);
  gatePillarR.castShadow = true;
  const gateLintel = new THREE.Mesh(new THREE.BoxGeometry(34, 3.2, 4.6), darkWoodMat);
  gateLintel.position.set(0, 22.5, 0);
  // Interlocking bronze chain rings draped along the gate lintel
  for (let i = -3; i <= 3; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.34, 8, 18), bronzeMat);
    link.position.set(i * 3.2, 19.2, 0);
    link.rotation.y = i % 2 === 0 ? 0 : Math.PI / 2;
    gatesGroup.add(link);
  }
  gatesGroup.add(gatePillarL, gatePillarR, gateLintel);

  // Walk-In Timber-Stone Hackers' Hangout Bar + Sunken Cellar Node Hideout (+26, -12 local)
  const bar = new THREE.Group();
  bar.position.set(28, 0, -14);
  const barFloor = new THREE.Mesh(new THREE.BoxGeometry(22, 0.6, 18), darkWoodMat);
  const barCounter = new THREE.Mesh(new THREE.BoxGeometry(10, 1.3, 2.0), stoneMat);
  barCounter.position.set(-3, 0.9, -4);
  const barBackWall = new THREE.Mesh(new THREE.BoxGeometry(22, 8.2, 1.0), stoneMat);
  barBackWall.position.set(0, 4.1, -8.8);
  // Blockchain node terminal rack glowing emerald in the hideout corner
  for (let n = 0; n < 3; n++) {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.6, 1.4), slateMat);
    rack.position.set(6.5, 2.1, -6.2 + n * 2.2);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.4, 0.25), emeraldGlowMat);
    strip.position.set(6.5, 2.2, -6.2 + n * 2.2);
    bar.add(rack, strip);
  }
  const barLight = new THREE.PointLight('#6ef5b8', 16, 28, 1.5);
  barLight.position.set(2, 5.2, -3);
  bar.add(barFloor, barCounter, barBackWall, barLight);
  gatesGroup.add(bar);
  group.add(gatesGroup);

  // =========================================================================
  // 5. EARTH NATION TERRACED DISTRICTS (TOWERS, MINT HALLS & VALIDATOR SPIRES)
  // =========================================================================
  const createLedgerTower = (hScale: number, wScale: number): THREE.Group => {
    const tower = new THREE.Group();
    const w = 7.0 * wScale;
    const h = 28.0 * hScale;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w * 1.38, 8.5, w * 1.38), mossStoneMat);
    plinth.position.y = 0.2;
    plinth.castShadow = true;
    const baseVault = new THREE.Mesh(new THREE.BoxGeometry(w * 1.15, h * 0.34, w * 1.15), stoneMat);
    baseVault.position.y = 4.4 + h * 0.17;
    baseVault.castShadow = true;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, h * 0.56, w * 0.86), darkWoodMat);
    shaft.position.y = 4.4 + h * 0.34 + h * 0.28;
    shaft.castShadow = true;

    const balcY = 4.4 + h * 0.86;
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(w * 1.18, 0.9, w * 1.18), stoneMat);
    balcony.position.y = balcY;
    const bronzeBand = new THREE.Mesh(new THREE.BoxGeometry(w * 1.24, 0.4, w * 1.24), bronzeMat);
    bronzeBand.position.y = balcY + 0.55;
    const slitX = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.18, w * 0.14), emeraldGlowMat);
    slitX.position.y = 4.4 + h * 0.62;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.84, h * 0.24, 4), mossStoneMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = balcY + 0.8 + h * 0.12;
    tower.add(plinth, baseVault, shaft, balcony, bronzeBand, slitX, roof);
    tower.add(createContactShadow(w * 1.1, textures.contactShadow, 0.38));
    return tower;
  };

  const createConsensusMintHall = (scale: number): THREE.Group => {
    const hall = new THREE.Group();
    const s = scale;
    const base = new THREE.Mesh(new THREE.BoxGeometry(18 * s, 6.5, 11 * s), slateMat);
    base.castShadow = true;
    hall.add(base);
    for (let i = -1; i <= 1; i++) {
      const bh = (9.5 + (i === 0 ? 5.0 : 0)) * s;
      const block = new THREE.Mesh(new THREE.BoxGeometry(4.8 * s, bh, 8.4 * s), stoneMat);
      block.position.set(i * 5.5 * s, 3.2 + bh * 0.5, 0);
      block.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(5.2 * s, 0.48, 8.8 * s), bronzeMat);
      trim.position.set(i * 5.5 * s, 3.2 + bh + 0.2, 0);
      hall.add(block, trim);
    }
    const chainBar = new THREE.Mesh(new THREE.BoxGeometry(18.6 * s, 0.9, 1.5 * s), emeraldGlowMat);
    chainBar.position.y = 3.2 + 6.4 * s;
    hall.add(chainBar);
    return hall;
  };

  const validatorRings: THREE.Mesh[] = [];
  const createValidatorSpire = (scale: number): THREE.Group => {
    const spire = new THREE.Group();
    const h = 36 * scale;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.6, 7.0, 8), darkWoodMat);
    ped.position.y = 0.4;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.6, h, 8), stoneMat);
    shaft.position.y = 3.8 + h * 0.5;
    shaft.castShadow = true;
    const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, h * 0.72, 6), emeraldGlowMat);
    coreGlow.position.y = 3.8 + h * 0.55;
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(4.2 * scale, 0.28, 8, 24), bronzeMat);
    crownRing.position.y = 3.8 + h + 2.4;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.5 * scale, 0), goldBeaconMat);
    gem.position.y = 3.8 + h + 2.4;
    spire.add(ped, shaft, coreGlow, crownRing, gem);
    validatorRings.push(crownRing);
    return spire;
  };

  const districtRings = [
    { radius: 174, count: 18, hMin: 1.0, hMax: 1.48 },
    { radius: 280, count: 24, hMin: 0.85, hMax: 1.28 },
    { radius: 385, count: 24, hMin: 0.68, hMax: 1.05 },
  ];

  for (const ring of districtRings) {
    for (let i = 0; i < ring.count; i++) {
      const angle = (i / ring.count) * Math.PI * 2 + ring.radius * 0.015;
      let nearRoad = false;
      for (const ra of radAngles) {
        if (Math.abs(Math.atan2(Math.sin(angle - ra), Math.cos(angle - ra))) < 0.14) nearRoad = true;
      }
      if (nearRoad) continue;
      const rr = ring.radius + (rand() - 0.5) * 18;
      const bx = CX + Math.cos(angle) * rr;
      const bz = CZ + Math.sin(angle) * rr;
      // Keep Calex Palace, Ledger Gates/Hackers, and Mycelium Entrance clear!
      if (Math.hypot(bx - 950, bz - -1240) < 92) continue;
      if (Math.hypot(bx - 940, bz - -960) < 74) continue;
      if (Math.hypot(bx - 1015, bz - -1025) < 32) continue;

      const by = groundHeightAt(bx, bz);
      const roll = (i + Math.floor(ring.radius)) % 5;
      if (roll === 0) {
        const hall = createConsensusMintHall(0.92 + rand() * 0.35);
        hall.position.set(bx, by, bz);
        hall.rotation.y = -angle + Math.PI / 2;
        group.add(hall);
        colliders.addCylinder(bx, bz, 8.2, by, 20);
      } else if (roll === 3) {
        const spire = createValidatorSpire(0.88 + rand() * 0.42);
        spire.position.set(bx, by, bz);
        group.add(spire);
        colliders.addCylinder(bx, bz, 4.2, by, 38);
      } else {
        const hScale = ring.hMin + rand() * (ring.hMax - ring.hMin);
        const wScale = 0.88 + rand() * 0.34;
        const tower = createLedgerTower(hScale, wScale);
        tower.position.set(bx, by, bz);
        tower.rotation.y = -angle + Math.PI / 2;
        group.add(tower);
        colliders.addCylinder(bx, bz, 4.8 * wScale, by, 30 * hScale);
      }
    }
  }

  // --- 6. 280 INSTANCED MOSSY CYPRESS & OAK TREES ---
  const treeCount = 280;
  const trunkGeo = new THREE.CylinderGeometry(0.34, 0.62, 4.6, 6);
  trunkGeo.translate(0, 2.3, 0);
  const canopyGeo = new THREE.DodecahedronGeometry(3.1, 1);
  canopyGeo.scale(1.0, 1.42, 1.0);
  canopyGeo.translate(0, 6.5, 0);

  const trunkMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#5c402d', roughness: 0.9, metalness: 0.0 }),
    painterly,
  );
  const canopyMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78, metalness: 0.02 }),
    painterly,
    0.3,
  );
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  trunkInst.castShadow = true;
  canopyInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const foliagePalette = [
    new THREE.Color('#3f7a49'),
    new THREE.Color('#4c8c4a'),
    new THREE.Color('#2f6642'),
    new THREE.Color('#669c52'),
  ];

  let placed = 0;
  for (let i = 0; i < 1100 && placed < treeCount; i++) {
    const r = 104 + rand() * 340;
    if (Math.abs(r - 122) < 12 || Math.abs(r - 226) < 12 || Math.abs(r - 336) < 12) continue;
    const a = rand() * Math.PI * 2;
    const tx = CX + Math.cos(a) * r;
    const tz = CZ + Math.sin(a) * r;
    if (Math.hypot(tx - 950, tz - -1240) < 88) continue;
    if (Math.hypot(tx - 940, tz - -960) < 64) continue;
    if (Math.hypot(tx - 1015, tz - -1025) < 22) continue;

    const ty = groundHeightAt(tx, tz);
    if (ty < 3.5) continue;

    const s = 0.85 + rand() * 0.58;
    dummy.position.set(tx, ty - 0.2, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.9 + rand() * 0.35), s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(placed, dummy.matrix);
    canopyInst.setMatrixAt(placed, dummy.matrix);
    canopyInst.setColorAt(placed, foliagePalette[placed % foliagePalette.length]);
    placed++;
  }
  trunkInst.count = placed;
  canopyInst.count = placed;
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  group.add(trunkInst, canopyInst);

  // Story State Switcher: S3 Merkle Breach!
  let isBreachState = false;
  const applyStoryState = (state: StoryStateId) => {
    isBreachState = state === 's3_merkle_breach';
    breachGroup.visible = isBreachState;
    for (let i = 0; i < archiveBlocks.length; i++) {
      const ab = archiveBlocks[i];
      if (isBreachState) {
        ab.mesh.rotation.set((i % 3 - 1) * 0.14, (i % 5) * 0.08, ((i + 1) % 3 - 1) * 0.12);
        ab.mesh.position.y = ab.basePos.y - (i % 2) * 0.45;
      } else {
        ab.mesh.rotation.set(0, 0, 0);
        ab.mesh.position.copy(ab.basePos);
      }
    }
    if (!isBreachState) {
      emeraldGlowMat.emissive.set('#22c58b');
      emeraldGlowMat.emissiveIntensity = 1.75;
      apexLight.color.set('#34e89e');
      apexLight.intensity = 75;
    }
  };

  return {
    group,
    landmark,
    setStoryState: applyStoryState,
    update: (_dt, elapsed) => {
      merkleCrown.position.y = 88 + Math.sin(elapsed * 1.1) * 1.8;
      apexGem.rotation.y = elapsed * (isBreachState ? 1.8 : 0.45);
      haloOuter.rotation.z = elapsed * (isBreachState ? -1.2 : 0.35);
      haloOuter.rotation.y = elapsed * 0.25;
      cerSeal.rotation.y = elapsed * 0.8;

      if (isBreachState) {
        const flicker = Math.sin(elapsed * 21.0) > 0.25 ? 2.6 : 0.45;
        emeraldGlowMat.emissive.set(Math.sin(elapsed * 7.5) > 0 ? '#ff384c' : '#22c58b');
        emeraldGlowMat.emissiveIntensity = flicker;
        apexLight.color.set(Math.sin(elapsed * 7.5) > 0 ? '#ff384c' : '#34e89e');
        apexLight.intensity = 65 + Math.abs(Math.sin(elapsed * 9.0)) * 90;
        breachAlarmLight.intensity = 60 + Math.abs(Math.sin(elapsed * 6.5)) * 100;

        for (let i = 0; i < alarmBeams.length; i++) {
          alarmBeams[i].rotation.y = elapsed * (1.6 + (i % 2) * 0.4) + i * 1.57;
        }
        for (let i = 0; i < breachChains.length; i++) {
          breachChains[i].rotation.x = Math.sin(elapsed * 14.0 + i * 1.3) * 0.14;
        }
      }

      for (let i = 0; i < orbitingNodes.length; i++) {
        const a = (i / orbitingNodes.length) * Math.PI * 2 + elapsed * (isBreachState ? 1.15 : 0.4);
        orbitingNodes[i].position.x = Math.cos(a) * 17.5;
        orbitingNodes[i].position.z = Math.sin(a) * 17.5;
        orbitingNodes[i].rotation.x = elapsed * 0.8 + i;
      }
      for (let i = 0; i < validatorRings.length; i++) {
        validatorRings[i].rotation.y = elapsed * 0.85 + i;
        validatorRings[i].rotation.x = Math.PI / 3 + Math.sin(elapsed + i) * 0.25;
      }
    },
  };
}
