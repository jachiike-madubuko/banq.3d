import * as THREE from 'three';
import { groundHeightAt, WATER_LEVEL } from './terrain';

export interface RoadRibbonOptions {
  points: Array<[number, number]>;
  width: number;
  yOffset?: number;
  minY?: number;
  closed?: boolean;
}

/**
 * Generates a terrain-hugging BufferGeometry road ribbon along a 2D polyline.
 * Uses polygonOffset-friendly clearance above groundHeightAt(x, z) so streets never z-fight.
 */
export function buildRoadRibbonGeometry(opts: RoadRibbonOptions): THREE.BufferGeometry {
  const { points, width, yOffset = 0.28, minY = WATER_LEVEL + 1.4, closed = false } = opts;
  const n = points.length;
  const totalPts = closed ? n + 1 : n;
  const positions = new Float32Array(totalPts * 2 * 3);
  const uvs = new Float32Array(totalPts * 2 * 2);
  const indices: number[] = [];

  const halfW = width * 0.5;
  let accumLen = 0;

  for (let i = 0; i < totalPts; i++) {
    const curr = points[i % n];
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];

    let dx: number;
    let dz: number;
    if (!closed && i === 0) {
      dx = next[0] - curr[0];
      dz = next[1] - curr[1];
    } else if (!closed && i === totalPts - 1) {
      dx = curr[0] - prev[0];
      dz = curr[1] - prev[1];
    } else {
      dx = next[0] - prev[0];
      dz = next[1] - prev[1];
    }

    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;

    if (i > 0) {
      const pPrev = points[(i - 1) % n];
      accumLen += Math.hypot(curr[0] - pPrev[0], curr[1] - pPrev[1]);
    }

    const lx = curr[0] + nx * halfW;
    const lz = curr[1] + nz * halfW;
    const rx = curr[0] - nx * halfW;
    const rz = curr[1] - nz * halfW;

    const cY = Math.max(groundHeightAt(curr[0], curr[1]), minY);
    const ly = Math.max(groundHeightAt(lx, lz), cY - 0.35, minY) + yOffset;
    const ry = Math.max(groundHeightAt(rx, rz), cY - 0.35, minY) + yOffset;

    const vIdx = i * 2;
    positions[vIdx * 3] = lx;
    positions[vIdx * 3 + 1] = ly;
    positions[vIdx * 3 + 2] = lz;

    positions[(vIdx + 1) * 3] = rx;
    positions[(vIdx + 1) * 3 + 1] = ry;
    positions[(vIdx + 1) * 3 + 2] = rz;

    uvs[vIdx * 2] = 0;
    uvs[vIdx * 2 + 1] = accumLen * 0.08;
    uvs[(vIdx + 1) * 2] = 1;
    uvs[(vIdx + 1) * 2 + 1] = accumLen * 0.08;

    if (i < totalPts - 1) {
      const a = vIdx;
      const b = vIdx + 1;
      const c = vIdx + 2;
      const d = vIdx + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a CanvasTexture for themed regional city streets with curbs, paving seams,
 * and glowing central technology conduit stripe.
 */
export function createStreetTexture(
  baseHex: string,
  curbHex: string,
  stripeHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle paved stone / alloy tile joints
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Left & right raised curbs
  ctx.fillStyle = curbHex;
  ctx.fillRect(0, 0, 22, 256);
  ctx.fillRect(234, 0, 22, 256);

  // Side accent trim lines
  ctx.fillStyle = stripeHex;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(26, 0, 4, 256);
  ctx.fillRect(226, 0, 4, 256);

  // Dashed central technology conduit line
  ctx.globalAlpha = 0.9;
  for (let y = 10; y < 256; y += 44) {
    ctx.fillRect(123, y, 10, 26);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createRoadMaterial(
  texture: THREE.CanvasTexture,
  emissiveHex: string,
  roughness = 0.72,
  metalness = 0.14,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    emissive: emissiveHex,
    emissiveIntensity: 0.16,
    roughness,
    metalness,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return mat;
}

/**
 * Helper to create a ring boulevard polyline around (cx, cz).
 */
export function sampleRingPoints(
  cx: number,
  cz: number,
  radius: number,
  segments = 64,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * radius, cz + Math.sin(a) * radius]);
  }
  return pts;
}

/**
 * Helper to sample a straight radial avenue polyline from rStart to rEnd.
 */
export function sampleRadialPoints(
  cx: number,
  cz: number,
  angle: number,
  rStart: number,
  rEnd: number,
  steps = 28,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  for (let i = 0; i <= steps; i++) {
    const r = rStart + (rEnd - rStart) * (i / steps);
    pts.push([cx + ca * r, cz + sa * r]);
  }
  return pts;
}

/**
 * Builds instanced 2-part streetlamps (pole + luminous lantern head) along given (x, z) positions.
 */
export function buildInstancedStreetLamps(
  positions: Array<{ x: number; z: number; y?: number }>,
  poleColor: string,
  lampColor: string,
  height = 6.2,
): THREE.Group {
  const group = new THREE.Group();
  const count = positions.length;
  if (count === 0) return group;

  const poleGeo = new THREE.CylinderGeometry(0.14, 0.26, height, 6);
  poleGeo.translate(0, height * 0.5, 0);
  const poleMat = new THREE.MeshStandardMaterial({
    color: poleColor,
    roughness: 0.45,
    metalness: 0.55,
  });

  const headGeo = new THREE.OctahedronGeometry(0.52, 0);
  headGeo.translate(0, height + 0.45, 0);
  const headMat = new THREE.MeshStandardMaterial({
    color: lampColor,
    emissive: lampColor,
    emissiveIntensity: 1.7,
    roughness: 0.15,
    metalness: 0.2,
  });

  const poles = new THREE.InstancedMesh(poleGeo, poleMat, count);
  const heads = new THREE.InstancedMesh(headGeo, headMat, count);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const p = positions[i];
    const py = p.y !== undefined ? p.y : Math.max(groundHeightAt(p.x, p.z), WATER_LEVEL + 1.4);
    dummy.position.set(p.x, py, p.z);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    heads.setMatrixAt(i, dummy.matrix);
  }
  poles.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  heads.computeBoundingSphere();
  group.add(poles, heads);
  return group;
}
