import * as THREE from 'three';
import { clamp } from './noise';
import { applyPainterlyUplift, PainterlyUniforms } from './painterly';
import { groundHeightAt } from './terrain';
import { ProceduralTextures } from './textures';
import {
  GuideSurfaceClass,
  inferVerticalLayer,
  SurfaceRole,
  TRAVERSAL_TUNING,
  VerticalLayer,
} from './traversalTuning';

export interface GrindRailData {
  id: string;
  label: string;
  color: string;
  closed: boolean;
  role: SurfaceRole;
  surfaceClass: GuideSurfaceClass;
  layer: VerticalLayer;
  mesh: THREE.Mesh;
  baseMat: THREE.MeshStandardMaterial;
  transferLinks: number[];
  points: THREE.Vector3[];
  cumLengths: number[];
  totalLength: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface LaunchRampData {
  x: number;
  z: number;
  baseY: number;
  yaw: number;
  dirX: number;
  dirZ: number;
  width: number;
  length: number;
  height: number;
  launchPower: number;
  role: SurfaceRole;
  layer: VerticalLayer;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WallRideSurfaceData {
  id: string;
  center: THREE.Vector3;
  normal: THREE.Vector3; // Outward unit normal facing the rideable side
  tangent: THREE.Vector3; // Horizontal tangent along wall length
  halfWidth: number;
  halfHeight: number;
  color: string;
  role: SurfaceRole;
  layer: VerticalLayer;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ElevatedDeckData {
  id: string;
  x: number;
  z: number;
  topY: number;
  halfW: number;
  halfD: number;
  cosYaw: number;
  sinYaw: number;
  role: SurfaceRole;
  layer: VerticalLayer;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  color: string;
}

export interface UnderpassZoneData {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  roofY: number;
}

export interface MovingStreetVehicle {
  id: string;
  label: string;
  group: THREE.Group;
  route: THREE.Vector3[];
  cumLengths: number[];
  totalLength: number;
  distAlong: number;
  speed: number;
  halfWidth: number;
  halfLength: number;
  bodyHeight: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  cosYaw: number;
  sinYaw: number;
}

export interface VehicleInteractionResult {
  kind: 'roof_bounce' | 'block_hit';
  label: string;
  topY: number;
  vx: number;
  vz: number;
  normalX: number;
  normalZ: number;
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
  layer: VerticalLayer;
}

export interface RampSampleResult {
  onRamp: boolean;
  height: number;
  nearLip: boolean;
  launchVx: number;
  launchVy: number;
  launchVz: number;
  layer: VerticalLayer;
}

const _tmpA = new THREE.Vector3();
const _tmpB = new THREE.Vector3();
const _tmpSeg = new THREE.Vector3();
const _tmpProj = new THREE.Vector3();
const _vehPos = new THREE.Vector3();
const _vehTan = new THREE.Vector3();

const SPATIAL_CELL_SIZE = 44;

function cellKey(cx: number, cz: number): number {
  return ((cx + 512) << 12) ^ (cz + 512);
}

/**
 * Multi-Level Open-World & Colosseum Skate / JSRF Trick Park:
 * - Two accessible traversal levels (Street Level + Building Rooftop Level) across ALL 4 nations
 *   and the Neutral Center, tailored to each region's canon urban density:
 *   • Fire Nation (The Hive): Super dense vertical cyber-city with packed industrial rooftops,
 *     double-stacked conduit rail webs, neon alley wall-rides, and rapid street↔roof kickers.
 *   • Earth Nation (The Citadel): Super dense monumental tiered stone city with stepped ledger
 *     rooftop terraces, stacked stone-ledge rails, aqueduct parapets, and tight wall-ride alleys.
 *   • Water Nation (The Collective): Spread-out flowing coastal/canal city with sweeping curved
 *     hydro-pipe rails, canal-crossing ramps, and wide building-to-building rooftop transfer jumps.
 *   • Air Nation (Air Dominion): Spread-out high-altitude sky terraces with floating rooftop pads,
 *     soaring building-to-building launch kickers, wind-tunnel rail arcs, and cliff wall-rides.
 * - Uses fast AABB spatial pre-checks on every rail, ramp, wall, and rooftop deck for 60 FPS!
 */
export class WorldTrickPark {
  public readonly group = new THREE.Group();
  public readonly rails: GrindRailData[] = [];
  public readonly ramps: LaunchRampData[] = [];
  public readonly walls: WallRideSurfaceData[] = [];
  public readonly decks: ElevatedDeckData[] = [];
  public readonly underpasses: UnderpassZoneData[] = [];
  public readonly vehicles: MovingStreetVehicle[] = [];

  private readonly colosseumBaseY: number;
  private readonly animatedGlowMats: THREE.MeshStandardMaterial[] = [];
  private readonly linePreviewMat: THREE.MeshStandardMaterial;
  private highlightedRailIdx = -1;

  // 2D Spatial Hash Grids for sub-millisecond traversal queries across all 5 cities
  private readonly railGrid = new Map<number, number[]>();
  private readonly wallGrid = new Map<number, number[]>();
  private readonly rampGrid = new Map<number, number[]>();
  private readonly deckGrid = new Map<number, number[]>();
  private readonly queryStamp: Uint32Array = new Uint32Array(1024);
  private queryCounter = 1;

  constructor(textures: ProceduralTextures, painterly: PainterlyUniforms) {
    this.group.name = 'BanqTrickPark';
    this.colosseumBaseY = groundHeightAt(0, 0);

    // Bright gold-white emissive highlight material for Next-Guide Line Preview Tint (Spec §7)
    this.linePreviewMat = new THREE.MeshStandardMaterial({
      color: '#fffef2',
      emissive: '#ffe074',
      emissiveIntensity: 2.35,
      roughness: 0.12,
      metalness: 0.72,
    });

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

    // Region-cached materials to keep draw calls & shader compilation lean
    const glowMatCache = new Map<string, THREE.MeshStandardMaterial>();
    const makeRailMat = (colorHex: string) => {
      const existing = glowMatCache.get(colorHex);
      if (existing) return existing;
      const m = new THREE.MeshStandardMaterial({
        color: '#f7f9fc',
        emissive: colorHex,
        emissiveIntensity: 1.35,
        roughness: 0.18,
        metalness: 0.82,
      });
      glowMatCache.set(colorHex, m);
      this.animatedGlowMats.push(m);
      return m;
    };

    const deckMatCache = new Map<string, THREE.MeshStandardMaterial>();
    const makeDeckMat = (colorHex: string) => {
      const existing = deckMatCache.get(colorHex);
      if (existing) return existing;
      const m = applyPainterlyUplift(
        new THREE.MeshStandardMaterial({
          map: textures.travertine,
          color: colorHex,
          roughness: 0.58,
          metalness: 0.32,
        }),
        painterly,
      );
      deckMatCache.set(colorHex, m);
      return m;
    };

    const postGeo = new THREE.CylinderGeometry(0.11, 0.14, 1, 6);
    const pillarGeo = new THREE.BoxGeometry(1.15, 1, 1.15);

    const addRail = (
      id: string,
      label: string,
      rawPoints: THREE.Vector3[],
      color: string,
      closed = false,
      addSupports = true,
      surfaceClass: GuideSurfaceClass = 'rail',
      layerOverride?: VerticalLayer,
      tubeRadius = 0.19,
    ) => {
      if (rawPoints.length < 2) return;
      const curve = new THREE.CatmullRomCurve3(rawPoints, closed, 'catmullrom', 0.35);
      const sampleCount = Math.max(14, rawPoints.length * 5);
      const sampled = curve.getPoints(sampleCount);

      const cumLengths: number[] = [0];
      let total = 0;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      let avgHeightAbove = 0;
      for (let i = 0; i < sampled.length; i++) {
        const p = sampled[i];
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
        avgHeightAbove += p.y - groundHeightAt(p.x, p.z);
        if (i > 0) {
          total += p.distanceTo(sampled[i - 1]);
          cumLengths.push(total);
        }
      }
      avgHeightAbove /= Math.max(1, sampled.length);
      const inferredLayer: VerticalLayer =
        layerOverride !== undefined
          ? layerOverride
          : surfaceClass === 'wire'
            ? avgHeightAbove > 11.5
              ? 4
              : 3
            : inferVerticalLayer(avgHeightAbove);

      const baseMat = makeRailMat(color);
      const tubeGeo = new THREE.TubeGeometry(curve, sampleCount, tubeRadius, 7, closed);
      const railMesh = new THREE.Mesh(tubeGeo, baseMat);
      railMesh.castShadow = false;
      this.group.add(railMesh);

      const railData: GrindRailData = {
        id,
        label,
        color,
        closed,
        role: 'guide',
        surfaceClass,
        layer: inferredLayer,
        mesh: railMesh,
        baseMat,
        transferLinks: [],
        points: sampled,
        cumLengths,
        totalLength: total,
        minX,
        maxX,
        minZ,
        maxZ,
      };
      this.rails.push(railData);

      if (addSupports) {
        const step = Math.max(4, Math.floor(sampled.length / 7));
        for (let i = 0; i < sampled.length; i += step) {
          const p = sampled[i];
          const gy = groundHeightAt(p.x, p.z);
          const h = p.y - gy;
          if (h > 0.4 && h < 22) {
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
      baseYOverride?: number,
      launchPower = 23.5,
      layerOverride?: VerticalLayer,
    ) => {
      const lenNorm = Math.hypot(dirX, dirZ) || 1;
      const dx = dirX / lenNorm;
      const dz = dirZ / lenNorm;
      const gy = groundHeightAt(x, z);
      const baseY = baseYOverride !== undefined ? baseYOverride : gy + 0.16;
      const yaw = Math.atan2(dx, dz);
      const reach = Math.hypot(width * 0.54, length * 0.54) + 1.5;
      const rampLayer: VerticalLayer =
        layerOverride !== undefined ? layerOverride : inferVerticalLayer(baseY - gy + height * 0.5);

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
        launchPower,
        role: 'lift',
        layer: rampLayer,
        minX: x - reach,
        maxX: x + reach,
        minZ: z - reach,
        maxZ: z + reach,
      });

      const shape = new THREE.Shape();
      shape.moveTo(-length * 0.5, 0);
      shape.lineTo(length * 0.5, 0);
      shape.lineTo(length * 0.5, height);
      shape.quadraticCurveTo(0, height * 0.25, -length * 0.5, 0);

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: width,
        bevelEnabled: false,
      });
      geo.translate(0, 0, -width * 0.5);
      geo.rotateY(-Math.PI / 2);

      const rampGroup = new THREE.Group();
      rampGroup.position.set(x, baseY, z);
      rampGroup.rotation.y = yaw;

      const body = new THREE.Mesh(geo, rampDeckMat);
      body.castShadow = false;
      body.receiveShadow = true;

      const lip = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.16, 0.18, 0.28),
        makeRailMat(trimColor),
      );
      lip.position.set(0, height + 0.04, length * 0.5 - 0.12);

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
      baseYOverride?: number,
    ) => {
      const nLen = Math.hypot(normalX, normalZ) || 1;
      const nx = normalX / nLen;
      const nz = normalZ / nLen;
      const tx = -nz;
      const tz = nx;
      const gy = groundHeightAt(x, z);
      const baseY = baseYOverride !== undefined ? baseYOverride : gy + 0.2;
      const centerY = baseY + height * 0.5 + 0.65;
      const reach = width * 0.55 + 3.5;
      const wallLayer: VerticalLayer = baseYOverride !== undefined ? 4 : 3;

      this.walls.push({
        id,
        center: new THREE.Vector3(x, centerY, z),
        normal: new THREE.Vector3(nx, 0, nz),
        tangent: new THREE.Vector3(tx, 0, tz),
        halfWidth: width * 0.5,
        halfHeight: height * 0.5,
        color,
        role: 'link',
        layer: wallLayer,
        minX: x - reach,
        maxX: x + reach,
        minZ: z - reach,
        maxZ: z + reach,
      });

      // Multi-role billboard top frame rail (Spec §3.4: face wallrides, top bar grinds!)
      const topRailY = centerY + height * 0.5 + 0.16;
      addRail(
        `${id}-top-frame`,
        'Billboard Frame Rail',
        [
          new THREE.Vector3(x - tx * (width * 0.48), topRailY, z - tz * (width * 0.48)),
          new THREE.Vector3(x, topRailY, z),
          new THREE.Vector3(x + tx * (width * 0.48), topRailY, z + tz * (width * 0.48)),
        ],
        color,
        false,
        false,
        'rail',
        wallLayer,
        0.15,
      );

      const panelGroup = new THREE.Group();
      panelGroup.position.set(x, centerY, z);
      panelGroup.rotation.y = Math.atan2(nx, nz);

      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, 0.48),
        railSupportMat,
      );

