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
import { groundHeightAt, WATER_LEVEL } from '../terrain';
import { ProceduralTextures } from '../textures';
import { RegionBuildResult } from './genesisSeam';

const CX = -380;
const CZ = 380;
const DECK_Y = WATER_LEVEL + 1.8;

/**
 * The Collective (-380, +380) — Water / Nanotech (10x Sub-Sea Nanobot Lake Metropolis)
 * Features:
 * - 3 sweeping elevated Pearl Hydro-Concourse Rings + 6 radial water avenues + 140 teal bollards
 * - Archetype A: 7-part Hydro-Fabricator Domes
 * - Archetype B: Nanite Assembly Spires (curved chrome fins cradling floating iridescent droplets)
 * - Archetype C: Bio-Filtration Terrace Labs (stacked glowing teal ring decks along water streets)
 * - Grand 72m Swarm Nexus with 84 orbiting nanite drones + 180 floating collector buoys
 */
export function buildCollective(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): RegionBuildResult {
  const group = new THREE.Group();
  group.name = 'TheCollective';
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

  const deepTealMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#1b4f59',
      roughness: 0.58,
      metalness: 0.32,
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

  // --- 1. ELEVATED PEARL HYDRO-CONCOURSE WATER STREETS ---
  const streetTex = createStreetTexture('#d3e6e8', '#1f5b66', '#2ec4b6');
  const streetMat = createRoadMaterial(streetTex, '#1a9e91', 0.42, 0.35);

  const ringRadii = [72, 138, 208];
  const lampPositions: Array<{ x: number; z: number; y?: number }> = [];

  for (const r of ringRadii) {
    const pts = sampleRingPoints(CX, CZ, r, 72);
    const waterRing = new THREE.Mesh(
      buildRoadRibbonGeometry({ points: pts, width: 12, minY: DECK_Y, yOffset: 0.2, closed: true }),
      streetMat,
    );
    waterRing.receiveShadow = true;
    group.add(waterRing);

    const lampCount = Math.floor(r / 9);
    for (let i = 0; i < lampCount; i++) {
      const a = (i / lampCount) * Math.PI * 2;
      const lx = CX + Math.cos(a) * (r + 7.2);
      const lz = CZ + Math.sin(a) * (r + 7.2);
      lampPositions.push({ x: lx, z: lz, y: Math.max(groundHeightAt(lx, lz), DECK_Y) });
    }
  }

  // 6 Radial Water Boulevards spanning across Nanobot Lake + NE highway link to Genesis Seam
  const radAngles = [
    -Math.PI * 0.25, // NE toward Genesis Seam
    Math.PI * 0.08,
    Math.PI * 0.42,
    Math.PI * 0.75,
    -Math.PI * 0.92,
    -Math.PI * 0.58,
  ];
  for (const a of radAngles) {
    const rEnd = a === -Math.PI * 0.25 ? 275 : 228;
    const pts = sampleRadialPoints(CX, CZ, a, 32, rEnd, 32);
    const causeway = new THREE.Mesh(
      buildRoadRibbonGeometry({ points: pts, width: 12.5, minY: DECK_Y, yOffset: 0.2 }),
      streetMat,
    );
    causeway.receiveShadow = true;
    group.add(causeway);
  }
  group.add(buildInstancedStreetLamps(lampPositions, '#205963', '#52f0df', 5.8));

  // --- 2. ARCHETYPE A: 7-PART HYDRO-FABRICATOR DOME ---
  const createHydroDome = (scale: number): THREE.Group => {
    const dome = new THREE.Group();
    const r = 6.2 * scale;

    const piling = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.92, 13.5, 16), deepTealMat);
    piling.position.y = -5.5;
    dome.add(piling);

    const deck = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.28, r * 1.15, 0.95, 24), pearlMat);
    deck.position.y = 1.6;
    deck.receiveShadow = true;
    deck.castShadow = true;
    dome.add(deck);

    const glowTrim = new THREE.Mesh(new THREE.TorusGeometry(r * 1.24, 0.16, 8, 28), nanoGlowMat);
    glowTrim.rotation.x = Math.PI / 2;
    glowTrim.position.y = 2.1;
    dome.add(glowTrim);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 0.94, 3.2 * scale, 18), deepTealMat);
    drum.position.y = 2.0 + 1.6 * scale;
    dome.add(drum);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.92, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      pearlMat,
    );
    cap.position.y = 2.0 + 3.0 * scale;
    cap.castShadow = true;
    dome.add(cap);

    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.96, 0.18 * scale, 8, 24, Math.PI),
        chromeMat,
      );
      rib.position.y = 2.0 + 2.9 * scale;
      rib.rotation.y = (i * Math.PI) / 3;
      dome.add(rib);
    }

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.3, 4.6 * scale, 8), chromeMat);
    spire.position.y = 2.0 + 3.0 * scale + r * 0.92 + 1.8 * scale;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.65 * scale, 12, 12), nanoGlowMat);
    orb.position.y = spire.position.y + 2.5 * scale;
    dome.add(spire, orb);

    return dome;
  };

  // --- 3. ARCHETYPE B: NANITE ASSEMBLY SPIRE (FLOATING NANITE DROPLET + CURVED FINS) ---
  const assemblyOrbs: THREE.Mesh[] = [];
  const createNaniteSpire = (scale: number): THREE.Group => {
    const sp = new THREE.Group();
    const h = 28 * scale;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.8 * scale, 6.2 * scale, 12, 12), deepTealMat);
    base.position.y = -4.0;
    sp.add(base);

    const platform = new THREE.Mesh(new THREE.CylinderGeometry(5.6 * scale, 5.2 * scale, 1.1, 16), pearlMat);
    platform.position.y = 2.0;
    sp.add(platform);

    // Three sweeping upward chrome assembly fins framing a glowing nanite column
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 4.5 * scale, 2.2, Math.sin(a) * 4.5 * scale),
        new THREE.Vector3(Math.cos(a + 0.3) * 3.4 * scale, h * 0.5, Math.sin(a + 0.3) * 3.4 * scale),
        new THREE.Vector3(Math.cos(a + 0.6) * 1.4 * scale, h, Math.sin(a + 0.6) * 1.4 * scale),
      ]);
      const fin = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.55 * scale, 6, false), chromeMat);
      fin.castShadow = true;
      sp.add(fin);
    }

    const coreOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1 * scale, 1), nanoGlowMat);
    coreOrb.position.y = h * 0.66;
    sp.add(coreOrb);
    assemblyOrbs.push(coreOrb);

    return sp;
  };

  // --- 4. ARCHETYPE C: BIO-FILTRATION TERRACE LAB ---
  const createFiltrationLab = (scale: number): THREE.Group => {
    const lab = new THREE.Group();
    const s = scale;

    const hull = new THREE.Mesh(new THREE.CylinderGeometry(8.5 * s, 9.6 * s, 10, 18), deepTealMat);
    hull.position.y = -3.4;
    lab.add(hull);

    for (let tier = 0; tier < 3; tier++) {
      const r = (8.4 - tier * 1.8) * s;
      const y = 2.0 + tier * 3.6 * s;
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.06, 1.2 * s, 20), pearlMat);
      deck.position.y = y;
      deck.castShadow = true;
      deck.receiveShadow = true;
      lab.add(deck);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.96, 0.22, 8, 28), nanoGlowMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y + 0.75 * s;
      lab.add(ring);
    }

    return lab;
  };

  // Populate aquatic lake districts + shoreline promenade districts
  const aquaticRings = [
    { radius: 104, count: 16 },
    { radius: 172, count: 22 },
    { radius: 242, count: 22 },
  ];

  for (const ring of aquaticRings) {
    for (let i = 0; i < ring.count; i++) {
      const angle = (i / ring.count) * Math.PI * 2 + ring.radius * 0.014;
      let nearRoad = false;
      for (const ra of radAngles) {
        if (Math.abs(Math.atan2(Math.sin(angle - ra), Math.cos(angle - ra))) < 0.13) nearRoad = true;
      }
      if (nearRoad) continue;

      const rr = ring.radius + (rand() - 0.5) * 16;
      const bx = CX + Math.cos(angle) * rr;
      const bz = CZ + Math.sin(angle) * rr;
      const baseH = ring.radius > 220 ? Math.max(groundHeightAt(bx, bz), WATER_LEVEL) : WATER_LEVEL;

      const pick = (i + Math.floor(ring.radius)) % 4;
      if (pick === 0) {
        const sp = createNaniteSpire(0.9 + rand() * 0.45);
        sp.position.set(bx, baseH, bz);
        group.add(sp);
        colliders.addCylinder(bx, bz, 5.2, baseH, 30);
      } else if (pick === 2) {
        const lab = createFiltrationLab(0.85 + rand() * 0.35);
        lab.position.set(bx, baseH, bz);
        group.add(lab);
        colliders.addCylinder(bx, bz, 8.2, baseH, 14);
      } else {
        const sc = 0.85 + rand() * 0.42;
        const dome = createHydroDome(sc);
        dome.position.set(bx, baseH, bz);
        if (ring.radius > 220) {
          dome.add(createContactShadow(6.5 * sc, textures.contactShadow, 0.34));
        }
        group.add(dome);
        colliders.addCylinder(bx, bz, 6.4 * sc, baseH, 16);
      }
    }
  }

  // --- 5. GRAND HERO LANDMARK: THE SWARM NEXUS (72m HYDRO-ARCHES + 84 DRONES) ---
  const landmark = new THREE.Group();
  landmark.name = 'TheSwarmNexus';
  landmark.position.set(CX, WATER_LEVEL, CZ);

  const harborBase = new THREE.Mesh(new THREE.CylinderGeometry(32, 36, 12, 36), deepTealMat);
  harborBase.position.y = -4.2;
  harborBase.receiveShadow = true;
  landmark.add(harborBase);

  const harborDeck = new THREE.Mesh(new THREE.CylinderGeometry(30, 31, 1.4, 36), pearlMat);
  harborDeck.position.y = 2.0;
  harborDeck.receiveShadow = true;
  landmark.add(harborDeck);

  const deckGlow = new THREE.Mesh(new THREE.TorusGeometry(28.5, 0.32, 10, 56), nanoGlowMat);
  deckGlow.rotation.x = Math.PI / 2;
  deckGlow.position.y = 2.85;
  landmark.add(deckGlow);

  for (let i = 0; i < 2; i++) {
    const rot = (i * Math.PI) / 2 + Math.PI / 4;
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-40, -2, 0),
      new THREE.Vector3(-32, 36, 0),
      new THREE.Vector3(0, 74, 0),
      new THREE.Vector3(32, 36, 0),
      new THREE.Vector3(40, -2, 0),
    ]);
    const archMesh = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 36, 2.5, 10, false), pearlMat);
    archMesh.rotation.y = rot;
    archMesh.castShadow = true;
    landmark.add(archMesh);

    const trimArch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 32, 0.78, 8, false), chromeMat);
    trimArch.scale.set(0.93, 0.94, 0.93);
    trimArch.rotation.y = rot;
    landmark.add(trimArch);
  }

  const swarmCore = new THREE.Group();
  swarmCore.position.y = 40;

  const naniteSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(9.2, 2), chromeMat);
  const innerPulse = new THREE.Mesh(new THREE.IcosahedronGeometry(7.6, 1), nanoGlowMat);
  swarmCore.add(naniteSphere, innerPulse);

  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(16.5, 0.42, 10, 56), nanoGlowMat);
  ring1.rotation.x = Math.PI / 2.2;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(21.0, 0.32, 10, 56), chromeMat);
  ring2.rotation.y = Math.PI / 3;
  swarmCore.add(ring1, ring2);

  const droneCount = 84;
  const droneGeo = new THREE.OctahedronGeometry(0.88, 0);
  const droneInst = new THREE.InstancedMesh(droneGeo, nanoGlowMat, droneCount);
  droneInst.frustumCulled = false;
  swarmCore.add(droneInst);

  const nexusLight = new THREE.PointLight('#4de8d9', 65, 165, 1.4);
  swarmCore.add(nexusLight);
  landmark.add(swarmCore);
  colliders.addCylinder(CX, CZ, 18, WATER_LEVEL, 60);
  group.add(landmark);

  // --- 6. 180 INSTANCED FLOATING NANITE COLLECTOR BUOYS ---
  const buoyCount = 180;
  const buoyGeo = new THREE.CylinderGeometry(1.6, 0.8, 0.85, 8);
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
    const r = 38 + rand() * 185;
    const a = rand() * Math.PI * 2;
    const bx = CX + Math.cos(a) * r;
    const bz = CZ + Math.sin(a) * r;
    const s = 0.85 + rand() * 0.75;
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

  const _droneDummy = new THREE.Object3D();

  return {
    group,
    landmark,
    update: (_dt, elapsed) => {
      swarmCore.position.y = 40 + Math.sin(elapsed * 1.1) * 2.0;
      naniteSphere.rotation.y = elapsed * 0.32;
      naniteSphere.rotation.x = elapsed * 0.18;
      innerPulse.scale.setScalar(1.0 + Math.sin(elapsed * 2.5) * 0.08);
      ring1.rotation.z = elapsed * 0.48;
      ring1.rotation.y = elapsed * 0.22;
      ring2.rotation.x = -elapsed * 0.36;
      ring2.rotation.z = -elapsed * 0.28;

      for (let i = 0; i < assemblyOrbs.length; i++) {
        assemblyOrbs[i].rotation.y = elapsed * 0.9 + i;
      }

      for (let i = 0; i < droneCount; i++) {
        const theta = (i / droneCount) * Math.PI * 2 + elapsed * (0.4 + (i % 4) * 0.1);
        const rad = 13 + (i % 6) * 2.4;
        const yOff = Math.sin(elapsed * 1.5 + i * 0.7) * 6.5;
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
