import * as THREE from 'three';
import { SEAM_ISLAND_CENTER, StoryStateId } from '../../canon/wiki';
import { ColliderRegistry } from '../colliders';
import { mulberry32 } from '../noise';
import { applyPainterlyUplift, createContactShadow, PainterlyUniforms } from '../painterly';
import {
  buildInstancedStreetLamps,
  buildRoadRibbonGeometry,
  createRoadMaterial,
  createStreetTexture,
  sampleRingPoints,
} from '../streets';
import { groundHeightAt } from '../terrain';
import { ProceduralTextures } from '../textures';

export interface RegionBuildResult {
  group: THREE.Group;
  landmark: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  setStoryState?: (state: StoryStateId) => void;
}

/**
 * Genesis Seam Island (-1050, 1050) — Distant Ocean Sanctuary
 * Moved far away from the four mainland nations into the outer turquoise sea.
 * Features the Twin Leaning Obelisks of Dante & Zephyra, suspended Hydrogen Fusion Hearth,
 * ocean-facing ceremonial piers, sanctuary cypress grove, and stone ring promenade.
 */
export function buildGenesisSeam(
  textures: ProceduralTextures,
  painterly: PainterlyUniforms,
  colliders: ColliderRegistry,
): RegionBuildResult {
  const [cx, cz] = SEAM_ISLAND_CENTER;
  const group = new THREE.Group();
  group.name = 'GenesisSeamIsland';

  const landmark = new THREE.Group();
  landmark.name = 'DanteZephyraMonument';

  const baseY = groundHeightAt(cx, cz);
  landmark.position.set(cx, baseY, cz);

  const plazaStone = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      map: textures.travertine,
      bumpMap: textures.stoneBump,
      bumpScale: 0.08,
      color: '#e5dac3',
      roughness: 0.82,
      metalness: 0.05,
    }),
    painterly,
  );

  const darkTrim = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#343b48',
      roughness: 0.45,
      metalness: 0.35,
    }),
    painterly,
  );

  const danteGold = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#e8a84a',
      emissive: '#9c4e12',
      emissiveIntensity: 0.42,
      roughness: 0.22,
      metalness: 0.88,
    }),
    painterly,
  );

  const zephyraAzure = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({
      color: '#8fd2f4',
      emissive: '#1e6e9e',
      emissiveIntensity: 0.46,
      roughness: 0.18,
      metalness: 0.82,
    }),
    painterly,
  );

  const fusionCoreMat = new THREE.MeshStandardMaterial({
    color: '#fff6de',
    emissive: '#ffdf9e',
    emissiveIntensity: 1.85,
    roughness: 0.1,
    metalness: 0.1,
  });

  // 1. Grand stepped circular island sanctuary plaza (r = 39m)
  const outerRing = new THREE.Mesh(new THREE.CylinderGeometry(36, 39, 1.8, 40), plazaStone);
  outerRing.position.y = -0.5;
  outerRing.receiveShadow = true;
  landmark.add(outerRing);

  const midRing = new THREE.Mesh(new THREE.CylinderGeometry(22, 23.8, 1.0, 36), darkTrim);
  midRing.position.y = 0.4;
  midRing.receiveShadow = true;
  landmark.add(midRing);

  const innerDais = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 13.8, 1.2, 28), plazaStone);
  innerDais.position.y = 0.95;
  innerDais.receiveShadow = true;
  innerDais.castShadow = true;
  landmark.add(innerDais);

  const inlayMat = danteGold.clone();
  inlayMat.polygonOffset = true;
  inlayMat.polygonOffsetFactor = -1;
  inlayMat.polygonOffsetUnits = -1;
  const compassRing = new THREE.Mesh(new THREE.RingGeometry(27.5, 28.6, 56), inlayMat);
  compassRing.rotation.x = -Math.PI / 2;
  compassRing.position.y = 0.46;
  landmark.add(compassRing);

  // 2. Monumental Twin Leaning Obelisks: Dante & Zephyra (28m tall)
  const buildObelisk = (accentMat: THREE.MeshStandardMaterial, sideSign: number) => {
    const ob = new THREE.Group();
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.6, 2.2, 6), darkTrim);
    ped.position.y = 1.1;
    ped.castShadow = true;
    ped.receiveShadow = true;
    ob.add(ped);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 2.25, 22.5, 6), plazaStone);
    shaft.position.y = 13.1;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    ob.add(shaft);

    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.52, 20.0, 0.9), accentMat);
    spine.position.set(-sideSign * 1.15, 13.4, 0);
    spine.castShadow = true;
    ob.add(spine);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.22, 10, 24), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 24.0;
    ob.add(collar);

    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0), accentMat);
    tip.scale.set(0.75, 1.9, 0.75);
    tip.position.y = 26.6;
    tip.castShadow = true;
    ob.add(tip);

    ob.position.set(sideSign * 8.6, 1.4, 0);
    ob.rotation.z = sideSign * 0.14;
    return ob;
  };

  landmark.add(buildObelisk(danteGold, -1));
  landmark.add(buildObelisk(zephyraAzure, 1));
  colliders.addCylinder(cx - 8.0, cz, 3.2, baseY, 27);
  colliders.addCylinder(cx + 8.0, cz, 3.2, baseY, 27);

  // 3. Central Suspended Hydrogen Fusion Hearth
  const fusionHub = new THREE.Group();
  fusionHub.position.set(0, 17.0, 0);

  const fusionCore = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 2), fusionCoreMat);
  fusionHub.add(fusionCore);

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.14, 12, 48), danteGold);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.14, 12, 48), zephyraAzure);
  ringB.rotation.x = Math.PI / 3;
  const ringC = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.1, 10, 48), danteGold);
  ringC.rotation.y = Math.PI / 4;
  fusionHub.add(ringA, ringB, ringC);

  const hearthLight = new THREE.PointLight('#ffe0a3', 38, 80, 1.4);
  fusionHub.add(hearthLight);
  landmark.add(fusionHub);

  // 4. Island Sanctuary Ring Promenade (r = 58m) + 4 Ocean-Facing Stone Piers & Lantern Beacons
  const roadTex = createStreetTexture('#5a606c', '#d8ccb2', '#f2c15a');
  const roadMat = createRoadMaterial(roadTex, '#a87c2a', 0.74, 0.12);

  const ringPts = sampleRingPoints(cx, cz, 58, 60);
  const islandRingRoad = new THREE.Mesh(
    buildRoadRibbonGeometry({ points: ringPts, width: 10, closed: true }),
    roadMat,
  );
  islandRingRoad.receiveShadow = true;
  group.add(islandRingRoad);

  const pierAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
  const lampPositions: Array<{ x: number; z: number }> = [];

  for (let i = 0; i < pierAngles.length; i++) {
    const a = pierAngles[i];
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);

    // Ceremonial island gate at r = 46m
    const gx = cx + cosA * 46;
    const gz = cz + sinA * 46;
    const gy = groundHeightAt(gx, gz);
    const gate = new THREE.Group();
    gate.position.set(gx, gy, gz);
    gate.rotation.y = -a + Math.PI / 2;

    const pGeo = new THREE.BoxGeometry(1.6, 9.5, 1.6);
    const lp = new THREE.Mesh(pGeo, plazaStone);
    lp.position.set(-6.0, 4.6, 0);
    lp.castShadow = true;
    const rp = new THREE.Mesh(pGeo, plazaStone);
    rp.position.set(6.0, 4.6, 0);
    rp.castShadow = true;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(14.8, 1.2, 2.0), darkTrim);
    lintel.position.set(0, 9.6, 0);
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.0, 0),
      i % 2 === 0 ? danteGold : zephyraAzure,
    );
    gem.position.set(0, 11.4, 0);
    gate.add(lp, rp, lintel, gem, createContactShadow(7.5, textures.contactShadow, 0.28));
    group.add(gate);

    // Ocean jetty extending out over the water at r = 112m
    const jx = cx + cosA * 108;
    const jz = cz + sinA * 108;
    const pier = new THREE.Group();
    pier.position.set(jx, 1.1, jz);
    pier.rotation.y = -a;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(36, 1.2, 7.2), plazaStone);
    deck.receiveShadow = true;
    deck.castShadow = true;
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.0, 8.5, 6), darkTrim);
    beacon.position.set(16.5, 4.5, 0);
    const lantern = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.15, 0),
      i % 2 === 0 ? danteGold : zephyraAzure,
    );
    lantern.position.set(16.5, 9.8, 0);
    pier.add(deck, beacon, lantern);
    group.add(pier);
  }

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    lampPositions.push({
      x: cx + Math.cos(a) * 65,
      z: cz + Math.sin(a) * 65,
    });
  }
  group.add(buildInstancedStreetLamps(lampPositions, '#3e4654', '#ffe29c', 6.8));

  // 5. Sanctuary Island Cypress Grove (InstancedMesh trunks + layered canopies)
  const rand = mulberry32(7712);
  const treeCount = 34;
  const trunkMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#5b4434', roughness: 0.9, metalness: 0.02 }),
    painterly,
  );
  const foliageMat = applyPainterlyUplift(
    new THREE.MeshStandardMaterial({ color: '#3b7358', roughness: 0.78, metalness: 0.04 }),
    painterly,
  );
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.28, 0.45, 4.2, 6),
    trunkMat,
    treeCount,
  );
  const crowns = new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.1, 8.4, 8),
    foliageMat,
    treeCount,
  );
  trunks.castShadow = true;
  crowns.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < treeCount; i++) {
    const a = (i / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const r = 70 + rand() * 24;
    const tx = cx + Math.cos(a) * r;
    const tz = cz + Math.sin(a) * r;
    const ty = groundHeightAt(tx, tz);
    const sc = 0.85 + rand() * 0.45;

    dummy.position.set(tx, ty + 2.0 * sc, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, ty + 6.4 * sc, tz);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);

    tint.setHSL(0.41 + (rand() - 0.5) * 0.05, 0.36, 0.32 + rand() * 0.12);
    crowns.setColorAt(i, tint);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  group.add(trunks, crowns);

  group.add(landmark);

  return {
    group,
    landmark,
    update: (_dt, elapsed) => {
      fusionHub.position.y = 17.0 + Math.sin(elapsed * 1.4) * 0.65;
      fusionCore.rotation.y = elapsed * 0.5;
      fusionCore.scale.setScalar(1 + Math.sin(elapsed * 2.4) * 0.06);
      ringA.rotation.x = elapsed * 0.65;
      ringA.rotation.y = elapsed * 0.42;
      ringB.rotation.y = -elapsed * 0.58;
      ringB.rotation.z = elapsed * 0.36;
      ringC.rotation.x = -elapsed * 0.32;
      ringC.rotation.z = -elapsed * 0.48;
    },
  };
}
