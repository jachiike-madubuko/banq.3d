import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  CharacterId,
  ELEMENT_CONFIGS,
  ElementStanceId,
  SquadMemberId,
} from './combatTypes';
import { applyPainterlyUplift, createContactShadow, PainterlyUniforms } from './painterly';
import { ProceduralTextures } from './textures';

export interface FighterRig {
  character: CharacterId;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  proceduralBody: THREE.Group;
  externalModelSlot: THREE.Group;
  gearGroup: THREE.Group;
  boardPivot: THREE.Group; // For Dante's skateboard flips & grind angles
  leftBoot: THREE.Group;
  rightBoot: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  cloakMesh: THREE.Mesh;
  scarfOrRibbons: THREE.Group;
  haloRing: THREE.Mesh | null;
  gliderWing: THREE.Group;
  danceAuraRing: THREE.Mesh;
  danceAuraMat: THREE.MeshBasicMaterial;
  contactShadow: THREE.Mesh;
  eyeMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  gearGlowMat: THREE.MeshStandardMaterial;
  shieldMesh: THREE.Mesh;
  shieldMat: THREE.MeshBasicMaterial;
  setElementVisual: (stance: ElementStanceId) => void;
  setGearVisible: (visible: boolean) => void;
}

export interface SquadFollowerRig {
  id: SquadMemberId;
  gearKind: 'skates' | 'skateboard';
  root: THREE.Group;
  bodyPivot: THREE.Group;
  proceduralBody: THREE.Group;
  externalModelSlot: THREE.Group;
  gearGroup: THREE.Group;
  boardPivot: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftBoot: THREE.Group;
  rightBoot: THREE.Group;
  accentMat: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
  setGearVisible: (visible: boolean) => void;
}

// ============================================================================
// SHARED SCULPTED GEOMETRIES (instanced across characters for 60 FPS)
// ============================================================================
let _cachedSculptGeo: {
  maleTorso: THREE.LatheGeometry;
  femaleTorso: THREE.LatheGeometry;
  broadTorso: THREE.LatheGeometry;
  sculptedHead: THREE.LatheGeometry;
  bootLeg: THREE.CapsuleGeometry;
  armCapsule: THREE.CapsuleGeometry;
  kneeGuard: THREE.BoxGeometry;
  gauntletCuff: THREE.CylinderGeometry;
} | null = null;

function getSharedSculptGeo() {
  if (_cachedSculptGeo) return _cachedSculptGeo;

  // Athletic male torso profile (narrow waist -> sculpted ribcage -> broad shoulders)
  const malePts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.27, 0.02),
    new THREE.Vector2(0.24, 0.24),
    new THREE.Vector2(0.29, 0.54),
    new THREE.Vector2(0.36, 0.78),
    new THREE.Vector2(0.34, 0.92),
    new THREE.Vector2(0.14, 0.98),
    new THREE.Vector2(0.01, 0.98),
  ];
  const maleTorso = new THREE.LatheGeometry(malePts, 12);

  // Tapered poised heiress torso profile
  const femalePts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.26, 0.02),
    new THREE.Vector2(0.19, 0.26),
    new THREE.Vector2(0.27, 0.54),
    new THREE.Vector2(0.31, 0.74),
    new THREE.Vector2(0.26, 0.84),
    new THREE.Vector2(0.12, 0.9),
    new THREE.Vector2(0.01, 0.9),
  ];
  const femaleTorso = new THREE.LatheGeometry(femalePts, 12);

  // Broad-shouldered veteran brawler torso
  const broadPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.32, 0.02),
    new THREE.Vector2(0.3, 0.26),
    new THREE.Vector2(0.38, 0.58),
    new THREE.Vector2(0.45, 0.84),
    new THREE.Vector2(0.4, 0.98),
    new THREE.Vector2(0.17, 1.04),
    new THREE.Vector2(0.01, 1.04),
  ];
  const broadTorso = new THREE.LatheGeometry(broadPts, 12);

  // Stylized anime/manga contoured head (pointed chin -> cheekbone -> cranium)
  const headPts = [
    new THREE.Vector2(0.01, -0.28),
    new THREE.Vector2(0.11, -0.25),
    new THREE.Vector2(0.21, -0.15),
    new THREE.Vector2(0.26, -0.02),
    new THREE.Vector2(0.285, 0.1),
    new THREE.Vector2(0.265, 0.21),
    new THREE.Vector2(0.17, 0.29),
    new THREE.Vector2(0.01, 0.31),
  ];
  const sculptedHead = new THREE.LatheGeometry(headPts, 14);

  const bootLeg = new THREE.CapsuleGeometry(0.135, 0.42, 5, 10);
  const armCapsule = new THREE.CapsuleGeometry(0.1, 0.46, 5, 10);
  armCapsule.translate(0, -0.23, 0);
  const kneeGuard = new THREE.BoxGeometry(0.16, 0.14, 0.12);
  const gauntletCuff = new THREE.CylinderGeometry(0.118, 0.105, 0.2, 10);

  _cachedSculptGeo = {
    maleTorso,
    femaleTorso,
    broadTorso,
    sculptedHead,
    bootLeg,
    armCapsule,
    kneeGuard,
    gauntletCuff,
  };
  return _cachedSculptGeo;
}

const gltfLoader = new GLTFLoader();

