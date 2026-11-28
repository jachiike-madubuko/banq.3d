import * as THREE from 'three';
import { RegionId, SEAM_ISLAND_CENTER } from '../canon/wiki';
import { clamp, fbm2D, lerp, ridged2D, smoothstep } from './noise';

export const WATER_LEVEL = 0.0;
export const WORLD_PLAYABLE_RADIUS = 1720;

export interface BiomeWeights {
  colosseum: number;
  seam: number;
  citadel: number;
  hive: number;
  collective: number;
  air: number;
}

export const REGION_CENTERS: Record<RegionId, [number, number]> = {
  colosseum: [0, 0],
  citadel: [380, -380],
  hive: [380, 380],
  collective: [-380, 380],
  air: [-380, -380],
  seam: SEAM_ISLAND_CENTER,
};

function dist2D(x: number, z: number, cx: number, cz: number): number {
  return Math.hypot(x - cx, z - cz);
}

/**
 * Smoothly steps a value into architectural terraces (for The Citadel).
 */
function smoothTerrace(val: number, stepHeight: number, sharpness = 0.24): number {
  const scaled = val / stepHeight;
  const base = Math.floor(scaled);
  const frac = scaled - base;
  const s = smoothstep(0.5 - sharpness, 0.5 + sharpness, frac);
  return (base + s) * stepHeight;
}

/**
 * Compute normalized biome weights at world coordinate (x, z).
 */
export function getBiomeWeights(x: number, z: number): BiomeWeights {
  const rOrigin = Math.hypot(x, z);
  const dSeam = dist2D(x, z, SEAM_ISLAND_CENTER[0], SEAM_ISLAND_CENTER[1]);

  const seamInfluence = 1 - smoothstep(115, 210, dSeam);
  const colosseumInfluence = (1 - smoothstep(74, 165, rOrigin)) * (1 - seamInfluence);

  const qCitadel = smoothstep(-70, 90, x) * smoothstep(-70, 90, -z);
  const qHive = smoothstep(-70, 90, x) * smoothstep(-70, 90, z);
  const qCollective = smoothstep(-70, 90, -x) * smoothstep(-70, 90, z);
  const qAir = smoothstep(-70, 90, -x) * smoothstep(-70, 90, -z);

  const rem = Math.max(0, 1 - seamInfluence - colosseumInfluence);
  const sumQ = qCitadel + qHive + qCollective + qAir + 1e-5;

  return {
    colosseum: colosseumInfluence,
    seam: seamInfluence,
    citadel: (qCitadel / sumQ) * rem,
    hive: (qHive / sumQ) * rem,
    collective: (qCollective / sumQ) * rem,
    air: (qAir / sumQ) * rem,
  };
}

export function regionAt(x: number, z: number): RegionId {
  const dSeam = dist2D(x, z, SEAM_ISLAND_CENTER[0], SEAM_ISLAND_CENTER[1]);
  if (dSeam < 210) return 'seam';
  const rOrigin = Math.hypot(x, z);
  if (rOrigin < 120) return 'colosseum';
  if (x >= 0 && z < 0) return 'citadel';
  if (x >= 0 && z >= 0) return 'hive';
  if (x < 0 && z >= 0) return 'collective';
  return 'air';
}

/**
 * Deterministic 10x-area terrain elevation function for the BANQ world:
 * - Central Battle Colosseum at (0, 0)
 * - Four surrounding BANQ Pillars (Citadel, Hive, Collective, Air Dominion)
 * - Distant ocean-ringed Genesis Seam Island at (-1050, 1050)
 */
