import * as THREE from 'three';

export interface CylinderCollider {
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
}

export class ColliderRegistry {
  public readonly cylinders: CylinderCollider[] = [];

  public addCylinder(x: number, z: number, radius: number, baseY: number, height: number): void {
    this.cylinders.push({
      x,
      z,
      radius,
      minY: baseY - 2,
      maxY: baseY + height,
    });
  }

  /**
   * Resolves horizontal circle-vs-cylinder collisions smoothly so the explorer
   * slides cleanly around towers, obelisks, and landmark bases.
   */
  public resolvePosition(pos: THREE.Vector3, playerRadius = 0.85): void {
    for (let i = 0; i < this.cylinders.length; i++) {
      const c = this.cylinders[i];
      if (pos.y > c.maxY || pos.y + 1.8 < c.minY) continue;
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const minDist = c.radius + playerRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.0001;
        const push = (minDist - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }
}
