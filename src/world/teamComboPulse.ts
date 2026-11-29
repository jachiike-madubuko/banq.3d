import * as THREE from 'three';
import { TeamComboSpec } from './combatTypes';
import { clamp, mulberry32 } from './noise';
import { ProceduralTextures } from './textures';

export interface TeamComboPulseTriggerOpts {
  targetPos: THREE.Vector3;
  attackerSources: Array<{ pos: THREE.Vector3; colorHex: string }>;
  combo: TeamComboSpec;
  bonusDamage: number;
}

interface PooledConvergingArc {
  active: boolean;
  age: number;
  duration: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  coreLine: THREE.Line;
  lineMat: THREE.LineBasicMaterial;
  positions: Float32Array;
}

interface PooledPulseCore {
  active: boolean;
  age: number;
  duration: number;
  maxScale: number;
  coreSphere: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  outerRing: THREE.Mesh;
  outerRingMat: THREE.MeshBasicMaterial;
  tiltedRing: THREE.Mesh;
  tiltedRingMat: THREE.MeshBasicMaterial;
  isTri: boolean;
}

interface PooledComboTag {
  active: boolean;
  age: number;
  duration: number;
  baseScaleX: number;
  baseScaleY: number;
  pos: THREE.Vector3;
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
}

const MAX_PULSE_PARTICLES = 360;
const MAX_CONVERGING_ARCS = 12;
const MAX_PULSE_CORES = 6;
const MAX_COMBO_TAGS = 6;
const ARC_SEGMENTS = 16;

const _colA = new THREE.Color();
const _colB = new THREE.Color();
const _colC = new THREE.Color();
const _mid = new THREE.Vector3();
const _start = new THREE.Vector3();
const _end = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

/**
 * TeamComboPulse 3D Visual Effect System:
 * GPU-pooled, 60-FPS VFX emitter triggered when the player and squadmates strike the same enemy
 * simultaneously (or via the manual `G` Tri-Convergence Finisher):
 * - Converging elemental energy arcs snapping from each attacker straight into the struck target.
 * - Multi-element helical + starburst additive particle bursts.
 * - Expanding dual/triple shockwave rings & central prism flash core.
 * - Floating 3D combo multiplier badge (`STEAM-FOLD ×1.45` / `TRI-CONVERGENCE ×2.15`).
 */
export class TeamComboPulse {
  public readonly group = new THREE.Group();

  // Single-draw-call pooled particle burst cloud
  private readonly pPos = new Float32Array(MAX_PULSE_PARTICLES * 3);
  private readonly pVel = new Float32Array(MAX_PULSE_PARTICLES * 3);
  private readonly pCol = new Float32Array(MAX_PULSE_PARTICLES * 3);
  private readonly pLife = new Float32Array(MAX_PULSE_PARTICLES);
  private readonly pMaxLife = new Float32Array(MAX_PULSE_PARTICLES);
  private readonly pSpin = new Float32Array(MAX_PULSE_PARTICLES);
  private readonly pOriginX = new Float32Array(MAX_PULSE_PARTICLES);
  private readonly pOriginZ = new Float32Array(MAX_PULSE_PARTICLES);
  private pCursor = 0;
  private readonly particleGeo: THREE.BufferGeometry;
  private readonly particlePoints: THREE.Points;

  private readonly arcs: PooledConvergingArc[] = [];
  private arcCursor = 0;

  private readonly cores: PooledPulseCore[] = [];
  private coreCursor = 0;

  private readonly tags: PooledComboTag[] = [];
  private tagCursor = 0;

  private readonly rand = mulberry32(9091);