export function groundHeightAt(x: number, z: number): number {
  const rOrigin = Math.hypot(x, z);

  // Broad rolling painterly inter-region countryside
  const broad = fbm2D(x * 0.0022, z * 0.0022, 4) * 9.5;
  const detail = fbm2D(x * 0.011 + 17.3, z * 0.011 - 9.1, 3) * 1.4;
  let h = 4.6 + broad + detail;

  // --- 1. THE CITADEL (+380, -380): 10x Stepped Terraced Ledger Metropolis ---
  const dCit = dist2D(x, z, 380, -380);
  if (dCit < 320) {
    const tCit = 1 - smoothstep(42, 305, dCit);
    const rawRise = 35.0 * Math.pow(tCit, 0.88) + 4.5;
    const terraced = smoothTerrace(rawRise, 6.8, 0.2);
    const summitMask = 1 - smoothstep(32, 54, dCit);
    const citHeight = lerp(terraced, 38.0, summitMask);
    const blend = 1 - smoothstep(250, 318, dCit);
    h = lerp(h, citHeight + detail * 0.1 * (1 - summitMask), blend);
  }

  // --- 2. THE HIVE (+380, +380): Colossal Volcanic Obsidian Caldera & Foundry City ---
  const dHive = dist2D(x, z, 380, 380);
  if (dHive < 330) {
    const outerSlope = 1 - smoothstep(118, 310, dHive);
    const rimBump = Math.exp(-Math.pow((dHive - 126) / 46, 2)) * 34.0;
    const calderaDip = (1 - smoothstep(52, 118, dHive)) * -24.0;
    const ridgeNoise =
      ridged2D(x * 0.013, z * 0.013, 3) * 6.5 * (1 - smoothstep(85, 290, dHive));

    const angleFromHive = Math.atan2(z - 380, x - 380);
    const angDiff = Math.atan2(
      Math.sin(angleFromHive - -Math.PI * 0.75),
      Math.cos(angleFromHive - -Math.PI * 0.75),
    );
    const gorgeMask =
      Math.exp(-Math.pow(angDiff / 0.2, 2)) *
      smoothstep(54, 82, dHive) *
      (1 - smoothstep(170, 225, dHive));

    let hiveH =
      6.0 + outerSlope * 14.0 + rimBump + calderaDip + ridgeNoise * (1 - gorgeMask * 0.85);
    const floorFlat = 1 - smoothstep(38, 66, dHive);
    hiveH = lerp(hiveH, 10.5, floorFlat);
    hiveH = lerp(hiveH, 13.5, gorgeMask * 0.84);

    const blend = 1 - smoothstep(260, 326, dHive);
    h = lerp(h, hiveH, blend);
  }

  // --- 3. THE COLLECTIVE (-380, +380): Vast 480m Sub-Sea-Level Nanobot Lake ---
  const dCol = dist2D(x, z, -380, 380);
  if (dCol < 340) {
    const basin = 1 - smoothstep(80, 260, dCol);
    const shoreRing = Math.exp(-Math.pow((dCol - 235) / 36, 2)) * 6.2;
    const centerPlinth = (1 - smoothstep(26, 56, dCol)) * 7.8;
    const colH = 4.2 + shoreRing - basin * 13.8 + centerPlinth + detail * 0.22;
    const blend = 1 - smoothstep(275, 338, dCol);
    h = lerp(h, colH, blend);
  }

  // --- 4. AIR DOMINION (-380, -380): Expansive High Wind-Carved Plateau ---
  const dAir = dist2D(x, z, -380, -380);
  if (dAir < 330) {
    const cliff = 1 - smoothstep(168, 212, dAir);
    const micro = fbm2D(x * 0.014, z * 0.014, 2) * 1.4;
    const plateauFlat = 1 - smoothstep(45, 152, dAir);
    let airH = 4.8 + cliff * 39.2 + micro * (1 - plateauFlat * 0.82);

    const angleFromAir = Math.atan2(z - -380, x - -380);
    const rampDiff = Math.atan2(
      Math.sin(angleFromAir - Math.PI * 0.25),
      Math.cos(angleFromAir - Math.PI * 0.25),
    );
    const rampCorridor = Math.exp(-Math.pow(rampDiff / 0.16, 2));
    const rampRadial = smoothstep(145, 168, dAir) * (1 - smoothstep(255, 290, dAir));
    if (rampCorridor * rampRadial > 0.01) {
      const rampSlope = lerp(44.0, 5.2, clamp((dAir - 160) / 110, 0, 1));
      airH = lerp(airH, rampSlope, clamp(rampCorridor * rampRadial * 1.2, 0, 1));
    }

    const blend = 1 - smoothstep(255, 325, dAir);
    h = lerp(h, airH, blend);
  }

  // --- 5. CENTRAL BATTLE COLOSSEUM (0, 0): Flat Grand Arena Foundation ---
  if (rOrigin < 135) {
    const arenaFlat = 1 - smoothstep(74, 125, rOrigin);
    h = lerp(h, 3.2, arenaFlat);
  }

  // Smooth graded regional highway corridors radiating along the 4 diagonals
  const diagA = Math.abs(x - z) / Math.SQRT2;
  const diagB = Math.abs(x + z) / Math.SQRT2;
  const onHighway =
    (1 - smoothstep(7.5, 18.0, Math.min(diagA, diagB))) *
    smoothstep(58, 86, rOrigin) *
    (1 - smoothstep(255, 295, rOrigin));
  if (onHighway > 0.01) {
    const gentleTarget = clamp(h, 3.0, 12.0);
    h = lerp(h, gentleTarget, onHighway * 0.58);
  }

  // --- 6. MAINLAND PERIMETER MOUNTAIN RING + OUTER DEEP OCEAN ---
  if (rOrigin > 730) {
    const rimT = smoothstep(730, 910, rOrigin);
    const peaks = ridged2D(x * 0.0038, z * 0.0038, 4);
    const mountainH = 26 + peaks * 125;
    // Open SW coastal passage toward Genesis Seam Island
    const coastMask =
      smoothstep(-0.15, 0.58, -x / (rOrigin + 1)) * smoothstep(-0.15, 0.58, z / (rOrigin + 1));
    const targetRim = lerp(mountainH, -12.0, coastMask * 0.92);
    h = lerp(h, targetRim, rimT);

    // Beyond the mainland rim, drop cleanly into the surrounding outer sea
    if (rOrigin > 940) {
      const seaDrop = smoothstep(940, 1080, rOrigin);
      h = lerp(h, -13.5, seaDrop);
    }
  }

  // --- 7. DISTANT GENESIS SEAM ISLAND (-1050, 1050): Secluded Ocean Sanctuary ---
  const dSeam = dist2D(x, z, SEAM_ISLAND_CENTER[0], SEAM_ISLAND_CENTER[1]);
  if (dSeam < 195) {
    const coastNoise = fbm2D(x * 0.022 + 5.1, z * 0.022 - 3.7, 3) * 14.0;
    const effDist = dSeam + coastNoise;
    const islandRise = 1 - smoothstep(76, 142, effDist);
    const innerPlateau = 1 - smoothstep(48, 82, dSeam);
    const cragRing =
      Math.exp(-Math.pow((dSeam - 96) / 18, 2)) *
      (1.8 + ridged2D(x * 0.03, z * 0.03, 2) * 5.2);
    const islandH = lerp(-13.5, 5.8 + cragRing + detail * 0.25, islandRise);
    const sanctuaryH = lerp(islandH, 6.2, innerPlateau);
    const islandBlend = 1 - smoothstep(148, 192, dSeam);
    h = lerp(h, sanctuaryH, islandBlend);
  }

  return h;
}

