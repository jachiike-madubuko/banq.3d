import * as THREE from 'three';
import { applyPainterlyUplift, PainterlyUniforms } from './painterly';
import { groundHeightAt, terrainColorAt } from './terrain';

const CHUNK_SIZE = 128;
const ACTIVE_RADIUS = 7; // 15x15 chunks (~1,800m visible terrain diameter around explorer)

interface ChunkRecord {
  key: string;
  cx: number;
  cz: number;
  lod: number;
  mesh: THREE.Mesh;
}

export class ChunkManager {
  public readonly group = new THREE.Group();
  private readonly chunks = new Map<string, ChunkRecord>();
  private readonly material: THREE.MeshStandardMaterial;
  private lastCenterCx = Number.NaN;
  private lastCenterCz = Number.NaN;

  constructor(
    painterlyUniforms: PainterlyUniforms,
    bumpMap: THREE.CanvasTexture,
  ) {
    this.group.name = 'TerrainChunks';
    this.material = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.02,
        bumpMap,
        bumpScale: 0.14,
      }),
      painterlyUniforms,
      0.16,
    );
  }

  private getKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  private buildChunkGeometry(cx: number, cz: number, segments: number): THREE.BufferGeometry {
    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segments, segments);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    const colors = new Float32Array(count * 3);

    const originX = cx * CHUNK_SIZE;
    const originZ = cz * CHUNK_SIZE;

    for (let i = 0; i < count; i++) {
      const wx = originX + pos.getX(i);
      const wz = originZ + pos.getZ(i);
      const wy = groundHeightAt(wx, wz);
      pos.setY(i, wy);
    }

    geo.computeVertexNormals();
    const norm = geo.attributes.normal as THREE.BufferAttribute;
    const tmpColor = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const wx = originX + pos.getX(i);
      const wz = originZ + pos.getZ(i);
      const wy = pos.getY(i);
      const ny = norm.getY(i);
      terrainColorAt(wx, wz, wy, ny, tmpColor);
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeBoundingSphere();
    return geo;
  }

  private ensureChunk(cx: number, cz: number, lod: number): void {
    const key = this.getKey(cx, cz);
    const existing = this.chunks.get(key);
    if (existing && existing.lod === lod) return;

    if (existing) {
      this.group.remove(existing.mesh);
      existing.mesh.geometry.dispose();
    }

    const segments = lod === 0 ? 32 : lod === 1 ? 16 : 8;
    const geo = this.buildChunkGeometry(cx, cz, segments);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.name = `chunk_${key}`;

    this.group.add(mesh);
    this.chunks.set(key, { key, cx, cz, lod, mesh });
  }

  public forceBuildAround(x: number, z: number): void {
    const centerCx = Math.round(x / CHUNK_SIZE);
    const centerCz = Math.round(z / CHUNK_SIZE);
    this.lastCenterCx = centerCx;
    this.lastCenterCz = centerCz;

    const needed = new Set<string>();

    for (let dz = -ACTIVE_RADIUS; dz <= ACTIVE_RADIUS; dz++) {
      for (let dx = -ACTIVE_RADIUS; dx <= ACTIVE_RADIUS; dx++) {
        const dist = Math.hypot(dx, dz);
        if (dist > ACTIVE_RADIUS + 0.5) continue;
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const lod = dist <= 2.0 ? 0 : dist <= 4.3 ? 1 : 2;
        needed.add(this.getKey(cx, cz));
        this.ensureChunk(cx, cz, lod);
      }
    }

    for (const [key, rec] of this.chunks.entries()) {
      if (!needed.has(key)) {
        this.group.remove(rec.mesh);
        rec.mesh.geometry.dispose();
        this.chunks.delete(key);
      }
    }
  }

  public update(x: number, z: number): void {
    const centerCx = Math.round(x / CHUNK_SIZE);
    const centerCz = Math.round(z / CHUNK_SIZE);
    if (centerCx !== this.lastCenterCx || centerCz !== this.lastCenterCz) {
      this.forceBuildAround(x, z);
    }
  }

  public getChunkCount(): number {
    return this.chunks.size;
  }

  public dispose(): void {
    for (const rec of this.chunks.values()) {
      this.group.remove(rec.mesh);
      rec.mesh.geometry.dispose();
    }
    this.chunks.clear();
    this.material.dispose();
  }
}
