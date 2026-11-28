import * as THREE from 'three';
import { CharacterId, ELEMENT_CONFIGS, ElementStanceId } from './combatTypes';
import { applyPainterlyUplift, createContactShadow, PainterlyUniforms } from './painterly';
import { ProceduralTextures } from './textures';

export interface FighterRig {
  character: CharacterId;
  root: THREE.Group;
  bodyPivot: THREE.Group;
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

/**
 * Builds an articulated composite fighter rig for either:
 * - Dante: Crimson/obsidian Low Ward fighter with forearm cloth tape, spiky silver hair,
 *   dynamic eye color (amber -> blue), and glowing Energy Skateboard (Skate 3 style).
 * - Zeferra: High-collared grey/pearl Air heiress with lifting silver hair, floating halo,
 *   dynamic eye color (silver -> emerald), and Kinetic Inline Skates (JSRF style).
 */
export function buildFighterRig(
  character: CharacterId,
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  includeShadow = true,
): FighterRig {
  const root = new THREE.Group();
  root.name = character === 'dante' ? 'DanteFighterRig' : 'ZeferraFighterRig';

  const bodyPivot = new THREE.Group();
  const gearGroup = new THREE.Group();
  const boardPivot = new THREE.Group();
  const scarfOrRibbons = new THREE.Group();

  const defaultStance: ElementStanceId = character === 'dante' ? 'fire_ai' : 'air_quantum';
  const initCfg = ELEMENT_CONFIGS[defaultStance];

  const eyeMat = new THREE.MeshStandardMaterial({
    color: initCfg.eyeHex,
    emissive: initCfg.eyeHex,
    emissiveIntensity: 2.1,
    roughness: 0.15,
    metalness: 0.2,
  });

  const coreMat = new THREE.MeshStandardMaterial({
    color: initCfg.secondaryHex,
    emissive: initCfg.colorHex,
    emissiveIntensity: 1.85,
    roughness: 0.14,
    metalness: 0.25,
  });

  const gearGlowMat = new THREE.MeshStandardMaterial({
    color: initCfg.secondaryHex,
    emissive: initCfg.colorHex,
    emissiveIntensity: 1.7,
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
      new THREE.MeshStandardMaterial({ color: '#9e2228', roughness: 0.72, metalness: 0.08 }),
      painterly,
    );
    const tunicMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#1c222e', roughness: 0.76, metalness: 0.14 }),
      painterly,
    );
    const scarfMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#e85d2a', roughness: 0.65, metalness: 0.08 }),
      painterly,
    );
    const bootMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#242024', roughness: 0.52, metalness: 0.28 }),
      painterly,
    );
    const skinMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#f2d9c2', roughness: 0.78, metalness: 0.02 }),
      painterly,
    );
    const hairMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#edeef4', roughness: 0.55, metalness: 0.1 }),
      painterly,
    );
    const goldMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#f0bc4d', roughness: 0.22, metalness: 0.88 }),
      painterly,
    );
    const tapeMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#ece7dc', roughness: 0.88, metalness: 0.02 }),
      painterly,
    );

    // Boots
    const bootGeo = new THREE.CapsuleGeometry(0.15, 0.38, 4, 8);
    const lbMesh = new THREE.Mesh(bootGeo, bootMat);
    lbMesh.castShadow = true;
    leftBoot.add(lbMesh);
    leftBoot.position.set(-0.22, 0.33, 0);

    const rbMesh = new THREE.Mesh(bootGeo, bootMat);
    rbMesh.castShadow = true;
    rightBoot.add(rbMesh);
    rightBoot.position.set(0.22, 0.33, 0);

    // Arms (left forearm has Dante's canon white cloth tape wrapping over scar)
    const armGeo = new THREE.CapsuleGeometry(0.11, 0.46, 4, 8);
    armGeo.translate(0, -0.23, 0);
    leftArm = new THREE.Mesh(armGeo, coatMat);
    leftArm.position.set(-0.46, 1.42, 0);
    leftArm.rotation.z = 0.18;
    leftArm.castShadow = true;

    const forearmTape = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.12, 0.24, 10), tapeMat);
    forearmTape.position.set(0, -0.34, 0);
    leftArm.add(forearmTape);

    rightArm = new THREE.Mesh(armGeo, coatMat);
    rightArm.position.set(0.46, 1.42, 0);
    rightArm.rotation.z = -0.18;
    rightArm.castShadow = true;

    // Torso + Gold Pauldron + Crimson Coat
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.96, 10), tunicMat);
    torso.position.y = 1.04;
    torso.castShadow = true;

    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      goldMat,
    );
    pauldron.position.set(-0.43, 1.5, 0);
    pauldron.rotation.z = 0.42;
    pauldron.castShadow = true;

    cloakMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.37, 0.64, 0.92, 10, 1, false),
      coatMat,
    );
    cloakMesh.position.y = 1.12;
    cloakMesh.castShadow = true;

    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), coreMat);
    chestCore.position.set(0, 1.36, -0.35);

    const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), goldMat);
    buckle.rotation.x = Math.PI / 2;
    buckle.position.set(0, 0.96, -0.39);

    // Head + Spiky Silver Hair + Dynamic Element Eyes (Amber in Fire/AI, Blue in Water/Nano)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 12), skinMat);
    head.position.y = 1.82;
    head.castShadow = true;

    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.315, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat,
    );
    hairCap.position.set(0, 1.85, 0.02);

    const hairSpikes = new THREE.Group();
    hairSpikes.position.set(0, 1.96, 0.04);
    const spikeGeo = new THREE.ConeGeometry(0.12, 0.42, 6);
    const spikeDefs = [
      { pos: [0, 0.14, 0.05], rot: [-0.35, 0, 0] },
      { pos: [-0.18, 0.08, 0.08], rot: [-0.28, 0, 0.55] },
      { pos: [0.18, 0.08, 0.08], rot: [-0.28, 0, -0.55] },
      { pos: [0, 0.05, 0.24], rot: [-0.82, 0, 0] },
      { pos: [-0.15, -0.02, 0.2], rot: [-0.7, 0, 0.45] },
      { pos: [0.15, -0.02, 0.2], rot: [-0.7, 0, -0.45] },
      { pos: [0, 0.06, -0.18], rot: [0.5, 0, 0] },
    ];
    for (const sd of spikeDefs) {
      const sp = new THREE.Mesh(spikeGeo, hairMat);
      sp.position.set(sd.pos[0], sd.pos[1], sd.pos[2]);
      sp.rotation.set(sd.rot[0], sd.rot[1], sd.rot[2]);
      sp.castShadow = true;
      hairSpikes.add(sp);
    }

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.04), eyeMat);
    eyeL.position.set(-0.1, 1.82, -0.27);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.04), eyeMat);
    eyeR.position.set(0.1, 1.82, -0.27);

    // Scarf
    const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.095, 8, 16), scarfMat);
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.position.y = 1.54;

    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 1.12), scarfMat);
    scarfTail.position.set(0, 0, 0.52);
    scarfTail.castShadow = true;
    scarfOrRibbons.position.set(0, 1.44, 0.05);
    scarfOrRibbons.add(scarfTail);

    // Dante's Signature Gear: ENERGY SKATEBOARD (sculpted deck, upturned nose/tail, glowing edge trim & 4 energy wheels)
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

    // Trucks & 4 Glowing Kinetic Wheels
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

    bodyPivot.add(
      leftBoot,
      rightBoot,
      leftArm,
      rightArm,
      torso,
      pauldron,
      cloakMesh,
      chestCore,
      buckle,
      head,
      hairCap,
      hairSpikes,
      eyeL,
      eyeR,
      scarfRing,
      scarfOrRibbons,
      gearGroup,
    );
  } else {
    // ZEFERRA — High-collared grey heiress jacket, pearl skirt, lifting silver hair,
    // dynamic eye color (silver in Air/Quantum -> emerald in Earth/Blockchain),
    // and KINETIC INLINE SKATES (JSRF style) mounted directly on her boots!
    const jacketMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#4c566a', roughness: 0.64, metalness: 0.16 }),
      painterly,
    );
    const pearlMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#eef4fa', roughness: 0.62, metalness: 0.08 }),
      painterly,
    );
    const cobaltMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#1b355c', roughness: 0.72, metalness: 0.16 }),
      painterly,
    );
    const silverMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#c8d9eb', roughness: 0.22, metalness: 0.88 }),
      painterly,
    );
    const hairMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#dceeff', roughness: 0.46, metalness: 0.14 }),
      painterly,
    );
    const skinMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({ color: '#f3dfd0', roughness: 0.76, metalness: 0.02 }),
      painterly,
    );

    // Boots + Attached KINETIC INLINE SKATES (chassis + 4 luminous inline wheels per foot!)
    const bootGeo = new THREE.CapsuleGeometry(0.135, 0.4, 4, 8);
    const frameGeo = new THREE.BoxGeometry(0.09, 0.08, 0.72);
    const skateWheelGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.055, 10);
    skateWheelGeo.rotateZ(Math.PI / 2);

    const buildInlineBoot = (target: THREE.Group, xPos: number) => {
      const bootMesh = new THREE.Mesh(bootGeo, cobaltMat);
      bootMesh.position.y = 0.1;
      bootMesh.castShadow = true;
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.145, 0.12, 10), silverMat);
      cuff.position.y = 0.24;

      const skateChassis = new THREE.Group();
      skateChassis.name = 'KineticInlineSkate';
      const frame = new THREE.Mesh(frameGeo, silverMat);
      frame.position.set(0, -0.15, -0.04);
      const heelThruster = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.12), gearGlowMat);
      heelThruster.position.set(0, -0.1, 0.34);
      skateChassis.add(frame, heelThruster);

      for (const wz of [-0.28, -0.1, 0.08, 0.26]) {
        const w = new THREE.Mesh(skateWheelGeo, gearGlowMat);
        w.position.set(0, -0.22, wz);
        skateChassis.add(w);
      }

      target.add(bootMesh, cuff, skateChassis);
      target.position.set(xPos, 0.34, 0);
      return skateChassis;
    };

    const skateL = buildInlineBoot(leftBoot, -0.2);
    const skateR = buildInlineBoot(rightBoot, 0.2);
    // Keep track of skate frames for setGearVisible
    gearGroup.userData.skates = [skateL, skateR];

    // Layered pearl battle skirt + high-collared grey jacket torso
    cloakMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.64, 0.9, 12, 1, false),
      pearlMat,
    );
    cloakMesh.position.y = 0.88;
    cloakMesh.castShadow = true;

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.36, 0.78, 12), jacketMat);
    torso.position.y = 1.32;
    torso.castShadow = true;

    // Iconic High Collar (canon Zeferra grey jacket)
    const highCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.31, 0.29, 0.22, 12, 1, true),
      jacketMat,
    );
    highCollar.position.y = 1.66;

    const pauldronGeo = new THREE.SphereGeometry(0.2, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6);
    const leftPauldron = new THREE.Mesh(pauldronGeo, silverMat);
    leftPauldron.position.set(-0.42, 1.56, 0);
    leftPauldron.rotation.z = 0.35;
    const rightPauldron = new THREE.Mesh(pauldronGeo, silverMat);
    rightPauldron.position.set(0.42, 1.56, 0);
    rightPauldron.rotation.z = -0.35;

    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), coreMat);
    coreGem.position.set(0, 1.44, -0.32);

    const armGeo = new THREE.CapsuleGeometry(0.1, 0.48, 4, 8);
    armGeo.translate(0, -0.24, 0);
    leftArm = new THREE.Mesh(armGeo, jacketMat);
    leftArm.position.set(-0.44, 1.54, 0);
    leftArm.rotation.set(-0.18, 0, 0.24);
    leftArm.castShadow = true;

    rightArm = new THREE.Mesh(armGeo, jacketMat);
    rightArm.position.set(0.44, 1.54, 0);
    rightArm.rotation.set(-0.18, 0, -0.24);
    rightArm.castShadow = true;

    // Head + Lifting Air-Current Hair + Dynamic Element Eyes (Silver -> Emerald)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), skinMat);
    head.position.y = 1.92;
    head.castShadow = true;

    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.31, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
      hairMat,
    );
    hairCrown.position.set(0, 1.95, 0.03);

    const hairTail = new THREE.Mesh(new THREE.ConeGeometry(0.27, 1.18, 8), hairMat);
    hairTail.position.set(0, 1.46, 0.36);
    hairTail.rotation.x = 0.42;
    hairTail.castShadow = true;

    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 8, 20), silverMat);
    circlet.rotation.x = Math.PI / 2 - 0.14;
    circlet.position.set(0, 2.02, -0.02);

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.04), eyeMat);
    eyeL.position.set(-0.1, 1.91, -0.26);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.04), eyeMat);
    eyeR.position.set(0.1, 1.91, -0.26);

    // Twin flowing elemental ribbons
    const ribbonGeo = new THREE.BoxGeometry(0.13, 0.04, 1.3);
    ribbonGeo.translate(0, 0, 0.62);
    const ribbonL = new THREE.Mesh(ribbonGeo, coreMat);
    ribbonL.position.set(-0.32, 0, 0.12);
    const ribbonR = new THREE.Mesh(ribbonGeo, coreMat);
    ribbonR.position.set(0.32, 0, 0.12);
    scarfOrRibbons.position.set(0, 1.52, 0.04);
    scarfOrRibbons.add(ribbonL, ribbonR);

    // Floating atomic halo ring behind Zeferra
    haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.038, 10, 32), coreMat);
    haloRing.position.set(0, 1.66, 0.42);

    bodyPivot.add(
      leftBoot,
      rightBoot,
      cloakMesh,
      torso,
      highCollar,
      leftPauldron,
      rightPauldron,
      coreGem,
      leftArm,
      rightArm,
      head,
      hairCrown,
      hairTail,
      circlet,
      eyeL,
      eyeR,
      scarfOrRibbons,
      haloRing,
      gearGroup,
    );
  }

  // Deployable wind-glider wing (preserved for mid-air glide)
  const gliderWing = new THREE.Group();
  gliderWing.position.set(0, 1.92, 0.25);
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

  // Earth/Blockchain Bastion Shield / Invuln Bubble (toggled during combat skills)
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
