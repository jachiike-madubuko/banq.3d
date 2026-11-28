import * as THREE from 'three';
import { clamp } from './noise';
import { applyPainterlyUplift, PainterlyUniforms } from './painterly';
import { groundHeightAt } from './terrain';
import { ProceduralTextures } from './textures';

export interface GrindRailData {
  id: string;
  label: string;
  color: string;
  closed: boolean;
  points: THREE.Vector3[];
  cumLengths: number[];
  totalLength: number;
}

export interface LaunchRampData {
  x: number;
  z: number;
  baseY: number;
  yaw: number; // Direction of climb (+Z local after rotation, so forward = -sin(yaw), -cos(yaw) or explicit dir)
  dirX: number;
  dirZ: number;
  width: number;
  length: number;
  height: number;
}

export interface WallRideSurfaceData {
  id: string;
  center: THREE.Vector3;
  normal: THREE.Vector3; // Outward unit normal facing the rideable side
  tangent: THREE.Vector3; // Horizontal tangent along wall length
  halfWidth: number;
  halfHeight: number;
  color: string;
}

export interface RailSnapResult {
  railIndex: number;
  distAlong: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  distSq: number;
  rail: GrindRailData;
}

export interface WallRideHit {
  surfaceId: string;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  tangent: THREE.Vector3;
  color: string;
}

export interface RampSampleResult {
  onRamp: boolean;
  height: number;
  nearLip: boolean;
  launchVx: number;
  launchVy: number;
  launchVz: number;
}

const _tmpA = new THREE.Vector3();
const _tmpB = new THREE.Vector3();
const _tmpSeg = new THREE.Vector3();
const _tmpProj = new THREE.Vector3();

/**
 * Open-World & Colosseum Street Skate / JSRF Trick Park:
 * - Elevated spline grind rails around the Battle Colosseum, along all 4 regional highways,
 *   and looping through The Hive, The Collective, The Citadel, and Air Dominion.
 * - Sloped launch ramps / kickers inside the Colosseum and regional plazas.
 * - Stylized Wall-Ride billboards + Colosseum inner wall-ride arcs for chaining wall-jumps!
 */
export class WorldTrickPark {
  public readonly group = new THREE.Group();
  public readonly rails: GrindRailData[] = [];
  public readonly ramps: LaunchRampData[] = [];
  public readonly walls: WallRideSurfaceData[] = [];

  private readonly colosseumBaseY: number;
  private readonly animatedGlowMats: THREE.MeshStandardMaterial[] = [];

