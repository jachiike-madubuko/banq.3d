import * as THREE from 'three';
import { RegionId } from '../canon/wiki';
import { clamp, mulberry32 } from './noise';
import { ProceduralTextures } from './textures';

export interface WeatherLightingMod {
  sunIntensityMul: number;
  hemiIntensityMul: number;
  fogDensityMul: number;
  tintWeight: number;
  sunTint: THREE.Color;
  fogTint: THREE.Color;
  rimTint: THREE.Color;
}

interface WeatherPreset {
  name: string;
  primaryHex: string;
  secondaryHex: string;
  vx: number;
  vy: number;
  vz: number;
  swirlAmp: number;
  swirlFreq: number;
  particleSize: number;
  opacity: number;
  sunIntensityMul: number;
  hemiIntensityMul: number;
  fogDensityMul: number;
  tintWeight: number;
  sunTintHex: string;
  fogTintHex: string;
  rimTintHex: string;
}

const REGION_WEATHER_CYCLES: Record<RegionId, WeatherPreset[]> = {
  colosseum: [
    {
      name: 'Sunlit Arena',
      primaryHex: '#ffe3a3',
      secondaryHex: '#8ce2ff',
      vx: 2.8,
      vy: 0.4,
      vz: 1.4,
      swirlAmp: 2.2,
      swirlFreq: 0.9,
      particleSize: 1.9,
      opacity: 0.65,
      sunIntensityMul: 1.12,
      hemiIntensityMul: 1.04,
      fogDensityMul: 0.88,
      tintWeight: 0.14,
      sunTintHex: '#fff0cc',
      fogTintHex: '#dce5f2',
      rimTintHex: '#ffe199',
    },
    {
      name: 'Fusion Static',
      primaryHex: '#ffd166',
      secondaryHex: '#5ce1ff',
      vx: 0.8,
      vy: 3.4,
      vz: -0.8,
      swirlAmp: 4.5,
      swirlFreq: 2.0,
      particleSize: 2.4,
      opacity: 0.86,
      sunIntensityMul: 1.04,
      hemiIntensityMul: 1.14,
      fogDensityMul: 1.08,
      tintWeight: 0.24,
      sunTintHex: '#ffe5b4',
      fogTintHex: '#c9d7ee',
      rimTintHex: '#8ee5ff',
    },
    {
      name: 'Arena Sandstorm',
      primaryHex: '#e6c281',
      secondaryHex: '#d4a35d',
      vx: 15.5,
      vy: -0.8,
      vz: 6.2,
      swirlAmp: 3.8,
      swirlFreq: 1.6,
      particleSize: 2.3,
      opacity: 0.78,
      sunIntensityMul: 0.84,
      hemiIntensityMul: 0.92,
      fogDensityMul: 1.45,
      tintWeight: 0.34,
      sunTintHex: '#f5cc8c',
      fogTintHex: '#d9c09c',
      rimTintHex: '#f5c77e',
    },
  ],
  hive: [
    {
      name: 'Rising Embers',
      primaryHex: '#ff6b2b',
      secondaryHex: '#ffc145',
      vx: 2.4,
      vy: 6.8,
      vz: -1.8,
      swirlAmp: 3.8,
      swirlFreq: 1.8,
      particleSize: 2.6,
      opacity: 0.92,
      sunIntensityMul: 0.86,
      hemiIntensityMul: 0.88,
      fogDensityMul: 1.38,
      tintWeight: 0.42,
      sunTintHex: '#ff9a52',
      fogTintHex: '#6e3d33',
      rimTintHex: '#ff7d3b',
    },
    {
      name: 'Volcanic Ash Squall',
      primaryHex: '#ff8a47',
      secondaryHex: '#a38982',
      vx: 11.5,
      vy: -3.2,
      vz: 4.6,
      swirlAmp: 4.2,
      swirlFreq: 1.4,
      particleSize: 2.3,
      opacity: 0.82,
      sunIntensityMul: 0.68,
      hemiIntensityMul: 0.76,
      fogDensityMul: 1.72,
      tintWeight: 0.52,
      sunTintHex: '#f0824a',
      fogTintHex: '#523432',
      rimTintHex: '#ff6e30',
    },
    {
      name: 'Geothermal Surge',
      primaryHex: '#ff4d1a',
      secondaryHex: '#ffe07d',
      vx: -1.2,
      vy: 10.2,
      vz: 1.5,
      swirlAmp: 5.0,
      swirlFreq: 2.4,
      particleSize: 2.9,
      opacity: 0.95,
      sunIntensityMul: 1.05,
      hemiIntensityMul: 0.96,
      fogDensityMul: 1.25,
      tintWeight: 0.46,
      sunTintHex: '#ffaa5e',
      fogTintHex: '#7d4430',
      rimTintHex: '#ff9642',
    },
  ],
  collective: [
    {
      name: 'Digital Mist',
      primaryHex: '#4ef5e1',
      secondaryHex: '#8bf5ff',
      vx: 3.2,
      vy: 0.65,
      vz: -2.4,
      swirlAmp: 4.6,
      swirlFreq: 0.85,
      particleSize: 3.6,
      opacity: 0.68,
      sunIntensityMul: 0.82,
      hemiIntensityMul: 1.18,
      fogDensityMul: 1.65,
      tintWeight: 0.44,
      sunTintHex: '#b2f2eb',
      fogTintHex: '#5ea6ad',
      rimTintHex: '#54f0df',
    },
    {
      name: 'Nanite Rain',
      primaryHex: '#2ee6d6',
      secondaryHex: '#c2fff8',
      vx: 1.8,
      vy: -14.5,
      vz: 1.2,
      swirlAmp: 1.2,
      swirlFreq: 1.2,
      particleSize: 2.0,
      opacity: 0.84,
      sunIntensityMul: 0.72,
      hemiIntensityMul: 1.08,
      fogDensityMul: 1.85,
      tintWeight: 0.5,
      sunTintHex: '#94e6e0',
      fogTintHex: '#488894',
      rimTintHex: '#4af0e8',
    },
    {
      name: 'Bioluminescent Drift',
      primaryHex: '#75ffea',
      secondaryHex: '#59baff',
      vx: -2.0,
      vy: 2.2,
      vz: 2.6,
      swirlAmp: 3.6,
      swirlFreq: 1.1,
      particleSize: 2.7,
      opacity: 0.8,
      sunIntensityMul: 0.96,
      hemiIntensityMul: 1.15,
      fogDensityMul: 1.28,
      tintWeight: 0.34,
      sunTintHex: '#cbf7f0',
      fogTintHex: '#6eb2bd',
      rimTintHex: '#75ffea',
    },
  ],
  citadel: [
    {
      name: 'Golden Sunbeam',
      primaryHex: '#fae094',
      secondaryHex: '#fff4d4',
      vx: 1.8,
      vy: 0.45,
      vz: 1.2,
      swirlAmp: 2.4,
      swirlFreq: 0.75,
      particleSize: 2.0,
      opacity: 0.72,
      sunIntensityMul: 1.18,
      hemiIntensityMul: 1.05,
      fogDensityMul: 0.86,
      tintWeight: 0.24,
      sunTintHex: '#ffe6ad',
      fogTintHex: '#e2d8c3',
      rimTintHex: '#ffd778',
    },
    {
      name: 'Travertine Dust',
      primaryHex: '#e3c78f',
      secondaryHex: '#f5dfa6',
      vx: 8.6,
      vy: -0.6,
      vz: -3.2,
      swirlAmp: 3.1,
      swirlFreq: 1.2,
      particleSize: 2.4,
      opacity: 0.74,
      sunIntensityMul: 0.94,
      hemiIntensityMul: 0.96,
      fogDensityMul: 1.32,
      tintWeight: 0.32,
      sunTintHex: '#f7d494',
      fogTintHex: '#d4c4a5',
      rimTintHex: '#f0c76e',
    },
    {
      name: 'Ledger Sunshower',
      primaryHex: '#ffe9a8',
      secondaryHex: '#b8dcff',
      vx: 2.2,
      vy: -11.5,
      vz: 1.6,
      swirlAmp: 1.1,
      swirlFreq: 1.0,
      particleSize: 1.9,
      opacity: 0.78,
      sunIntensityMul: 0.9,
      hemiIntensityMul: 1.1,
      fogDensityMul: 1.22,
      tintWeight: 0.26,
      sunTintHex: '#ffebc2',
      fogTintHex: '#cad5df',
      rimTintHex: '#ffe29c',
    },
  ],
  air: [
    {
      name: 'Quantum Gale',
      primaryHex: '#a3dcff',
      secondaryHex: '#ffffff',
      vx: 22.0,
      vy: 1.6,
      vz: -9.5,
      swirlAmp: 3.5,
      swirlFreq: 2.2,
      particleSize: 2.2,
      opacity: 0.82,
      sunIntensityMul: 1.15,
      hemiIntensityMul: 1.22,
      fogDensityMul: 0.78,
      tintWeight: 0.28,
      sunTintHex: '#e0f2ff',
      fogTintHex: '#c8e4fa',
      rimTintHex: '#94d5ff',
    },
    {
      name: 'Phase Flurries',
      primaryHex: '#dff4ff',
      secondaryHex: '#7ac7ff',
      vx: 8.5,
      vy: -5.4,
      vz: 4.0,
      swirlAmp: 4.8,
      swirlFreq: 1.5,
      particleSize: 2.5,
      opacity: 0.86,
      sunIntensityMul: 0.92,
      hemiIntensityMul: 1.18,
      fogDensityMul: 1.28,
      tintWeight: 0.34,
      sunTintHex: '#d4edff',
      fogTintHex: '#b6d5ed',
      rimTintHex: '#a8deff',
    },
    {
      name: 'Highland Clear',
      primaryHex: '#c9ecff',
      secondaryHex: '#fff8db',
      vx: 6.4,
      vy: 0.8,
      vz: -2.2,
      swirlAmp: 2.0,
      swirlFreq: 0.9,
      particleSize: 1.8,
      opacity: 0.62,
      sunIntensityMul: 1.24,
      hemiIntensityMul: 1.16,
      fogDensityMul: 0.72,
      tintWeight: 0.16,
      sunTintHex: '#f2f8ff',
      fogTintHex: '#cde6fa',
      rimTintHex: '#b5e3ff',
    },
  ],
  seam: [
    {
      name: 'Fusion Aurora',
      primaryHex: '#ffd97d',
      secondaryHex: '#70dcff',
      vx: 1.4,
      vy: 3.8,
      vz: -1.1,
      swirlAmp: 4.4,
      swirlFreq: 1.3,
      particleSize: 2.8,
      opacity: 0.88,
      sunIntensityMul: 1.06,
      hemiIntensityMul: 1.16,
      fogDensityMul: 0.95,
      tintWeight: 0.28,
      sunTintHex: '#ffebc2',
      fogTintHex: '#bfd8e8',
      rimTintHex: '#9ae2ff',
    },
    {
      name: 'Ocean Breeze',
      primaryHex: '#d4f3ff',
      secondaryHex: '#ffe7b3',
      vx: 7.5,
      vy: 0.4,
      vz: 3.5,
      swirlAmp: 2.6,
      swirlFreq: 1.0,
      particleSize: 2.1,
      opacity: 0.72,
      sunIntensityMul: 1.14,
      hemiIntensityMul: 1.1,
      fogDensityMul: 0.85,
      tintWeight: 0.18,
      sunTintHex: '#fff2d9',
      fogTintHex: '#c4e0f0',
      rimTintHex: '#ffe3a8',
    },
    {
      name: 'Atomic Dew',
      primaryHex: '#fff3bd',
      secondaryHex: '#8ce6ff',
      vx: -1.6,
      vy: -2.6,
      vz: 1.8,
      swirlAmp: 3.0,
      swirlFreq: 1.1,
      particleSize: 2.4,
      opacity: 0.8,
      sunIntensityMul: 0.98,
      hemiIntensityMul: 1.14,
      fogDensityMul: 1.18,
      tintWeight: 0.26,
      sunTintHex: '#f7ead0',
      fogTintHex: '#b0cfe0',
      rimTintHex: '#b3ebff',
    },
  ],
};