/**
 * Optional zero-overhead drop-in .glb loader:
 * Attempts to load `/models/<slug>.glb` (placed by the user in `/public/models/`).
 * Auto-normalizes scale to ~2.05m tall and swaps cleanly over the procedural body while
 * keeping skate/inline gear, shield, dance aura, and contact shadow working identically.
 */
export async function tryAttachDropInGlb(
  proceduralBody: THREE.Group,
  externalModelSlot: THREE.Group,
  modelSlug: string,
  targetHeight = 2.08,
): Promise<boolean> {
  const url = `/models/${modelSlug}.glb`;
  try {
    const headResp = await fetch(url, { method: 'HEAD' });
    if (!headResp.ok) return false;
    const contentType = headResp.headers.get('content-type') || '';
    if (contentType.includes('text/html')) return false;

    const gltf = await gltfLoader.loadAsync(url);
    const model = gltf.scene;

    // Clear previous external mesh if reloading
    while (externalModelSlot.children.length > 0) {
      externalModelSlot.remove(externalModelSlot.children[0]);
    }

    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const scale = size.y > 0.01 ? targetHeight / size.y : 1;
    model.scale.setScalar(scale);

    // Ground feet cleanly at y = 0.05 and orient forward toward -Z
    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.y -= scaledBox.min.y;
    model.rotation.y = Math.PI;
    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    externalModelSlot.add(model);
    externalModelSlot.visible = true;
    proceduralBody.visible = false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Builds an optimized, low-grade sculpted fighter rig (~850–1,050 tris, shared geometries,
 * minimal draw calls for rock-solid 60 FPS):
 * - Dante: Sculpted waist-to-shoulder torso, layered crimson jacket lapels, gold pauldron,
 *   cloth-taped left forearm, contoured jawline, swept multi-layer spiky silver hair,
 *   dynamic eyes (amber -> blue), and glowing Energy Skateboard.
 * - Zeferra: Waisted high-collared Air Heiress jacket, layered pearl battle skirt panels,
 *   silver pauldrons, contoured head + lifting silver hair strands + circlet, floating halo,
 *   dynamic eyes (silver -> emerald), and Kinetic Inline Skates.
 */
export function buildFighterRig(
  character: CharacterId,
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  includeShadow = true,
): FighterRig {
  const geo = getSharedSculptGeo();
  const root = new THREE.Group();
  root.name = character === 'dante' ? 'DanteFighterRig' : 'ZeferraFighterRig';

  const bodyPivot = new THREE.Group();
  const proceduralBody = new THREE.Group();
  const externalModelSlot = new THREE.Group();
  externalModelSlot.visible = false;

  const gearGroup = new THREE.Group();
  const boardPivot = new THREE.Group();
  const scarfOrRibbons = new THREE.Group();

  const defaultStance: ElementStanceId = character === 'dante' ? 'fire_ai' : 'air_quantum';
  const initCfg = ELEMENT_CONFIGS[defaultStance];

  const eyeMat = new THREE.MeshStandardMaterial({
    color: initCfg.eyeHex,
    emissive: initCfg.eyeHex,
    emissiveIntensity: 2.2,
    roughness: 0.14,
    metalness: 0.2,
  });

  const coreMat = new THREE.MeshStandardMaterial({
    color: initCfg.secondaryHex,
    emissive: initCfg.colorHex,
    emissiveIntensity: 1.9,
    roughness: 0.14,
    metalness: 0.28,
  });

  const gearGlowMat = new THREE.MeshStandardMaterial({
    color: initCfg.secondaryHex,
    emissive: initCfg.colorHex,
    emissiveIntensity: 1.75,
    roughness: 0.16,
    metalness: 0.45,
  });

  const leftBoot = new THREE.Group();
  const rightBoot = new THREE.Group();
  let leftArm: THREE.Mesh;
  let rightArm: THREE.Mesh;
  let cloakMesh: THREE.Mesh;
  let haloRing: THREE.Mesh | null = null;

  if (character === 'dante') {
    const coatMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({
        color: '#a32028',
        roughness: 0.68,
        metalness: 0.1,
        bumpMap: textures.stoneBump,
        bumpScale: 0.015,
      }),
      painterly,
    );
    const tunicMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#1a202c', roughness: 0.74, metalness: 0.18 }),
      painterly,
    );
    const scarfMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#ec6028', roughness: 0.62, metalness: 0.08 }),
      painterly,
    );
    const bootMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#221f26', roughness: 0.48, metalness: 0.3 }),
      painterly,
    );
    const skinMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#f2d8c0', roughness: 0.76, metalness: 0.02 }),
      painterly,
    );
    const hairMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#eff2f8', roughness: 0.5, metalness: 0.12 }),
      painterly,
    );
    const goldMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#f0bd50', roughness: 0.2, metalness: 0.88 }),
      painterly,
    );
    const tapeMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: 0.88, metalness: 0.02 }),
      painterly,
    );
    const browMat = new THREE.MeshStandardMaterial({ color: '#5b6170', roughness: 0.7 });

    // Sculpted Boots with Knee Guards & Sole Trim
    const buildDanteLeg = (target: THREE.Group, xPos: number) => {
      const leg = new THREE.Mesh(geo.bootLeg, bootMat);
      leg.castShadow = true;
      const knee = new THREE.Mesh(geo.kneeGuard, tunicMat);
      knee.position.set(0, 0.14, -0.11);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.42), tunicMat);
      sole.position.set(0, -0.26, -0.05);
      const toeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.14), goldMat);
      toeTrim.position.set(0, -0.23, -0.22);
      target.add(leg, knee, sole, toeTrim);
      target.position.set(xPos, 0.36, 0);
    };
    buildDanteLeg(leftBoot, -0.2);
    buildDanteLeg(rightBoot, 0.2);

    // Articulated Arms + Dante's Canon Left Forearm White Cloth Tape + Right Bracer
    leftArm = new THREE.Mesh(geo.armCapsule, coatMat);
    leftArm.position.set(-0.44, 1.46, 0);
    leftArm.rotation.z = 0.16;
    leftArm.castShadow = true;

    const forearmTape = new THREE.Mesh(geo.gauntletCuff, tapeMat);
    forearmTape.position.set(0, -0.34, 0);
    const tapeBand = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.018, 6, 12), goldMat);
    tapeBand.rotation.x = Math.PI / 2;
    tapeBand.position.set(0, -0.24, 0);
    leftArm.add(forearmTape, tapeBand);

    rightArm = new THREE.Mesh(geo.armCapsule, coatMat);
    rightArm.position.set(0.44, 1.46, 0);
    rightArm.rotation.z = -0.16;
    rightArm.castShadow = true;
    const rightCuff = new THREE.Mesh(geo.gauntletCuff, tunicMat);
    rightCuff.position.set(0, -0.34, 0);
    rightArm.add(rightCuff);

    // Sculpted Lathe Torso + Layered Crimson Jacket Panels + Belt & Pouch + Gold Pauldron
    const torso = new THREE.Mesh(geo.maleTorso, tunicMat);
    torso.position.y = 0.66;
    torso.castShadow = true;

    const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.62, 0.12), coatMat);
    lapelL.position.set(-0.2, 1.24, -0.26);
    lapelL.rotation.set(0.08, 0.22, 0.12);
    const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.62, 0.12), coatMat);
    lapelR.position.set(0.2, 1.24, -0.26);
    lapelR.rotation.set(0.08, -0.22, -0.12);

    const coatBack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.66, 0.14), coatMat);
    coatBack.position.set(0, 1.26, 0.24);

    // Asymmetric layered coat tail skirt
    cloakMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.56, 0.68, 12, 1, true, -Math.PI * 0.82, Math.PI * 1.64),
      coatMat,
    );
    cloakMesh.position.set(0, 0.86, 0.04);
    cloakMesh.castShadow = true;

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 12), bootMat);
    belt.position.y = 0.9;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.08), goldMat);
    buckle.position.set(0, 0.9, -0.29);
    const hipPouch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.16), bootMat);
    hipPouch.position.set(0.3, 0.84, 0.02);

    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      goldMat,
    );
    pauldron.position.set(-0.42, 1.54, 0);
    pauldron.rotation.z = 0.42;
    pauldron.castShadow = true;

    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.135, 0), coreMat);
    chestCore.position.set(0, 1.32, -0.32);

    // Sculpted Head + Jawline + Brow + Glowing Eyes + Layered Spiky Silver Hair
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 10), skinMat);
    neck.position.y = 1.66;

    const head = new THREE.Mesh(geo.sculptedHead, skinMat);
    head.position.y = 1.9;
    head.castShadow = true;

    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.305, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hairMat,
    );
    hairCap.position.set(0, 1.94, 0.02);

    const hairSpikes = new THREE.Group();
    hairSpikes.position.set(0, 2.02, 0.03);
    const spikeGeo = new THREE.ConeGeometry(0.11, 0.42, 6);
    const bangGeo = new THREE.ConeGeometry(0.065, 0.24, 5);
    const spikeDefs = [
      { pos: [0, 0.16, 0.04], rot: [-0.35, 0, 0], s: 1.05 },
      { pos: [-0.18, 0.1, 0.07], rot: [-0.28, 0, 0.56], s: 0.96 },
      { pos: [0.18, 0.1, 0.07], rot: [-0.28, 0, -0.56], s: 0.96 },
      { pos: [0, 0.06, 0.23], rot: [-0.88, 0, 0], s: 1.08 },
      { pos: [-0.16, -0.02, 0.2], rot: [-0.72, 0, 0.45], s: 0.92 },
      { pos: [0.16, -0.02, 0.2], rot: [-0.72, 0, -0.45], s: 0.92 },
      { pos: [-0.24, -0.04, 0.06], rot: [-0.15, 0, 0.85], s: 0.8 },
      { pos: [0.24, -0.04, 0.06], rot: [-0.15, 0, -0.85], s: 0.8 },
    ];
    for (const sd of spikeDefs) {
      const sp = new THREE.Mesh(spikeGeo, hairMat);
      sp.position.set(sd.pos[0], sd.pos[1], sd.pos[2]);
      sp.rotation.set(sd.rot[0], sd.rot[1], sd.rot[2]);
      sp.scale.setScalar(sd.s);
      sp.castShadow = true;
      hairSpikes.add(sp);
    }
    // Swept forehead bangs framing Dante's glowing eyes
    for (const bx of [-0.14, -0.03, 0.11]) {
      const bang = new THREE.Mesh(bangGeo, hairMat);
      bang.position.set(bx, 0.03, -0.24);
      bang.rotation.set(2.55, 0, bx * 1.4);
      hairSpikes.add(bang);
    }

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.038, 0.035), eyeMat);
    eyeL.position.set(-0.095, 1.88, -0.265);
    eyeL.rotation.z = -0.08;
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.038, 0.035), eyeMat);
    eyeR.position.set(0.095, 1.88, -0.265);
    eyeR.rotation.z = 0.08;
    const browL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.03), browMat);
    browL.position.set(-0.095, 1.925, -0.268);
    browL.rotation.z = -0.14;
    const browR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.03), browMat);
    browR.position.set(0.095, 1.925, -0.268);
    browR.rotation.z = 0.14;

    // Sculpted Neck Scarf + Flowing Tail
    const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.085, 8, 16), scarfMat);
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.position.y = 1.62;

    const scarfTailA = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 1.15), scarfMat);
    scarfTailA.position.set(-0.04, 0, 0.56);
    scarfTailA.castShadow = true;
    const scarfTailB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.85), scarfMat);
    scarfTailB.position.set(0.09, -0.04, 0.44);
    scarfTailB.rotation.y = 0.16;
    scarfOrRibbons.position.set(0, 1.54, 0.06);
    scarfOrRibbons.add(scarfTailA, scarfTailB);

    // Dante's Signature Gear: ENERGY SKATEBOARD
    const deckMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#1a202c', roughness: 0.34, metalness: 0.62 }),
      painterly,
    );
    const deckMain = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.065, 1.52), deckMat);
    deckMain.castShadow = true;

    const noseKick = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.32), deckMat);
    noseKick.position.set(0, 0.055, -0.84);
    noseKick.rotation.x = 0.34;

    const tailKick = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.32), deckMat);
    tailKick.position.set(0, 0.055, 0.84);
    tailKick.rotation.x = -0.34;

    const railEdgeL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 1.48), gearGlowMat);
    railEdgeL.position.set(-0.275, 0.0, 0);
    const railEdgeR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 1.48), gearGlowMat);
    railEdgeR.position.set(0.275, 0.0, 0);

    const underCore = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 1.15), gearGlowMat);
    underCore.position.set(0, -0.04, 0);

    const wheelGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.07, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelCoords: Array<[number, number, number]> = [
      [-0.25, -0.1, -0.5],
      [0.25, -0.1, -0.5],
      [-0.25, -0.1, 0.5],
      [0.25, -0.1, 0.5],
    ];
    for (const [wx, wy, wz] of wheelCoords) {
      const wheel = new THREE.Mesh(wheelGeo, gearGlowMat);
      wheel.position.set(wx, wy, wz);
      boardPivot.add(wheel);
    }
    const truckGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.46, 6);
    truckGeo.rotateZ(Math.PI / 2);
    const truckF = new THREE.Mesh(truckGeo, goldMat);
    truckF.position.set(0, -0.09, -0.5);
    const truckB = new THREE.Mesh(truckGeo, goldMat);
    truckB.position.set(0, -0.09, 0.5);

    boardPivot.add(deckMain, noseKick, tailKick, railEdgeL, railEdgeR, underCore, truckF, truckB);
    boardPivot.position.set(0, 0.17, 0);
    gearGroup.add(boardPivot);

    proceduralBody.add(
      leftBoot,
      rightBoot,
      leftArm,
      rightArm,
      torso,
      lapelL,
      lapelR,
      coatBack,
      cloakMesh,
      belt,
      buckle,
      hipPouch,
      pauldron,
      chestCore,
      neck,
      head,
      hairCap,
      hairSpikes,
      eyeL,
      eyeR,
      browL,
      browR,
      scarfRing,
      scarfOrRibbons,
    );
  } else {
    // ZEFERRA — Sculpted High-Collared Grey Heiress Jacket, Layered Pearl Battle Skirt,
    // Lifting Silver Hair Strands + Circlet, Dynamic Eyes, and Kinetic Inline Skates
    const jacketMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({
        color: '#4c566a',
        roughness: 0.62,
        metalness: 0.18,
        bumpMap: textures.stoneBump,
        bumpScale: 0.012,
      }),
      painterly,
    );
    const pearlMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#eef4fa', roughness: 0.58, metalness: 0.08 }),
      painterly,
    );
    const cobaltMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#1b355c', roughness: 0.7, metalness: 0.18 }),
      painterly,
    );
    const silverMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#c8d9eb', roughness: 0.2, metalness: 0.88 }),
      painterly,
    );
    const hairMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#dceeff', roughness: 0.44, metalness: 0.16 }),
      painterly,
    );
    const skinMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#f3dfd0', roughness: 0.76, metalness: 0.02 }),
      painterly,
    );

    const frameGeo = new THREE.BoxGeometry(0.09, 0.08, 0.74);
    const skateWheelGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.055, 10);
    skateWheelGeo.rotateZ(Math.PI / 2);

    const buildInlineBoot = (target: THREE.Group, xPos: number) => {
      const bootMesh = new THREE.Mesh(geo.bootLeg, cobaltMat);
      bootMesh.position.y = 0.1;
      bootMesh.castShadow = true;
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.145, 0.13, 12), silverMat);
      cuff.position.y = 0.24;
      const kneeTrim = new THREE.Mesh(geo.kneeGuard, silverMat);
      kneeTrim.scale.set(0.85, 0.85, 0.85);
      kneeTrim.position.set(0, 0.28, -0.1);

      const skateChassis = new THREE.Group();
      skateChassis.name = 'KineticInlineSkate';
      const frame = new THREE.Mesh(frameGeo, silverMat);
      frame.position.set(0, -0.15, -0.04);
      const heelThruster = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.13), gearGlowMat);
      heelThruster.position.set(0, -0.1, 0.35);
      skateChassis.add(frame, heelThruster);

      for (const wz of [-0.28, -0.1, 0.08, 0.26]) {
        const w = new THREE.Mesh(skateWheelGeo, gearGlowMat);
        w.position.set(0, -0.22, wz);
        skateChassis.add(w);
      }

      target.add(bootMesh, cuff, kneeTrim, skateChassis);
      target.position.set(xPos, 0.34, 0);
      return skateChassis;
    };

    const skateL = buildInlineBoot(leftBoot, -0.19);
    const skateR = buildInlineBoot(rightBoot, 0.19);
    gearGroup.userData.skates = [skateL, skateR];

    // Layered Pearl Battle Skirt with Side Slit Trim
    cloakMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.6, 0.86, 14, 1, false),
      pearlMat,
    );
    cloakMesh.position.y = 0.88;
    cloakMesh.castShadow = true;

    const skirtTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.025, 6, 20),
      silverMat,
    );
    skirtTrim.rotation.x = Math.PI / 2;
    skirtTrim.position.y = 0.46;

    // Sculpted Waisted Heiress Jacket
    const torso = new THREE.Mesh(geo.femaleTorso, jacketMat);
    torso.position.y = 0.84;
    torso.castShadow = true;

    const waistSash = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 12), cobaltMat);
    waistSash.position.y = 1.08;

    const highCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.29, 0.26, 0.24, 14, 1, true),
      jacketMat,
    );
    highCollar.position.y = 1.72;
    const collarRim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.02, 6, 18), silverMat);
    collarRim.rotation.x = Math.PI / 2;
    collarRim.position.y = 1.84;

    const pauldronGeo = new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6);
    const leftPauldron = new THREE.Mesh(pauldronGeo, silverMat);
    leftPauldron.position.set(-0.38, 1.6, 0);
    leftPauldron.rotation.z = 0.35;
    const rightPauldron = new THREE.Mesh(pauldronGeo, silverMat);
    rightPauldron.position.set(0.38, 1.6, 0);
    rightPauldron.rotation.z = -0.35;

    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.145, 0), coreMat);
    coreGem.position.set(0, 1.46, -0.3);

    leftArm = new THREE.Mesh(geo.armCapsule, jacketMat);
    leftArm.position.set(-0.4, 1.56, 0);
    leftArm.rotation.set(-0.18, 0, 0.22);
    leftArm.castShadow = true;
    const bracerL = new THREE.Mesh(geo.gauntletCuff, silverMat);
    bracerL.scale.set(0.88, 0.85, 0.88);
    bracerL.position.set(0, -0.34, 0);
    leftArm.add(bracerL);

    rightArm = new THREE.Mesh(geo.armCapsule, jacketMat);
    rightArm.position.set(0.4, 1.56, 0);
    rightArm.rotation.set(-0.18, 0, -0.22);
    rightArm.castShadow = true;
    const bracerR = new THREE.Mesh(geo.gauntletCuff, silverMat);
    bracerR.scale.set(0.88, 0.85, 0.88);
    bracerR.position.set(0, -0.34, 0);
    rightArm.add(bracerR);

    // Sculpted Head + Lifting Air-Current Hair Strands + Silver Circlet
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.16, 10), skinMat);
    neck.position.y = 1.72;

    const head = new THREE.Mesh(geo.sculptedHead, skinMat);
    head.scale.set(0.95, 0.96, 0.95);
    head.position.y = 1.96;
    head.castShadow = true;

    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.295, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.64),
      hairMat,
    );
    hairCrown.position.set(0, 1.99, 0.03);

    const hairTailMain = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.18, 8), hairMat);
    hairTailMain.position.set(0, 1.5, 0.36);
    hairTailMain.rotation.x = 0.42;
    hairTailMain.castShadow = true;

    const sideLockL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.54, 6), hairMat);
    sideLockL.position.set(-0.24, 1.78, -0.05);
    sideLockL.rotation.set(0.12, 0, 0.25);
    const sideLockR = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.54, 6), hairMat);
    sideLockR.position.set(0.24, 1.78, -0.05);
    sideLockR.rotation.set(0.12, 0, -0.25);

    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.032, 8, 20), silverMat);
    circlet.rotation.x = Math.PI / 2 - 0.14;
    circlet.position.set(0, 2.06, -0.02);

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.038, 0.035), eyeMat);
    eyeL.position.set(-0.09, 1.94, -0.252);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.038, 0.035), eyeMat);
    eyeR.position.set(0.09, 1.94, -0.252);

    // Twin flowing elemental ribbons
    const ribbonGeo = new THREE.BoxGeometry(0.12, 0.036, 1.32);
    ribbonGeo.translate(0, 0, 0.62);
    const ribbonL = new THREE.Mesh(ribbonGeo, coreMat);
    ribbonL.position.set(-0.3, 0, 0.12);
    const ribbonR = new THREE.Mesh(ribbonGeo, coreMat);
    ribbonR.position.set(0.3, 0, 0.12);
    scarfOrRibbons.position.set(0, 1.56, 0.04);
    scarfOrRibbons.add(ribbonL, ribbonR);

    // Floating atomic halo ring behind Zeferra
    haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.038, 10, 32), coreMat);
    haloRing.position.set(0, 1.7, 0.42);

    proceduralBody.add(
      leftBoot,
      rightBoot,
      cloakMesh,
      skirtTrim,
      torso,
      waistSash,
      highCollar,
      collarRim,
      leftPauldron,
      rightPauldron,
      coreGem,
      leftArm,
      rightArm,
      neck,
      head,
      hairCrown,
      hairTailMain,
      sideLockL,
      sideLockR,
      circlet,
      eyeL,
      eyeR,
      scarfOrRibbons,
      haloRing,
    );
  }

  bodyPivot.add(proceduralBody, externalModelSlot, gearGroup);

  // Deployable wind-glider wing
  const gliderWing = new THREE.Group();
  gliderWing.position.set(0, 1.96, 0.25);
  const wingMat = new THREE.MeshStandardMaterial({
    color: '#ffdf9e',
    emissive: '#f59e0b',
    emissiveIntensity: 0.45,
    roughness: 0.28,
    metalness: 0.35,
    side: THREE.DoubleSide,
  });
  const wingMesh = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.06, 0.9), wingMat);
  const spar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 2.75, 6),
    new THREE.MeshStandardMaterial({ color: '#e8c170', metalness: 0.85, roughness: 0.22 }),
  );
  spar.rotation.z = Math.PI / 2;
  gliderWing.add(wingMesh, spar);
  gliderWing.visible = false;
  bodyPivot.add(gliderWing);

  // Bastion Shield / Invuln Bubble
  const shieldMat = new THREE.MeshBasicMaterial({
    color: '#78c86e',
    transparent: true,
    opacity: 0.26,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 1), shieldMat);
  shieldMesh.position.y = 1.2;
  shieldMesh.visible = false;
  bodyPivot.add(shieldMesh);

  // Bioluminescent Dance Mode foot aura ring
  const danceAuraMat = new THREE.MeshBasicMaterial({
    color: '#e879f9',
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const danceAuraRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.45, 28), danceAuraMat);
  danceAuraRing.rotation.x = -Math.PI / 2;
  danceAuraRing.position.y = 0.09;
  danceAuraRing.visible = false;

  const contactShadow = createContactShadow(1.05, textures.contactShadow, 0.48);
  contactShadow.visible = includeShadow;

  root.add(bodyPivot, danceAuraRing, contactShadow);

  const setElementVisual = (stance: ElementStanceId) => {
    const cfg = ELEMENT_CONFIGS[stance];
    eyeMat.color.set(cfg.eyeHex);
    eyeMat.emissive.set(cfg.eyeHex);
    coreMat.color.set(cfg.secondaryHex);
    coreMat.emissive.set(cfg.colorHex);
    gearGlowMat.color.set(cfg.secondaryHex);
    gearGlowMat.emissive.set(cfg.colorHex);
    shieldMat.color.set(cfg.colorHex);
  };

  const setGearVisible = (visible: boolean) => {
    if (character === 'dante') {
      boardPivot.visible = visible;
    } else {
      const skates = gearGroup.userData.skates as THREE.Group[] | undefined;
      if (skates) {
        for (const s of skates) s.visible = visible;
      }
    }
  };

  return {
    character,
    root,
    bodyPivot,
    proceduralBody,
    externalModelSlot,
    gearGroup,
    boardPivot,
    leftBoot,
    rightBoot,
    leftArm,
    rightArm,
    cloakMesh,
    scarfOrRibbons,
    haloRing,
    gliderWing,
    danceAuraRing,
    danceAuraMat,
    contactShadow,
    eyeMat,
    coreMat,
    gearGlowMat,
    shieldMesh,
    shieldMat,
    setElementVisual,
    setGearVisible,
  };
}

