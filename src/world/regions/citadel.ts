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

const CX = 380;
const CZ = -380;

/**
 * The Citadel (+380, -380) — Earth / Blockchain (10x Scale Metropolis)
 * Features:
 * - 3 concentric paved Ledger Ring Boulevards + 4 radial Consensus Avenues + 130 streetlamps
 * - Archetype A: 8-part Ledger Vault Skyscrapers
 * - Archetype B: Consensus Mint Halls (wide stepped block-chain halls with gilded skybridges)
 * - Archetype C: Validator Clock-Spires (slender obelisks with rotating amber consensus rings)
 * - Monumental 90m-tall Merkle Root landmark + 240 instanced cypress & oak trees
 */
export function buildCitadel(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): RegionBuildResult {
  const group = new THREE.Group();
  group.name = 'TheCitadel';
  const rand = mulberry32(1984);

  const stoneMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.14,
      color: '#ebdec4',
      roughness: 0.84,
      metalness: 0.04,
    }),
    painterly,
  );

  const slateMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#46505e',
      roughness: 0.54,
      metalness: 0.28,
    }),
    painterly,
  );

  const terracottaRoofMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#b85b3f',
      roughness: 0.72,
      metalness: 0.06,
    }),
    painterly,
  );

  const goldMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#dfb053',
      roughness: 0.22,
      metalness: 0.88,
    }),
    painterly,
  );

  const beaconGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffe8a8',
    emissive: '#f5a623',
    emissiveIntensity: 1.55,
    roughness: 0.15,
    metalness: 0.2,
  });

  // --- 1. LEDGER CITY STREET NETWORK ---
  const streetTex = createStreetTexture('#c8ba9b', '#877961', '#f5b942');
  const streetMat = createRoadMaterial(streetTex, '#8c6116', 0.78, 0.08);

  const ringRadii = [68, 132, 198];
  const lampPositions: Array<{ x: number; z: number }> = [];

  for (const r of ringRadii) {
    const pts = sampleRingPoints(CX, CZ, r, 72);
    const road = new THREE.Mesh(
      buildRoadRibbonGeometry({ points: pts, width: 12.5, closed: true }),
      streetMat,
    );
    road.receiveShadow = true;
    group.add(road);

    const lampCount = Math.floor(r / 8);
    for (let i = 0; i < lampCount; i++) {
      const a = (i / lampCount) * Math.PI * 2;
      lampPositions.push({ x: CX + Math.cos(a) * (r + 8.0), z: CZ + Math.sin(a) * (r + 8.0) });
    }
  }

  // 4 Grand Radial Consensus Avenues (+ ceremonial arrival from Genesis Seam SW)
  const radAngles = [Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.25, -Math.PI * 0.75];
  for (const a of radAngles) {
    const rEnd = a === Math.PI * 0.75 ? 265 : 220;
    const pts = sampleRadialPoints(CX, CZ, a, 38, rEnd, 32);
    const ave = new THREE.Mesh(buildRoadRibbonGeometry({ points: pts, width: 14 }), streetMat);
    ave.receiveShadow = true;
    group.add(ave);
  }
  group.add(buildInstancedStreetLamps(lampPositions, '#4b5563', '#ffd978', 6.8));

  // --- 2. ARCHETYPE A: 8-PART LEDGER VAULT SKYSCRAPER ---
  const createLedgerTower = (hScale: number, wScale: number): THREE.Group => {
    const tower = new THREE.Group();
    const w = 6.2 * wScale;
    const h = 24.0 * hScale;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w * 1.4, 8.0, w * 1.4), slateMat);
    plinth.position.y = 0.2;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    tower.add(plinth);

    const baseVault = new THREE.Mesh(new THREE.BoxGeometry(w * 1.16, h * 0.34, w * 1.16), stoneMat);
    baseVault.position.y = 4.2 + h * 0.17;
    baseVault.castShadow = true;
    baseVault.receiveShadow = true;
    tower.add(baseVault);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, h * 0.56, w * 0.86), stoneMat);
    shaft.position.y = 4.2 + h * 0.34 + h * 0.28;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    tower.add(shaft);

    const ribGeo = new THREE.BoxGeometry(w * 0.16, h * 0.64, w * 0.16);
    const ribY = 4.2 + h * 0.34 + h * 0.24;
    const off = w * 0.43;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const rib = new THREE.Mesh(ribGeo, slateMat);
        rib.position.set(sx * off, ribY, sz * off);
        tower.add(rib);
      }
    }

    const balcY = 4.2 + h * 0.86;
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(w * 1.18, 0.9, w * 1.18), stoneMat);
    balcony.position.y = balcY;
    const goldBand = new THREE.Mesh(new THREE.BoxGeometry(w * 1.24, 0.38, w * 1.24), goldMat);
    goldBand.position.y = balcY + 0.55;
    tower.add(balcony, goldBand);

    const slitY = 4.2 + h * 0.62;
    const slitX = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.18, w * 0.14), beaconGlowMat);
    slitX.position.y = slitY;
    const slitZ = new THREE.Mesh(new THREE.BoxGeometry(w * 0.14, h * 0.18, w * 0.92), beaconGlowMat);
    slitZ.position.y = slitY;
    tower.add(slitX, slitZ);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.84, h * 0.26, 4), terracottaRoofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = balcY + 0.8 + h * 0.13;
    roof.castShadow = true;
    tower.add(roof);

    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.28, 3.6, 8), goldMat);
    finial.position.y = balcY + 0.8 + h * 0.26 + 1.5;
    tower.add(finial);

    tower.add(createContactShadow(w * 1.1, textures.contactShadow, 0.38));
    return tower;
  };

  // --- 3. ARCHETYPE B: CONSENSUS MINT HALL (STEPPED BLOCK-CHAIN CIVIC HALL) ---
  const createConsensusMintHall = (scale: number): THREE.Group => {
    const hall = new THREE.Group();
    const s = scale;

    const base = new THREE.Mesh(new THREE.BoxGeometry(16 * s, 6.5, 10 * s), slateMat);
    base.position.y = 0.0;
    base.castShadow = true;
    base.receiveShadow = true;
    hall.add(base);

    // Three interlocking stepped "ledger blocks" linked by gilded horizontal chain bars
    for (let i = -1; i <= 1; i++) {
      const bh = (8.5 + (i === 0 ? 4.5 : 0)) * s;
      const block = new THREE.Mesh(new THREE.BoxGeometry(4.4 * s, bh, 7.6 * s), stoneMat);
      block.position.set(i * 5.0 * s, 3.2 + bh * 0.5, 0);
      block.castShadow = true;
      block.receiveShadow = true;
      hall.add(block);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(4.8 * s, 0.45, 8.0 * s), goldMat);
      trim.position.set(i * 5.0 * s, 3.2 + bh + 0.2, 0);
      hall.add(trim);
    }

    // Glowing horizontal consensus chain bar piercing all three blocks
    const chainBar = new THREE.Mesh(new THREE.BoxGeometry(16.6 * s, 0.85, 1.4 * s), beaconGlowMat);
    chainBar.position.y = 3.2 + 5.8 * s;
    hall.add(chainBar);

    // Terracotta central civic crown
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6 * s, 1.6, 8.4 * s), terracottaRoofMat);
    roof.position.y = 3.2 + 13.8 * s;
    hall.add(roof);

    hall.add(createContactShadow(10 * s, textures.contactShadow, 0.36));
    return hall;
  };

  // --- 4. ARCHETYPE C: VALIDATOR CLOCK-SPIRE (WITH ANIMATED ROTATING CONSENSUS RING) ---
  const validatorRings: THREE.Mesh[] = [];
  const createValidatorSpire = (scale: number): THREE.Group => {
    const spire = new THREE.Group();
    const h = 32 * scale;

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 7.0, 8), slateMat);
    ped.position.y = 0.4;
    ped.castShadow = true;
    spire.add(ped);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.4, h, 8), stoneMat);
    shaft.position.y = 3.8 + h * 0.5;
    shaft.castShadow = true;
    spire.add(shaft);

    const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, h * 0.72, 6), beaconGlowMat);
    coreGlow.position.y = 3.8 + h * 0.55;
    spire.add(coreGlow);

    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(3.8 * scale, 0.26, 8, 24), goldMat);
    crownRing.position.y = 3.8 + h + 2.2;
    spire.add(crownRing);
    validatorRings.push(crownRing);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.4 * scale, 0), beaconGlowMat);
    gem.position.y = 3.8 + h + 2.2;
    spire.add(gem);

    return spire;
  };

  // Populate 4 expansive terraced city districts between the concentric Ledger Boulevards
  const districtRings = [
    { radius: 98, count: 16, hMin: 1.05, hMax: 1.48 },
    { radius: 164, count: 24, hMin: 0.85, hMax: 1.28 },
    { radius: 228, count: 28, hMin: 0.65, hMax: 1.05 },
  ];

  for (const ring of districtRings) {
    for (let i = 0; i < ring.count; i++) {
      const angle = (i / ring.count) * Math.PI * 2 + ring.radius * 0.015;
      // Keep the 4 radial avenues unobstructed
      let nearRoad = false;
      for (const ra of radAngles) {
        const diff = Math.abs(Math.atan2(Math.sin(angle - ra), Math.cos(angle - ra)));
        if (diff < 0.14) nearRoad = true;
      }
      if (nearRoad) continue;

      const rr = ring.radius + (rand() - 0.5) * 14;
      const bx = CX + Math.cos(angle) * rr;
      const bz = CZ + Math.sin(angle) * rr;
      const by = groundHeightAt(bx, bz);

      const roll = (i + Math.floor(ring.radius)) % 5;
      if (roll === 0) {
        const hall = createConsensusMintHall(0.9 + rand() * 0.35);
        hall.position.set(bx, by, bz);
        hall.rotation.y = -angle + Math.PI / 2;
        group.add(hall);
        colliders.addCylinder(bx, bz, 7.5, by, 18);
      } else if (roll === 3) {
        const spire = createValidatorSpire(0.85 + rand() * 0.45);
        spire.position.set(bx, by, bz);
        group.add(spire);
        colliders.addCylinder(bx, bz, 3.8, by, 34);
      } else {
        const hScale = ring.hMin + rand() * (ring.hMax - ring.hMin);
        const wScale = 0.88 + rand() * 0.32;
        const tower = createLedgerTower(hScale, wScale);
        tower.position.set(bx, by, bz);
        tower.rotation.y = -angle + Math.PI / 2;
        group.add(tower);
        colliders.addCylinder(bx, bz, 4.2 * wScale, by, 26 * hScale);
      }
    }
  }

  // Elevated Gilded Chain-Bridges spanning over the 4 radial avenues at r = 132m
  for (const ra of radAngles) {
    const bx = CX + Math.cos(ra) * 132;
    const bz = CZ + Math.sin(ra) * 132;
    const by = groundHeightAt(bx, bz);
    const bridge = new THREE.Group();
    bridge.position.set(bx, by, bz);
    bridge.rotation.y = -ra + Math.PI / 2;

    const span = new THREE.Mesh(new THREE.BoxGeometry(24, 2.2, 4.6), stoneMat);
    span.position.y = 14.5;
    span.castShadow = true;
    const goldRail = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.55, 5.0), goldMat);
    goldRail.position.y = 15.8;
    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(3.2, 16, 4.4), slateMat);
    leftLeg.position.set(-10.8, 7.5, 0);
    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(3.2, 16, 4.4), slateMat);
    rightLeg.position.set(10.8, 7.5, 0);
    bridge.add(span, goldRail, leftLeg, rightLeg);
    group.add(bridge);
  }

  // --- 5. MONUMENTAL HERO LANDMARK: THE MERKLE ROOT (~90m TALL) ---
  const landmark = new THREE.Group();
  landmark.name = 'TheMerkleRoot';
  const sumY = groundHeightAt(CX, CZ);
  landmark.position.set(CX, sumY, CZ);

  const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(30, 34, 4.2, 8), slateMat);
  dais1.position.y = 0.5;
  dais1.receiveShadow = true;
  dais1.castShadow = true;
  landmark.add(dais1);

  const dais2 = new THREE.Mesh(new THREE.CylinderGeometry(21, 23.5, 3.6, 8), stoneMat);
  dais2.position.y = 4.2;
  dais2.receiveShadow = true;
  dais2.castShadow = true;
  landmark.add(dais2);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 7.4, 60, 8), stoneMat);
  trunk.position.y = 35;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  landmark.add(trunk);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 22, 4.5, Math.sin(a) * 22),
      new THREE.Vector3(Math.cos(a) * 17, 30, Math.sin(a) * 17),
      new THREE.Vector3(Math.cos(a) * 9.5, 54, Math.sin(a) * 9.5),
      new THREE.Vector3(Math.cos(a) * 3.5, 72, Math.sin(a) * 3.5),
    ]);
    const branch = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 1.8, 6, false), stoneMat);
    branch.castShadow = true;
    landmark.add(branch);

    const nodeBlock = new THREE.Mesh(new THREE.BoxGeometry(4.6, 4.6, 4.6), goldMat);
    nodeBlock.position.set(Math.cos(a) * 16.5, 31, Math.sin(a) * 16.5);
    nodeBlock.rotation.y = a;
    nodeBlock.castShadow = true;
    landmark.add(nodeBlock);
  }

  for (const ry of [24, 44, 62]) {
    const rRadius = 13.5 - (ry - 24) * 0.14;
    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(rRadius, 0.7, 8, 8), goldMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = ry;
    landmark.add(ringMesh);
  }

  const merkleCrown = new THREE.Group();
  merkleCrown.position.y = 82;

  const apexGem = new THREE.Mesh(new THREE.OctahedronGeometry(6.5, 0), beaconGlowMat);
  apexGem.scale.set(0.85, 1.5, 0.85);
  merkleCrown.add(apexGem);

  const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(13.5, 0.45, 10, 40), goldMat);
  haloOuter.rotation.x = Math.PI / 2.4;
  merkleCrown.add(haloOuter);

  const orbitingNodes: THREE.Mesh[] = [];
  const nodeGeo = new THREE.OctahedronGeometry(1.9, 0);
  for (let i = 0; i < 8; i++) {
    const nMesh = new THREE.Mesh(nodeGeo, goldMat);
    const a = (i / 8) * Math.PI * 2;
    nMesh.position.set(Math.cos(a) * 15.5, (i % 2 === 0 ? 1 : -1) * 3.2, Math.sin(a) * 15.5);
    merkleCrown.add(nMesh);
    orbitingNodes.push(nMesh);
  }

  const apexLight = new THREE.PointLight('#ffcf6e', 55, 130, 1.4);
  merkleCrown.add(apexLight);
  landmark.add(merkleCrown);
  colliders.addCylinder(CX, CZ, 22, sumY, 75);
  group.add(landmark);

  // --- 6. 240 INSTANCED GHIBLI CYPRESS & MEADOW TREES ---
  const treeCount = 240;
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.58, 4.4, 6);
  trunkGeo.translate(0, 2.2, 0);
  const canopyGeo = new THREE.DodecahedronGeometry(2.9, 1);
  canopyGeo.scale(1.0, 1.42, 1.0);
  canopyGeo.translate(0, 6.2, 0);

  const trunkMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#6b4f3a', roughness: 0.9, metalness: 0.0 }),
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
    new THREE.Color('#4c8c4a'),
    new THREE.Color('#5fa354'),
    new THREE.Color('#3f7a49'),
    new THREE.Color('#78ad58'),
  ];

  let placed = 0;
  for (let i = 0; i < 800 && placed < treeCount; i++) {
    const r = 46 + rand() * 230;
    const a = rand() * Math.PI * 2;
    // Keep clear of the 3 ring road bands
    if (Math.abs(r - 68) < 10 || Math.abs(r - 132) < 10 || Math.abs(r - 198) < 10) continue;
    const tx = CX + Math.cos(a) * r;
    const tz = CZ + Math.sin(a) * r;
    const ty = groundHeightAt(tx, tz);
    if (ty < 3.0) continue;

    const s = 0.85 + rand() * 0.55;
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

  return {
    group,
    landmark,
    update: (_dt, elapsed) => {
      merkleCrown.position.y = 82 + Math.sin(elapsed * 1.1) * 1.6;
      apexGem.rotation.y = elapsed * 0.45;
      haloOuter.rotation.z = elapsed * 0.35;
      haloOuter.rotation.y = elapsed * 0.25;
      for (let i = 0; i < orbitingNodes.length; i++) {
        const a = (i / orbitingNodes.length) * Math.PI * 2 + elapsed * 0.4;
        orbitingNodes[i].position.x = Math.cos(a) * 15.5;
        orbitingNodes[i].position.z = Math.sin(a) * 15.5;
        orbitingNodes[i].rotation.x = elapsed * 0.8 + i;
      }
      for (let i = 0; i < validatorRings.length; i++) {
        validatorRings[i].rotation.y = elapsed * 0.85 + i;
        validatorRings[i].rotation.x = Math.PI / 3 + Math.sin(elapsed + i) * 0.25;
      }
    },
  };
}