/**
 * Painterly vertex color at (x, z, y, slopeY) blending all four biomes,
 * Central Battle Colosseum, and Distant Genesis Seam Island.
 */
const _colColosseumSand = new THREE.Color('#dcc698');
const _colColosseumGrass = new THREE.Color('#7ca374');
const _colSeamGrass = new THREE.Color('#69a380');
const _colSeamSand = new THREE.Color('#e0d1ad');
const _colSeamCliff = new THREE.Color('#7b8696');
const _colCitGrass = new THREE.Color('#6fa563');
const _colCitGrassLight = new THREE.Color('#8cb56a');
const _colCitStone = new THREE.Color('#d8c7a3');
const _colHiveAsh = new THREE.Color('#473f42');
const _colHiveBasalt = new THREE.Color('#2b262c');
const _colHiveEmber = new THREE.Color('#c74b24');
const _colColShore = new THREE.Color('#6f9e88');
const _colColBed = new THREE.Color('#1f5e69');
const _colAirGrass = new THREE.Color('#8bb87b');
const _colAirGrassLight = new THREE.Color('#a4c98e');
const _colAirCliff = new THREE.Color('#d6d5ce');
const _colSnowPeak = new THREE.Color('#dde4ec');
const _tmp = new THREE.Color();

function accumColor(out: THREE.Color, src: THREE.Color, weight: number): void {
  out.r += src.r * weight;
  out.g += src.g * weight;
  out.b += src.b * weight;
}