/**
 * Builds lean, canon-accurate low-grade sculpted rigs for the 4 tournament squadmates:
 * - Wai (Water/Nanotech): Shaved head, poised silver-navy nanotech vest, cyan core strips.
 * - Earth Keyholder's Son (Earth/Blockchain): Sandstone-emerald vest, double-looped brass keyring on right wrist.
 * - Calex (Earth/Blockchain): Lean grinning flanker, charcoal-olive sleeveless vest, rattling brass ledger-chain at neck.
 * - Water Veteran Fighter (Water/Nanotech): Broad-shouldered older brawler, deep cobalt brigandine, banded knuckle gauntlets.
 */
export function buildSquadFollowerRig(
  id: SquadMemberId,
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
): SquadFollowerRig {
  const geo = getSharedSculptGeo();
  const root = new THREE.Group();
  root.name = `SquadFollower_${id}`;

  const bodyPivot = new THREE.Group();
  const proceduralBody = new THREE.Group();
  const externalModelSlot = new THREE.Group();
  externalModelSlot.visible = false;

  const isWater = id === 'wai' || id === 'water_veteran';
  const isBroad = id === 'water_veteran';

  const palette =
    id === 'wai'
      ? {
          outfit: '#1e334a',
          trim: '#94d9eb',
          accent: '#2dd4e8',
          skin: '#e6c3a5',
          boot: '#192230',
        }
      : id === 'keyholder_son'
        ? {
            outfit: '#455947',
            trim: '#d6b15c',
            accent: '#78c86e',
            skin: '#d9b08e',
            boot: '#2d2823',
          }
        : id === 'calex'
          ? {
              outfit: '#2f352e',
              trim: '#e0ae48',
              accent: '#e8b84b',
              skin: '#e7c1a0',
              boot: '#242120',
            }
          : {
              outfit: '#1d3659',
              trim: '#b8cbe0',
              accent: '#38bdf8',
              skin: '#d4a685',
              boot: '#192333',
            };

  const outfitMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: palette.outfit, roughness: 0.68, metalness: 0.16 }),
    painterly,
  );
  const trimMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: palette.trim, roughness: 0.28, metalness: 0.78 }),
    painterly,
  );
  const skinMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: palette.skin, roughness: 0.78, metalness: 0.02 }),
    painterly,
  );
  const bootMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: palette.boot, roughness: 0.56, metalness: 0.24 }),
    painterly,
  );
  const accentMat = new THREE.MeshStandardMaterial({
    color: palette.accent,
    emissive: palette.accent,
    emissiveIntensity: 1.7,
    roughness: 0.18,
    metalness: 0.3,
  });

  // Legs / Boots
  const leftBoot = new THREE.Group();
  const rightBoot = new THREE.Group();
  const lb = new THREE.Mesh(geo.bootLeg, bootMat);
  lb.castShadow = true;
  leftBoot.add(lb);
  leftBoot.position.set(isBroad ? -0.24 : -0.19, 0.34, 0);

  const rb = new THREE.Mesh(geo.bootLeg, bootMat);
  rb.castShadow = true;
  rightBoot.add(rb);
  rightBoot.position.set(isBroad ? 0.24 : 0.19, 0.34, 0);

  // Sculpted Torso
  const torso = new THREE.Mesh(isBroad ? geo.broadTorso : geo.maleTorso, outfitMat);
  torso.position.y = 0.66;
  torso.castShadow = true;

  // Arms
  const armX = isBroad ? 0.52 : 0.42;
  const leftArm = new THREE.Mesh(geo.armCapsule, id === 'calex' ? skinMat : outfitMat);
  leftArm.position.set(-armX, 1.46, 0);
  leftArm.rotation.z = 0.16;
  leftArm.castShadow = true;

  const rightArm = new THREE.Mesh(geo.armCapsule, id === 'calex' ? skinMat : outfitMat);
  rightArm.position.set(armX, 1.46, 0);
  rightArm.rotation.z = -0.16;
  rightArm.castShadow = true;

  // Head + Glowing Eyes
  const head = new THREE.Mesh(geo.sculptedHead, skinMat);
  head.position.y = isBroad ? 1.94 : 1.88;
  head.castShadow = true;

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.034, 0.032), accentMat);
  eyeL.position.set(-0.09, head.position.y - 0.02, -0.255);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.034, 0.032), accentMat);
  eyeR.position.set(0.09, head.position.y - 0.02, -0.255);

  // Chest Element Badge
  const core = new THREE.Mesh(
    isWater ? new THREE.OctahedronGeometry(0.11, 0) : new THREE.BoxGeometry(0.18, 0.18, 0.1),
    accentMat,
  );
  core.position.set(0, 1.32, isBroad ? -0.39 : -0.31);

  proceduralBody.add(leftBoot, rightBoot, torso, leftArm, rightArm, head, eyeL, eyeR, core);

  // Canon Signature Visual Props for each Squadmate!
  if (id === 'wai') {
    // Wai: Shaved head (clean silhouette), origami silver-cyan shoulder fins & sleek forearm wraps
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 6, 14), trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.6;
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.24), trimMat);
    finL.position.set(-0.36, 1.54, 0);
    finL.rotation.z = 0.28;
    const finR = finL.clone();
    finR.position.x = 0.36;
    finR.rotation.z = -0.28;
    proceduralBody.add(collar, finL, finR);
  } else if (id === 'keyholder_son') {
    // Earth Keyholder's Son: Short dark hair + canon double-looped brass keyring around right wrist!
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.295, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      new THREE.MeshStandardMaterial({ color: '#2b2520', roughness: 0.72 }),
    );
    hair.position.set(0, 1.92, 0.02);
    const loop1 = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.022, 6, 14), trimMat);
    loop1.rotation.x = Math.PI / 2;
    loop1.position.set(0, -0.36, 0);
    const loop2 = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 6, 14), trimMat);
    loop2.rotation.x = Math.PI / 2 + 0.22;
    loop2.position.set(0, -0.42, 0);
    const keyTag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.03), accentMat);
    keyTag.position.set(0.13, -0.46, 0);
    rightArm.add(loop1, loop2, keyTag);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.11, 10), trimMat);
    belt.position.y = 0.9;
    proceduralBody.add(hair, belt);
  } else if (id === 'calex') {
    // Calex: Tousled dark hair + rattling brass ledger-chain draped around his neck!
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.295, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshStandardMaterial({ color: '#262321', roughness: 0.68 }),
    );
    hair.position.set(0, 1.93, 0.02);
    const neckChain = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.042, 6, 12), trimMat);
    neckChain.rotation.x = Math.PI / 2 + 0.35;
    neckChain.position.set(0, 1.54, -0.05);
    const chainPendant = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.05), trimMat);
    chainPendant.position.set(0, 1.38, -0.29);
    const wrapL = new THREE.Mesh(geo.gauntletCuff, trimMat);
    wrapL.position.set(0, -0.34, 0);
    const wrapR = new THREE.Mesh(geo.gauntletCuff, trimMat);
    wrapR.position.set(0, -0.34, 0);
    leftArm.add(wrapL);
    rightArm.add(wrapR);
    proceduralBody.add(hair, neckChain, chainPendant);
  } else {
    // Water Veteran Fighter: Broad-shouldered older fighter, salt-and-pepper crop, heavy knuckle-wrap gauntlets
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.295, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
      new THREE.MeshStandardMaterial({ color: '#7a8494', roughness: 0.66 }),
    );
    hair.position.set(0, 1.98, 0.02);
    const pauldronL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.28), trimMat);
    pauldronL.position.set(-0.48, 1.56, 0);
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = 0.48;
    const fistL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), accentMat);
    fistL.position.set(0, -0.48, 0);
    const fistR = fistL.clone();
    leftArm.add(fistL);
    rightArm.add(fistR);
    proceduralBody.add(hair, pauldronL, pauldronR);
  }

  // Nation-matched kinetic traversal gear so crewmates ride, grind rails & wall-ride!
  // - Water Nation (Wai, Water Veteran): Luminous Kinetic Inline Skates
  // - Earth Nation (Keyholder's Son, Calex): Carved Stone-Edge Energy Skateboards
  const gearKind: 'skates' | 'skateboard' = isWater ? 'skates' : 'skateboard';
  const gearGroup = new THREE.Group();
  const boardPivot = new THREE.Group();
  const skateChassisList: THREE.Group[] = [];

  if (gearKind === 'skates') {
    const frameGeo = new THREE.BoxGeometry(0.085, 0.075, 0.68);
    const wheelGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8);
    wheelGeo.rotateZ(Math.PI / 2);

    const attachSkate = (boot: THREE.Group) => {
      const chassis = new THREE.Group();
      const frame = new THREE.Mesh(frameGeo, trimMat);
      frame.position.set(0, -0.22, -0.03);
      const heelJet = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.075, 0.12), accentMat);
      heelJet.position.set(0, -0.17, 0.31);
      chassis.add(frame, heelJet);
      for (const wz of [-0.24, -0.08, 0.08, 0.24]) {
        const w = new THREE.Mesh(wheelGeo, accentMat);
        w.position.set(0, -0.28, wz);
        chassis.add(w);
      }
      boot.add(chassis);
      skateChassisList.push(chassis);
    };
    attachSkate(leftBoot);
    attachSkate(rightBoot);
  } else {
    const deckMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#2b312d', roughness: 0.44, metalness: 0.45 }),
      painterly,
    );
    const deckMain = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 1.44), deckMat);
    const noseKick = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.28), deckMat);
    noseKick.position.set(0, 0.05, -0.78);
    noseKick.rotation.x = 0.32;
    const tailKick = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.28), deckMat);
    tailKick.position.set(0, 0.05, 0.78);
    tailKick.rotation.x = -0.32;
    const edgeL = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.042, 1.4), accentMat);
    edgeL.position.set(-0.255, 0, 0);
    const edgeR = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.042, 1.4), accentMat);
    edgeR.position.set(0.255, 0, 0);

    const wheelGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.065, 8);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.22, -0.46],
      [0.22, -0.46],
      [-0.22, 0.46],
      [0.22, 0.46],
    ]) {
      const w = new THREE.Mesh(wheelGeo, accentMat);
      w.position.set(wx, -0.09, wz);
      boardPivot.add(w);
    }
    const truckGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.42, 6);
    truckGeo.rotateZ(Math.PI / 2);
    const truckF = new THREE.Mesh(truckGeo, trimMat);
    truckF.position.set(0, -0.08, -0.46);
    const truckB = new THREE.Mesh(truckGeo, trimMat);
    truckB.position.set(0, -0.08, 0.46);

    boardPivot.add(deckMain, noseKick, tailKick, edgeL, edgeR, truckF, truckB);
    boardPivot.position.set(0, 0.16, 0);
    gearGroup.add(boardPivot);
  }

  const setGearVisible = (visible: boolean) => {
    if (gearKind === 'skateboard') {
      boardPivot.visible = visible;
    } else {
      for (const c of skateChassisList) c.visible = visible;
    }
  };

  bodyPivot.add(proceduralBody, externalModelSlot, gearGroup);
  const contactShadow = createContactShadow(isBroad ? 1.15 : 0.96, textures.contactShadow, 0.44);
  root.add(bodyPivot, contactShadow);

  return {
    id,
    gearKind,
    root,
    bodyPivot,
    proceduralBody,
    externalModelSlot,
    gearGroup,
    boardPivot,
    leftArm,
    rightArm,
    leftBoot,
    rightBoot,
    accentMat,
    contactShadow,
    setGearVisible,
  };
}
