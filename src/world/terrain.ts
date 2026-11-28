import * as THREE from 'three';
import { RegionId, SEAM_ISLAND_CENTER } from '../canon/wiki';
import { clamp, fbm2D, lerp, ridged2D, smoothstep } from './noise';

export const WATER_LEVEL = 0.0;
export const WORLD_PLAYABLE_RADIUS = 3800;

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
  citadel: [1150, -1150],
  hive: [1150, 1150],
  collective: [-1150, 1150],
  air: [-1150, -1150],
  seam: SEAM_ISLAND_CENTER,
};

function dist2D(x: number, z: number, cx: number, cz: number): number {
  return Math.hypot(x - cx, z - cz);
}

/**
 * Smoothly steps a value into architectural terraces (for Earth Nation).
 */
function smoothTerrace(val: number, stepHeight: number, sharpness = 0.24): number {
  const scaled = val / stepHeight;
  const base = Math.floor(scaled);
  const frac = scaled - base;
  const s = smoothstep(0.5 - sharpness, 0.5 + sharpness, frac);
  return (base + s) * stepHeight;
}

/**
 * Compute normalized biome weights at world coordinate (x, z) across the 4x Frontier.
 */
export function getBiomeWeights(x: number, z: number): BiomeWeights {
  const rOrigin = Math.hypot(x, z);
  const dSeam = dist2D(x, z, SEAM_ISLAND_CENTER[0], SEAM_ISLAND_CENTER[1]);

  const seamInfluence = 1 - smoothstep(140, 260, dSeam);
  const colosseumInfluence = (1 - smoothstep(260, 440, rOrigin)) * (1 - seamInfluence);

  const qCitadel = smoothstep(-160, 220, x) * smoothstep(-160, 220, -z);
  const qHive = smoothstep(-160, 220, x) * smoothstep(-160, 220, z);
  const qCollective = smoothstep(-160, 220, -x) * smoothstep(-160, 220, z);
  const qAir = smoothstep(-160, 220, -x) * smoothstep(-160, 220, -z);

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
  if (dSeam < 270) return 'seam';
  const rOrigin = Math.hypot(x, z);
  if (rOrigin < 395) return 'colosseum';
  if (x >= 0 && z < 0) return 'citadel';
  if (x >= 0 && z >= 0) return 'hive';
  if (x < 0 && z >= 0) return 'collective';
  return 'air';
}

/**
 * Deterministic 4x-Frontier terrain elevation function:
 * - Neutral Civic Center (0, 0): flat 360m civic plain for Grand Arena + Twin Wings + Rotunda + Energy Board + Treaty Halls
 * - Earth Nation (+1150, -1150): terraced limestone/wood/moss metropolis with In-Forrest summit, Calex Palace, Ledger Gates
 * - Fire Nation (+1150, +1150): vertical hierarchy from Low Ward terrace (+890,+940) uphill to Caldera (+1150,+1150) & AI Server Facility (+1330,+1260)
 * - Water Nation (-1150, +1150): vast 680m sub-sea-level Nanobot Sea with shore terraces for Hospital, Ration Markets & Cadet HQ
 * - Air Nation (-1150, -1150): elevated bright alabaster plateau (y=46m, r=320m) with wide graded SE approach highway ramp
 * - Distant Genesis Seam Island (-2450, +2450) across the outer ocean
 */
