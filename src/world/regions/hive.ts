import * as THREE from 'three';
import { ColliderRegistry } from '../colliders';
import { mulberry32 } from '../noise';
import { applyPainterlyUplift, createContactShadow, PainterlyUniforms } from '../painterly';
import {
  buildInstancedStreetLamps,
  buildRoadRibbonGeometry,
  createRoadMaterial,
  createStreetTexture,
  sampleRadialPoints,
  sampleRingPoints,
} from '../streets';
import { groundHeightAt } from '../terrain';
import { ProceduralTextures } from '../textures';
import { RegionBuildResult } from './genesisSeam';

const CX = 380;
const CZ = 380;

/**
 * The Hive (+380, +380) — Fire / AI (10x Volcanic Obsidian Metropolis)
 * Features:
 * - 3 concentric Obsidian Neural Transitways + 4 radial volcanic avenues + fiber gantries
 * - Archetype A: 6-part Neural Compute Hex-Spires
 * - Archetype B: Synaptic Cooling Stacks (twin bridged cooling towers with spinning rotors)
 * - Archetype C: Foundry Inference Domes (broad ribbed armored hex-domes)
 * - Colossal Core gyro-reactor suspended over a 110m molten caldera + 260 basalt columns
 */
export function buildHive(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): RegionBuildResult {
  const group = new THREE.Group();
  group.name = 'TheHive';
  const rand = mulberry32(4049);

  const obsidianMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.obsidian,
      bumpMap: textures.stoneBump,
      bumpScale: 0.18,
      color: '#342d37',
      roughness: 0.62,
      metalness: 0.24,
    }),
    painterly,
  );

  const brassMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#b87d3b',
      roughness: 0.26,
      metalness: 0.86,
    }),
    painterly,
  );

  const darkSteelMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#201d24',
      roughness: 0.34,
      metalness: 0.72,
    }),
    painterly,
  );

  const emberMat = new THREE.MeshStandardMaterial({
    color: '#ff9642',
    emissive: '#f24e1e',
    emissiveIntensity: 1.9,
    roughness: 0.2,
    metalness: 0.1,
  });

  // --- 1. OBSIDIAN NEURAL TRANSITWAY STREETS ---
  const streetTex = createStreetTexture('#29242d', '#54464e', '#f5692b');
  const streetMat = createRoadMaterial(streetTex, '#c73a10', 0.68, 0.24);

  const ringRadii = [114, 174, 232];
  const lampPositions: Array<{ x: number; z: number }> = [];

  for (const r of ringRadii) {
    const pts = sampleRingPoints(CX, CZ, r, 72);
    const ringRoad = new THREE.Mesh(
      buildRoadRibbonGeometry({ points: pts, width: 13, closed: true }),
      streetMat,
    );
    ringRoad.receiveShadow = true;
    group.add(ringRoad);

    const lampCount = Math.floor(r / 10);
    for (let i = 0; i < lampCount; i++) {
      const a = (i / lampCount) * Math.PI * 2;
      lampPositions.push({ x: CX + Math.cos(a) * (r + 8.5), z: CZ + Math.sin(a) * (r + 8.5) });
    }
  }

  // Radial volcanic avenues + canyon gorge boulevard into the caldera
  const radAngles = [-Math.PI * 0.75, Math.PI * 0.25, -Math.PI * 0.25, Math.PI * 0.75];
  for (const a of radAngles) {
    const rStart = a === -Math.PI * 0.75 ? 58 : 114;
    const rEnd = a === -Math.PI * 0.75 ? 275 : 242;
    const pts = sampleRadialPoints(CX, CZ, a, rStart, rEnd, 32);
    const ave = new THREE.Mesh(buildRoadRibbonGeometry({ points: pts, width: 14 }), streetMat);
    ave.receiveShadow = true;
    group.add(ave);

    // Overhead Neural Data Gantry Arch over each radial avenue
    const gx = CX + Math.cos(a) * 145;
    const gz = CZ + Math.sin(a) * 145;
    const gy = groundHeightAt(gx, gz);
    const gantry = new THREE.Group();
    gantry.position.set(gx, gy, gz);
    gantry.rotation.y = -a + Math.PI / 2;

    const legL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 16, 2.2), darkSteelMat);
    legL.position.set(-9.5, 7.5, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(2.2, 16, 2.2), darkSteelMat);
    legR.position.set(9.5, 7.5, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(22, 1.8, 2.6), obsidianMat);
    beam.position.y = 15.6;
    const conduit = new THREE.Mesh(new THREE.BoxGeometry(21, 0.55, 0.8), emberMat);
    conduit.position.y = 14.6;
    gantry.add(legL, legR, beam, conduit);
    group.add(gantry);
  }
  group.add(buildInstancedStreetLamps(lampPositions, '#2b242f', '#ff7b36', 7.4));

  // --- 2. ARCHETYPE A: NEURAL COMPUTE HEX-SPIRE ---
  const createHexSpire = (hScale: number, rScale: number): THREE.Group => {
    const hex = new THREE.Group();
    const r = 5.2 * rScale;
    const h = 21.0 * hScale;

    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.18, r * 1.38, 9.0, 6), obsidianMat);
    skirt.position.y = -0.5;
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    hex.add(skirt);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.84, r * 1.08, h * 0.68, 6), obsidianMat);
    body.position.y = 4.0 + h * 0.34;
    body.castShadow = true;
    hex.add(body);

    const furnace = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 0.98, h * 0.1, 6), emberMat);
    furnace.position.y = 4.0 + h * 0.48;
    hex.add(furnace);

    const finGeo = new THREE.BoxGeometry(0.65, h * 0.72, r * 2.15);
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(finGeo, brassMat);
      fin.position.y = 4.0 + h * 0.36;
      fin.rotation.y = (i * Math.PI) / 3;
      hex.add(fin);
    }

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.98, r * 0.76, 1.8, 6), darkSteelMat);
    cap.position.y = 4.0 + h * 0.72;
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.44, h * 0.28, 6), darkSteelMat);
    chimney.position.y = 4.0 + h * 0.86;
    hex.add(cap, chimney);

    hex.add(createContactShadow(r * 1.25, textures.contactShadow, 0.45));
    return hex;
  };

  // --- 3. ARCHETYPE B: SYNAPTIC COOLING STACKS (TWIN BRIDGED TOWERS + SPINNING TURBINES) ---
  const coolingRotors: THREE.Mesh[] = [];
  const createCoolingStack = (scale: number): THREE.Group => {
    const st = new THREE.Group();
    const h = 24 * scale;

    for (const sx of [-4.6 * scale, 4.6 * scale]) {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(2.6 * scale, 3.6 * scale, h, 10), obsidianMat);
      cyl.position.set(sx, h * 0.5 - 1.5, 0);
      cyl.castShadow = true;
      st.add(cyl);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(2.8 * scale, 0.32, 8, 16), brassMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(sx, h - 2.2, 0);
      st.add(collar);

      const rotor = new THREE.Mesh(new THREE.BoxGeometry(4.4 * scale, 0.35, 0.85 * scale), emberMat);
      rotor.position.set(sx, h - 1.4, 0);
      st.add(rotor);
      coolingRotors.push(rotor);
    }

    // Glowing neural bridge linking the twin stacks
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(9.6 * scale, 2.2 * scale, 2.6 * scale), darkSteelMat);
    bridge.position.y = h * 0.55;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 9.4 * scale, 8), emberMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.y = h * 0.55;
    st.add(bridge, pipe);

    return st;
  };

  // --- 4. ARCHETYPE C: FOUNDRY INFERENCE DOME (ARMORED HEX DOME) ---
  const createInferenceDome = (scale: number): THREE.Group => {
    const dome = new THREE.Group();
    const r = 7.4 * scale;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.25, 6.5, 6), obsidianMat);
    base.position.y = 0.0;
    base.castShadow = true;
    dome.add(base);

    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      darkSteelMat,
    );
    shell.position.y = 3.2;
    shell.castShadow = true;
    dome.add(shell);

    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.96, 0.32, 8, 24), emberMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 4.2;
    dome.add(glowRing);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(1.6 * scale, 2.6 * scale, 4.2 * scale, 6), brassMat);
    crown.position.y = 3.2 + r;
    dome.add(crown);

    dome.add(createContactShadow(r * 1.25, textures.contactShadow, 0.45));
    return dome;
  };

  // Populate sprawling volcanic foundry districts around the caldera
  const districtRings = [
    { radius: 142, count: 18, hMin: 0.95, hMax: 1.48 },
    { radius: 202, count: 24, hMin: 0.78, hMax: 1.28 },
    { radius: 256, count: 24, hMin: 0.65, hMax: 1.05 },
  ];

  for (const ring of districtRings) {
    for (let i = 0; i < ring.count; i++) {
      const angle = (i / ring.count) * Math.PI * 2 + ring.radius * 0.02;
      let nearRoad = false;
      for (const ra of radAngles) {
        if (Math.abs(Math.atan2(Math.sin(angle - ra), Math.cos(angle - ra))) < 0.14) nearRoad = true;
      }
      if (nearRoad) continue;

      const rr = ring.radius + (rand() - 0.5) * 14;
      const hx = CX + Math.cos(angle) * rr;
      const hz = CZ + Math.sin(angle) * rr;
      const hy = groundHeightAt(hx, hz);

      const pick = (i + Math.floor(ring.radius)) % 5;
      if (pick === 1) {
        const stack = createCoolingStack(0.85 + rand() * 0.4);
        stack.position.set(hx, hy, hz);
        stack.rotation.y = angle;
        group.add(stack);
        colliders.addCylinder(hx, hz, 7.2, hy, 26);
      } else if (pick === 3) {
        const dome = createInferenceDome(0.85 + rand() * 0.42);
        dome.position.set(hx, hy, hz);
        dome.rotation.y = angle;
        group.add(dome);
        colliders.addCylinder(hx, hz, 7.8, hy, 14);
      } else {
        const hs = ring.hMin + rand() * (ring.hMax - ring.hMin);
        const rs = 0.88 + rand() * 0.34;
        const spire = createHexSpire(hs, rs);
        spire.position.set(hx, hy, hz);
        spire.rotation.y = angle;
        group.add(spire);
        colliders.addCylinder(hx, hz, 5.4 * rs, hy, 22 * hs);
      }
    }
  }

  // --- 5. COLOSSAL HERO LANDMARK: THE CORE (SUSPENDED OVER 110m CALDERA) ---
  const landmark = new THREE.Group();
  landmark.name = 'TheHiveCore';
  const calderaY = groundHeightAt(CX, CZ);
  landmark.position.set(CX, calderaY, CZ);

  const lavaMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float pulse = 0.5 + 0.5 * sin(r * 16.0 - uTime * 2.2 + sin(atan(p.y, p.x) * 6.0));
        vec3 crust = vec3(0.16, 0.08, 0.09);
        vec3 magma = vec3(1.0, 0.42, 0.12);
        vec3 hot = vec3(1.0, 0.82, 0.38);
        vec3 col = mix(crust, magma, smoothstep(0.26, 0.74, pulse));
        col = mix(col, hot, smoothstep(0.74, 0.96, pulse) * (1.0 - r * 0.45));
        float edge = 1.0 - smoothstep(0.72, 1.0, r);
        gl_FragColor = vec4(col, edge);
      }
    `,
    transparent: true,
    depthWrite: false,
  });

  const lavaPool = new THREE.Mesh(new THREE.CircleGeometry(56, 48), lavaMat);
  lavaPool.rotation.x = -Math.PI / 2;
  lavaPool.position.y = 0.45;
  landmark.add(lavaPool);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 52, -2, Math.sin(a) * 52),
      new THREE.Vector3(Math.cos(a) * 40, 26, Math.sin(a) * 40),
      new THREE.Vector3(Math.cos(a) * 28, 54, Math.sin(a) * 28),
      new THREE.Vector3(Math.cos(a) * 22, 72, Math.sin(a) * 22),
    ]);
    const pylon = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 2.5, 6, false), obsidianMat);
    pylon.castShadow = true;
    landmark.add(pylon);

    const tipNode = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), emberMat);
    tipNode.position.set(Math.cos(a) * 22, 72, Math.sin(a) * 22);
    landmark.add(tipNode);

    colliders.addCylinder(CX + Math.cos(a) * 48, CZ + Math.sin(a) * 48, 4.5, calderaY, 55);
  }

  const coreReactor = new THREE.Group();
  coreReactor.position.y = 48;

  const coreSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(10.5, 2), emberMat);
  coreReactor.add(coreSphere);

  const coreCage = new THREE.Mesh(
    new THREE.IcosahedronGeometry(12.6, 1),
    new THREE.MeshStandardMaterial({
      color: '#252029',
      wireframe: true,
      roughness: 0.3,
      metalness: 0.8,
    }),
  );
  coreReactor.add(coreCage);

  const gyroOuter = new THREE.Mesh(new THREE.TorusGeometry(24, 1.2, 10, 56), darkSteelMat);
  const gyroMid = new THREE.Mesh(new THREE.TorusGeometry(19, 0.9, 10, 48), brassMat);
  const gyroInner = new THREE.Mesh(new THREE.TorusGeometry(14.5, 0.55, 10, 40), emberMat);
  coreReactor.add(gyroOuter, gyroMid, gyroInner);

  const coreLight = new THREE.PointLight('#ff6a2a', 95, 190, 1.4);
  coreReactor.add(coreLight);
  landmark.add(coreReactor);
  group.add(landmark);

  // --- 6. 260 INSTANCED VOLCANIC BASALT HEX COLUMNS ---
  const rockCount = 260;
  const rockGeo = new THREE.CylinderGeometry(1.4, 2.0, 8.5, 6);
  rockGeo.translate(0, 3.6, 0);
  const rockMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78, metalness: 0.14 }),
    painterly,
  );
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const basaltPalette = [
    new THREE.Color('#342e38'),
    new THREE.Color('#27222b'),
    new THREE.Color('#44383d'),
  ];
  let placed = 0;
  for (let i = 0; i < 800 && placed < rockCount; i++) {
    const r = 68 + rand() * 215;
    if (Math.abs(r - 114) < 12 || Math.abs(r - 174) < 12 || Math.abs(r - 232) < 12) continue;
    const a = rand() * Math.PI * 2;
    const rx = CX + Math.cos(a) * r;
    const rz = CZ + Math.sin(a) * r;
    const ry = groundHeightAt(rx, rz);
    if (ry < 4.0) continue;

    const sx = 0.75 + rand() * 1.4;
    const sy = 0.65 + rand() * 1.9;
    dummy.position.set(rx, ry - 1.2, rz);
    dummy.rotation.set((rand() - 0.5) * 0.24, rand() * Math.PI, (rand() - 0.5) * 0.24);
    dummy.scale.set(sx, sy, sx);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placed, dummy.matrix);
    rockInst.setColorAt(placed, basaltPalette[placed % basaltPalette.length]);
    placed++;
  }
  rockInst.count = placed;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  return {
    group,
    landmark,
    update: (_dt, elapsed) => {
      lavaMat.uniforms.uTime.value = elapsed;
      coreReactor.position.y = 48 + Math.sin(elapsed * 1.1) * 1.8;
      coreSphere.rotation.y = elapsed * 0.35;
      coreSphere.scale.setScalar(1 + Math.sin(elapsed * 2.8) * 0.045);
      coreCage.rotation.x = -elapsed * 0.28;
      coreCage.rotation.y = elapsed * 0.22;
      gyroOuter.rotation.x = elapsed * 0.42;
      gyroOuter.rotation.y = elapsed * 0.24;
      gyroMid.rotation.y = -elapsed * 0.55;
      gyroMid.rotation.z = elapsed * 0.32;
      gyroInner.rotation.x = -elapsed * 0.72;
      gyroInner.rotation.z = -elapsed * 0.45;
      for (let i = 0; i < coolingRotors.length; i++) {
        coolingRotors[i].rotation.y = elapsed * 3.8 + i;
      }
    },
  };
}