      const glowTrimMat = makeRailMat(color);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.24, 0.62), glowTrimMat);
      topBar.position.y = height * 0.5;
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.24, 0.62), glowTrimMat);
      botBar.position.y = -height * 0.5;

      // Cool high-layer overhead sign floodlamp hood (Spec §3.3 / §3.4 visual layer cue)
      const lampMat = makeRailMat('#7eeeff');
      const lampBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.62, 0.14, 0.36), lampMat);
      lampBar.position.set(0, height * 0.5 + 0.22, 0.36);

      const stripeGeo = new THREE.BoxGeometry(width * 0.72, 0.22, 0.08);
      for (let s = -1; s <= 1; s++) {
        const stripe = new THREE.Mesh(stripeGeo, glowTrimMat);
        stripe.position.set(0, s * (height * 0.25), 0.26);
        panelGroup.add(stripe);
      }

      if (baseYOverride === undefined) {
        const stiltGeo = new THREE.CylinderGeometry(0.18, 0.22, height + 2.4, 6);
        const stiltL = new THREE.Mesh(stiltGeo, railSupportMat);
        stiltL.position.set(-width * 0.38, -0.8, -0.35);
        const stiltR = new THREE.Mesh(stiltGeo, railSupportMat);
        stiltR.position.set(width * 0.38, -0.8, -0.35);
        panelGroup.add(stiltL, stiltR);
      }

      panelGroup.add(frame, topBar, botBar, lampBar);
      this.group.add(panelGroup);
    };

    /**
     * Adds an accessible Building Rooftop Level deck (walkable, skateable, landable)
     * with glowing edge copings and grounded architectural support columns.
     * Returns the deck's exact world topY so ramps, walls, and sky-rails connect cleanly!
     */
    const addRooftopDeck = (
      id: string,
      x: number,
      z: number,
      width: number,
      depth: number,
      elevationAboveGround: number,
      yaw: number,
      deckColor: string,
      trimColor: string,
      floating = false,
      layerOverride?: VerticalLayer,
    ): number => {
      const gy = Math.max(groundHeightAt(x, z), 1.6);
      const topY = gy + elevationAboveGround;
      const thickness = 1.05;
      const halfW = width * 0.5;
      const halfD = depth * 0.5;
      const cosYaw = Math.cos(yaw);
      const sinYaw = Math.sin(yaw);
      const reach = Math.hypot(halfW, halfD) + 1.2;
      const deckLayer: VerticalLayer =
        layerOverride !== undefined
          ? layerOverride
          : elevationAboveGround >= 9.5
            ? 4
            : elevationAboveGround >= 4.0
              ? 3
              : 1;

      this.decks.push({
        id,
        x,
        z,
        topY,
        halfW,
        halfD,
        cosYaw,
        sinYaw,
        role: 'land',
        layer: deckLayer,
        minX: x - reach,
        maxX: x + reach,
        minZ: z - reach,
        maxZ: z + reach,
        color: trimColor,
      });

      const deckGroup = new THREE.Group();
      deckGroup.position.set(x, topY - thickness * 0.5, z);
      deckGroup.rotation.y = yaw;

      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(width, thickness, depth),
        makeDeckMat(deckColor),
      );
      slab.receiveShadow = true;

      // Crisp glowing rooftop perimeter coping (visual affordance for Level-2 playable roofs)
      const trimMat = makeRailMat(trimColor);
      const edgeN = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.2, 0.24), trimMat);
      edgeN.position.set(0, thickness * 0.5, -halfD);
      const edgeS = edgeN.clone();
      edgeS.position.z = halfD;
      const edgeE = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, depth + 0.24), trimMat);
      edgeE.position.set(halfW, thickness * 0.5, 0);
      const edgeW = edgeE.clone();
      edgeW.position.x = -halfW;

      deckGroup.add(slab, edgeN, edgeS, edgeE, edgeW);

      if (!floating) {
        // 4 sturdy architectural support columns grounding the rooftop block to street level
        const colH = Math.max(2.0, elevationAboveGround - thickness * 0.4 + 2.4);
        const cxOff = Math.max(1.2, halfW - 1.3);
        const czOff = Math.max(1.2, halfD - 1.3);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const col = new THREE.Mesh(pillarGeo, railSupportMat);
            col.scale.set(1, colH, 1);
            col.position.set(sx * cxOff, -thickness * 0.5 - colH * 0.5, sz * czOff);
            deckGroup.add(col);
          }
        }
      } else {
        // Air Dominion floating under-ring thruster halo
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(Math.min(halfW, halfD) * 0.65, 0.14, 6, 20),
          trimMat,
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.y = -thickness * 0.5 - 0.35;
        deckGroup.add(halo);
      }

      this.group.add(deckGroup);
      return topY;
    };

    // =========================================================================
    // 1. ENLARGED GRAND ARENA TRICK BOWL (r = 52m Sand Floor + Outer Parapet Decks)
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
    // 1B. NEUTRAL CIVIC CENTER TWO-LEVEL SPINE (Street + Civic Rooftop Promenade)
    // =========================================================================
    const civicDeckN = addRooftopDeck('neutral-rotunda-deck', 0, -155, 22, 16, 7.6, 0, '#3a4252', '#f0b85a');
    const civicDeckW = addRooftopDeck('neutral-energy-deck', -135, -222, 24, 16, 8.2, 0, '#304054', '#60d4ff');
    const civicDeckE = addRooftopDeck('neutral-treaty-deck', 135, -222, 24, 16, 8.2, 0, '#443e36', '#f0b85a');

    // Ascending Street -> Civic Rooftop Rail
    addRail(
      'neutral-rotunda-approach',
      'Rotunda Approach Rail',
      [
        new THREE.Vector3(-9.5, groundHeightAt(-9.5, -104) + 1.8, -104),
        new THREE.Vector3(-9.5, (groundHeightAt(-9.5, -130) + civicDeckN) * 0.52, -130),
        new THREE.Vector3(-9.5, civicDeckN + 1.3, -155),
        new THREE.Vector3(-9.5, groundHeightAt(-9.5, -205) + 4.8, -205),
        new THREE.Vector3(-9.5, groundHeightAt(-9.5, -246) + 2.0, -246),
      ],
      '#f0b85a',
    );
    addRail(
      'neutral-civic-cross',
      'Nuclear-Treaty Rooftop Spine',
      [
        new THREE.Vector3(-195, groundHeightAt(-195, -222) + 2.4, -222),
        new THREE.Vector3(-135, civicDeckW + 1.4, -222),
        new THREE.Vector3(-60, civicDeckW + 2.0, -222),
        new THREE.Vector3(0, civicDeckN + 1.6, -222),
        new THREE.Vector3(60, civicDeckE + 2.0, -222),
        new THREE.Vector3(135, civicDeckE + 1.4, -222),
        new THREE.Vector3(195, groundHeightAt(195, -222) + 2.4, -222),
      ],
      '#60d4ff',
    );
    addWallRideBillboard('neutral-energy-wall', -188, -250, 1, 0, 18, 6.0, '#60d4ff');
    addWallRideBillboard('neutral-treaty-wall', 180, -250, -1, 0, 18, 6.0, '#f0b85a');
    addLaunchRamp(0, -135, 0, -1, 6.4, 9.5, 3.0, '#f0b85a');
    addLaunchRamp(0, -161, 0, -1, 5.8, 8.2, 2.4, '#60d4ff', civicDeckN, 25.0);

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
    // 3. MASSIVE REGIONAL TRICK CIRCUITS (Base Street Loop in Every Nation)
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

    // =========================================================================
    // 4. FIRE NATION · THE HIVE (+1150, +1150) — SUPER DENSE VERTICAL CYBER-CITY
    //    Packed multi-level industrial blocks, stacked geothermal conduit rail webs,
    //    dense neon wall-ride alleys, and seamless Street <-> Rooftop traversal!
    // =========================================================================
    const fireRoofs: Array<{
      id: string;
      x: number;
      z: number;
      w: number;
      d: number;
      h: number;
      yaw: number;
      trim: string;
    }> = [
      { id: 'fire-roof-tannery', x: 918, z: 960, w: 22, d: 18, h: 7.4, yaw: 0.12, trim: '#ff6b35' },
      { id: 'fire-roof-lowward-a', x: 968, z: 985, w: 20, d: 16, h: 8.6, yaw: -0.1, trim: '#ff5a2c' },
      { id: 'fire-roof-lowward-b', x: 1022, z: 1028, w: 22, d: 18, h: 9.8, yaw: 0.2, trim: '#ffa84c' },
      { id: 'fire-roof-foundry-nw', x: 1078, z: 1085, w: 24, d: 20, h: 10.6, yaw: 0, trim: '#ff5a2c' },
      { id: 'fire-roof-caldera-n', x: 1150, z: 1058, w: 26, d: 18, h: 11.4, yaw: 0, trim: '#ff7b3b' },
      { id: 'fire-roof-caldera-e', x: 1244, z: 1150, w: 20, d: 26, h: 11.8, yaw: 0.08, trim: '#38a8ff' },
      { id: 'fire-roof-caldera-s', x: 1150, z: 1242, w: 26, d: 18, h: 11.2, yaw: 0, trim: '#ff5a2c' },
      { id: 'fire-roof-caldera-w', x: 1058, z: 1150, w: 20, d: 24, h: 10.8, yaw: -0.06, trim: '#ffa84c' },
      { id: 'fire-roof-server-a', x: 1298, z: 1212, w: 22, d: 20, h: 12.6, yaw: 0.18, trim: '#38a8ff' },
      { id: 'fire-roof-server-b', x: 1332, z: 1264, w: 24, d: 18, h: 13.4, yaw: 0, trim: '#38a8ff' },
    ];
    const fireRoofY: Record<string, number> = {};
    for (const r of fireRoofs) {
      fireRoofY[r.id] = addRooftopDeck(r.id, r.x, r.z, r.w, r.d, r.h, r.yaw, '#332829', r.trim);
    }

    // Fire Street-to-Roof ascending launch ramps & rooftop-to-rooftop kickers
    addLaunchRamp(898, 960, 1, 0, 5.6, 8.8, 3.2, '#ff6b35');
    addLaunchRamp(928, 966, 0.88, 0.48, 5.2, 7.6, 2.3, '#ff6b35', fireRoofY['fire-roof-tannery'], 25.0);
    addLaunchRamp(978, 991, 0.78, 0.62, 5.2, 7.6, 2.4, '#ffa84c', fireRoofY['fire-roof-lowward-a'], 25.0);
    addLaunchRamp(1032, 1036, 0.72, 0.69, 5.4, 7.8, 2.4, '#ff5a2c', fireRoofY['fire-roof-lowward-b'], 25.0);
    addLaunchRamp(1124, 1058, 1, 0, 5.6, 8.2, 2.5, '#ff7b3b', fireRoofY['fire-roof-caldera-n'], 26.0);
    addLaunchRamp(1244, 1172, 0.55, 0.83, 5.6, 8.2, 2.5, '#38a8ff', fireRoofY['fire-roof-caldera-e'], 26.0);
    addLaunchRamp(1150, 1024, 0, 1, 6.2, 9.6, 3.4, '#ff5a2c'); // Street -> North Caldera Roof
    addLaunchRamp(1150, 1276, 0, -1, 6.2, 9.6, 3.4, '#ff5a2c'); // Street -> South Caldera Roof
    addLaunchRamp(1278, 1244, 0.8, 0.6, 6.0, 9.4, 3.3, '#38a8ff'); // Street -> AI Server Roof

    // Fire Upper-Level Rooftop Skybridge Ring (links all 4 Caldera Rooftops!)
    addRail(
      'fire-rooftop-caldera-ring',
      'Hive Rooftop Thermal Conduit Ring',
      [
        new THREE.Vector3(1150, fireRoofY['fire-roof-caldera-n'] + 1.4, 1058),
        new THREE.Vector3(1216, fireRoofY['fire-roof-caldera-n'] + 2.4, 1090),
        new THREE.Vector3(1244, fireRoofY['fire-roof-caldera-e'] + 1.4, 1150),
        new THREE.Vector3(1214, fireRoofY['fire-roof-caldera-e'] + 2.4, 1214),
        new THREE.Vector3(1150, fireRoofY['fire-roof-caldera-s'] + 1.4, 1242),
        new THREE.Vector3(1088, fireRoofY['fire-roof-caldera-s'] + 2.4, 1212),
        new THREE.Vector3(1058, fireRoofY['fire-roof-caldera-w'] + 1.4, 1150),
        new THREE.Vector3(1084, fireRoofY['fire-roof-foundry-nw'] + 1.4, 1086),
      ],
      '#ff6b35',
      true,
      true,
    );

    // Fire Ascending Street -> Tannery -> Low Ward -> Foundry -> Caldera Rooftop Spine
    addRail(
      'fire-tannery-roof-rail',
      'Tannery-to-Foundry Sky Conduit',
      [
        new THREE.Vector3(896, groundHeightAt(896, 954) + 2.2, 954),
        new THREE.Vector3(918, fireRoofY['fire-roof-tannery'] + 1.3, 960),
        new THREE.Vector3(968, fireRoofY['fire-roof-lowward-a'] + 1.3, 985),
        new THREE.Vector3(1022, fireRoofY['fire-roof-lowward-b'] + 1.3, 1028),
        new THREE.Vector3(1078, fireRoofY['fire-roof-foundry-nw'] + 1.3, 1085),
      ],
      '#ff7b3b',
    );
    // Parallel Street-Level Uphill Flame Line directly beneath for 2-level stacking!
    addRail(
      'fire-uphill-flame-line',
      'Low Ward Street Flame Pipe',
      [
        new THREE.Vector3(915, groundHeightAt(915, 935) + 2.2, 935),
        new THREE.Vector3(965, groundHeightAt(965, 975) + 2.6, 975),
        new THREE.Vector3(1025, groundHeightAt(1025, 1025) + 2.6, 1025),
        new THREE.Vector3(1085, groundHeightAt(1085, 1085) + 2.4, 1085),
        new THREE.Vector3(1148, groundHeightAt(1148, 1124) + 2.6, 1124),
      ],
      '#ffa84c',
    );
    // Fire Caldera Core -> AI Server Gantry Rooftop Link + Street Cooling Pipe
    addRail(
      'fire-ai-server-skybridge',
      'AI Server Cryo Skybridge',
      [
        new THREE.Vector3(1244, fireRoofY['fire-roof-caldera-e'] + 1.4, 1156),
        new THREE.Vector3(1276, fireRoofY['fire-roof-server-a'] + 2.2, 1188),
        new THREE.Vector3(1298, fireRoofY['fire-roof-server-a'] + 1.4, 1212),
        new THREE.Vector3(1332, fireRoofY['fire-roof-server-b'] + 1.4, 1264),
      ],
      '#38a8ff',
    );
    addRail(
      'fire-ai-server-gantry',
      'AI Server Cooling Gantry',
      [
        new THREE.Vector3(1284, groundHeightAt(1284, 1260) + 2.4, 1260),
        new THREE.Vector3(1318, groundHeightAt(1318, 1260) + 3.2, 1260),
        new THREE.Vector3(1352, groundHeightAt(1352, 1260) + 2.4, 1260),
      ],
      '#38a8ff',
    );
    // Fire Dense Street & Rooftop Wall-Ride Neon Alleys
    addWallRideBillboard('fire-low-ward-wall', 874, 966, 1, 0, 18, 5.6, '#ff5a2c');
    addWallRideBillboard('fire-alley-wall-a', 1002, 1052, 0.7, -0.7, 20, 6.2, '#ff6b35');
    addWallRideBillboard('fire-alley-wall-b', 1110, 1094, 0, 1, 22, 6.4, '#ffa84c');
    addWallRideBillboard('fire-alley-wall-c', 1196, 1206, 0, -1, 22, 6.4, '#ff5a2c');
    addWallRideBillboard('fire-server-wall', 1298, 1244, -1, 0, 20, 6.2, '#38a8ff');
    addWallRideBillboard(
      'fire-roof-wall-caldera',
      1150,
      1048,
      0,
      1,
      20,
      5.2,
      '#ff7b3b',
      fireRoofY['fire-roof-caldera-n'],
    );
    addWallRideBillboard(
      'fire-roof-wall-server',
      1332,
      1273,
      0,
      -1,
      20,
      5.2,
      '#38a8ff',
      fireRoofY['fire-roof-server-b'],
    );

    // =========================================================================
    // 5. EARTH NATION · THE CITADEL (+1150, -1150) — SUPER DENSE STONE TERRACES
    //    Tightly stacked carved ledger-stone building roofs, stepped courtyards,
    //    upper aqueduct parapet rails, and dense wall-ride corridors!
    // =========================================================================
    const earthRoofs: Array<{
      id: string;
      x: number;
      z: number;
      w: number;
      d: number;
      h: number;
      yaw: number;
      trim: string;
    }> = [
      { id: 'earth-roof-gates-a', x: 942, z: -960, w: 22, d: 18, h: 7.2, yaw: 0, trim: '#dfb053' },
      { id: 'earth-roof-gates-b', x: 988, z: -1012, w: 22, d: 18, h: 8.4, yaw: 0.14, trim: '#34c986' },
      { id: 'earth-roof-courtyard-sw', x: 1052, z: -1072, w: 24, d: 20, h: 9.4, yaw: 0, trim: '#34c986' },
      { id: 'earth-roof-archive-s', x: 1150, z: -1054, w: 28, d: 18, h: 10.6, yaw: 0, trim: '#34c986' },
      { id: 'earth-roof-archive-e', x: 1236, z: -1150, w: 20, d: 26, h: 11.2, yaw: 0, trim: '#dfb053' },
      { id: 'earth-roof-archive-n', x: 1150, z: -1242, w: 28, d: 18, h: 11.8, yaw: 0, trim: '#34c986' },
      { id: 'earth-roof-archive-w', x: 1064, z: -1150, w: 20, d: 24, h: 10.4, yaw: 0, trim: '#dfb053' },
      { id: 'earth-roof-bastion-nw', x: 998, z: -1210, w: 22, d: 18, h: 10.0, yaw: -0.1, trim: '#34c986' },
      { id: 'earth-roof-palace-e', x: 938, z: -1224, w: 24, d: 18, h: 9.6, yaw: 0, trim: '#dfb053' },
      { id: 'earth-roof-palace-w', x: 892, z: -1224, w: 22, d: 18, h: 10.4, yaw: 0, trim: '#34c986' },
    ];
    const earthRoofY: Record<string, number> = {};
    for (const r of earthRoofs) {
      earthRoofY[r.id] = addRooftopDeck(r.id, r.x, r.z, r.w, r.d, r.h, r.yaw, '#3b4239', r.trim);
    }

    // Earth Street -> Rooftop stepped kickers & terrace-to-terrace jumps
    addLaunchRamp(940, -934, 0, -1, 6.2, 9.2, 3.2, '#34c986');
    addLaunchRamp(952, -968, 0.65, -0.76, 5.2, 7.6, 2.3, '#dfb053', earthRoofY['earth-roof-gates-a'], 24.5);
    addLaunchRamp(998, -1020, 0.72, -0.69, 5.4, 7.8, 2.4, '#34c986', earthRoofY['earth-roof-gates-b'], 25.0);
    addLaunchRamp(1062, -1072, 0.96, 0.25, 5.4, 7.8, 2.4, '#34c986', earthRoofY['earth-roof-courtyard-sw'], 25.5);
    addLaunchRamp(1150, -1022, 0, -1, 6.4, 9.6, 3.4, '#34c986'); // Street -> Archive South Roof
    addLaunchRamp(1150, -1274, 0, 1, 6.4, 9.6, 3.4, '#dfb053'); // Street -> Archive North Roof
    addLaunchRamp(930, -1224, -1, 0, 5.4, 7.8, 2.4, '#dfb053', earthRoofY['earth-roof-palace-e'], 24.0);

    // Earth Upper-Tier Citadel Parapet Ring (links all 4 In-Forrest rooftop terraces!)
    addRail(
      'earth-rooftop-parapet-ring',
      'Citadel Upper Parapet Ledger Ring',
      [
        new THREE.Vector3(1150, earthRoofY['earth-roof-archive-s'] + 1.35, -1054),
        new THREE.Vector3(1212, earthRoofY['earth-roof-archive-e'] + 2.1, -1094),
        new THREE.Vector3(1236, earthRoofY['earth-roof-archive-e'] + 1.35, -1150),
        new THREE.Vector3(1210, earthRoofY['earth-roof-archive-n'] + 2.1, -1212),
        new THREE.Vector3(1150, earthRoofY['earth-roof-archive-n'] + 1.35, -1242),
        new THREE.Vector3(1090, earthRoofY['earth-roof-archive-n'] + 2.1, -1208),
        new THREE.Vector3(1064, earthRoofY['earth-roof-archive-w'] + 1.35, -1150),
        new THREE.Vector3(1078, earthRoofY['earth-roof-courtyard-sw'] + 1.35, -1078),
      ],
      '#34c986',
      true,
      true,
    );

    // Earth Ascending Gates -> Courtyard -> In-Forrest Spine + Palace Aqueduct Link
    addRail(
      'earth-gates-to-archive-climb',
      'Ledger Gate Aqueduct Rail',
      [
        new THREE.Vector3(924, groundHeightAt(924, -938) + 2.2, -938),
        new THREE.Vector3(942, earthRoofY['earth-roof-gates-a'] + 1.3, -960),
        new THREE.Vector3(988, earthRoofY['earth-roof-gates-b'] + 1.3, -1012),
        new THREE.Vector3(1052, earthRoofY['earth-roof-courtyard-sw'] + 1.3, -1072),
        new THREE.Vector3(1118, earthRoofY['earth-roof-archive-s'] + 1.3, -1054),
      ],
      '#dfb053',
    );
    addRail(
      'earth-inforrest-spine',
      'In-Forrest Street Archive Spine',
      [
        new THREE.Vector3(1110, groundHeightAt(1110, -1078) + 2.2, -1078),
        new THREE.Vector3(1150, groundHeightAt(1150, -1068) + 3.2, -1068),
        new THREE.Vector3(1190, groundHeightAt(1190, -1078) + 2.2, -1078),
      ],
      '#34c986',
    );
    addRail(
      'earth-palace-westwing-rail',
      'Calex Palace Rooftop Parapet Rail',
      [
        new THREE.Vector3(1064, earthRoofY['earth-roof-archive-w'] + 1.35, -1162),
        new THREE.Vector3(998, earthRoofY['earth-roof-bastion-nw'] + 1.35, -1210),
        new THREE.Vector3(938, earthRoofY['earth-roof-palace-e'] + 1.35, -1224),
        new THREE.Vector3(892, earthRoofY['earth-roof-palace-w'] + 1.35, -1224),
      ],
      '#dfb053',
    );
    addRail(
      'earth-palace-street-rail',
      'Calex Courtyard Street Ledge',
      [
        new THREE.Vector3(968, groundHeightAt(968, -1242) + 2.2, -1242),
        new THREE.Vector3(924, groundHeightAt(924, -1242) + 3.0, -1242),
        new THREE.Vector3(878, groundHeightAt(878, -1242) + 2.2, -1242),
      ],
      '#34c986',
    );

    // Earth Dense Stone Wall-Ride Corridors (Street & Rooftop)
    addWallRideBillboard('earth-palace-wall', 918, -1254, 0, -1, 24, 6.0, '#34c986');
    addWallRideBillboard('earth-gates-wall', 918, -960, -1, 0, 20, 6.0, '#dfb053');
    addWallRideBillboard('earth-courtyard-wall-a', 1024, -1042, 0.7, 0.7, 22, 6.0, '#34c986');
    addWallRideBillboard('earth-courtyard-wall-b', 1106, -1194, 0, 1, 22, 6.2, '#dfb053');
    addWallRideBillboard('earth-archive-wall-e', 1200, -1108, -1, 0, 20, 6.0, '#34c986');
    addWallRideBillboard(
      'earth-roof-wall-archive',
      1150,
      -1251,
      0,
      1,
      22,
      5.2,
      '#34c986',
      earthRoofY['earth-roof-archive-n'],
    );
    addWallRideBillboard(
      'earth-roof-wall-palace',
      892,
      -1233,
      0,
      1,
      18,
      5.0,
      '#dfb053',
      earthRoofY['earth-roof-palace-w'],
    );

    // =========================================================================
    // 6. WATER NATION · THE COLLECTIVE (-1150, +1150) — SPREAD-OUT CANAL & ROOF-GAP FLOW
    //    Wider coastal/canal spacing with sweeping hydro-pipe arcs, long canal launch ramps,
    //    and exhilarating building-to-building rooftop transfer jumps!
    // =========================================================================
    const waterRoofs: Array<{
      id: string;
      x: number;
      z: number;
      w: number;
      d: number;
      h: number;
      yaw: number;
      trim: string;
    }> = [
      { id: 'water-roof-hospital', x: -930, z: 998, w: 26, d: 20, h: 7.4, yaw: 0.15, trim: '#2dd4e8' },
      { id: 'water-roof-canal-ne', x: -1012, z: 1068, w: 24, d: 20, h: 8.2, yaw: -0.2, trim: '#5eead4' },
      { id: 'water-roof-cistern-n', x: -1148, z: 1034, w: 28, d: 20, h: 8.8, yaw: 0, trim: '#2dd4e8' },
      { id: 'water-roof-cistern-s', x: -1034, z: 1246, w: 26, d: 20, h: 8.4, yaw: 0.12, trim: '#2ec4b6' },
      { id: 'water-roof-harbor-s', x: -1178, z: 1268, w: 28, d: 20, h: 9.0, yaw: -0.08, trim: '#2dd4e8' },
      { id: 'water-roof-cadet-e', x: -1282, z: 1120, w: 22, d: 24, h: 8.2, yaw: 0, trim: '#5eead4' },
      { id: 'water-roof-cadet-w', x: -1342, z: 1120, w: 22, d: 24, h: 8.6, yaw: 0, trim: '#2dd4e8' },
    ];
    const waterRoofY: Record<string, number> = {};
    for (const r of waterRoofs) {
      waterRoofY[r.id] = addRooftopDeck(r.id, r.x, r.z, r.w, r.d, r.h, r.yaw, '#243c4a', r.trim);
    }

    // Water Wide Canal-Crossing & Building-to-Building Roof-Gap Launch Kickers (extra power!)
    addLaunchRamp(-914, 976, -0.5, 0.86, 6.6, 10.2, 3.4, '#2dd4e8', undefined, 25.0); // Street -> Hospital Roof
    addLaunchRamp(-942, 1008, -0.76, 0.65, 6.2, 9.2, 2.8, '#5eead4', waterRoofY['water-roof-hospital'], 30.0); // Hospital -> Canal NE Roof Gap!
    addLaunchRamp(-1026, 1064, -0.96, -0.26, 6.2, 9.2, 2.9, '#2dd4e8', waterRoofY['water-roof-canal-ne'], 31.0); // Canal NE -> Cistern N Gap!
    addLaunchRamp(-1030, 1274, 0, -1, 6.6, 10.2, 3.4, '#2ec4b6', undefined, 26.0); // Street -> Cistern S Roof
    addLaunchRamp(-1048, 1248, -0.98, 0.16, 6.2, 9.4, 2.9, '#2dd4e8', waterRoofY['water-roof-cistern-s'], 31.0); // Cistern S -> Harbor S Gap!
    addLaunchRamp(-1192, 1256, -0.62, -0.78, 6.2, 9.4, 2.9, '#5eead4', waterRoofY['water-roof-harbor-s'], 31.0); // Harbor S -> Cadet E Gap!
    addLaunchRamp(-1294, 1120, -1, 0, 6.0, 8.6, 2.6, '#5eead4', waterRoofY['water-roof-cadet-e'], 28.0); // Cadet E -> Cadet W Roof Jump!
    addLaunchRamp(-1248, 1120, -1, 0, 6.4, 10.0, 3.4, '#2dd4e8', undefined, 26.0); // Street -> Cadet E Roof

    // Water Sweeping Curved Hydro-Pipe Grind Arcs connecting spread-out pavilions across canals!
    addRail(
      'water-hospital-arc',
      'Water Hospital Mist Hydro-Arc',
      [
        new THREE.Vector3(-902, groundHeightAt(-902, 1004) + 2.2, 1004),
        new THREE.Vector3(-930, waterRoofY['water-roof-hospital'] + 1.4, 998),
        new THREE.Vector3(-975, waterRoofY['water-roof-hospital'] + 2.6, 1034),
        new THREE.Vector3(-1012, waterRoofY['water-roof-canal-ne'] + 1.4, 1068),
      ],
      '#2dd4e8',
    );
    addRail(
      'water-canal-grand-arc',
      'Collective Grand Hydro-Conduit',
      [
        new THREE.Vector3(-1012, waterRoofY['water-roof-canal-ne'] + 1.4, 1076),
        new THREE.Vector3(-1078, waterRoofY['water-roof-cistern-n'] + 2.8, 1044),
        new THREE.Vector3(-1148, waterRoofY['water-roof-cistern-n'] + 1.4, 1034),
        new THREE.Vector3(-1226, waterRoofY['water-roof-cistern-n'] + 2.4, 1068),
        new THREE.Vector3(-1282, waterRoofY['water-roof-cadet-e'] + 1.4, 1120),
      ],
      '#5eead4',
    );
    addRail(
      'water-south-cistern-arc',
      'Cistern Market Waterfront Arc',
      [
        new THREE.Vector3(-1034, waterRoofY['water-roof-cistern-s'] + 1.4, 1246),
        new THREE.Vector3(-1106, waterRoofY['water-roof-harbor-s'] + 2.4, 1284),
        new THREE.Vector3(-1178, waterRoofY['water-roof-harbor-s'] + 1.4, 1268),
        new THREE.Vector3(-1248, groundHeightAt(-1248, 1200) + 5.5, 1200),
        new THREE.Vector3(-1282, waterRoofY['water-roof-cadet-e'] + 1.4, 1134),
      ],
      '#2ec4b6',
    );
    addRail(
      'water-cadet-yard-a',
      'Cadet Yard Tactical Rail West',
      [
        new THREE.Vector3(-1342, waterRoofY['water-roof-cadet-w'] + 1.35, 1094),
        new THREE.Vector3(-1342, waterRoofY['water-roof-cadet-w'] + 2.4, 1120),
        new THREE.Vector3(-1342, waterRoofY['water-roof-cadet-w'] + 1.35, 1146),
      ],
      '#5eead4',
    );
    addWallRideBillboard('water-cadet-wall-n', -1318, 1092, 0, 1, 22, 6.0, '#2dd4e8');
    addWallRideBillboard('water-cadet-wall-s', -1318, 1148, 0, -1, 22, 6.0, '#2dd4e8');
    addWallRideBillboard(
      'water-cistern-roof-wall',
      -1148,
      1024,
      0,
      1,
      22,
      5.2,
      '#2dd4e8',
      waterRoofY['water-roof-cistern-n'],
    );

    // =========================================================================
    // 7. AIR NATION · AIR DOMINION (-1150, -1150) — SPREAD-OUT HIGH-ALTITUDE SKY PADS
    //    Wide airy spacing with floating rooftop sky-terraces, soaring building-to-building
    //    launch kickers, wind-tunnel aerial rail arcs, and cliffside wall-ride deflectors!
    // =========================================================================
    const airRoofs: Array<{
      id: string;
      x: number;
      z: number;
      w: number;
      d: number;
      h: number;
      yaw: number;
      trim: string;
      floating: boolean;
    }> = [
      { id: 'air-roof-noble', x: -1012, z: -1042, w: 26, d: 20, h: 9.2, yaw: 0.1, trim: '#8fd6ff', floating: false },
      { id: 'air-roof-sky-ne', x: -1086, z: -1028, w: 24, d: 20, h: 11.4, yaw: -0.15, trim: '#a8dcff', floating: true },
      { id: 'air-roof-studio', x: -1270, z: -1042, w: 28, d: 22, h: 9.8, yaw: 0, trim: '#8fd6ff', floating: false },
      { id: 'air-roof-sky-w', x: -1278, z: -1150, w: 24, d: 22, h: 13.0, yaw: 0.12, trim: '#6cb8f5', floating: true },
      { id: 'air-roof-parliament', x: -1268, z: -1258, w: 28, d: 22, h: 14.2, yaw: 0, trim: '#a8dcff', floating: false },
      { id: 'air-roof-sky-n', x: -1146, z: -1274, w: 26, d: 20, h: 13.8, yaw: -0.1, trim: '#8fd6ff', floating: true },
      { id: 'air-roof-recital', x: -1050, z: -1224, w: 26, d: 20, h: 11.8, yaw: 0.14, trim: '#6cb8f5', floating: false },
      { id: 'air-roof-central-spire', x: -1152, z: -1148, w: 24, d: 24, h: 15.0, yaw: Math.PI * 0.25, trim: '#e0f2fe', floating: true },
    ];
    const airRoofY: Record<string, number> = {};
    for (const r of airRoofs) {
      airRoofY[r.id] = addRooftopDeck(r.id, r.x, r.z, r.w, r.d, r.h, r.yaw, '#39465c', r.trim, r.floating);
    }

    // Air High-Lift Soaring Launch Kickers (Street -> Sky Pad & Sky Pad -> Sky Pad!)
    addLaunchRamp(-1050, -1255, 0, 1, 6.8, 10.6, 3.6, '#6cb8f5', undefined, 28.0); // Street -> Recital Roof
    addLaunchRamp(-1012, -1012, 0, -1, 6.8, 10.6, 3.6, '#8fd6ff', undefined, 28.0); // Street -> Noble Roof
    addLaunchRamp(-1270, -1010, 0, -1, 6.8, 10.6, 3.6, '#8fd6ff', undefined, 28.0); // Street -> Dance Studio Roof
    addLaunchRamp(-1026, -1040, -0.96, 0.24, 6.4, 9.4, 3.0, '#8fd6ff', airRoofY['air-roof-noble'], 33.0); // Noble -> Sky NE Soar!
    addLaunchRamp(-1098, -1034, -0.96, -0.2, 6.4, 9.4, 3.1, '#a8dcff', airRoofY['air-roof-sky-ne'], 34.0); // Sky NE -> Central Spire / Studio!
    addLaunchRamp(-1270, -1054, -0.08, -0.99, 6.4, 9.4, 3.1, '#6cb8f5', airRoofY['air-roof-studio'], 34.0); // Studio -> Sky W Soar!
    addLaunchRamp(-1278, -1162, 0.08, -0.99, 6.4, 9.4, 3.1, '#a8dcff', airRoofY['air-roof-sky-w'], 34.0); // Sky W -> Parliament Soar!
    addLaunchRamp(-1254, -1258, 0.98, -0.14, 6.4, 9.4, 3.1, '#8fd6ff', airRoofY['air-roof-parliament'], 34.0); // Parliament -> Sky N Soar!
    addLaunchRamp(-1132, -1268, 0.88, 0.48, 6.4, 9.4, 3.0, '#6cb8f5', airRoofY['air-roof-sky-n'], 33.0); // Sky N -> Recital Soar!
    addLaunchRamp(-1152, -1148, 0.7, 0.7, 6.4, 9.0, 3.0, '#e0f2fe', airRoofY['air-roof-central-spire'], 34.0); // Central Spire Apex Launch!

    // Air High-Altitude Wind-Tunnel Aerial Rail Circuit linking all Sky Terraces!
    addRail(
      'air-sky-circuit-rail',
      'Air Dominion High-Altitude Wind Arc',
      [
        new THREE.Vector3(-1012, airRoofY['air-roof-noble'] + 1.5, -1042),
        new THREE.Vector3(-1086, airRoofY['air-roof-sky-ne'] + 1.5, -1028),
        new THREE.Vector3(-1180, airRoofY['air-roof-sky-ne'] + 3.2, -1026),
        new THREE.Vector3(-1270, airRoofY['air-roof-studio'] + 1.5, -1042),
        new THREE.Vector3(-1278, airRoofY['air-roof-sky-w'] + 1.5, -1150),
        new THREE.Vector3(-1268, airRoofY['air-roof-parliament'] + 1.5, -1258),
        new THREE.Vector3(-1146, airRoofY['air-roof-sky-n'] + 1.5, -1274),
        new THREE.Vector3(-1050, airRoofY['air-roof-recital'] + 1.5, -1224),
        new THREE.Vector3(-1016, airRoofY['air-roof-recital'] + 2.2, -1132),
      ],
      '#8fd6ff',
      true,
      true,
    );
    // Ascending Updraft Rail straight to the Central Floating Sky Spire
    addRail(
      'air-updraft-spire-rail',
      'Quantum Updraft Spire Rail',
      [
        new THREE.Vector3(-1094, groundHeightAt(-1094, -1094) + 2.6, -1094),
        new THREE.Vector3(-1122, airRoofY['air-roof-central-spire'] * 0.65, -1122),
        new THREE.Vector3(-1152, airRoofY['air-roof-central-spire'] + 1.5, -1148),
        new THREE.Vector3(-1208, airRoofY['air-roof-parliament'] + 2.8, -1206),
        new THREE.Vector3(-1268, airRoofY['air-roof-parliament'] + 1.6, -1252),
      ],
      '#e0f2fe',
    );
    addRail(
      'air-dance-studio-spine',
      'Zeferra Studio Street Spine',
      [
        new THREE.Vector3(-1294, groundHeightAt(-1294, -1020) + 2.2, -1020),
        new THREE.Vector3(-1270, groundHeightAt(-1270, -1012) + 3.4, -1012),
        new THREE.Vector3(-1246, groundHeightAt(-1246, -1020) + 2.2, -1020),
      ],
      '#8fd6ff',
    );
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

    // Air Cliffside & Sky-Terrace Wall-Ride Wind Deflectors
    addWallRideBillboard('air-studio-wall', -1246, -1060, 1, 0, 20, 6.2, '#6cb8f5');
    addWallRideBillboard('air-noble-wall', -996, -1040, 1, 0, 20, 6.2, '#8fd6ff');
    addWallRideBillboard(
      'air-roof-wall-parliament',
      -1268,
      -1269,
      0,
      1,
      22,
      5.4,
      '#a8dcff',
      airRoofY['air-roof-parliament'],
    );
    addWallRideBillboard(
      'air-roof-wall-studio',
      -1284,
      -1042,
      1,
      0,
      20,
      5.4,
      '#8fd6ff',
      airRoofY['air-roof-studio'],
    );
    // =========================================================================
    // TRAVERSAL CITY DEV SPEC v1.0 — L0–L4 HARDWARE ACROSS ALL 5 BANQ CITIES
    // (Median Street Rails, Sagging Overhead Wires, Pole-Top Balance Perches,
    //  Underpass Pillar Slaloms, and Composite Looping Bounceable Street Vehicles)
    // =========================================================================
    const wireAnchorMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#323c4e', roughness: 0.42, metalness: 0.72 }),
      painterly,
    );
    const insulatorMat = new THREE.MeshStandardMaterial({
      color: '#dceeff',
      emissive: '#67e8f9',
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.4,
    });
    const warmLampMat = new THREE.MeshStandardMaterial({
      color: '#fff4d6',
      emissive: '#f5b971',
      emissiveIntensity: 1.75,
      roughness: 0.25,
      metalness: 0.2,
    });
    const coolLampMat = new THREE.MeshStandardMaterial({
      color: '#e0f7ff',
      emissive: '#67e8f9',
      emissiveIntensity: 1.85,
      roughness: 0.2,
      metalness: 0.3,
    });
    const insulatorGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.34, 8);
    const mastPoleGeo = new THREE.CylinderGeometry(0.13, 0.19, 1, 8);
    const lampBulbGeo = new THREE.BoxGeometry(0.95, 0.16, 0.32);

    /**
     * Spec §3.2 — Sagging Overhead Wire anchored cleanly to readable poles/roof hardware.
     */
    const addOverheadWire = (
      id: string,
      label: string,
      pStart: THREE.Vector3,
      pEnd: THREE.Vector3,
      sag: number,
      color: string,
      layer: VerticalLayer = 3,
      addAnchorMasts = true,
    ) => {
      const pts: THREE.Vector3[] = [];
      const steps = 6;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = THREE.MathUtils.lerp(pStart.x, pEnd.x, t);
        const z = THREE.MathUtils.lerp(pStart.z, pEnd.z, t);
        // Smooth parabolic catenary dip gives speed cue + natural low-point exit
        const dip = 4 * t * (1 - t) * sag;
        const y = THREE.MathUtils.lerp(pStart.y, pEnd.y, t) - dip;
        pts.push(new THREE.Vector3(x, y, z));
      }
      addRail(id, label, pts, color, false, false, 'wire', layer, 0.095);

      if (addAnchorMasts) {
        for (const anchor of [pStart, pEnd]) {
          const gy = groundHeightAt(anchor.x, anchor.z);
          const mastH = Math.max(1.8, anchor.y - gy + 0.4);
          if (mastH < 34) {
            const mast = new THREE.Mesh(mastPoleGeo, wireAnchorMat);
            mast.scale.set(1, mastH, 1);
            mast.position.set(anchor.x, gy + mastH * 0.5, anchor.z);
            this.group.add(mast);
          }
          const ins = new THREE.Mesh(insulatorGeo, insulatorMat);
          ins.position.set(anchor.x, anchor.y + 0.16, anchor.z);
          this.group.add(ins);
        }
      }
    };

    /**
     * Spec §3.3 — Pole-Top Balance Pivot with warm L0 street lamp + cool L3/L4 top bar.
     */
    const addPoleTopPerch = (
      id: string,
      label: string,
      x: number,
      z: number,
      heightAboveGround: number,
      barLength: number,
      yaw: number,
      color: string,
      layer: VerticalLayer = 3,
    ) => {
      const gy = groundHeightAt(x, z);
      const topY = gy + heightAboveGround;
      const dx = Math.sin(yaw);
      const dz = Math.cos(yaw);

      // Thin honest pole shaft (no invisible fat collision cylinder)
      const shaft = new THREE.Mesh(mastPoleGeo, wireAnchorMat);
      shaft.scale.set(0.95, heightAboveGround, 0.95);
      shaft.position.set(x, gy + heightAboveGround * 0.5, z);

      // Warm ground-level lamp arm (L0/L1 warmth)
      const warmArm = new THREE.Mesh(lampBulbGeo, warmLampMat);
      warmArm.position.set(x, gy + Math.min(heightAboveGround * 0.55, 4.4), z);
      warmArm.rotation.y = yaw;

      // Cool high-layer cross-arm beacon (L3/L4 cool light cue)
      const coolCap = new THREE.Mesh(lampBulbGeo, coolLampMat);
      coolCap.position.set(x, topY - 0.18, z);
      coolCap.rotation.y = yaw;

      this.group.add(shaft, warmArm, coolCap);

      addRail(
        id,
        label,
        [
          new THREE.Vector3(x - dx * (barLength * 0.5), topY, z - dz * (barLength * 0.5)),
          new THREE.Vector3(x, topY + 0.08, z),
          new THREE.Vector3(x + dx * (barLength * 0.5), topY, z + dz * (barLength * 0.5)),
        ],
        color,
        false,
        false,
        'pole_bar',
        layer,
        0.15,
      );
    };

    /**
     * Spec §3.7 & §4 — L2 Underpass Pillar Slalom with walkable L3 overpass deck,
     * entry/exit ramps on opposite ends (Two Ways Up, Two Ways Down), and twin low shortcut rails.
     */
    const addUnderpassSlalom = (
      id: string,
      label: string,
      cx: number,
      cz: number,
      dirX: number,
      dirZ: number,
      length: number,
      width: number,
      clearanceH: number,
      deckColor: string,
      accentColor: string,
    ) => {
      const lenNorm = Math.hypot(dirX, dirZ) || 1;
      const dx = dirX / lenNorm;
      const dz = dirZ / lenNorm;
      const rx = -dz;
      const rz = dx;
      const yaw = Math.atan2(dx, dz);
      const gy = groundHeightAt(cx, cz);

      // L3 Walkable Overpass Plaza Deck above the L2 Underpass
      const topY = addRooftopDeck(
        `${id}-overpass`,
        cx,
        cz,
        width,
        length,
        clearanceH,
        yaw,
        deckColor,
        accentColor,
        false,
        3,
      );

      // Two entry/exit wedge ramps climbing from street up onto the L3 overpass deck
      addLaunchRamp(
        cx - dx * (length * 0.5 + 6.5),
        cz - dz * (length * 0.5 + 6.5),
        dx,
        dz,
        width * 0.45,
        11.5,
        clearanceH * 0.72,
        accentColor,
        undefined,
        22.5,
        1,
      );
      addLaunchRamp(
        cx + dx * (length * 0.5 + 6.5),
        cz + dz * (length * 0.5 + 6.5),
        -dx,
        -dz,
        width * 0.45,
        11.5,
        clearanceH * 0.72,
        accentColor,
        undefined,
        22.5,
        1,
      );

      // Warm L2 underpass slalom pillars & twin low shortcut grind rails
      const halfL = length * 0.46;
      const railOff = width * 0.24;
      for (const side of [-1, 1]) {
        const p1x = cx - dx * halfL + rx * railOff * side;
        const p1z = cz - dz * halfL + rz * railOff * side;
        const p2x = cx + dx * halfL + rx * railOff * side;
        const p2z = cz + dz * halfL + rz * railOff * side;
        addRail(
          `${id}-l2-rail-${side > 0 ? 'r' : 'l'}`,
          `${label} Shortcut Rail`,
          [
            new THREE.Vector3(p1x, groundHeightAt(p1x, p1z) + 1.15, p1z),
            new THREE.Vector3(
              cx + rx * railOff * side,
              groundHeightAt(cx + rx * railOff * side, cz + rz * railOff * side) + 1.22,
              cz + rz * railOff * side,
            ),
            new THREE.Vector3(p2x, groundHeightAt(p2x, p2z) + 1.15, p2z),
          ],
          '#fb923c',
          false,
          true,
          'ledge',
          2,
          0.18,
        );
      }

      // Central slalom column pair + warm ceiling strip lights
      for (const t of [-0.28, 0.28]) {
        const px = cx + dx * (length * t);
        const pz = cz + dz * (length * t);
        const pGy = groundHeightAt(px, pz);
        const pH = Math.max(2.5, topY - 1.0 - pGy);
        const col = new THREE.Mesh(pillarGeo, railSupportMat);
        col.scale.set(0.75, pH, 0.75);
        col.position.set(px, pGy + pH * 0.5, pz);
        const ceilLight = new THREE.Mesh(lampBulbGeo, warmLampMat);
        ceilLight.scale.set(width * 0.42, 1, 1);
        ceilLight.position.set(px, topY - 1.08, pz);
        ceilLight.rotation.y = yaw;
        this.group.add(col, ceilLight);
      }

      const reach = Math.hypot(width * 0.55, length * 0.55);
      this.underpasses.push({
        id,
        minX: cx - reach,
        maxX: cx + reach,
        minZ: cz - reach,
        maxZ: cz + reach,
        roofY: topY - 0.85,
      });

      return topY;
    };

    /**
     * Spec §3.6 & US-6.3 — Composite 8-Part Looping Street Patrol Shuttle:
     * Acts as a Block hazard head-on, and a speed-preserving springy Land surface on its roof!
     */
    const vehBodyMatCache = new Map<string, THREE.MeshStandardMaterial>();
    const makeVehMat = (hex: string, rough = 0.38, metal = 0.62) => {
      const k = `${hex}-${rough}-${metal}`;
      const ex = vehBodyMatCache.get(k);
      if (ex) return ex;
      const m = applyPainterlyUplift(
        new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }),
        painterly,
      );
      vehBodyMatCache.set(k, m);
      return m;
    };
    const vehGlassMat = new THREE.MeshStandardMaterial({
      color: '#1b2b3d',
      roughness: 0.14,
      metalness: 0.88,
    });
    const vehTailMat = new THREE.MeshStandardMaterial({
      color: '#ff4d6d',
      emissive: '#ff3b5c',
      emissiveIntensity: 1.7,
      roughness: 0.25,
      metalness: 0.2,
    });

    const addLoopingVehicle = (
      id: string,
      label: string,
      rawLoop: Array<[number, number]>,
      bodyHex: string,
      accentHex: string,
      speed: number,
      startPhase = 0,
    ) => {
      if (rawLoop.length < 3) return;
      const pts3 = rawLoop.map(([x, z]) => new THREE.Vector3(x, groundHeightAt(x, z), z));
      const curve = new THREE.CatmullRomCurve3(pts3, true, 'catmullrom', 0.4);
      const sampled = curve.getPoints(rawLoop.length * 8);
      const cumLengths: number[] = [0];
      let total = 0;
      for (let i = 1; i < sampled.length; i++) {
        total += sampled[i].distanceTo(sampled[i - 1]);
        cumLengths.push(total);
      }

      // Composite 8-part kinetic city patrol van (bottom-center grounded pivot)
      const g = new THREE.Group();
      const chassisMat = makeVehMat(bodyHex, 0.36, 0.58);
      const trimMat = makeVehMat('#1c222e', 0.68, 0.32);
      const roofPadMat = makeRailMat(accentHex);

      // 1. Primary Armored Hull
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.38, 6.2), chassisMat);
      hull.position.set(0, 1.05, 0);
      // 2. Angled Cabin Canopy
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.82, 4.15), vehGlassMat);
      canopy.position.set(0, 2.02, -0.25);
      // 3. Bright Flat Bounce-Pad Roof Deck (clear visual cue for US-6.3 roof landing!)
      const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.16, 4.45), chassisMat);
      roofDeck.position.set(0, 2.48, -0.2);
      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.08, 3.8), roofPadMat);
      roofTrim.position.set(0, 2.58, -0.2);
      // 4. Front Bumper Bull-Bar
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.42, 0.55), trimMat);
      bumper.position.set(0, 0.58, 3.18);
      // 5. Twin Warm Headlights
      const headL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.12), warmLampMat);
      headL.position.set(-0.88, 1.08, 3.12);
      const headR = headL.clone();
      headR.position.x = 0.88;
      // 6. Rear Crimson Brake Bar
      const tailBar = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.22, 0.12), vehTailMat);
      tailBar.position.set(0, 1.18, -3.12);
      // 7-8. Four Hover-Wheel Pods
      const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.42, 10);
      wheelGeo.rotateZ(Math.PI * 0.5);
      for (const sx of [-1.28, 1.28]) {
        for (const sz of [-1.95, 1.95]) {
          const w = new THREE.Mesh(wheelGeo, trimMat);
          w.position.set(sx, 0.48, sz);
          g.add(w);
        }
      }

      g.add(hull, canopy, roofDeck, roofTrim, bumper, headL, headR, tailBar);
      this.group.add(g);

      const initDist = ((startPhase % 1) + 1) % 1 * total;
      this.vehicles.push({
        id,
        label,
        group: g,
        route: sampled,
        cumLengths,
        totalLength: total,
        distAlong: initDist,
        speed,
        halfWidth: 1.55,
        halfLength: 3.35,
        bodyHeight: 2.64,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        yaw: 0,
        cosYaw: 1,
        sinYaw: 0,
      });
    };

    // -------------------------------------------------------------------------
    // 1. COLOSSEUM TERMINAL PLAZA (First-Look Median Line + Transfer Pairs + L2/L3/L4)
    // -------------------------------------------------------------------------
    // Immediate 3-second sightline right ahead of spawn (0, 36) -> (0, -28)
    addRail(
      'col-median-center-rail',
      'Terminal Median Center Rail',
      [
        new THREE.Vector3(0, groundHeightAt(0, 26) + 1.12, 26),
        new THREE.Vector3(0, groundHeightAt(0, 8) + 1.28, 8),
        new THREE.Vector3(0, groundHeightAt(0, -12) + 1.38, -12),
        new THREE.Vector3(0, groundHeightAt(0, -32) + 1.22, -32),
      ],
      '#f0b85a',
      false,
      true,
      'rail',
      1,
    );
    // Parallel Transfer Partner Rails (3.8m lateral transfer budget on both flanks!)
    addRail(
      'col-transfer-partner-e',
      'Terminal Transfer Rail East',
      [
        new THREE.Vector3(4.0, groundHeightAt(4.0, 22) + 1.35, 22),
        new THREE.Vector3(4.2, groundHeightAt(4.2, 2) + 1.95, 2),
        new THREE.Vector3(4.4, groundHeightAt(4.4, -22) + 2.4, -22),
      ],
      '#67e8f9',
      false,
      true,
      'rail',
      1,
    );
    addRail(
      'col-transfer-partner-w',
      'Terminal Transfer Rail West',
      [
        new THREE.Vector3(-4.0, groundHeightAt(-4.0, 22) + 1.35, 22),
        new THREE.Vector3(-4.2, groundHeightAt(-4.2, 2) + 1.95, 2),
        new THREE.Vector3(-4.4, groundHeightAt(-4.4, -22) + 2.4, -22),
      ],
      '#67e8f9',
      false,
      true,
      'rail',
      1,
    );
    // L2 Underpass Pillar Slalom on the South Concourse with L3 Overpass Deck
    const colUnderY = addUnderpassSlalom(
      'col-south-underpass',
      'Concourse Underpass',
      0,
      78,
      1,
      0,
      26,
      14,
      5.4,
      '#465063',
      '#f0b85a',
    );
    // Pole-Top Balance Perches framing the Colosseum street-to-rooftop ascent
    addPoleTopPerch('col-pole-se', 'Arena Signal Perch SE', 24, 58, 7.2, 6.2, 0.4, '#67e8f9', 3);
    addPoleTopPerch('col-pole-sw', 'Arena Signal Perch SW', -24, 58, 7.2, 6.2, -0.4, '#67e8f9', 3);
    addPoleTopPerch('col-pole-ne', 'Arena Signal Perch NE', 38, -42, 8.8, 6.8, -0.7, '#a5b4fc', 3);
    // Sagging Overhead Wires connecting Colosseum Concourse Poles & Overpass to High Lines
    addOverheadWire(
      'col-wire-south-e',
      'Concourse Power Wire East',
      new THREE.Vector3(10, colUnderY + 1.6, 76),
      new THREE.Vector3(24, groundHeightAt(24, 58) + 7.2, 58),
      1.6,
      '#67e8f9',
      3,
    );
    addOverheadWire(
      'col-wire-south-w',
      'Concourse Power Wire West',
      new THREE.Vector3(-10, colUnderY + 1.6, 76),
      new THREE.Vector3(-24, groundHeightAt(-24, 58) + 7.2, 58),
      1.6,
      '#67e8f9',
      3,
    );
    addOverheadWire(
      'col-wire-high-span',
      'Grand Arena Sky Cable',
      new THREE.Vector3(24, groundHeightAt(24, 58) + 7.2, 58),
      new THREE.Vector3(38, groundHeightAt(38, -42) + 8.8, -42),
      2.8,
      '#a5b4fc',
      4,
    );
    // 2 Looping Kinetic Patrol Shuttles around Colosseum Outer Ring
    addLoopingVehicle(
      'col-shuttle-1',
      'Arena Patrol Van',
      [
        [0, 96],
        [72, 68],
        [96, 0],
        [68, -72],
        [0, -96],
        [-72, -68],
        [-96, 0],
        [-68, 72],
      ],
      '#2a3447',
      '#f0b85a',
      15.5,
      0.0,
    );
    addLoopingVehicle(
      'col-shuttle-2',
      'Energy Board Cruiser',
      [
        [0, 96],
        [72, 68],
        [96, 0],
        [68, -72],
        [0, -96],
        [-72, -68],
        [-96, 0],
        [-68, 72],
      ],
      '#354057',
      '#67e8f9',
      15.5,
      0.5,
    );

    // -------------------------------------------------------------------------
    // 2. THE CITADEL (Earth Nation — Median Ledger Line, Underpass, Wires, Shuttles)
    // -------------------------------------------------------------------------
    addRail(
      'cit-median-boulevard',
      'Citadel Ledger Median Rail',
      [
        new THREE.Vector3(1022, groundHeightAt(1022, -1022) + 1.25, -1022),
        new THREE.Vector3(1062, groundHeightAt(1062, -1062) + 1.6, -1062),
        new THREE.Vector3(1105, groundHeightAt(1105, -1105) + 1.75, -1105),
        new THREE.Vector3(1148, groundHeightAt(1148, -1148) + 1.85, -1148),
      ],
      '#34c986',
      false,
      true,
      'rail',
      0,
    );
    addRail(
      'cit-median-partner-ledge',
      'Citadel Transfer Stone Ledge',
      [
        new THREE.Vector3(1027, groundHeightAt(1027, -1018) + 1.65, -1018),
        new THREE.Vector3(1067, groundHeightAt(1067, -1058) + 2.1, -1058),
        new THREE.Vector3(1110, groundHeightAt(1110, -1101) + 2.25, -1101),
      ],
      '#78c86e',
      false,
      true,
      'ledge',
      1,
    );
    const citUnderY = addUnderpassSlalom(
      'cit-ledger-underpass',
      'Ledger Vault Underpass',
      1088,
      -1088,
      0.707,
      -0.707,
      26,
      14,
      5.6,
      '#384d46',
      '#34c986',
    );
    addPoleTopPerch('cit-pole-gate', 'Ledger Lamp Perch', 1054, -1072, 7.8, 6.4, 0.78, '#67e8f9', 3);
    addPoleTopPerch('cit-pole-plaza', 'Archive Signal Perch', 1134, -1122, 9.6, 6.8, -0.78, '#a5b4fc', 3);
    addOverheadWire(
      'cit-wire-boulevard',
      'Merkle Overhead Cable',
      new THREE.Vector3(1054, groundHeightAt(1054, -1072) + 7.8, -1072),
      new THREE.Vector3(1088, citUnderY + 1.8, -1088),
      1.8,
      '#34c986',
      3,
    );
    addOverheadWire(
      'cit-wire-roof-link',
      'In-Forrest Rooftop Wire',
      new THREE.Vector3(1088, citUnderY + 1.8, -1088),
      new THREE.Vector3(1134, groundHeightAt(1134, -1122) + 9.6, -1122),
      2.2,
      '#67e8f9',
      4,
    );
    addLoopingVehicle(
      'cit-shuttle-1',
      'Ledger Armored Hauler',
      [
        [1035, -1035],
        [1110, -1025],
        [1210, -1110],
        [1205, -1215],
        [1115, -1230],
        [1025, -1125],
      ],
      '#283c36',
      '#34c986',
      14.5,
      0.1,
    );
    addLoopingVehicle(
      'cit-shuttle-2',
      'Citadel Patrol Shuttle',
      [
        [1035, -1035],
        [1110, -1025],
        [1210, -1110],
        [1205, -1215],
        [1115, -1230],
        [1025, -1125],
      ],
      '#24333d',
      '#67e8f9',
      14.5,
      0.6,
    );

    // -------------------------------------------------------------------------
    // 3. THE HIVE (Fire Nation — High-Density Vertical Street-to-Roof Line)
    // -------------------------------------------------------------------------
    addRail(
      'hive-median-forge',
      'Hive Forge Median Rail',
      [
        new THREE.Vector3(892, groundHeightAt(892, 942) + 1.2, 942),
        new THREE.Vector3(965, groundHeightAt(965, 1005) + 1.55, 1005),
        new THREE.Vector3(1045, groundHeightAt(1045, 1070) + 1.75, 1070),
        new THREE.Vector3(1122, groundHeightAt(1122, 1130) + 1.9, 1130),
      ],
      '#ff6b35',
      false,
      true,
      'rail',
      0,
    );
    addRail(
      'hive-median-transfer',
      'Hive Conduit Transfer Rail',
      [
        new THREE.Vector3(896, groundHeightAt(896, 938) + 1.65, 938),
        new THREE.Vector3(969, groundHeightAt(969, 1001) + 2.05, 1001),
        new THREE.Vector3(1049, groundHeightAt(1049, 1066) + 2.35, 1066),
      ],
      '#ffe08a',
      false,
      true,
      'rail',
      1,
    );
    const hiveUnderY = addUnderpassSlalom(
      'hive-forge-underpass',
      'Low Ward Underpass',
      1005,
      1038,
      0.74,
      0.67,
      26,
      14,
      5.5,
      '#472e2b',
      '#ff6b35',
    );
    addPoleTopPerch('hive-pole-ward', 'Caldera Signal Perch', 955, 1022, 8.2, 6.4, 0.5, '#ff9f43', 3);
    addPoleTopPerch('hive-pole-core', 'Honeycomb Tower Perch', 1085, 1110, 10.6, 7.0, -0.5, '#67e8f9', 4);
    addOverheadWire(
      'hive-wire-low-high',
      'Geothermal Power Cable',
      new THREE.Vector3(955, groundHeightAt(955, 1022) + 8.2, 1022),
      new THREE.Vector3(1005, hiveUnderY + 1.8, 1038),
      1.9,
      '#ff9f43',
      3,
    );
    addOverheadWire(
      'hive-wire-sky-surge',
      'AI Server Sky Conduit',
      new THREE.Vector3(1005, hiveUnderY + 1.8, 1038),
      new THREE.Vector3(1085, groundHeightAt(1085, 1110) + 10.6, 1110),
      2.6,
      '#67e8f9',
      4,
    );
    addLoopingVehicle(
      'hive-van-1',
      'Hive Riot Van',
      [
        [940, 990],
        [1080, 1015],
        [1220, 1095],
        [1230, 1225],
        [1095, 1240],
        [980, 1135],
      ],
      '#3a2426',
      '#ff6b35',
      16.2,
      0.0,
    );
    addLoopingVehicle(
      'hive-van-2',
      'Forge Interceptor Van',
      [
        [940, 990],
        [1080, 1015],
        [1220, 1095],
        [1230, 1225],
        [1095, 1240],
        [980, 1135],
      ],
      '#2c202b',
      '#ffe08a',
      16.2,
      0.33,
    );
    addLoopingVehicle(
      'hive-van-3',
      'Low Ward Patrol Truck',
      [
        [940, 990],
        [1080, 1015],
        [1220, 1095],
        [1230, 1225],
        [1095, 1240],
        [980, 1135],
      ],
      '#33262e',
      '#67e8f9',
      16.2,
      0.67,
    );

    // -------------------------------------------------------------------------
    // 4. THE COLLECTIVE (Water Nation — Canal Median Rail, Hydro Wires, Cadet Vans)
    // -------------------------------------------------------------------------
    addRail(
      'collec-median-hydro',
      'Collective Canal Median Rail',
      [
        new THREE.Vector3(-925, groundHeightAt(-925, 1002) + 1.25, 1002),
        new THREE.Vector3(-1000, groundHeightAt(-1000, 1060) + 1.65, 1060),
        new THREE.Vector3(-1078, groundHeightAt(-1078, 1115) + 1.85, 1115),
      ],
      '#2ec4b6',
      false,
      true,
      'rail',
      0,
    );
    addRail(
      'collec-median-partner',
      'Hydro Terrace Transfer Rail',
      [
        new THREE.Vector3(-929, groundHeightAt(-929, 998) + 1.75, 998),
        new THREE.Vector3(-1004, groundHeightAt(-1004, 1056) + 2.15, 1056),
        new THREE.Vector3(-1082, groundHeightAt(-1082, 1111) + 2.35, 1111),
      ],
      '#67e8f9',
      false,
      true,
      'rail',
      1,
    );
    const collecUnderY = addUnderpassSlalom(
      'collec-aqueduct-underpass',
      'Cistern Underpass',
      -1025,
      1082,
      -0.78,
      0.62,
      26,
      14,
      5.6,
      '#2c4650',
      '#2ec4b6',
    );
    addPoleTopPerch('collec-pole-canal', 'Hydro Beacon Perch', -970, 1065, 8.0, 6.4, -0.5, '#67e8f9', 3);
    addPoleTopPerch('collec-pole-hq', 'Cadet Signal Perch', -1100, 1125, 9.8, 6.8, 0.6, '#a5b4fc', 4);
    addOverheadWire(
      'collec-wire-canal',
      'Nanite Overhead Line',
      new THREE.Vector3(-970, groundHeightAt(-970, 1065) + 8.0, 1065),
      new THREE.Vector3(-1025, collecUnderY + 1.8, 1082),
      1.8,
      '#2ec4b6',
      3,
    );
    addOverheadWire(
      'collec-wire-nexus',
      'Swarm Nexus Sky Cable',
      new THREE.Vector3(-1025, collecUnderY + 1.8, 1082),
      new THREE.Vector3(-1100, groundHeightAt(-1100, 1125) + 9.8, 1125),
      2.3,
      '#67e8f9',
      4,
    );
    addLoopingVehicle(
      'collec-van-1',
      'Cadet Corps Patrol Van',
      [
        [-960, 1040],
        [-1065, 1015],
        [-1215, 1085],
        [-1230, 1215],
        [-1100, 1245],
        [-980, 1165],
      ],
      '#233a44',
      '#2ec4b6',
      15.0,
      0.15,
    );
    addLoopingVehicle(
      'collec-van-2',
      'Cistern Transit Shuttle',
      [
        [-960, 1040],
        [-1065, 1015],
        [-1215, 1085],
        [-1230, 1215],
        [-1100, 1245],
        [-980, 1165],
      ],
      '#1e313d',
      '#7eeeff',
      15.0,
      0.65,
    );

    // -------------------------------------------------------------------------
    // 5. AIR DOMINION (Air Nation — Alabaster Median Rail, Sky Wires, Transit Shuttles)
    // -------------------------------------------------------------------------
    addRail(
      'air-median-skyway',
      'Air Dominion Median Skyway',
      [
        new THREE.Vector3(-1012, groundHeightAt(-1012, -1012) + 1.25, -1012),
        new THREE.Vector3(-1068, groundHeightAt(-1068, -1068) + 1.65, -1068),
        new THREE.Vector3(-1125, groundHeightAt(-1125, -1125) + 1.9, -1125),
      ],
      '#6cb8f5',
      false,
      true,
      'rail',
      0,
    );
    addRail(
      'air-median-partner',
      'Quantum Wind Transfer Rail',
      [
        new THREE.Vector3(-1016, groundHeightAt(-1016, -1008) + 1.75, -1008),
        new THREE.Vector3(-1072, groundHeightAt(-1072, -1064) + 2.25, -1064),
        new THREE.Vector3(-1129, groundHeightAt(-1129, -1121) + 2.5, -1121),
      ],
      '#e0f2fe',
      false,
      true,
      'rail',
      1,
    );
    const airUnderY = addUnderpassSlalom(
      'air-cliff-underpass',
      'Alabaster Arch Underpass',
      -1082,
      -1082,
      -0.707,
      -0.707,
      26,
      14,
      5.8,
      '#46546a',
      '#8fd6ff',
    );
    addPoleTopPerch('air-pole-terrace', 'Spire Beacon Perch', -1042, -1068, 8.6, 6.6, 0.78, '#8fd6ff', 3);
    addPoleTopPerch('air-pole-parliament', 'Parliament Sky Perch', -1148, -1128, 11.2, 7.2, -0.78, '#e0f2fe', 4);
    addOverheadWire(
      'air-wire-terrace',
      'Quantum Tension Cable',
      new THREE.Vector3(-1042, groundHeightAt(-1042, -1068) + 8.6, -1068),
      new THREE.Vector3(-1082, airUnderY + 1.8, -1082),
      1.9,
      '#8fd6ff',
      3,
    );
    addOverheadWire(
      'air-wire-spire-sky',
      'Entanglement High Wire',
      new THREE.Vector3(-1082, airUnderY + 1.8, -1082),
      new THREE.Vector3(-1148, groundHeightAt(-1148, -1128) + 11.2, -1128),
      2.6,
      '#e0f2fe',
      4,
    );
    addLoopingVehicle(
      'air-shuttle-1',
      'Quantum Express Shuttle',
      [
        [-1025, -1025],
        [-1115, -1015],
        [-1235, -1085],
        [-1245, -1215],
        [-1120, -1245],
        [-1015, -1135],
      ],
      '#34455d',
      '#8fd6ff',
      16.0,
      0.0,
    );
    addLoopingVehicle(
      'air-shuttle-2',
      'Air Parliament Carrier',
      [
        [-1025, -1025],
        [-1115, -1015],
        [-1235, -1085],
        [-1245, -1215],
        [-1120, -1245],
        [-1015, -1135],
      ],
      '#2a3952',
      '#e0f2fe',
      16.0,
      0.5,
    );

    // Index all traversal hardware into O(1) 2D Spatial Hash Grids & precompute Transfer Links
    this.buildSpatialGridsAndTransferLinks();
    this.updateVehicles(0);
  }

  private insertAABB(
    grid: Map<number, number[]>,
    idx: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
  ): void {
    const x0 = Math.floor(minX / SPATIAL_CELL_SIZE);
    const x1 = Math.floor(maxX / SPATIAL_CELL_SIZE);
    const z0 = Math.floor(minZ / SPATIAL_CELL_SIZE);
    const z1 = Math.floor(maxZ / SPATIAL_CELL_SIZE);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const key = cellKey(cx, cz);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(idx);
      }
    }
  }

  private buildSpatialGridsAndTransferLinks(): void {
    for (let i = 0; i < this.rails.length; i++) {
      const r = this.rails[i];
      this.insertAABB(this.railGrid, i, r.minX - 4, r.maxX + 4, r.minZ - 4, r.maxZ + 4);
    }
    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i];
      this.insertAABB(this.wallGrid, i, w.minX, w.maxX, w.minZ, w.maxZ);
    }
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      this.insertAABB(this.rampGrid, i, r.minX, r.maxX, r.minZ, r.maxZ);
    }
    for (let i = 0; i < this.decks.length; i++) {
      const d = this.decks[i];
      this.insertAABB(this.deckGrid, i, d.minX, d.maxX, d.minZ, d.maxZ);
    }

    // Precompute reachable Transfer Partner pairs within transfer budget
    const maxGap = TRAVERSAL_TUNING.transferPartnerMaxDist;
    for (let i = 0; i < this.rails.length; i++) {
      const a = this.rails[i];
      for (let j = i + 1; j < this.rails.length; j++) {
        const b = this.rails[j];
        if (
          a.maxX + maxGap < b.minX ||
          b.maxX + maxGap < a.minX ||
          a.maxZ + maxGap < b.minZ ||
          b.maxZ + maxGap < a.minZ
        ) {
          continue;
        }
        a.transferLinks.push(j);
        b.transferLinks.push(i);
      }
    }
  }

  private sampleVehicleLoop(
    v: MovingStreetVehicle,
    dist: number,
    outPos: THREE.Vector3,
    outTan: THREE.Vector3,
  ): void {
    const d = ((dist % v.totalLength) + v.totalLength) % v.totalLength;
    const cum = v.cumLengths;
    const pts = v.route;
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
    outPos.y = groundHeightAt(outPos.x, outPos.z) + 0.12;
    outTan.subVectors(pts[segIdx + 1], pts[segIdx]);
    outTan.y = 0;
    if (outTan.lengthSq() > 0.0001) outTan.normalize();
    else outTan.set(0, 0, 1);
  }

  private updateVehicles(dt: number): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      v.distAlong = (v.distAlong + v.speed * dt) % v.totalLength;
      this.sampleVehicleLoop(v, v.distAlong, _vehPos, _vehTan);
      v.pos.copy(_vehPos);
      v.vel.set(_vehTan.x * v.speed, 0, _vehTan.z * v.speed);
      v.yaw = Math.atan2(_vehTan.x, _vehTan.z);
      v.cosYaw = Math.cos(v.yaw);
      v.sinYaw = Math.sin(v.yaw);
      v.group.position.copy(v.pos);
      v.group.rotation.y = v.yaw;
    }
  }

  public update(elapsed: number, dt = 0.016): void {
    const pulse = 1.15 + Math.sin(elapsed * 3.8) * 0.25;
    for (let i = 0; i < this.animatedGlowMats.length; i++) {
      this.animatedGlowMats[i].emissiveIntensity = pulse;
    }
    this.linePreviewMat.emissiveIntensity = 2.15 + Math.sin(elapsed * 8.5) * 0.45;
    if (dt > 0) {
      this.updateVehicles(dt);
    }
  }

  /**
   * Spec §7 — Next-Guide Line Preview Tint:
   * Highlights the best reachable forward Guide (rail, wire, pole bar) when grinding or airborne.
   * Zero allocations per frame!
   */
  public updateLinePreview(
    playerPos: THREE.Vector3,
    forwardX: number,
    forwardZ: number,
    activeRailIdx: number,
    enabled: boolean,
  ): void {
    let bestIdx = -1;
    if (enabled) {
      let bestScore = -Infinity;
      const cx0 = Math.floor(playerPos.x / SPATIAL_CELL_SIZE);
      const cz0 = Math.floor(playerPos.z / SPATIAL_CELL_SIZE);
      const stamp = ++this.queryCounter;

      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = this.railGrid.get(cellKey(cx0 + dx, cz0 + dz));
          if (!bucket) continue;
          for (let b = 0; b < bucket.length; b++) {
            const rIdx = bucket[b];
            if (rIdx === activeRailIdx) continue;
            if (rIdx < this.queryStamp.length) {
              if (this.queryStamp[rIdx] === stamp) continue;
              this.queryStamp[rIdx] = stamp;
            }
            const rail = this.rails[rIdx];
            const mid = rail.points[Math.floor(rail.points.length * 0.5)];
            const rx = mid.x - playerPos.x;
            const rz = mid.z - playerPos.z;
            const distSq = rx * rx + rz * rz;
            if (distSq < 9 || distSq > 40 * 40) continue;
            const dist = Math.sqrt(distSq);
            const dot = (rx * forwardX + rz * forwardZ) / dist;
            if (dot < 0.32) continue;
            const dy = mid.y - playerPos.y;
            if (dy < -12 || dy > 10) continue;
            const isPartner =
              activeRailIdx >= 0 &&
              this.rails[activeRailIdx]?.transferLinks.includes(rIdx);
            const score = dot * 32 - dist * 0.72 + (isPartner ? 14 : 0);
            if (score > bestScore) {
              bestScore = score;
              bestIdx = rIdx;
            }
          }
        }
      }
    }

    if (bestIdx !== this.highlightedRailIdx) {
      if (this.highlightedRailIdx >= 0 && this.rails[this.highlightedRailIdx]) {
        const prev = this.rails[this.highlightedRailIdx];
        prev.mesh.material = prev.baseMat;
      }
      if (bestIdx >= 0 && this.rails[bestIdx]) {
        this.rails[bestIdx].mesh.material = this.linePreviewMat;
      }
      this.highlightedRailIdx = bestIdx;
    }
  }

  /**
   * Returns true if the player is skating inside an L2 Underpass Pillar Slalom zone.
   */
  public isInUnderpass(pos: THREE.Vector3): boolean {
    for (let i = 0; i < this.underpasses.length; i++) {
      const u = this.underpasses[i];
      if (
        pos.x >= u.minX &&
        pos.x <= u.maxX &&
        pos.z >= u.minZ &&
        pos.z <= u.maxZ &&
        pos.y < u.roofY
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Spec §3.6 & US-6.3 — Checks Moving Street Vehicle Roof Bounce (Land) vs. Body Hit (Block).
   */
  public checkVehicleInteraction(
    pos: THREE.Vector3,
    prevY: number,
    velY: number,
    roofBounceEnabled: boolean,
  ): VehicleInteractionResult | null {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const dx = pos.x - v.pos.x;
      const dz = pos.z - v.pos.z;
      if (Math.abs(dx) > 5.5 || Math.abs(dz) > 5.5) continue;

      // Transform into vehicle local space
      const localX = dx * v.cosYaw - dz * v.sinYaw;
      const localZ = dx * v.sinYaw + dz * v.cosYaw;
      if (Math.abs(localX) > v.halfWidth + 0.45 || Math.abs(localZ) > v.halfLength + 0.55) {
        continue;
      }

      const roofY = v.pos.y + v.bodyHeight;
      // Roof Bounce (Land extension): landing or passing just over the flat illuminated roof!
      if (
        roofBounceEnabled &&
        pos.y >= roofY - 0.72 &&
        pos.y <= roofY + 0.95 &&
        (prevY >= roofY - 0.95 || velY <= 2.5)
      ) {
        return {
          kind: 'roof_bounce',
          label: v.label,
          topY: roofY,
          vx: v.vel.x,
          vz: v.vel.z,
          normalX: 0,
          normalZ: 0,
        };
      }

      // Head-on or side body impact -> Block roadblock!
      if (pos.y < roofY - 0.55 && pos.y >= v.pos.y - 0.6) {
        const nLen = Math.hypot(dx, dz) || 1;
        return {
          kind: 'block_hit',
          label: v.label,
          topY: roofY,
          vx: v.vel.x,
          vz: v.vel.z,
          normalX: dx / nLen,
          normalZ: dz / nLen,
        };
      }
    }
    return null;
  }

  /**
   * Finds the closest point on any grind rail/wire/pole-bar within maxDist using the 2D Spatial Hash Grid.
   */
  public findNearestRail(
    pos: THREE.Vector3,
    maxDist = 2.8,
    excludeRailIdx = -1,
  ): RailSnapResult | null {
    let bestDistSq = maxDist * maxDist;
    let best: RailSnapResult | null = null;
    const px = pos.x;
    const pz = pos.z;

    const cx0 = Math.floor(px / SPATIAL_CELL_SIZE);
    const cz0 = Math.floor(pz / SPATIAL_CELL_SIZE);
    const stamp = ++this.queryCounter;

    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const bucket = this.railGrid.get(cellKey(cx0 + ox, cz0 + oz));
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const rIdx = bucket[b];
          if (rIdx === excludeRailIdx) continue;
          if (rIdx < this.queryStamp.length) {
            if (this.queryStamp[rIdx] === stamp) continue;
            this.queryStamp[rIdx] = stamp;
          }
          const rail = this.rails[rIdx];
          if (
            px < rail.minX - maxDist ||
            px > rail.maxX + maxDist ||
            pz < rail.minZ - maxDist ||
            pz > rail.maxZ + maxDist
          ) {
            continue;
          }

          const pts = rail.points;
          const cum = rail.cumLengths;
          for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i];
            const bPt = pts[i + 1];
            _tmpSeg.subVectors(bPt, a);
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
   * Checks if an airborne rider is close enough to a wall-ride billboard (using 2D Spatial Hash Grid).
   */
  public findWallRideSurface(pos: THREE.Vector3, maxDist = 2.0): WallRideHit | null {
    const px = pos.x;
    const pz = pos.z;
    const cx0 = Math.floor(px / SPATIAL_CELL_SIZE);
    const cz0 = Math.floor(pz / SPATIAL_CELL_SIZE);

    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const bucket = this.wallGrid.get(cellKey(cx0 + ox, cz0 + oz));
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const w = this.walls[bucket[b]];
          if (px < w.minX || px > w.maxX || pz < w.minZ || pz > w.maxZ) continue;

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
            layer: w.layer,
          };
        }
      }
    }
    return null;
  }

  /**
   * Samples walkable launch ramps (street, overpass, and rooftop) using 2D Spatial Hash Grid.
   */
  public sampleRamps(x: number, z: number, curY: number): RampSampleResult | null {
    const cx0 = Math.floor(x / SPATIAL_CELL_SIZE);
    const cz0 = Math.floor(z / SPATIAL_CELL_SIZE);

    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const bucket = this.rampGrid.get(cellKey(cx0 + ox, cz0 + oz));
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const r = this.ramps[bucket[b]];
          if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;

          const dx = x - r.x;
          const dz = z - r.z;
          const along = dx * r.dirX + dz * r.dirZ;
          const across = -dx * r.dirZ + dz * r.dirX;

          if (Math.abs(along) > r.length * 0.52 || Math.abs(across) > r.width * 0.54) {
            continue;
          }

          const t = clamp((along + r.length * 0.5) / r.length, 0, 1);
          const surfY = r.baseY + Math.pow(t, 1.35) * r.height;
          if (curY <= surfY + 1.4 && curY >= r.baseY - 1.2) {
            return {
              onRamp: true,
              height: surfY,
              nearLip: t > 0.82,
              launchVx: r.dirX * r.launchPower,
              // Spec §5: Ramp exit beats flat jump by >= 40% height!
              launchVy: (16.2 + r.height * 1.72) * 1.06,
              launchVz: r.dirZ * r.launchPower,
              layer: r.layer,
            };
          }
        }
      }
    }
    return null;
  }

  /**
   * Samples elevated Building Rooftop & Overpass Decks using 2D Spatial Hash Grid.
   */
  public sampleElevatedDecks(x: number, z: number, curY: number): number | null {
    let bestTopY: number | null = null;
    const cx0 = Math.floor(x / SPATIAL_CELL_SIZE);
    const cz0 = Math.floor(z / SPATIAL_CELL_SIZE);

    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const bucket = this.deckGrid.get(cellKey(cx0 + ox, cz0 + oz));
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const d = this.decks[bucket[b]];
          if (x < d.minX || x > d.maxX || z < d.minZ || z > d.maxZ) continue;

          const dx = x - d.x;
          const dz = z - d.z;
          const localX = dx * d.cosYaw - dz * d.sinYaw;
          const localZ = dx * d.sinYaw + dz * d.cosYaw;

          if (Math.abs(localX) > d.halfW + 0.35 || Math.abs(localZ) > d.halfD + 0.35) {
            continue;
          }

          // Catch rider approaching from above or already standing on the deck
          if (curY >= d.topY - 1.35) {
            if (bestTopY === null || d.topY > bestTopY) {
              bestTopY = d.topY;
            }
          }
        }
      }
    }

    return bestTopY;
  }
}