const WEATHER_CYCLE_SECONDS = 24;
const VOLUME_SPAN_XZ = 156;
const VOLUME_SPAN_Y = 66;
const HALF_XZ = VOLUME_SPAN_XZ * 0.5;
const HALF_Y = VOLUME_SPAN_Y * 0.5;

function wrapSigned(val: number, halfSpan: number): number {
  const span = halfSpan * 2;
  let v = ((val + halfSpan) % span);
  if (v < 0) v += span;
  return v - halfSpan;
}

/**
 * Dynamic Regional Weather & Atmospheric Particle System.
 * Periodically cycles region-authentic particle effects (Hive embers & ash,
 * Collective digital mist & nanite rain, Citadel golden dust, Air quantum gales,
 * Colosseum arena sand & fusion static, Seam Island fusion aurora) and drives
 * smooth dynamic lighting intensity & color tint modulation.
 */
export class WorldAtmosphere {
  public readonly points: THREE.Points;
  public readonly lightingMod: WeatherLightingMod;

  private readonly material: THREE.PointsMaterial;
  private readonly relPositions: Float32Array;
  private readonly seeds: Float32Array;
  private readonly colorMix: Float32Array;
  private readonly count: number;

  private activeRegion: RegionId = 'colosseum';
  private weatherIndex = 0;
  private weatherTimer = 0;
  private currentLabel = REGION_WEATHER_CYCLES.colosseum[0].name;