export function terrainColorAt(
  x: number,
  z: number,
  y: number,
  normalY: number,
  out: THREE.Color,
): THREE.Color {
  const w = getBiomeWeights(x, z);
  const cliffFactor = smoothstep(0.84, 0.56, normalY);
  const patch = fbm2D(x * 0.018, z * 0.018, 2) * 0.5 + 0.5;

  out.setRGB(0, 0, 0);

  if (w.colosseum > 0.001) {
    const r = Math.hypot(x, z);
    _tmp
      .copy(_colColosseumGrass)
      .lerp(_colColosseumSand, (1 - smoothstep(42, 86, r)) * 0.88);
    accumColor(out, _tmp, w.colosseum);
  }

  if (w.seam > 0.001) {
    const dSeam = dist2D(x, z, SEAM_ISLAND_CENTER[0], SEAM_ISLAND_CENTER[1]);
    const shore = 1 - smoothstep(0.4, 3.8, y);
    _tmp.copy(_colSeamGrass).lerp(_colSeamSand, clamp(shore + (1 - smoothstep(26, 62, dSeam)) * 0.65, 0, 1));
    _tmp.lerp(_colSeamCliff, cliffFactor * 0.85);
    accumColor(out, _tmp, w.seam);
  }

  if (w.citadel > 0.001) {
    _tmp.copy(_colCitGrass).lerp(_colCitGrassLight, patch * 0.35);
    _tmp.lerp(_colCitStone, clamp(cliffFactor * 0.92 + smoothstep(24, 38, y) * 0.35, 0, 1));
    accumColor(out, _tmp, w.citadel);
  }

  if (w.hive > 0.001) {
    const dHive = dist2D(x, z, 380, 380);
    _tmp.copy(_colHiveAsh).lerp(_colHiveBasalt, clamp(cliffFactor * 0.8 + patch * 0.35, 0, 1));
    const emberGlow = (1 - smoothstep(26, 62, dHive)) * smoothstep(15, 10.5, y);
    _tmp.lerp(_colHiveEmber, emberGlow * 0.72);
    accumColor(out, _tmp, w.hive);
  }

  if (w.collective > 0.001) {
    const wet = smoothstep(3.2, -3.5, y);
    _tmp.copy(_colColShore).lerp(_colColBed, wet);
    accumColor(out, _tmp, w.collective);
  }

  if (w.air > 0.001) {
    _tmp.copy(_colAirGrass).lerp(_colAirGrassLight, patch * 0.35);
    _tmp.lerp(_colAirCliff, cliffFactor * 0.94);
    accumColor(out, _tmp, w.air);
  }

  const rOrigin = Math.hypot(x, z);
  if (rOrigin > 740 && rOrigin < 1020 && y > 58) {
    const snowT = smoothstep(58, 105, y) * smoothstep(740, 860, rOrigin);
    out.lerp(_colSnowPeak, snowT * 0.78);
  }

  return out;
}