  constructor(textures: ProceduralTextures) {
    this.group.name = 'TeamComboPulseVFX';

    // 1. Pooled Multi-Element Spiral + Starburst Particle Emitter
    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.particleGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    for (let i = 0; i < MAX_PULSE_PARTICLES; i++) {
      this.pPos[i * 3 + 1] = -9999;
      this.pLife[i] = 0;
      this.pMaxLife[i] = 1;
    }

    const pMat = new THREE.PointsMaterial({
      size: 2.1,
      map: textures.particleGlow,
      vertexColors: true,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.particlePoints = new THREE.Points(this.particleGeo, pMat);
    this.particlePoints.frustumCulled = false;
    this.particlePoints.renderOrder = 32;
    this.group.add(this.particlePoints);

    // 2. Pooled Converging Energy Beam Arcs (straight ribbon core + curved electric line)
    const beamGeo = new THREE.CylinderGeometry(0.11, 0.24, 1, 6, 1, true);
    for (let i = 0; i < MAX_CONVERGING_ARCS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffe08a',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(beamGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 30;
      this.group.add(mesh);

      const positions = new Float32Array((ARC_SEGMENTS + 1) * 3);
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const lineMat = new THREE.LineBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const coreLine = new THREE.Line(lineGeo, lineMat);
      coreLine.visible = false;
      coreLine.frustumCulled = false;
      coreLine.renderOrder = 31;
      this.group.add(coreLine);

      this.arcs.push({
        active: false,
        age: 0,
        duration: 0.56,
        mesh,
        mat,
        coreLine,
        lineMat,
        positions,
      });
    }

    // 3. Pooled Detonation Flash Cores & Dual Tilted Shockwave Rings
    const coreGeo = new THREE.IcosahedronGeometry(1.0, 1);
    const ringGeo = new THREE.TorusGeometry(1.0, 0.11, 8, 36);
    ringGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < MAX_PULSE_CORES; i++) {
      const coreMat = new THREE.MeshBasicMaterial({
        color: '#fff6d6',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const coreSphere = new THREE.Mesh(coreGeo, coreMat);
      coreSphere.visible = false;
      coreSphere.renderOrder = 33;

      const outerRingMat = new THREE.MeshBasicMaterial({
        color: '#ff6b35',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const outerRing = new THREE.Mesh(ringGeo, outerRingMat);
      outerRing.visible = false;
      outerRing.renderOrder = 31;

      const tiltedRingMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const tiltedRing = new THREE.Mesh(ringGeo, tiltedRingMat);
      tiltedRing.visible = false;
      tiltedRing.renderOrder = 31;

      this.group.add(coreSphere, outerRing, tiltedRing);
      this.cores.push({
        active: false,
        age: 0,
        duration: 0.72,
        maxScale: 12,
        coreSphere,
        coreMat,
        outerRing,
        outerRingMat,
        tiltedRing,
        tiltedRingMat,
        isTri: false,
      });
    }

    // 4. Pooled 3D Floating Team Combo Callout Tags
    for (let i = 0; i < MAX_COMBO_TAGS; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const ctx = canvas.getContext('2d')!;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 60;
      this.group.add(sprite);

      this.tags.push({
        active: false,
        age: 0,
        duration: 1.35,
        baseScaleX: 7.4,
        baseScaleY: 1.85,
        pos: new THREE.Vector3(),
        sprite,
        mat,
        canvas,
        ctx,
        texture,
      });
    }
  }

  public triggerPulse(opts: TeamComboPulseTriggerOpts): void {
    const { targetPos, attackerSources, combo, bonusDamage } = opts;
    const isTri = combo.id === 'tri_convergence';
    const centerY = targetPos.y + 1.85;

    _colA.set(combo.primaryHex);
    _colB.set(combo.secondaryHex);
    _colC.set(combo.tertiaryHex ?? '#ffffff');

    // A. Converging Energy Arcs from every participating squadmate + player straight into target core!
    for (let s = 0; s < attackerSources.length; s++) {
      const src = attackerSources[s];
      const slot = this.arcs[this.arcCursor];
      this.arcCursor = (this.arcCursor + 1) % MAX_CONVERGING_ARCS;

      _start.set(src.pos.x, src.pos.y + 1.5, src.pos.z);
      _end.set(targetPos.x, centerY, targetPos.z);
      const dist = Math.max(0.5, _start.distanceTo(_end));

      // Align glowing beam cylinder along chord
      _mid.addVectors(_start, _end).multiplyScalar(0.5);
      _dir.subVectors(_end, _start).normalize();
      _quat.setFromUnitVectors(_up, _dir);

      slot.mesh.position.copy(_mid);
      slot.mesh.quaternion.copy(_quat);
      slot.mesh.scale.set(isTri ? 1.45 : 1.05, dist, isTri ? 1.45 : 1.05);
      slot.mat.color.set(src.colorHex);
      slot.mat.opacity = 0.92;
      slot.mesh.visible = true;

      // Build elevated quadratic Bezier arc line with subtle energy crackle
      const arcLift = clamp(dist * 0.24, 1.8, 7.5);
      const ctrlX = _mid.x + (this.rand() - 0.5) * 2.2;
      const ctrlY = Math.max(_start.y, _end.y) + arcLift;
      const ctrlZ = _mid.z + (this.rand() - 0.5) * 2.2;

      for (let k = 0; k <= ARC_SEGMENTS; k++) {
        const t = k / ARC_SEGMENTS;
        const inv = 1 - t;
        const jitter = k === 0 || k === ARC_SEGMENTS ? 0 : (this.rand() - 0.5) * 0.42;
        const px = inv * inv * _start.x + 2 * inv * t * ctrlX + t * t * _end.x + jitter;
        const py = inv * inv * _start.y + 2 * inv * t * ctrlY + t * t * _end.y + jitter * 0.6;
        const pz = inv * inv * _start.z + 2 * inv * t * ctrlZ + t * t * _end.z + jitter;
        const k3 = k * 3;
        slot.positions[k3] = px;
        slot.positions[k3 + 1] = py;
        slot.positions[k3 + 2] = pz;
      }
      (slot.coreLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      slot.lineMat.color.set(isTri ? '#fff5cc' : src.colorHex);
      slot.lineMat.opacity = 1.0;
      slot.coreLine.visible = true;

      slot.active = true;
      slot.age = 0;
      slot.duration = isTri ? 0.72 : 0.54;
    }

    // B. Multi-Element Helical Spiral & Starburst Particle Burst!
    const count = isTri ? 92 : 58;
    for (let i = 0; i < count; i++) {
      const idx = this.pCursor;
      this.pCursor = (this.pCursor + 1) % MAX_PULSE_PARTICLES;
      const i3 = idx * 3;

      const angle = (i / count) * Math.PI * 2 * (isTri ? 3 : 2) + this.rand() * 0.4;
      const radialSpeed = (isTri ? 14 : 10.5) + this.rand() * (isTri ? 16 : 11);
      const isHelix = i % 2 === 0;

      this.pPos[i3] = targetPos.x + Math.cos(angle) * 0.65;
      this.pPos[i3 + 1] = centerY + (this.rand() - 0.5) * 0.8;
      this.pPos[i3 + 2] = targetPos.z + Math.sin(angle) * 0.65;

      this.pOriginX[idx] = targetPos.x;
      this.pOriginZ[idx] = targetPos.z;
      this.pSpin[idx] = isHelix ? (i % 4 === 0 ? 4.4 : -4.4) : 0;

      this.pVel[i3] = Math.cos(angle) * radialSpeed;
      this.pVel[i3 + 1] = (isHelix ? 6.5 : 3.0) + this.rand() * (isTri ? 12 : 8.5);
      this.pVel[i3 + 2] = Math.sin(angle) * radialSpeed;

      const pick = i % (isTri ? 3 : 2);
      const c = pick === 0 ? _colA : pick === 1 ? _colB : _colC;
      this.pCol[i3] = c.r;
      this.pCol[i3 + 1] = c.g;
      this.pCol[i3 + 2] = c.b;

      const life = (isTri ? 0.62 : 0.46) + this.rand() * 0.34;
      this.pLife[idx] = life;
      this.pMaxLife[idx] = life;
    }
    (this.particleGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    (this.particleGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // C. Expanding Elemental Prism Core & Dual/Tilted Shockwave Rings
    const core = this.cores[this.coreCursor];
    this.coreCursor = (this.coreCursor + 1) % MAX_PULSE_CORES;
    core.active = true;
    core.age = 0;
    core.duration = isTri ? 0.85 : 0.66;
    core.maxScale = isTri ? 16.5 : 10.8;
    core.isTri = isTri;

    core.coreSphere.position.set(targetPos.x, centerY, targetPos.z);
    core.coreSphere.scale.setScalar(0.6);
    core.coreMat.color.set(isTri ? '#fff5cc' : combo.primaryHex);
    core.coreMat.opacity = 0.95;
    core.coreSphere.visible = true;

    core.outerRing.position.set(targetPos.x, targetPos.y + 0.55, targetPos.z);
    core.outerRing.scale.setScalar(1.0);
    core.outerRingMat.color.set(combo.primaryHex);
    core.outerRingMat.opacity = 0.95;
    core.outerRing.visible = true;

    core.tiltedRing.position.set(targetPos.x, centerY, targetPos.z);
    core.tiltedRing.rotation.set(0.75, this.rand() * Math.PI, 0.45);
    core.tiltedRing.scale.setScalar(0.9);
    core.tiltedRingMat.color.set(combo.secondaryHex);
    core.tiltedRingMat.opacity = 0.92;
    core.tiltedRing.visible = true;

    // D. Floating 3D Team Combo Tag above struck target
    this.spawnComboTag(targetPos, combo, bonusDamage);
  }

  private spawnComboTag(
    targetPos: THREE.Vector3,
    combo: TeamComboSpec,
    bonusDamage: number,
  ): void {
    const slot = this.tags[this.tagCursor];
    this.tagCursor = (this.tagCursor + 1) % MAX_COMBO_TAGS;

    const { ctx, canvas } = slot;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const isTri = combo.id === 'tri_convergence';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    // Top line: Team Combo Name
    ctx.font = `900 ${isTri ? 36 : 32}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#090d16';
    const topText = `${combo.shortTag} ×${combo.multiplier.toFixed(2)}`;
    ctx.strokeText(topText, 256, 44);
    ctx.fillStyle = isTri ? '#ffe08a' : combo.primaryHex;
    ctx.fillText(topText, 256, 44);

    // Bottom line: Team Burst + Bonus Damage
    ctx.font = '800 24px "JetBrains Mono", ui-monospace, monospace';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#090d16';
    const subText = `TEAM PULSE +${bonusDamage} DMG`;
    ctx.strokeText(subText, 256, 92);
    ctx.fillStyle = combo.secondaryHex;
    ctx.fillText(subText, 256, 92);

    slot.texture.needsUpdate = true;
    slot.active = true;
    slot.age = 0;
    slot.duration = isTri ? 1.48 : 1.18;
    slot.baseScaleX = isTri ? 8.8 : 7.0;
    slot.baseScaleY = isTri ? 2.2 : 1.75;
    slot.pos.set(targetPos.x, targetPos.y + 4.3, targetPos.z);
    slot.sprite.position.copy(slot.pos);
    slot.sprite.scale.set(slot.baseScaleX * 0.5, slot.baseScaleY * 0.5, 1);
    slot.mat.opacity = 1;
    slot.sprite.visible = true;
  }

  public update(dt: number): void {
    const safeDt = Math.min(dt, 0.05);

    // 1. Update Spiral + Starburst Particles
    let anyParticles = false;
    for (let i = 0; i < MAX_PULSE_PARTICLES; i++) {
      if (this.pLife[i] <= 0) continue;
      anyParticles = true;
      this.pLife[i] -= safeDt;
      const i3 = i * 3;
      if (this.pLife[i] <= 0) {
        this.pPos[i3 + 1] = -9999;
        continue;
      }

      // Helical swirl around impact axis for dramatic anime-energy feel
      const spin = this.pSpin[i];
      if (spin !== 0) {
        const dx = this.pPos[i3] - this.pOriginX[i];
        const dz = this.pPos[i3 + 2] - this.pOriginZ[i];
        const ang = spin * safeDt;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        this.pPos[i3] = this.pOriginX[i] + (dx * c - dz * s);
        this.pPos[i3 + 2] = this.pOriginZ[i] + (dx * s + dz * c);
      }

      this.pVel[i3] *= Math.max(0, 1 - 1.9 * safeDt);
      this.pVel[i3 + 1] -= 13.5 * safeDt;
      this.pVel[i3 + 2] *= Math.max(0, 1 - 1.9 * safeDt);
      this.pPos[i3] += this.pVel[i3] * safeDt;
      this.pPos[i3 + 1] += this.pVel[i3 + 1] * safeDt;
      this.pPos[i3 + 2] += this.pVel[i3 + 2] * safeDt;
    }
    if (anyParticles) {
      (this.particleGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // 2. Update Converging Energy Arcs
    for (let i = 0; i < this.arcs.length; i++) {
      const a = this.arcs[i];
      if (!a.active) continue;
      a.age += safeDt;
      const t = clamp(a.age / a.duration, 0, 1);
      const fade = Math.pow(1 - t, 1.5);
      a.mat.opacity = fade * 0.86;
      a.lineMat.opacity = fade;
      const pulseThick = 0.65 + (1 - t) * 0.9;
      a.mesh.scale.x = pulseThick;
      a.mesh.scale.z = pulseThick;
      if (a.age >= a.duration) {
        a.active = false;
        a.mesh.visible = false;
        a.coreLine.visible = false;
      }
    }

    // 3. Update Prism Flash Cores & Tilted Shockwave Rings
    for (let i = 0; i < this.cores.length; i++) {
      const c = this.cores[i];
      if (!c.active) continue;
      c.age += safeDt;
      const t = clamp(c.age / c.duration, 0, 1);
      const easeOut = 1 - Math.pow(1 - t, 2.4);

      const coreScale = t < 0.25 ? 0.6 + (t / 0.25) * (c.isTri ? 3.4 : 2.3) : (c.isTri ? 4.0 : 2.9) * (1 - (t - 0.25) * 0.7);
      c.coreSphere.scale.setScalar(Math.max(0.05, coreScale));
      c.coreSphere.rotation.y += safeDt * 6;
      c.coreMat.opacity = (1 - t) * 0.82;

      const rScale = 1.0 + easeOut * c.maxScale;
      c.outerRing.scale.set(rScale, 1 + t * 1.4, rScale);
      c.outerRingMat.opacity = (1 - t) * 0.9;

      const trScale = 0.8 + easeOut * (c.maxScale * 0.82);
      c.tiltedRing.scale.set(trScale, 1 + t, trScale);
      c.tiltedRing.rotation.z += safeDt * 4.2;
      c.tiltedRingMat.opacity = (1 - t) * 0.88;

      if (c.age >= c.duration) {
        c.active = false;
        c.coreSphere.visible = false;
        c.outerRing.visible = false;
        c.tiltedRing.visible = false;
      }
    }

    // 4. Update 3D Floating Combo Tags
    for (let i = 0; i < this.tags.length; i++) {
      const tg = this.tags[i];
      if (!tg.active) continue;
      tg.age += safeDt;
      if (tg.age >= tg.duration) {
        tg.active = false;
        tg.sprite.visible = false;
        continue;
      }
      const t = tg.age / tg.duration;
      tg.pos.y += safeDt * (1.8 * (1 - t * 0.7));
      tg.sprite.position.copy(tg.pos);
      const pop = t < 0.14 ? 0.55 + (t / 0.14) * 0.65 : t < 0.28 ? 1.2 - ((t - 0.14) / 0.14) * 0.2 : 1.0;
      tg.sprite.scale.set(tg.baseScaleX * pop, tg.baseScaleY * pop, 1);
      tg.mat.opacity = t > 0.68 ? 1 - (t - 0.68) / 0.32 : 1;
    }
  }
}
