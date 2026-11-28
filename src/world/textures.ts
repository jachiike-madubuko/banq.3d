import * as THREE from 'three';
import { mulberry32 } from './noise';

export interface ProceduralTextures {
  travertine: THREE.CanvasTexture;
  obsidian: THREE.CanvasTexture;
  pearlAlloy: THREE.CanvasTexture;
  alabaster: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Painterly brushed stone with subtle horizontal ashlar seams (The Citadel)
 */
function buildTravertineTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const rand = mulberry32(101);
  ctx.fillStyle = '#e2d3b3';
  ctx.fillRect(0, 0, 256, 256);

  // Soft painterly brush washes
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 14 + rand() * 44;
    const h = 4 + rand() * 12;
    const lum = 205 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgba(${lum}, ${lum - 16}, ${lum - 42}, 0.16)`;
    ctx.fillRect(x, y, w, h);
  }

  // Ashlar block joints
  ctx.strokeStyle = 'rgba(118, 96, 68, 0.28)';
  ctx.lineWidth = 1.5;
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
    const offset = (row % 2) * 32;
    for (let col = 0; col < 4; col++) {
      const x = (col * 64 + offset) % 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 32);
      ctx.stroke();
    }
  }

  return finalizeTexture(canvas, true, maxAniso, 2, 2);
}

/**
 * Volcanic hexagonal-striated obsidian with faint warm ember pores (The Hive)
 */
function buildObsidianTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const rand = mulberry32(202);
  ctx.fillStyle = '#2d2830';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 380; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 8 + rand() * 32;
    const h = 4 + rand() * 14;
    const v = 32 + Math.floor(rand() * 32);
    ctx.fillStyle = `rgba(${v + 8}, ${v}, ${v + 12}, 0.24)`;
    ctx.fillRect(x, y, w, h);
  }

  // Subtle geometric hex-panel lines
  ctx.strokeStyle = 'rgba(232, 108, 48, 0.16)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  return finalizeTexture(canvas, true, maxAniso, 2, 2);
}

/**
 * Iridescent pearl-silver ribbed nanotech plating (The Collective)
 */
function buildPearlAlloyTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const rand = mulberry32(303);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#d7e6e8');
  grad.addColorStop(0.5, '#b8d4d8');
  grad.addColorStop(1, '#dce9ea');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 240; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 6 + rand() * 18;
    ctx.fillStyle = `rgba(46, 196, 182, ${0.04 + rand() * 0.06})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(42, 118, 128, 0.22)';
  ctx.lineWidth = 1.5;
  for (let y = 16; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  return finalizeTexture(canvas, true, maxAniso, 2, 2);
}

/**
 * Sunlit wind-scoured ivory alabaster (Air Dominion)
 */
function buildAlabasterTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const rand = mulberry32(404);
  ctx.fillStyle = '#ecebe6';
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal wind-swept painterly streaks
  for (let i = 0; i < 300; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const len = 24 + rand() * 54;
    ctx.strokeStyle =
      rand() > 0.5 ? 'rgba(155, 186, 212, 0.14)' : 'rgba(218, 212, 198, 0.22)';
    ctx.lineWidth = 2 + rand() * 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y - len * 0.22);
    ctx.stroke();
  }

  return finalizeTexture(canvas, true, maxAniso, 2, 2);
}

/**
 * Shared linear-space micro-grain bump texture for architectural stone & basalt
 */
function buildStoneBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const rand = mulberry32(505);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 900; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 3 + rand() * 14;
    const h = 2 + rand() * 8;
    const g = 96 + Math.floor(rand() * 64);
    ctx.fillStyle = `rgba(${g},${g},${g},0.35)`;
    ctx.fillRect(x, y, w, h);
  }
  return finalizeTexture(canvas, false, maxAniso, 2, 2);
}

/**
 * Soft radial contact shadow decal texture for grounding buildings and actors
 */
function buildContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(12, 16, 28, 0.65)');
  grad.addColorStop(0.55, 'rgba(14, 18, 32, 0.28)');
  grad.addColorStop(1, 'rgba(14, 18, 32, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft luminous orb sprite texture for floating atmospheric motes
 */
function buildParticleGlowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64);
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.35, 'rgba(255, 248, 225, 0.65)');
  grad.addColorStop(1, 'rgba(255, 240, 200, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextures {
  const travertine = buildTravertineTexture(maxAniso);
  const obsidian = buildObsidianTexture(maxAniso);
  const pearlAlloy = buildPearlAlloyTexture(maxAniso);
  const alabaster = buildAlabasterTexture(maxAniso);
  const stoneBump = buildStoneBumpTexture(maxAniso);
  const contactShadow = buildContactShadowTexture();
  const particleGlow = buildParticleGlowTexture();

  return {
    travertine,
    obsidian,
    pearlAlloy,
    alabaster,
    stoneBump,
    contactShadow,
    particleGlow,
    dispose: () => {
      travertine.dispose();
      obsidian.dispose();
      pearlAlloy.dispose();
      alabaster.dispose();
      stoneBump.dispose();
      contactShadow.dispose();
      particleGlow.dispose();
    },
  };
}
