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

const CX = 1150;
const CZ = 1150;

/**
 * Fire Nation · The Hive (+1150, +1150) — Strict Fire / AI Tech-Separation
 * Vertical social hierarchy & canon set-pieces:
 * - Low Ward (+890, +940): Soot alleys, sputtering lamps, Coil Street Bakery (+875,+920),
 *   climbable Tannery Roof (+915,+960), walk-in Low Ward Gang Den (+905,+995) with debt ledger & scratched chits
 * - Uphill Ascent & Upper Flame Streets (+1040, +1040): steady reasoning-flame lamps & carved-crest Fire-Houses
 * - Geothermal Volcanic Caldera & Honeycomb Core (+1150, +1150): magma lake, hex-spires, cooling stacks, gyro-reactor
 * - AI Hive Server Facility (+1330, +1260): cold blue-white sterile neural server aisles (S4 Wai Recall)
 */
export function buildHive(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): RegionBuildResult {
  const group = new THREE.Group();
  group.name = 'FireNationTheHive';
  const rand = mulberry32(4049);

  const obsidianMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.obsidian,
      bumpMap: textures.stoneBump,
      bumpScale: 0.18,
      color: '#342c36',
      roughness: 0.64,
      metalness: 0.24,
    }),
    painterly,
  );

  const sootBrickMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.obsidian,
      bumpMap: textures.stoneBump,
      bumpScale: 0.22,
      color: '#463a39',
      roughness: 0.88,
      metalness: 0.08,
    }),
    painterly,
  );

  const warmTimberMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#5a3d2b',
      roughness: 0.85,
      metalness: 0.04,
    }),
    painterly,
  );

  const brassMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#c98a42',
      roughness: 0.24,
      metalness: 0.88,
    }),
    painterly,
  );

  const darkSteelMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#201d24',
      roughness: 0.34,
      metalness: 0.72,
    }),
    painterly,
  );

  const emberMat = new THREE.MeshStandardMaterial({
    color: '#ff9642',
    emissive: '#f24e1e',
    emissiveIntensity: 1.9,
    roughness: 0.2,
    metalness: 0.1,
  });

  const warmFlameMat = new THREE.MeshStandardMaterial({
    color: '#ffe29c',
    emissive: '#ff8a2b',
    emissiveIntensity: 2.0,
    roughness: 0.18,
  });

  const sputterBulbMat = new THREE.MeshStandardMaterial({
    color: '#ffae66',
    emissive: '#d9531e',
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });

  const coldWhiteMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#e2ebf5',
      roughness: 0.26,
      metalness: 0.35,
    }),
    painterly,
  );

  const aiServerBlueMat = new THREE.MeshStandardMaterial({
    color: '#c8ecff',
    emissive: '#38a8ff',
    emissiveIntensity: 1.95,
    roughness: 0.14,
    metalness: 0.25,
  });

  // =========================================================================
  // 1. VOLCANIC STREETS, UPHILL FLAME AVENUE & RING TRANSITWAYS
  // =========================================================================
  const streetTex = createStreetTexture('#29242d', '#54464e', '#f5692b');
  const streetMat = createRoadMaterial(streetTex, '#c73a10', 0.68, 0.24);

  const ringRadii = [148, 252, 355];
  const lampPositions: Array<{ x: number; z: number }> = [];

  for (const r of ringRadii) {
    const pts = sampleRingPoints(CX, CZ, r, 84);
    const ringRoad = new THREE.Mesh(
      buildRoadRibbonGeometry({ points: pts, width: 14, closed: true }),
      streetMat,
    );
    ringRoad.receiveShadow = true;
    group.add(ringRoad);

    const lampCount = Math.floor(r / 14);
    for (let i = 0; i < lampCount; i++) {
      const a = (i / lampCount) * Math.PI * 2;
      lampPositions.push({ x: CX + Math.cos(a) * (r + 9.2), z: CZ + Math.sin(a) * (r + 9.2) });
    }
  }

  const radAngles = [-Math.PI * 0.75, Math.PI * 0.25, -Math.PI * 0.25, Math.PI * 0.75];
  for (const a of radAngles) {
    const rStart = a === -Math.PI * 0.75 ? 74 : 148;
    const rEnd = a === -Math.PI * 0.75 ? 465 : 375;
    const pts = sampleRadialPoints(CX, CZ, a, rStart, rEnd, 42);
    const ave = new THREE.Mesh(buildRoadRibbonGeometry({ points: pts, width: 15 }), streetMat);
    ave.receiveShadow = true;
    group.add(ave);

    const gx = CX + Math.cos(a) * 195;
    const gz = CZ + Math.sin(a) * 195;
    const gy = groundHeightAt(gx, gz);
    const gantry = new THREE.Group();
    gantry.position.set(gx, gy, gz);
    gantry.rotation.y = -a + Math.PI / 2;

    const legL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 18, 2.4), darkSteelMat);
    legL.position.set(-10.2, 8.5, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(2.4, 18, 2.4), darkSteelMat);
    legR.position.set(10.2, 8.5, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(24, 2.0, 2.8), obsidianMat);
    beam.position.y = 17.5;
    const conduit = new THREE.Mesh(new THREE.BoxGeometry(23, 0.55, 0.8), emberMat);
    conduit.position.y = 16.4;
    gantry.add(legL, legR, beam, conduit);
    group.add(gantry);
  }
  group.add(buildInstancedStreetLamps(lampPositions, '#2b242f', '#ff7b36', 7.8));

  // =========================================================================
  // 2. CANON DISTRICT A: LOW WARD (+890, +940)
  //    Coil Street Bakery, Climbable Tannery Roof, Sputtering Lamps & Gang Den
  // =========================================================================
  const lowWard = new THREE.Group();
  lowWard.name = 'FireLowWard';
  const lwY = groundHeightAt(890, 940);

  // Soot-stained cobbled plaza slab
  const lwSlab = new THREE.Mesh(new THREE.BoxGeometry(118, 0.6, 118), sootBrickMat);
  lwSlab.position.set(895, lwY - 0.15, 955);
  lwSlab.receiveShadow = true;
  lowWard.add(lwSlab);

  // Narrow soot tenement facades flanking Coil Street
  const alleyBuildings: Array<[number, number, number, number, number]> = [
    [852, 932, 12, 11, 16],
    [852, 958, 12, 13, 18],
    [860, 988, 14, 10, 14],
    [936, 922, 14, 12, 15],
    [940, 952, 13, 14, 18],
  ];
  for (const [bx, bz, bw, bh, bd] of alleyBuildings) {
    const by = groundHeightAt(bx, bz);
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), sootBrickMat);
    b.position.set(bx, by + bh * 0.5 - 0.4, bz);
    b.castShadow = true;
    b.receiveShadow = true;
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.8, 0.6, bd + 0.8), darkSteelMat);
    cornice.position.set(bx, by + bh - 0.2, bz);
    lowWard.add(b, cornice);
    colliders.addCylinder(bx, bz, Math.max(bw, bd) * 0.52, by, bh);
  }

  // Sputtering / broken Low Ward street lamps (animated flicker!)
  const sputterLights: THREE.PointLight[] = [];
  for (const [lx, lz] of [
    [872, 940],
    [892, 945],
    [886, 972],
    [912, 942],
  ]) {
    const ly = groundHeightAt(lx, lz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 5.4, 6), darkSteelMat);
    pole.position.set(lx, ly + 2.7, lz);
    pole.rotation.z = 0.09; // crooked weathered pole
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), sputterBulbMat);
    globe.position.set(lx - 0.45, ly + 5.3, lz);
    lowWard.add(pole, globe);
  }
  const sputterLight = new THREE.PointLight('#ff8438', 14, 38, 1.6);
  sputterLight.position.set(885, lwY + 5.5, 948);
  lowWard.add(sputterLight);
  sputterLights.push(sputterLight);

  // COIL STREET BAKERY (+875, +920): Warm open-front neighborhood hearth & brick flue
  const bakery = new THREE.Group();
  const bakY = groundHeightAt(875, 920);
  bakery.position.set(875, bakY, 920);
  const bakBody = new THREE.Mesh(new THREE.BoxGeometry(14, 7.6, 11), sootBrickMat);
  bakBody.position.set(0, 3.8, -2.5);
  bakBody.castShadow = true;
  const bakFlue = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.35, 13.5, 8), sootBrickMat);
  bakFlue.position.set(-4.5, 6.8, -5.0);
  const bakAwning = new THREE.Mesh(
    new THREE.BoxGeometry(14.6, 0.35, 4.4),
    new THREE.MeshStandardMaterial({ color: '#8f3a26', roughness: 0.78 }),
  );
  bakAwning.position.set(0, 4.2, 4.6);
  bakAwning.rotation.x = 0.18;
  const bakOvenGlow = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 0.5), warmFlameMat);
  bakOvenGlow.position.set(0, 2.1, 3.1);
  const bakCounter = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.1, 1.6), warmTimberMat);
  bakCounter.position.set(0, 0.55, 4.2);
  bakery.add(bakBody, bakFlue, bakAwning, bakOvenGlow, bakCounter);
  lowWard.add(bakery);

  // CLIMBABLE TANNERY ROOF (+915, +960): Stepped tannery warehouse + timber ramp onto rooftop drying racks
  const tannery = new THREE.Group();
  const tanY = groundHeightAt(915, 960);
  tannery.position.set(915, tanY, 960);
  const tanHall = new THREE.Mesh(new THREE.BoxGeometry(18, 6.2, 16), sootBrickMat);
  tanHall.position.set(0, 3.1, 0);
  tanHall.castShadow = true;
  tanHall.receiveShadow = true;
  // Walkable wooden access ramp leading onto the Tannery Roof!
  const tanRamp = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.5, 14.5), warmTimberMat);
  tanRamp.position.set(-11.4, 3.1, 2.0);
  tanRamp.rotation.x = -0.44;
  // Rooftop leather drying racks & chimney stack
  for (const rz of [-4.5, 0, 4.5]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(10, 0.25, 0.25), warmTimberMat);
    frame.position.set(1.5, 8.2, rz);
    const hide = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.8),
      new THREE.MeshStandardMaterial({ color: '#7a5136', roughness: 0.9, side: THREE.DoubleSide }),
    );
    hide.position.set(1.5, 7.2, rz);
    tannery.add(frame, hide);
  }
  tannery.add(tanHall, tanRamp);
  lowWard.add(tannery);

  // WALK-IN LOW WARD GANG DEN (+905, +995): Open arched hall with Fernando's debt ledger & scratched chits
  const gangDen = new THREE.Group();
  const gdY = groundHeightAt(905, 995);
  gangDen.position.set(905, gdY, 995);
  const gdFloor = new THREE.Mesh(new THREE.BoxGeometry(18, 0.45, 16), sootBrickMat);
  gdFloor.receiveShadow = true;
  const gdBackWall = new THREE.Mesh(new THREE.BoxGeometry(18, 8.2, 1.1), sootBrickMat);
  gdBackWall.position.set(0, 4.1, 7.8);
  const gdLeftWall = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.2, 16), sootBrickMat);
  gdLeftWall.position.set(-8.6, 4.1, 0);
  const gdRightWall = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.2, 16), sootBrickMat);
  gdRightWall.position.set(8.6, 4.1, 0);
  // Open-beam roof for clean 3rd-person camera sightlines
  for (const bz of [-6, 0, 6]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.7, 1.0), darkSteelMat);
    beam.position.set(0, 8.2, bz);
    gangDen.add(beam);
  }
  // Heavy debt-ledger table + open parchment ledger + dark stone chits scratched with circle-and-line!
  const ledgerTable = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.1, 2.8), warmTimberMat);
  ledgerTable.position.set(0, 0.7, 1.8);
  const ledgerBook = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.14, 1.1),
    new THREE.MeshStandardMaterial({ color: '#e5d6b8', roughness: 0.88 }),
  );
  ledgerBook.position.set(-1.1, 1.32, 1.8);
  // Dark stone chits with bright scratched circle-and-line emblem
  const chitMat = new THREE.MeshStandardMaterial({ color: '#262328', roughness: 0.65 });
  const scratchMat = new THREE.MeshBasicMaterial({ color: '#e8d8c0' });
  for (let c = 0; c < 5; c++) {
    const cx = 0.6 + c * 0.45;
    const cz = 1.5 + (c % 2) * 0.5;
    const chit = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 10), chitMat);
    chit.position.set(cx, 1.29, cz);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 12), scratchMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(cx, 1.34, cz);
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.022), scratchMat);
    line.position.set(cx, 1.34, cz);
    gangDen.add(chit, ring, line);
  }
  const denLantern = new THREE.PointLight('#ff8f3a', 18, 28, 1.5);
  denLantern.position.set(0, 5.2, 1.8);
  gangDen.add(gdFloor, gdBackWall, gdLeftWall, gdRightWall, ledgerTable, ledgerBook, denLantern);
  lowWard.add(gangDen);
  group.add(lowWard);

  // =========================================================================
  // 3. CANON DISTRICT B: UPPER FLAME STREETS & AFFLUENT FIRE-HOUSES (+1040, +1040)
  // =========================================================================
  const upperGroup = new THREE.Group();
  upperGroup.name = 'FireUpperHouses';
  const houseCoords: Array<[number, number, number]> = [
    [1018, 1068, Math.PI * 0.25],
    [1066, 1018, -Math.PI * 0.75],
    [1002, 1044, Math.PI * 0.25],
    [1046, 998, -Math.PI * 0.75],
  ];
  for (const [hx, hz, rotY] of houseCoords) {
    const hy = groundHeightAt(hx, hz);
    const house = new THREE.Group();
    house.position.set(hx, hy, hz);
    house.rotation.y = rotY;
    const body = new THREE.Mesh(new THREE.BoxGeometry(16, 12.5, 13), obsidianMat);
    body.position.y = 6.0;
    body.castShadow = true;
    const brassTrim = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.7, 13.6), brassMat);
    brassTrim.position.y = 12.4;
    // Affluent double door with gleaming brass handles & carved flame crest above!
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.2, 5.2, 0.4), warmTimberMat);
    door.position.set(0, 2.6, 6.6);
    for (const dx of [-0.55, 0.55]) {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.4, 8), brassMat);
      handle.position.set(dx, 2.5, 6.88);
      house.add(handle);
    }
    const flameCrest = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), warmFlameMat);
    flameCrest.scale.set(0.7, 1.55, 0.35);
    flameCrest.position.set(0, 6.8, 6.75);
    house.add(body, brassTrim, door, flameCrest);
    upperGroup.add(house);
    colliders.addCylinder(hx, hz, 8.2, hy, 13);
  }
  group.add(upperGroup);

  // =========================================================================
  // 4. CANON DISTRICT C: COLD BLUE-WHITE AI HIVE SERVER FACILITY (+1330, +1260)
  //    Season 4 Wai Recall Set-Piece — Stark Sterile Server Aisles
  // =========================================================================
  const serverFac = new THREE.Group();
  serverFac.name = 'AIHiveServerFacility';
  const srvY = groundHeightAt(1330, 1260);
  serverFac.position.set(1330, srvY, 1260);

  const srvFloor = new THREE.Mesh(new THREE.BoxGeometry(48, 0.9, 36), coldWhiteMat);
  srvFloor.position.y = 0.0;
  srvFloor.receiveShadow = true;
  serverFac.add(srvFloor);

  // Stark white outer walls with wide 12m West entrance facing the Caldera
  const srvBack = new THREE.Mesh(new THREE.BoxGeometry(1.4, 12.5, 36), coldWhiteMat);
  srvBack.position.set(23.5, 6.2, 0);
  const srvNorth = new THREE.Mesh(new THREE.BoxGeometry(48, 12.5, 1.4), coldWhiteMat);
  srvNorth.position.set(0, 6.2, -17.5);
  const srvSouth = new THREE.Mesh(new THREE.BoxGeometry(48, 12.5, 1.4), coldWhiteMat);
  srvSouth.position.set(0, 6.2, 17.5);
  serverFac.add(srvBack, srvNorth, srvSouth);

  // Overhead sterile skylight ribs
  for (let x = -20; x <= 20; x += 8) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 36), coldWhiteMat);
    rib.position.set(x, 12.5, 0);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, 34), aiServerBlueMat);
    strip.position.set(x, 11.95, 0);
    serverFac.add(rib, strip);
  }

  // Tall rows of cold blue-white neural server racks with wide 7m walk-through central aisle!
  const serverLeds: THREE.Mesh[] = [];
  for (const rz of [-11.5, -5.8, 5.8, 11.5]) {
    for (let rx = -14; rx <= 14; rx += 7) {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(3.8, 8.2, 2.2), darkSteelMat);
      rack.position.set(rx, 4.4, rz);
      rack.castShadow = true;
      const ledBar = new THREE.Mesh(new THREE.BoxGeometry(3.5, 6.8, 2.34), aiServerBlueMat);
      ledBar.position.set(rx, 4.4, rz);
      serverFac.add(rack, ledBar);
      serverLeds.push(ledBar);
    }
  }
  const srvLight = new THREE.PointLight('#68c8ff', 42, 68, 1.4);
  srvLight.position.set(0, 9.5, 0);
  serverFac.add(srvLight);
  group.add(serverFac);

  // =========================================================================
  // 5. HONEYCOMB GEOTHERMAL TOWERS, COOLING STACKS & INFERENCE DOMES
  // =========================================================================
  const createHexSpire = (hScale: number, rScale: number): THREE.Group => {
    const hex = new THREE.Group();
    const r = 6.2 * rScale;
    const h = 25.0 * hScale;

    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.18, r * 1.38, 10.0, 6), obsidianMat);
    skirt.position.y = -0.5;
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    hex.add(skirt);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.84, r * 1.08, h * 0.68, 6), obsidianMat);
    body.position.y = 4.2 + h * 0.34;
    body.castShadow = true;
    hex.add(body);

    const furnace = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 0.98, h * 0.1, 6), emberMat);
    furnace.position.y = 4.2 + h * 0.48;
    hex.add(furnace);

    const finGeo = new THREE.BoxGeometry(0.65, h * 0.72, r * 2.15);
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(finGeo, brassMat);
      fin.position.y = 4.2 + h * 0.36;
      fin.rotation.y = (i * Math.PI) / 3;
      hex.add(fin);
    }

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.98, r * 0.76, 1.8, 6), darkSteelMat);
    cap.position.y = 4.2 + h * 0.72;
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.44, h * 0.28, 6), darkSteelMat);
    chimney.position.y = 4.2 + h * 0.86;
    hex.add(cap, chimney);

    hex.add(createContactShadow(r * 1.25, textures.contactShadow, 0.45));
    return hex;
  };

  const coolingRotors: THREE.Mesh[] = [];
  const createCoolingStack = (scale: number): THREE.Group => {
    const st = new THREE.Group();
    const h = 28 * scale;

    for (const sx of [-5.2 * scale, 5.2 * scale]) {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(2.8 * scale, 3.8 * scale, h, 10), obsidianMat);
      cyl.position.set(sx, h * 0.5 - 1.5, 0);
      cyl.castShadow = true;
      st.add(cyl);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(3.0 * scale, 0.34, 8, 16), brassMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(sx, h - 2.2, 0);
      st.add(collar);

      const rotor = new THREE.Mesh(new THREE.BoxGeometry(4.8 * scale, 0.38, 0.9 * scale), emberMat);
      rotor.position.set(sx, h - 1.4, 0);
      st.add(rotor);
      coolingRotors.push(rotor);
    }

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(10.8 * scale, 2.4 * scale, 2.8 * scale), darkSteelMat);
    bridge.position.y = h * 0.55;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 10.4 * scale, 8), emberMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.y = h * 0.55;
    st.add(bridge, pipe);
    return st;
  };

  const createInferenceDome = (scale: number): THREE.Group => {
    const dome = new THREE.Group();
    const r = 8.4 * scale;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.25, 6.5, 6), obsidianMat);
    base.castShadow = true;
    dome.add(base);

    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      darkSteelMat,
    );
    shell.position.y = 3.2;
    shell.castShadow = true;
    dome.add(shell);

    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.96, 0.34, 8, 24), emberMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 4.2;
    dome.add(glowRing);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(1.8 * scale, 2.8 * scale, 4.4 * scale, 6), brassMat);
    crown.position.y = 3.2 + r;
    dome.add(crown);
    dome.add(createContactShadow(r * 1.25, textures.contactShadow, 0.45));
    return dome;
  };

  const districtRings = [
    { radius: 196, count: 20, hMin: 1.0, hMax: 1.55 },
    { radius: 300, count: 28, hMin: 0.82, hMax: 1.35 },
    { radius: 405, count: 26, hMin: 0.68, hMax: 1.1 },
  ];

  for (const ring of districtRings) {
    for (let i = 0; i < ring.count; i++) {
      const angle = (i / ring.count) * Math.PI * 2 + ring.radius * 0.02;
      let nearRoad = false;
      for (const ra of radAngles) {
        if (Math.abs(Math.atan2(Math.sin(angle - ra), Math.cos(angle - ra))) < 0.14) nearRoad = true;
      }
      if (nearRoad) continue;

      const rr = ring.radius + (rand() - 0.5) * 18;
      const hx = CX + Math.cos(angle) * rr;
      const hz = CZ + Math.sin(angle) * rr;
      // Keep Low Ward, Upper Houses, and AI Server Facility clear!
      if (Math.hypot(hx - 895, hz - 955) < 92) continue;
      if (Math.hypot(hx - 1040, hz - 1040) < 62) continue;
      if (Math.hypot(hx - 1330, hz - 1260) < 72) continue;

      const hy = groundHeightAt(hx, hz);
      const pick = (i + Math.floor(ring.radius)) % 5;
      if (pick === 1) {
        const stack = createCoolingStack(0.88 + rand() * 0.42);
        stack.position.set(hx, hy, hz);
        stack.rotation.y = angle;
        group.add(stack);
        colliders.addCylinder(hx, hz, 7.6, hy, 28);
      } else if (pick === 3) {
        const dome = createInferenceDome(0.88 + rand() * 0.42);
        dome.position.set(hx, hy, hz);
        dome.rotation.y = angle;
        group.add(dome);
        colliders.addCylinder(hx, hz, 8.6, hy, 16);
      } else {
        const hs = ring.hMin + rand() * (ring.hMax - ring.hMin);
        const rs = 0.88 + rand() * 0.36;
        const spire = createHexSpire(hs, rs);
        spire.position.set(hx, hy, hz);
        spire.rotation.y = angle;
        group.add(spire);
        colliders.addCylinder(hx, hz, 6.4 * rs, hy, 26 * hs);
      }
    }
  }

  // =========================================================================
  // 6. HERO LANDMARK: GEOTHERMAL CALDERA & THE CORE (+1150, +1150)
  // =========================================================================
  const landmark = new THREE.Group();
  landmark.name = 'TheHiveCore';
  const calderaY = groundHeightAt(CX, CZ);
  landmark.position.set(CX, calderaY, CZ);

  const lavaMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float pulse = 0.5 + 0.5 * sin(r * 16.0 - uTime * 2.2 + sin(atan(p.y, p.x) * 6.0));
        vec3 crust = vec3(0.16, 0.08, 0.09);
        vec3 magma = vec3(1.0, 0.42, 0.12);
        vec3 hot = vec3(1.0, 0.82, 0.38);
        vec3 col = mix(crust, magma, smoothstep(0.26, 0.74, pulse));
        col = mix(col, hot, smoothstep(0.74, 0.96, pulse) * (1.0 - r * 0.45));
        float edge = 1.0 - smoothstep(0.72, 1.0, r);
        gl_FragColor = vec4(col, edge);
      }
    `,
    transparent: true,
    depthWrite: false,
  });

  const lavaPool = new THREE.Mesh(new THREE.CircleGeometry(74, 56), lavaMat);
  lavaPool.rotation.x = -Math.PI / 2;
  lavaPool.position.y = 0.45;
  landmark.add(lavaPool);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 68, -2, Math.sin(a) * 68),
      new THREE.Vector3(Math.cos(a) * 52, 30, Math.sin(a) * 52),
      new THREE.Vector3(Math.cos(a) * 34, 62, Math.sin(a) * 34),
      new THREE.Vector3(Math.cos(a) * 26, 84, Math.sin(a) * 26),
    ]);
    const pylon = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 2.9, 6, false), obsidianMat);
    pylon.castShadow = true;
    landmark.add(pylon);

    const tipNode = new THREE.Mesh(new THREE.OctahedronGeometry(3.0, 0), emberMat);
    tipNode.position.set(Math.cos(a) * 26, 84, Math.sin(a) * 26);
    landmark.add(tipNode);

    colliders.addCylinder(CX + Math.cos(a) * 64, CZ + Math.sin(a) * 64, 5.2, calderaY, 64);
  }

  const coreReactor = new THREE.Group();
  coreReactor.position.y = 56;
  const coreSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(12.2, 2), emberMat);
  const coreCage = new THREE.Mesh(
    new THREE.IcosahedronGeometry(14.8, 1),
    new THREE.MeshStandardMaterial({
      color: '#252029',
      wireframe: true,
      roughness: 0.3,
      metalness: 0.8,
    }),
  );
  const gyroOuter = new THREE.Mesh(new THREE.TorusGeometry(28, 1.35, 10, 56), darkSteelMat);
  const gyroMid = new THREE.Mesh(new THREE.TorusGeometry(22, 1.0, 10, 48), brassMat);
  const gyroInner = new THREE.Mesh(new THREE.TorusGeometry(16.8, 0.62, 10, 40), emberMat);
  const coreLight = new THREE.PointLight('#ff6a2a', 110, 230, 1.4);
  coreReactor.add(coreSphere, coreCage, gyroOuter, gyroMid, gyroInner, coreLight);
  landmark.add(coreReactor);
  group.add(landmark);

  // --- 7. 320 INSTANCED VOLCANIC BASALT HEX COLUMNS ---
  const rockCount = 320;
  const rockGeo = new THREE.CylinderGeometry(1.6, 2.3, 9.5, 6);
  rockGeo.translate(0, 4.0, 0);
  const rockMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78, metalness: 0.14 }),
    painterly,
  );
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const basaltPalette = [
    new THREE.Color('#342e38'),
    new THREE.Color('#27222b'),
    new THREE.Color('#44383d'),
  ];
  let placed = 0;
  for (let i = 0; i < 1100 && placed < rockCount; i++) {
    const r = 90 + rand() * 365;
    if (Math.abs(r - 148) < 14 || Math.abs(r - 252) < 14 || Math.abs(r - 355) < 14) continue;
    const a = rand() * Math.PI * 2;
    const rx = CX + Math.cos(a) * r;
    const rz = CZ + Math.sin(a) * r;
    if (Math.hypot(rx - 895, rz - 955) < 88) continue;
    if (Math.hypot(rx - 1330, rz - 1260) < 65) continue;
    const ry = groundHeightAt(rx, rz);
    if (ry < 4.5) continue;

    const sx = 0.8 + rand() * 1.5;
    const sy = 0.7 + rand() * 2.1;
    dummy.position.set(rx, ry - 1.2, rz);
    dummy.rotation.set((rand() - 0.5) * 0.24, rand() * Math.PI, (rand() - 0.5) * 0.24);
    dummy.scale.set(sx, sy, sx);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placed, dummy.matrix);
    rockInst.setColorAt(placed, basaltPalette[placed % basaltPalette.length]);
    placed++;
  }
  rockInst.count = placed;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  return {
    group,
    landmark,
    update: (_dt, elapsed) => {
      lavaMat.uniforms.uTime.value = elapsed;
      coreReactor.position.y = 56 + Math.sin(elapsed * 1.1) * 2.0;
      coreSphere.rotation.y = elapsed * 0.35;
      coreSphere.scale.setScalar(1 + Math.sin(elapsed * 2.8) * 0.045);
      coreCage.rotation.x = -elapsed * 0.28;
      coreCage.rotation.y = elapsed * 0.22;
      gyroOuter.rotation.x = elapsed * 0.42;
      gyroOuter.rotation.y = elapsed * 0.24;
      gyroMid.rotation.y = -elapsed * 0.55;
      gyroMid.rotation.z = elapsed * 0.32;
      gyroInner.rotation.x = -elapsed * 0.72;
      gyroInner.rotation.z = -elapsed * 0.45;
      for (let i = 0; i < coolingRotors.length; i++) {
        coolingRotors[i].rotation.y = elapsed * 3.8 + i;
      }
      // Sputtering Low Ward street lamp flicker
      const flick = Math.sin(elapsed * 17.3) * Math.sin(elapsed * 7.1);
      const isDim = flick > 0.62 ? 0.25 : 1.0;
      sputterBulbMat.emissiveIntensity = 1.2 * isDim;
      for (const sl of sputterLights) sl.intensity = 14 * isDim;

      // Subtle cool pulse along the AI Hive Server Facility racks
      aiServerBlueMat.emissiveIntensity = 1.7 + Math.sin(elapsed * 2.6) * 0.35;
      for (let i = 0; i < serverLeds.length; i++) {
        serverLeds[i].scale.y = 0.96 + Math.sin(elapsed * 3.2 + i * 0.5) * 0.04;
      }
    },
  };
}