  constructor(textures: ProceduralTextures, painterly: PainterlyUniforms) {
    this.group.name = 'BanqTrickPark';
    this.colosseumBaseY = groundHeightAt(0, 0);

    const railSupportMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#2b3342', roughness: 0.45, metalness: 0.65 }),
      painterly,
    );
    const rampDeckMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({
        map: textures.travertine,
        color: '#3f4b5e',
        roughness: 0.52,
        metalness: 0.38,
      }),
      painterly,
    );

    const makeRailMat = (colorHex: string) => {
      const m = new THREE.MeshStandardMaterial({
        color: '#f7f9fc',
        emissive: colorHex,
        emissiveIntensity: 1.35,
        roughness: 0.18,
        metalness: 0.82,
      });
      this.animatedGlowMats.push(m);
      return m;
    };

    const addRail = (
      id: string,
      label: string,
      rawPoints: THREE.Vector3[],
      color: string,
      closed = false,
      addSupports = true,
    ) => {
      if (rawPoints.length < 2) return;
      const curve = new THREE.CatmullRomCurve3(rawPoints, closed, 'catmullrom', 0.35);
      const sampleCount = Math.max(16, rawPoints.length * 6);
      const sampled = curve.getPoints(sampleCount);

      const cumLengths: number[] = [0];
      let total = 0;
      for (let i = 1; i < sampled.length; i++) {
        total += sampled[i].distanceTo(sampled[i - 1]);
        cumLengths.push(total);
      }

      const railData: GrindRailData = {
        id,
        label,
        color,
        closed,
        points: sampled,
        cumLengths,
        totalLength: total,
      };
      this.rails.push(railData);

      // Build glowing cylindrical tube rail + under-bar
      const tubeGeo = new THREE.TubeGeometry(curve, sampleCount, 0.19, 8, closed);
      const railMesh = new THREE.Mesh(tubeGeo, makeRailMat(color));
      railMesh.castShadow = false;
      this.group.add(railMesh);

      if (addSupports) {
        const postGeo = new THREE.CylinderGeometry(0.11, 0.14, 1, 6);
        const step = Math.max(4, Math.floor(sampled.length / 8));
        for (let i = 0; i < sampled.length; i += step) {
          const p = sampled[i];
          const gy = groundHeightAt(p.x, p.z);
          const h = p.y - gy;
          if (h > 0.4 && h < 18) {
            const post = new THREE.Mesh(postGeo, railSupportMat);
            post.scale.set(1, h, 1);
            post.position.set(p.x, gy + h * 0.5, p.z);
            this.group.add(post);
          }
        }
      }
    };

    const addLaunchRamp = (
      x: number,
      z: number,
      dirX: number,
      dirZ: number,
      width: number,
      length: number,
      height: number,
      trimColor: string,
    ) => {
      const lenNorm = Math.hypot(dirX, dirZ) || 1;
      const dx = dirX / lenNorm;
      const dz = dirZ / lenNorm;
      const baseY = groundHeightAt(x, z) + 0.16;
      const yaw = Math.atan2(dx, dz);

      this.ramps.push({
        x,
        z,
        baseY,
        yaw,
        dirX: dx,
        dirZ: dz,
        width,
        length,
        height,
      });

      // Extruded wedge geometry oriented along +Z local (climb from -length/2 to +length/2)
      const shape = new THREE.Shape();
      shape.moveTo(-length * 0.5, 0);
      shape.lineTo(length * 0.5, 0);
      shape.lineTo(length * 0.5, height);
      shape.quadraticCurveTo(0, height * 0.25, -length * 0.5, 0);

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: width,
        bevelEnabled: false,
      });
      // Map shape X -> +Z, shape Y -> +Y, extrude Z -> X centered
      geo.translate(0, 0, -width * 0.5);
      geo.rotateY(-Math.PI / 2);

      const rampGroup = new THREE.Group();
      rampGroup.position.set(x, baseY, z);
      rampGroup.rotation.y = yaw;

      const body = new THREE.Mesh(geo, rampDeckMat);
      body.castShadow = true;
      body.receiveShadow = true;

      // Glowing lip bar at the top edge
      const lip = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.16, 0.18, 0.28),
        makeRailMat(trimColor),
      );
      lip.position.set(0, height + 0.04, length * 0.5 - 0.12);

      // Glowing side chevrons
      const sideStripGeo = new THREE.BoxGeometry(0.12, 0.12, length * 0.82);
      const stripL = new THREE.Mesh(sideStripGeo, makeRailMat(trimColor));
      stripL.position.set(-width * 0.5, height * 0.34, 0.2);
      stripL.rotation.x = -Math.atan2(height, length);
      const stripR = stripL.clone();
      stripR.position.x = width * 0.5;

      rampGroup.add(body, lip, stripL, stripR);
      this.group.add(rampGroup);
    };

    const addWallRideBillboard = (
      id: string,
      x: number,
      z: number,
      normalX: number,
      normalZ: number,
      width: number,
      height: number,
      color: string,
    ) => {
      const nLen = Math.hypot(normalX, normalZ) || 1;
      const nx = normalX / nLen;
      const nz = normalZ / nLen;
      const tx = -nz;
      const tz = nx;
      const baseY = groundHeightAt(x, z) + 0.2;
      const centerY = baseY + height * 0.5 + 0.8;

      this.walls.push({
        id,
        center: new THREE.Vector3(x, centerY, z),
        normal: new THREE.Vector3(nx, 0, nz),
        tangent: new THREE.Vector3(tx, 0, tz),
        halfWidth: width * 0.5,
        halfHeight: height * 0.5,
        color,
      });

      const panelGroup = new THREE.Group();
      panelGroup.position.set(x, centerY, z);
      panelGroup.rotation.y = Math.atan2(nx, nz);

      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, 0.48),
        railSupportMat,
      );
      frame.castShadow = true;

      const glowTrimMat = makeRailMat(color);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.24, 0.62), glowTrimMat);
      topBar.position.y = height * 0.5;
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.24, 0.62), glowTrimMat);
      botBar.position.y = -height * 0.5;

      // Diagonal JSRF-style chevron stripes on the rideable face (+Z local)
      const stripeGeo = new THREE.BoxGeometry(width * 0.72, 0.22, 0.08);
      for (let s = -1; s <= 1; s++) {
        const stripe = new THREE.Mesh(stripeGeo, glowTrimMat);
        stripe.position.set(0, s * (height * 0.25), 0.26);
        panelGroup.add(stripe);
      }

      // Twin support stilts down to ground
      const stiltGeo = new THREE.CylinderGeometry(0.18, 0.22, height + 2.4, 6);
      const stiltL = new THREE.Mesh(stiltGeo, railSupportMat);
      stiltL.position.set(-width * 0.38, -0.8, -0.35);
      const stiltR = new THREE.Mesh(stiltGeo, railSupportMat);
      stiltR.position.set(width * 0.38, -0.8, -0.35);

      panelGroup.add(frame, topBar, botBar, stiltL, stiltR);
      this.group.add(panelGroup);
    };

    // =========================================================================
    // 1. ENLARGED GRAND ARENA TRICK BOWL (r = 52m Sand Floor)
    // =========================================================================
    const colY = this.colosseumBaseY + 0.22;
    const quadrantColors = ['#34c986', '#ff5a2c', '#2dd4e8', '#6cb8f5'];
    const quadrantNames = ['Earth Arc', 'Fire Arc', 'Water Arc', 'Air Arc'];
    const gateHalf = 0.22;

    for (let q = 0; q < 4; q++) {
      const startA = q * (Math.PI / 2) + gateHalf;
      const endA = (q + 1) * (Math.PI / 2) - gateHalf;
      const pts: THREE.Vector3[] = [];
      const segs = 10;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const a = startA + t * (endA - startA);
        const waveY = colY + 2.1 + Math.sin(t * Math.PI) * 1.9;
        pts.push(new THREE.Vector3(Math.cos(a) * 44.5, waveY, Math.sin(a) * 44.5));
      }
      addRail(
        `colosseum-arc-${q}`,
        `Grand Arena ${quadrantNames[q]}`,
        pts,
        quadrantColors[q],
        false,
        true,
      );

      const midA = (startA + endA) * 0.5;
      addLaunchRamp(
        Math.cos(midA) * 26.5,
        Math.sin(midA) * 26.5,
        Math.cos(midA),
        Math.sin(midA),
        6.0,
        9.0,
        2.7,
        quadrantColors[q],
      );

      addWallRideBillboard(
        `colosseum-wall-${q}`,
        Math.cos(midA) * 49.4,
        Math.sin(midA) * 49.4,
        -Math.cos(midA),
        -Math.sin(midA),
        18.0,
        5.6,
        quadrantColors[q],
      );
    }

    // Inner arena quick combo rails flanking center (West Fire / East Air)
    addRail(
      'colosseum-center-west',
      'West Fire Ring Rail',
      [
        new THREE.Vector3(-15.5, colY + 1.35, -12),
        new THREE.Vector3(-18.5, colY + 2.0, 0),
        new THREE.Vector3(-15.5, colY + 1.35, 12),
      ],
      '#ff6b35',
    );
    addRail(
      'colosseum-center-east',
      'East Air Ring Rail',
      [
        new THREE.Vector3(15.5, colY + 1.35, -12),
        new THREE.Vector3(18.5, colY + 2.0, 0),
        new THREE.Vector3(15.5, colY + 1.35, 12),
      ],
      '#7eeeff',
    );

    // =========================================================================
    // 1B. NEUTRAL CIVIC CENTER TRICK SPINE (Rotunda <-> Energy Board <-> Treaty Halls)
    // =========================================================================
    addRail(
      'neutral-rotunda-approach',
      'Rotunda Approach Rail',
      [
        new THREE.Vector3(-9.5, groundHeightAt(-9.5, -110) + 1.8, -110),
        new THREE.Vector3(-9.5, groundHeightAt(-9.5, -175) + 2.6, -175),
        new THREE.Vector3(-9.5, groundHeightAt(-9.5, -242) + 1.8, -242),
      ],
      '#f0b85a',
    );
    addRail(
      'neutral-civic-cross',
      'Nuclear-Treaty Cross Spine',
      [
        new THREE.Vector3(-195, groundHeightAt(-195, -222) + 2.2, -222),
        new THREE.Vector3(-90, groundHeightAt(-90, -222) + 3.0, -222),
        new THREE.Vector3(0, groundHeightAt(0, -222) + 2.2, -222),
        new THREE.Vector3(95, groundHeightAt(95, -222) + 3.0, -222),
        new THREE.Vector3(195, groundHeightAt(195, -222) + 2.2, -222),
      ],
      '#60d4ff',
    );
    addWallRideBillboard('neutral-energy-wall', -188, -250, 1, 0, 18, 6.0, '#60d4ff');
    addWallRideBillboard('neutral-treaty-wall', 180, -250, -1, 0, 18, 6.0, '#f0b85a');
    addLaunchRamp(0, -180, 0, -1, 6.4, 9.5, 2.9, '#f0b85a');

    // =========================================================================
    // 2. FOUR EXPRESS INTER-NATION HIGHWAY GRIND LINES (r = 108..840!)
    // =========================================================================
    const highways = [
      { id: 'citadel', name: 'Earth Express Ledger Line', angle: -Math.PI * 0.25, color: '#34c986' },
      { id: 'hive', name: 'Fire Express Geothermal Line', angle: Math.PI * 0.25, color: '#ff5a2c' },
      { id: 'collective', name: 'Water Express Nanite Line', angle: Math.PI * 0.75, color: '#2dd4e8' },
      { id: 'air', name: 'Air Express Phase Line', angle: -Math.PI * 0.75, color: '#6cb8f5' },
    ];

    for (const hwy of highways) {
      const cosA = Math.cos(hwy.angle);
      const sinA = Math.sin(hwy.angle);
      const perpX = -sinA;
      const perpZ = cosA;

      for (const side of [-1, 1]) {
        const pts: THREE.Vector3[] = [];
        for (let r = 108; r <= 838; r += 48) {
          const px = cosA * r + perpX * (side * 7.6);
          const pz = sinA * r + perpZ * (side * 7.6);
          const py = groundHeightAt(px, pz) + 2.3 + Math.sin(r * 0.025) * 1.1;
          pts.push(new THREE.Vector3(px, py, pz));
        }
        addRail(
          `hwy-${hwy.id}-${side > 0 ? 'r' : 'l'}`,
          hwy.name,
          pts,
          hwy.color,
          false,
          true,
        );
      }

      // Twin highway launch kickers & mid-frontier wall-ride billboards along each express highway!
      for (const midDist of [310, 610]) {
        addLaunchRamp(
          cosA * midDist,
          sinA * midDist,
          cosA,
          sinA,
          6.2,
          10.5,
          3.1,
          hwy.color,
        );
        addWallRideBillboard(
          `hwy-${hwy.id}-wall-${midDist}`,
          cosA * (midDist + 48) + perpX * 11.5,
          sinA * (midDist + 48) + perpZ * 11.5,
          -perpX,
          -perpZ,
          20.0,
          6.0,
          hwy.color,
        );
      }
    }

    // =========================================================================
    // 3. MASSIVE REGIONAL TRICK CIRCUITS + CANON DISTRICT LINES (±1150)
    // =========================================================================
    const regionalLoops = [
      { id: 'citadel-loop', name: 'In-Forrest Merkle Loop', cx: 1150, cz: -1150, r: 112, color: '#34c986' },
      { id: 'hive-loop', name: 'Caldera Honeycomb Loop', cx: 1150, cz: 1150, r: 132, color: '#ff5a2c' },
      { id: 'collective-loop', name: 'Nanobot Sea Loop', cx: -1150, cz: 1150, r: 142, color: '#2dd4e8' },
      { id: 'air-loop', name: 'Entanglement Sky Loop', cx: -1150, cz: -1150, r: 138, color: '#6cb8f5' },
    ];

    for (const loop of regionalLoops) {
      const pts: THREE.Vector3[] = [];
      const n = 20;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const px = loop.cx + Math.cos(a) * loop.r;
        const pz = loop.cz + Math.sin(a) * loop.r;
        const baseG = Math.max(groundHeightAt(px, pz), 1.8);
        const py = baseG + 3.0 + Math.sin(a * 4) * 1.6;
        pts.push(new THREE.Vector3(px, py, pz));
      }
      addRail(loop.id, loop.name, pts, loop.color, true, true);

      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.35;
        const wx = loop.cx + Math.cos(a) * (loop.r + 18);
        const wz = loop.cz + Math.sin(a) * (loop.r + 18);
        addWallRideBillboard(
          `${loop.id}-wall-${k}`,
          wx,
          wz,
          -Math.cos(a),
          -Math.sin(a),
          18.5,
          6.0,
          loop.color,
        );
      }
      addLaunchRamp(
        loop.cx - loop.r * 0.72,
        loop.cz,
        1,
        0,
        6.5,
        10.0,
        3.2,
        loop.color,
      );
    }

    // --- FIRE NATION CANON TRICK LINES (Tannery Roof Gap, Uphill Flame Spine & AI Server Gantry) ---
    const tanBaseY = groundHeightAt(915, 960);
    addLaunchRamp(898, 960, 1, 0, 5.4, 8.8, 3.0, '#ff6b35'); // Launch straight onto Tannery Roof!
    addRail(
      'fire-tannery-roof-rail',
      'Tannery Roof Gap Spine',
      [
        new THREE.Vector3(907, tanBaseY + 7.2, 954),
        new THREE.Vector3(916, tanBaseY + 7.8, 960),
        new THREE.Vector3(926, tanBaseY + 7.0, 968),
        new THREE.Vector3(948, groundHeightAt(948, 982) + 3.2, 982),
      ],
      '#ff7b3b',
    );
    addRail(
      'fire-uphill-flame-line',
      'Low Ward Uphill Flame Chain',
      [
        new THREE.Vector3(915, groundHeightAt(915, 935) + 2.4, 935),
        new THREE.Vector3(965, groundHeightAt(965, 975) + 2.8, 975),
        new THREE.Vector3(1025, groundHeightAt(1025, 1025) + 2.8, 1025),
        new THREE.Vector3(1085, groundHeightAt(1085, 1085) + 2.6, 1085),
      ],
      '#ffa84c',
    );
    addWallRideBillboard('fire-low-ward-wall', 874, 966, 1, 0, 18, 5.6, '#ff5a2c');
    addWallRideBillboard('fire-server-wall', 1298, 1244, -1, 0, 20, 6.2, '#38a8ff');
    addRail(
      'fire-ai-server-gantry',
      'AI Server Cooling Gantry',
      [
        new THREE.Vector3(1306, groundHeightAt(1306, 1260) + 2.4, 1260),
        new THREE.Vector3(1328, groundHeightAt(1328, 1260) + 3.2, 1260),
        new THREE.Vector3(1348, groundHeightAt(1348, 1260) + 2.4, 1260),
      ],
      '#38a8ff',
    );

    // --- WATER NATION CANON TRICK LINES (Hospital Glass Arc, Cistern Markets & Cadet 50m Yard Gauntlet) ---
    addRail(
      'water-hospital-arc',
      'Water Hospital Mist Arc',
      [
        new THREE.Vector3(-956, groundHeightAt(-956, 1004) + 2.2, 1004),
        new THREE.Vector3(-930, groundHeightAt(-930, 990) + 3.2, 990),
        new THREE.Vector3(-902, groundHeightAt(-902, 1004) + 2.2, 1004),
      ],
      '#2dd4e8',
    );
    addLaunchRamp(-1030, 1270, 0, 1, 6.2, 9.2, 2.9, '#2ec4b6');
    addRail(
      'water-cadet-yard-a',
      'Cadet Yard Tactical Rail West',
      [
        new THREE.Vector3(-1335, groundHeightAt(-1335, 1094) + 2.1, 1094),
        new THREE.Vector3(-1335, groundHeightAt(-1335, 1120) + 3.1, 1120),
        new THREE.Vector3(-1335, groundHeightAt(-1335, 1146) + 2.1, 1146),
      ],
      '#5eead4',
    );
    addWallRideBillboard('water-cadet-wall-n', -1318, 1092, 0, 1, 22, 6.0, '#2dd4e8');
    addWallRideBillboard('water-cadet-wall-s', -1318, 1148, 0, -1, 22, 6.0, '#2dd4e8');

    // --- AIR NATION CANON TRICK LINES (Dance Studio Terrace, Noble House Sky-Rail & Recital Arc) ---
    addRail(
      'air-dance-studio-spine',
      'Zeferra Studio Sky-Spine',
      [
        new THREE.Vector3(-1290, groundHeightAt(-1290, -1042) + 2.2, -1042),
        new THREE.Vector3(-1270, groundHeightAt(-1270, -1036) + 3.4, -1036),
        new THREE.Vector3(-1250, groundHeightAt(-1250, -1042) + 2.2, -1042),
      ],
      '#8fd6ff',
    );
    addWallRideBillboard('air-studio-wall', -1246, -1060, 1, 0, 20, 6.2, '#6cb8f5');
    addWallRideBillboard('air-noble-wall', -996, -1040, 1, 0, 20, 6.2, '#8fd6ff');
    addLaunchRamp(-1050, -1255, 0, -1, 6.4, 9.5, 3.2, '#6cb8f5');
    addRail(
      'air-parliament-cliff-rail',
      'Air Parliament Rim Rail',
      [
        new THREE.Vector3(-1298, groundHeightAt(-1298, -1258) + 2.6, -1258),
        new THREE.Vector3(-1270, groundHeightAt(-1270, -1240) + 3.6, -1240),
        new THREE.Vector3(-1240, groundHeightAt(-1240, -1258) + 2.6, -1258),
      ],
      '#a8dcff',
    );

    // --- EARTH NATION CANON TRICK LINES (In-Forrest Merkle Spine, Calex Palace 60m Corridor & Ledger Gates) ---
    addRail(
      'earth-inforrest-spine',
      'In-Forrest Archive Spine',
      [
        new THREE.Vector3(1118, groundHeightAt(1118, -1075) + 2.2, -1075),
        new THREE.Vector3(1150, groundHeightAt(1150, -1068) + 3.2, -1068),
        new THREE.Vector3(1182, groundHeightAt(1182, -1075) + 2.2, -1075),
      ],
      '#34c986',
    );
    addRail(
      'earth-palace-westwing-rail',
      'Calex West Wing Flank Rail',
      [
        new THREE.Vector3(948, groundHeightAt(948, -1224) + 2.2, -1224),
        new THREE.Vector3(916, groundHeightAt(916, -1224) + 3.2, -1224),
        new THREE.Vector3(886, groundHeightAt(886, -1224) + 2.2, -1224),
      ],
      '#dfb053',
    );
    addWallRideBillboard('earth-palace-wall', 918, -1254, 0, -1, 24, 6.0, '#34c986');
    addWallRideBillboard('earth-gates-wall', 918, -960, -1, 0, 20, 6.0, '#dfb053');
    addLaunchRamp(940, -934, 0, -1, 6.2, 9.2, 3.0, '#34c986');
  }

  public update(elapsed: number): void {
    const pulse = 1.15 + Math.sin(elapsed * 3.8) * 0.25;
    for (let i = 0; i < this.animatedGlowMats.length; i++) {
      this.animatedGlowMats[i].emissiveIntensity = pulse;
    }
  }

  /**
   * Finds the closest point on any grind rail within maxDist (3D proximity).
   */
  public findNearestRail(pos: THREE.Vector3, maxDist = 2.8): RailSnapResult | null {
    let bestDistSq = maxDist * maxDist;
    let best: RailSnapResult | null = null;

    for (let rIdx = 0; rIdx < this.rails.length; rIdx++) {
      const rail = this.rails[rIdx];
      const pts = rail.points;
      const cum = rail.cumLengths;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        _tmpSeg.subVectors(b, a);
        const segLenSq = _tmpSeg.lengthSq();
        if (segLenSq < 0.0001) continue;

        _tmpA.subVectors(pos, a);
        const t = clamp(_tmpA.dot(_tmpSeg) / segLenSq, 0, 1);
        _tmpProj.copy(a).addScaledVector(_tmpSeg, t);

        const dSq = _tmpProj.distanceToSquared(pos);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          const segLen = Math.sqrt(segLenSq);
          const tan = _tmpSeg.clone().multiplyScalar(1 / segLen);
          best = {
            railIndex: rIdx,
            distAlong: cum[i] + t * segLen,
            point: _tmpProj.clone(),
            tangent: tan,
            distSq: dSq,
            rail,
          };
        }
      }
    }

    return best;
  }

  /**
   * Samples exact position and unit tangent along a rail at `distAlong`.
   */
  public sampleRail(
    railIndex: number,
    distAlong: number,
    outPos: THREE.Vector3,
    outTan: THREE.Vector3,
  ): { reachedEnd: boolean; wrappedDist: number } {
    const rail = this.rails[railIndex];
    if (!rail) return { reachedEnd: true, wrappedDist: 0 };

    let d = distAlong;
    let reachedEnd = false;
    if (rail.closed) {
      d = ((d % rail.totalLength) + rail.totalLength) % rail.totalLength;
    } else if (d < 0) {
      d = 0;
      reachedEnd = true;
    } else if (d > rail.totalLength) {
      d = rail.totalLength;
      reachedEnd = true;
    }

    const cum = rail.cumLengths;
    const pts = rail.points;
    let segIdx = 0;
    for (let i = 0; i < cum.length - 1; i++) {
      if (d <= cum[i + 1]) {
        segIdx = i;
        break;
      }
      segIdx = i;
    }

    const segStart = cum[segIdx];
    const segLen = Math.max(0.0001, cum[segIdx + 1] - segStart);
    const t = clamp((d - segStart) / segLen, 0, 1);

    outPos.lerpVectors(pts[segIdx], pts[segIdx + 1], t);
    outTan.subVectors(pts[segIdx + 1], pts[segIdx]).normalize();
    return { reachedEnd, wrappedDist: d };
  }

  /**
   * Checks if an airborne player is close enough to a wall-ride billboard or the Colosseum's
   * inner arena wall to initiate/maintain a stylish wall-ride!
   */
  public findWallRideSurface(pos: THREE.Vector3, maxDist = 2.0): WallRideHit | null {
    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i];
      _tmpA.subVectors(pos, w.center);
      const signedDist = _tmpA.dot(w.normal);
      if (signedDist < -0.6 || signedDist > maxDist) continue;

      const along = _tmpA.dot(w.tangent);
      if (Math.abs(along) > w.halfWidth + 0.4) continue;

      const dy = _tmpA.y;
      if (Math.abs(dy) > w.halfHeight + 0.5) continue;

      _tmpB
        .copy(w.center)
        .addScaledVector(w.tangent, along)
        .addScaledVector(w.normal, 0.72);
      _tmpB.y = pos.y;

      return {
        surfaceId: w.id,
        point: _tmpB.clone(),
        normal: w.normal.clone(),
        tangent: w.tangent.clone(),
        color: w.color,
      };
    }
    return null;
  }

  /**
   * Samples walkable launch ramps so riding up a kicker smoothly elevates and launches the player.
   */
  public sampleRamps(x: number, z: number, curY: number): RampSampleResult | null {
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      const dx = x - r.x;
      const dz = z - r.z;
      const along = dx * r.dirX + dz * r.dirZ;
      const across = -dx * r.dirZ + dz * r.dirX;

      if (Math.abs(along) > r.length * 0.52 || Math.abs(across) > r.width * 0.54) {
        continue;
      }

      const t = clamp((along + r.length * 0.5) / r.length, 0, 1);
      const surfY = r.baseY + Math.pow(t, 1.35) * r.height;
      if (curY <= surfY + 1.2 && curY >= r.baseY - 1.2) {
        return {
          onRamp: true,
          height: surfY,
          nearLip: t > 0.84,
          launchVx: r.dirX * 22,
          launchVy: 15.8 + r.height * 1.4,
          launchVz: r.dirZ * 22,
        };
      }
    }
    return null;
  }
}