  // Smoothly damped live weather dynamics (zero GC per frame)
  private curVx = 2.8;
  private curVy = 0.4;
  private curVz = 1.4;
  private curSwirlAmp = 2.2;
  private curSwirlFreq = 0.9;
  private curSize = 1.9;
  private curOpacity = 0.65;

  private readonly curPrimary = new THREE.Color('#ffe3a3');
  private readonly curSecondary = new THREE.Color('#8ce2ff');
  private readonly targetPrimary = new THREE.Color('#ffe3a3');
  private readonly targetSecondary = new THREE.Color('#8ce2ff');
  private readonly targetSunTint = new THREE.Color('#fff0cc');
  private readonly targetFogTint = new THREE.Color('#dce5f2');
  private readonly targetRimTint = new THREE.Color('#ffe199');
  private readonly _tmpCol = new THREE.Color();

  constructor(textures: ProceduralTextures, count = 960) {
    this.count = count;
    const rand = mulberry32(2026);

    const positions = new Float32Array(count * 3);
    this.relPositions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    this.seeds = new Float32Array(count);
    this.colorMix = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const rx = (rand() - 0.5) * VOLUME_SPAN_XZ;
      const ry = (rand() - 0.5) * VOLUME_SPAN_Y;
      const rz = (rand() - 0.5) * VOLUME_SPAN_XZ;
      this.relPositions[i * 3] = rx;
      this.relPositions[i * 3 + 1] = ry;
      this.relPositions[i * 3 + 2] = rz;

      positions[i * 3] = rx;
      positions[i * 3 + 1] = ry + 18;
      positions[i * 3 + 2] = rz;

      this.seeds[i] = rand() * Math.PI * 2;
      this.colorMix[i] = rand();

      this._tmpCol.copy(this.curPrimary).lerp(this.curSecondary, this.colorMix[i]);
      colors[i * 3] = this._tmpCol.r;
      colors[i * 3 + 1] = this._tmpCol.g;
      colors[i * 3 + 2] = this._tmpCol.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.material = new THREE.PointsMaterial({
      size: 2.1,
      map: textures.particleGlow,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.name = 'RegionalWeatherParticles';

    this.lightingMod = {
      sunIntensityMul: 1.0,
      hemiIntensityMul: 1.0,
      fogDensityMul: 1.0,
      tintWeight: 0.14,
      sunTint: new THREE.Color('#fff0cc'),
      fogTint: new THREE.Color('#dce5f2'),
      rimTint: new THREE.Color('#ffe199'),
    };
  }

  public getWeatherLabel(): string {
    return this.currentLabel;
  }

  public cycleWeatherNow(): void {
    const cycle = REGION_WEATHER_CYCLES[this.activeRegion];
    this.weatherIndex = (this.weatherIndex + 1) % cycle.length;
    this.weatherTimer = 0;
    this.currentLabel = cycle[this.weatherIndex].name;
  }

  public update(
    dt: number,
    elapsed: number,
    focusPos: THREE.Vector3,
    region: RegionId,
  ): void {
    const safeDt = Math.min(dt, 0.05);

    // Switch weather table immediately on region change and periodically cycle every 24s
    if (region !== this.activeRegion) {
      this.activeRegion = region;
      this.weatherIndex = 0;
      this.weatherTimer = 0;
    } else {
      this.weatherTimer += safeDt;
      if (this.weatherTimer >= WEATHER_CYCLE_SECONDS) {
        this.weatherTimer = 0;
        const cycle = REGION_WEATHER_CYCLES[this.activeRegion];
        this.weatherIndex = (this.weatherIndex + 1) % cycle.length;
      }
    }

    const preset = REGION_WEATHER_CYCLES[this.activeRegion][this.weatherIndex];
    this.currentLabel = preset.name;

    // Smoothly damp particle dynamics & lighting modulation toward active weather preset
    const k = 1.45;
    const colAlpha = 1 - Math.exp(-1.6 * safeDt);
    this.curVx = THREE.MathUtils.damp(this.curVx, preset.vx, k, safeDt);
    this.curVy = THREE.MathUtils.damp(this.curVy, preset.vy, k, safeDt);
    this.curVz = THREE.MathUtils.damp(this.curVz, preset.vz, k, safeDt);
    this.curSwirlAmp = THREE.MathUtils.damp(this.curSwirlAmp, preset.swirlAmp, k, safeDt);
    this.curSwirlFreq = THREE.MathUtils.damp(this.curSwirlFreq, preset.swirlFreq, k, safeDt);
    this.curSize = THREE.MathUtils.damp(this.curSize, preset.particleSize, k, safeDt);
    this.curOpacity = THREE.MathUtils.damp(this.curOpacity, preset.opacity, k, safeDt);

    this.targetPrimary.set(preset.primaryHex);
    this.targetSecondary.set(preset.secondaryHex);
    this.curPrimary.lerp(this.targetPrimary, colAlpha);
    this.curSecondary.lerp(this.targetSecondary, colAlpha);

    // Smoothly damp regional lighting intensity & tints
    this.lightingMod.sunIntensityMul = THREE.MathUtils.damp(
      this.lightingMod.sunIntensityMul,
      preset.sunIntensityMul,
      1.3,
      safeDt,
    );
    this.lightingMod.hemiIntensityMul = THREE.MathUtils.damp(
      this.lightingMod.hemiIntensityMul,
      preset.hemiIntensityMul,
      1.3,
      safeDt,
    );
    this.lightingMod.fogDensityMul = THREE.MathUtils.damp(
      this.lightingMod.fogDensityMul,
      preset.fogDensityMul,
      1.3,
      safeDt,
    );
    this.lightingMod.tintWeight = THREE.MathUtils.damp(
      this.lightingMod.tintWeight,
      preset.tintWeight,
      1.3,
      safeDt,
    );
    this.targetSunTint.set(preset.sunTintHex);
    this.targetFogTint.set(preset.fogTintHex);
    this.targetRimTint.set(preset.rimTintHex);
    this.lightingMod.sunTint.lerp(this.targetSunTint, colAlpha);
    this.lightingMod.fogTint.lerp(this.targetFogTint, colAlpha);
    this.lightingMod.rimTint.lerp(this.targetRimTint, colAlpha);

    // Subtle organic breathing flicker in volcanic regions
    const flicker =
      this.activeRegion === 'hive'
        ? 0.94 + Math.sin(elapsed * 5.2) * 0.04 + Math.sin(elapsed * 11.7) * 0.02
        : 1.0;

    this.material.size = this.curSize;
    this.material.opacity = clamp(this.curOpacity * flicker, 0.25, 0.96);

    const posAttr = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const colAttr = this.points.geometry.attributes.color as THREE.BufferAttribute;
    const colArr = colAttr.array as Float32Array;

    const baseCenterY = focusPos.y + 12;

    for (let i = 0; i < this.count; i++) {
      const idx = i * 3;
      const seed = this.seeds[i];
      const speedScale = 0.72 + (i % 7) * 0.09;

      // Advect relative particle offset & wrap smoothly inside player-centered volume
      const nx = wrapSigned(this.relPositions[idx] + this.curVx * speedScale * safeDt, HALF_XZ);
      const ny = wrapSigned(this.relPositions[idx + 1] + this.curVy * speedScale * safeDt, HALF_Y);
      const nz = wrapSigned(this.relPositions[idx + 2] + this.curVz * speedScale * safeDt, HALF_XZ);

      this.relPositions[idx] = nx;
      this.relPositions[idx + 1] = ny;
      this.relPositions[idx + 2] = nz;

      const swirlX = Math.sin(elapsed * this.curSwirlFreq + seed) * this.curSwirlAmp;
      const swirlY = Math.cos(elapsed * this.curSwirlFreq * 0.8 + seed) * (this.curSwirlAmp * 0.45);
      const swirlZ = Math.cos(elapsed * this.curSwirlFreq * 0.9 + seed) * this.curSwirlAmp;

      posArr[idx] = focusPos.x + nx + swirlX;
      posArr[idx + 1] = baseCenterY + ny + swirlY;
      posArr[idx + 2] = focusPos.z + nz + swirlZ;

      const mixT = this.colorMix[i];
      colArr[idx] = this.curPrimary.r + (this.curSecondary.r - this.curPrimary.r) * mixT;
      colArr[idx + 1] = this.curPrimary.g + (this.curSecondary.g - this.curPrimary.g) * mixT;
      colArr[idx + 2] = this.curPrimary.b + (this.curSecondary.b - this.curPrimary.b) * mixT;
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