export function groundHeightAt(x: number, z: number): number {
  const rOrigin = Math.hypot(x, z);

  // Broad rolling painterly inter-region countryside
  const broad = fbm2D(x * 0.0012, z * 0.0012, 4) * 12.5;
  const detail = fbm2D(x * 0.009 + 17.3, z * 0.009 - 9.1, 3) * 1.45;
  let h = 5.4 + broad + detail;

  // --- 1. EARTH NATION (+1150, -1150): Terraced Stone, Dark Wood & Moss Metropolis ---
  const dCit = dist2D(x, z, 1150, -1150);
  if (dCit < 560) {
    const tCit = 1 - smoothstep(95, 520, dCit);
    const rawRise = 36.0 * Math.pow(tCit, 0.85) + 5.0;
    const terraced = smoothTerrace(rawRise, 6.8, 0.22);
    // Flat In-Forrest & Merkle Root campus terrace at center (r <= 115m)
    const summitMask = 1 - smoothstep(95, 130, dCit);
    let citHeight = lerp(terraced, 38.0, summitMask);

    // Calex's Family Palace & 60m West Wing flat terrace (+950, -1240)
    const dPalace = dist2D(x, z, 950, -1240);
    if (dPalace < 110) {
      const palaceMask = 1 - smoothstep(64, 106, dPalace);
      citHeight = lerp(citHeight, 24.5, palaceMask);
    }

    // Ledger Gates & Hackers' Hangouts flat terrace (+940, -960)
    const dGates = dist2D(x, z, 940, -960);
    if (dGates < 105) {
      const gatesMask = 1 - smoothstep(58, 100, dGates);
      citHeight = lerp(citHeight, 13.5, gatesMask);
    }

    const blend = 1 - smoothstep(455, 555, dCit);
    h = lerp(h, citHeight + detail * 0.08 * (1 - summitMask), blend);
  }

  // --- 2. FIRE NATION (+1150, +1150): Vertical Hierarchy from Low Ward to Geothermal Caldera ---
  const dHive = dist2D(x, z, 1150, 1150);
  if (dHive < 570) {
    const outerSlope = 1 - smoothstep(185, 520, dHive);
    const rimBump = Math.exp(-Math.pow((dHive - 165) / 58, 2)) * 32.0;
    const calderaDip = (1 - smoothstep(68, 155, dHive)) * -24.0;
    const ridgeNoise =
      ridged2D(x * 0.009, z * 0.009, 3) * 6.5 * (1 - smoothstep(120, 490, dHive));

    // NW uphill avenue corridor connecting Low Ward -> Upper Streets -> Caldera Gorge
    const angleFromHive = Math.atan2(z - 1150, x - 1150);
    const angDiff = Math.atan2(
      Math.sin(angleFromHive - -Math.PI * 0.75),
      Math.cos(angleFromHive - -Math.PI * 0.75),
    );
    const gorgeMask =
      Math.exp(-Math.pow(angDiff / 0.24, 2)) *
      smoothstep(68, 108, dHive) *
      (1 - smoothstep(235, 310, dHive));

    let hiveH =
      6.5 + outerSlope * 16.0 + rimBump + calderaDip + ridgeNoise * (1 - gorgeMask * 0.85);

    // Volcanic caldera floor flat (r <= 74m)
    const floorFlat = 1 - smoothstep(54, 86, dHive);
    hiveH = lerp(hiveH, 10.5, floorFlat);
    hiveH = lerp(hiveH, 16.0, gorgeMask * 0.82);

    // Low Ward flat soot terrace (+890, +940) — deliberately lower than Upper Streets!
    const dLowWard = dist2D(x, z, 890, 940);
    if (dLowWard < 135) {
      const lwMask = 1 - smoothstep(82, 132, dLowWard);
      hiveH = lerp(hiveH, 6.2, lwMask);
    }

    // Upper Flame Streets / Fire-Houses terrace (+1040, +1040)
    const dUpper = dist2D(x, z, 1040, 1040);
    if (dUpper < 96) {
      const upMask = 1 - smoothstep(52, 92, dUpper);
      hiveH = lerp(hiveH, 18.5, upMask);
    }

    // Cold Blue-White AI Hive Server Facility flat plateau (+1330, +1260)
    const dServer = dist2D(x, z, 1330, 1260);
    if (dServer < 105) {
      const srvMask = 1 - smoothstep(62, 100, dServer);
      hiveH = lerp(hiveH, 19.5, srvMask);
    }

    const blend = 1 - smoothstep(465, 565, dHive);
    h = lerp(h, hiveH, blend);
  }

  // --- 3. WATER NATION (-1150, +1150): Vast 680m Sub-Sea-Level Nanobot Lake + Shore Terraces ---
  const dCol = dist2D(x, z, -1150, 1150);
  if (dCol < 580) {
    const basin = 1 - smoothstep(140, 390, dCol);
    const shoreRing = Math.exp(-Math.pow((dCol - 375) / 56, 2)) * 7.2;
    const centerPlinth = (1 - smoothstep(38, 80, dCol)) * 9.0;
    let colH = 4.6 + shoreRing - basin * 14.2 + centerPlinth + detail * 0.2;

    // Water Hospital shore terrace (-930, +1020)
    const dHosp = dist2D(x, z, -930, 1020);
    if (dHosp < 105) {
      const hospMask = 1 - smoothstep(58, 100, dHosp);
      colH = lerp(colH, 6.4, hospMask);
    }

    // Rationed Water Markets & Metered Cisterns terrace (-1030, +1310)
    const dMkt = dist2D(x, z, -1030, 1310);
    if (dMkt < 105) {
      const mktMask = 1 - smoothstep(58, 100, dMkt);
      colH = lerp(colH, 5.8, mktMask);
    }

    // Cadet Corps & Police HQ brutalist terrace (-1340, +1120)
    const dCadet = dist2D(x, z, -1340, 1120);
    if (dCadet < 120) {
      const cadMask = 1 - smoothstep(72, 116, dCadet);
      colH = lerp(colH, 7.2, cadMask);
    }

    const blend = 1 - smoothstep(480, 575, dCol);
    h = lerp(h, colH, blend);
  }

  // --- 4. AIR NATION (-1150, -1150): Expansive Bright Alabaster High Plateau ---
  const dAir = dist2D(x, z, -1150, -1150);
  if (dAir < 570) {
    const cliff = 1 - smoothstep(315, 385, dAir);
    const micro = fbm2D(x * 0.012, z * 0.012, 2) * 1.1;
    const plateauFlat = 1 - smoothstep(235, 315, dAir);
    let airH = 5.4 + cliff * 40.6 + micro * (1 - plateauFlat * 0.88);

    // Wide SE sky-highway approach ramp climbing smoothly up to y = 46m
    const angleFromAir = Math.atan2(z - -1150, x - -1150);
    const rampDiff = Math.atan2(
      Math.sin(angleFromAir - Math.PI * 0.25),
      Math.cos(angleFromAir - Math.PI * 0.25),
    );
    const rampCorridor = Math.exp(-Math.pow(rampDiff / 0.17, 2));
    const rampRadial = smoothstep(290, 325, dAir) * (1 - smoothstep(465, 520, dAir));
    if (rampCorridor * rampRadial > 0.01) {
      const rampSlope = lerp(46.0, 5.6, clamp((dAir - 310) / 180, 0, 1));
      airH = lerp(airH, rampSlope, clamp(rampCorridor * rampRadial * 1.25, 0, 1));
    }

    const blend = 1 - smoothstep(470, 565, dAir);
    h = lerp(h, airH, blend);
  }

  // --- 5. NEUTRAL CIVIC CENTER (0, 0): Flat Grand Arena + Rotunda + Energy Board + Treaty Halls ---
  if (rOrigin < 410) {
    const civicFlat = 1 - smoothstep(315, 395, rOrigin);
    h = lerp(h, 3.2, civicFlat);
  }

  // Smooth graded regional express highway corridors radiating along the 4 diagonals
  const diagA = Math.abs(x - z) / Math.SQRT2;
  const diagB = Math.abs(x + z) / Math.SQRT2;
  const onHighway =
    (1 - smoothstep(9.5, 24.0, Math.min(diagA, diagB))) *
    smoothstep(86, 130, rOrigin) *
    (1 - smoothstep(1060, 1180, rOrigin));
  if (onHighway > 0.01) {
    const gentleTarget = clamp(h, 3.2, 13.5);
    h = lerp(h, gentleTarget, onHighway * 0.62);
  }

  // --- 6. MAINLAND PERIMETER MOUNTAIN RING + OUTER DEEP OCEAN ---
  if (rOrigin > 2050) {
    const rimT = smoothstep(2050, 2420, rOrigin);
    const peaks = ridged2D(x * 0.0022, z * 0.0022, 4);
    const mountainH = 32 + peaks * 145;
    // Open SW coastal passage toward Genesis Seam Island (-2450, +2450)
    const coastMask =
      smoothstep(-0.15, 0.56, -x / (rOrigin + 1)) * smoothstep(-0.15, 0.56, z / (rOrigin + 1));
    const targetRim = lerp(mountainH, -13.5, coastMask * 0.94);
    h = lerp(h, targetRim, rimT);

    // Beyond the mainland rim, drop cleanly into the surrounding outer sea
    if (rOrigin > 2460) {
      const seaDrop = smoothstep(2460, 2680, rOrigin);
      h = lerp(h, -14.0, seaDrop);
    }
  }

  // --- 7. DISTANT GENESIS SEAM ISLAND (-2450, +2450): Secluded Ocean Sanctuary ---
  const dSeam = dist2D(x, z, SEAM_ISLAND_CENTER[0], SEAM_ISLAND_CENTER[1]);
  if (dSeam < 240) {
    const coastNoise = fbm2D(x * 0.018 + 5.1, z * 0.018 - 3.7, 3) * 16.0;
    const effDist = dSeam + coastNoise;
    const islandRise = 1 - smoothstep(92, 175, effDist);
    const innerPlateau = 1 - smoothstep(56, 98, dSeam);
    const cragRing =
      Math.exp(-Math.pow((dSeam - 118) / 22, 2)) *
      (2.0 + ridged2D(x * 0.024, z * 0.024, 2) * 6.0);
    const islandH = lerp(-14.0, 6.0 + cragRing + detail * 0.25, islandRise);
    const sanctuaryH = lerp(islandH, 6.2, innerPlateau);
    const islandBlend = 1 - smoothstep(182, 236, dSeam);
    h = lerp(h, sanctuaryH, islandBlend);
  }

  return h;
}

/**
 * Painterly vertex color at (x, z, y, normalY) blending all four canon nations,
 * Neutral Civic Center, and Distant Genesis Seam Island.
 */
const _colColosseumSand = new THREE.Color('#d8c6a0');
const _colColosseumGrass = new THREE.Color('#809c76');
const _colColosseumStone = new THREE.Color('#c8c1b2');
const _colSeamGrass = new THREE.Color('#69a380');
const _colSeamSand = new THREE.Color('#e0d1ad');
const _colSeamCliff = new THREE.Color('#7b8696');
const _colCitMoss = new THREE.Color('#4f7c54');
const _colCitGrassLight = new THREE.Color('#6f9660');
const _colCitStone = new THREE.Color('#bfb49e');
const _colHiveAsh = new THREE.Color('#463d40');
const _colHiveBasalt = new THREE.Color('#282329');
const _colHiveEmber = new THREE.Color('#c74b24');
const _colColShore = new THREE.Color('#6f9e8e');
const _colColBed = new THREE.Color('#1c5a67');
const _colAirGrass = new THREE.Color('#95be8b');
const _colAirGrassLight = new THREE.Color('#b4d1a3');
const _colAirCliff = new THREE.Color('#e3e5e0');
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
  const patch = fbm2D(x * 0.015, z * 0.015, 2) * 0.5 + 0.5;

  out.setRGB(0, 0, 0);

  if (w.colosseum > 0.001) {
    const r = Math.hypot(x, z);
    _tmp.copy(_colColosseumGrass);
    // Civic plaza paving around Rotunda, Energy Board, Treaty Halls
    const civicStoneMask = 1 - smoothstep(140, 320, r);
    _tmp.lerp(_colColosseumStone, civicStoneMask * 0.55);
    // Warm sand inside the Grand Arena bowl
    _tmp.lerp(_colColosseumSand, (1 - smoothstep(50, 96, r)) * 0.92);
    accumColor(out, _tmp, w.colosseum);
  }

  if (w.seam > 0.001) {
    const dSeam = dist2D(x, z, SEAM_ISLAND_CENTER[0], SEAM_ISLAND_CENTER[1]);
    const shore = 1 - smoothstep(0.4, 3.8, y);
    _tmp
      .copy(_colSeamGrass)
      .lerp(_colSeamSand, clamp(shore + (1 - smoothstep(32, 74, dSeam)) * 0.65, 0, 1));
    _tmp.lerp(_colSeamCliff, cliffFactor * 0.85);
    accumColor(out, _tmp, w.seam);
  }

  if (w.citadel > 0.001) {
    _tmp.copy(_colCitMoss).lerp(_colCitGrassLight, patch * 0.36);
    _tmp.lerp(_colCitStone, clamp(cliffFactor * 0.92 + smoothstep(24, 38, y) * 0.38, 0, 1));
    accumColor(out, _tmp, w.citadel);
  }

  if (w.hive > 0.001) {
    const dHive = dist2D(x, z, 1150, 1150);
    _tmp.copy(_colHiveAsh).lerp(_colHiveBasalt, clamp(cliffFactor * 0.82 + patch * 0.35, 0, 1));
    const emberGlow = (1 - smoothstep(36, 82, dHive)) * smoothstep(15, 10.5, y);
    _tmp.lerp(_colHiveEmber, emberGlow * 0.75);
    accumColor(out, _tmp, w.hive);
  }

  if (w.collective > 0.001) {
    const wet = smoothstep(3.2, -3.5, y);
    _tmp.copy(_colColShore).lerp(_colColBed, wet);
    accumColor(out, _tmp, w.collective);
  }

  if (w.air > 0.001) {
    _tmp.copy(_colAirGrass).lerp(_colAirGrassLight, patch * 0.35);
    _tmp.lerp(_colAirCliff, cliffFactor * 0.96);
    accumColor(out, _tmp, w.air);
  }

  const rOrigin = Math.hypot(x, z);
  if (rOrigin > 2050 && rOrigin < 2580 && y > 68) {
    const snowT = smoothstep(68, 120, y) * smoothstep(2050, 2320, rOrigin);
    out.lerp(_colSnowPeak, snowT * 0.8);
  }

  return out;
}
