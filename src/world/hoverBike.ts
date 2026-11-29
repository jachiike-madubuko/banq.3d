import * as THREE from 'three';
import { applyPainterlyUplift, createContactShadow, PainterlyUniforms } from './painterly';
import { ProceduralTextures } from './textures';

export interface HoverBikeOptions {
  hullHex?: string;
  chassisHex?: string;
  trimHex?: string;
  accentHex?: string;
  includeLight?: boolean;
  castShadows?: boolean;
  scale?: number;
}

/**
 * Composite 11-Part BANQ Hover Bike
 * Built with distinct silhouette scales: sleek ivory-slate fuselage, twin cantilevered
 * front aero-forks, sculpted saddle & handlebars, holographic wind-visor, underside
 * grav-repulsor rings, and dynamic flaring twin rear ion thruster plumes.
 * Supports nation-tinted squadmate bikes and dark-chrome rival biker gang bikes at 60 FPS.
 */
export class HoverBikeMesh {
  public readonly root = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();
  public readonly seatAnchor = new THREE.Object3D();

  private readonly frontRepulsor: THREE.Mesh;
  private readonly rearRepulsor: THREE.Mesh;
  private readonly leftPlume: THREE.Mesh;
  private readonly rightPlume: THREE.Mesh;
  private readonly thrusterLight: THREE.PointLight | null;
  private readonly contactShadow: THREE.Mesh;

  constructor(
    textures: ProceduralTextures,
    painterly: PainterlyUniforms,
    options?: HoverBikeOptions,
  ) {
    this.root.name = 'BanqHoverBike';
    this.root.add(this.bodyPivot);

    const hullHex = options?.hullHex ?? '#ebe6dc';
    const chassisHex = options?.chassisHex ?? '#283140';
    const trimHex = options?.trimHex ?? '#e0ae4e';
    const accentHex = options?.accentHex ?? '#38bdf8';
    const castShadows = options?.castShadows ?? true;
    const includeLight = options?.includeLight ?? true;

    // Contrasting studio PBR + painterly materials
    const hullMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({
        color: hullHex,
        roughness: 0.28,
        metalness: 0.35,
      }),
      painterly,
    );

    const chassisMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({
        color: chassisHex,
        roughness: 0.56,
        metalness: 0.58,
      }),
      painterly,
    );

    const goldTrimMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({
        color: trimHex,
        roughness: 0.2,
        metalness: 0.88,
      }),
      painterly,
    );

    const saddleMat = applyPainterlyUplift(
      new THREE.MeshStandardMaterial({
        color: '#523428',
        roughness: 0.84,
        metalness: 0.05,
      }),
      painterly,
    );

    const visorMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.9,
      roughness: 0.12,
      metalness: 0.2,
      transparent: true,
      opacity: 0.82,
    });

    const repulsorMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 2.1,
      roughness: 0.1,
      metalness: 0.1,
    });

    const plumeMat = new THREE.MeshBasicMaterial({
      color: options?.accentHex ?? '#7eeeff',
      transparent: true,
      opacity: 0.74,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Bike faces -Z in local space (matching avatar forward)
    // 1. Primary dark structural spine keel
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 3.25), chassisMat);
    spine.position.set(0, 0.82, 0.08);
    spine.castShadow = castShadows;
    this.bodyPivot.add(spine);

    // 2. Sculpted upper aerodynamic fairing cowling
    const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.46, 1.55), hullMat);
    fairing.position.set(0, 1.08, -0.58);
    fairing.rotation.x = 0.12;
    fairing.castShadow = castShadows;
    this.bodyPivot.add(fairing);

    // 3 & 4. Twin cantilevered front aero-intake forks
    const forkGeo = new THREE.BoxGeometry(0.24, 0.28, 1.85);
    const leftFork = new THREE.Mesh(forkGeo, hullMat);
    leftFork.position.set(-0.46, 0.86, -1.35);
    leftFork.rotation.y = 0.06;
    leftFork.castShadow = castShadows;

    const rightFork = new THREE.Mesh(forkGeo, hullMat);
    rightFork.position.set(0.46, 0.86, -1.35);
    rightFork.rotation.y = -0.06;
    rightFork.castShadow = castShadows;
    this.bodyPivot.add(leftFork, rightFork);

    // 5. Gilded front nose trim & headlight bar
    const noseGold = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 0.24), goldTrimMat);
    noseGold.position.set(0, 0.94, -1.96);
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.11, 0.14), visorMat);
    headlight.position.set(0, 0.96, -2.08);
    this.bodyPivot.add(noseGold, headlight);

    // 6. Swept holographic windshield visor & handlebars
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.08), visorMat);
    visor.position.set(0, 1.44, -0.82);
    visor.rotation.x = -0.56;
    this.bodyPivot.add(visor);

    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.18, 8), chassisMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 1.38, -0.52);
    this.bodyPivot.add(handlebar);

    // 7. Sculpted leather saddle + rear tail cowl
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.24, 1.1), saddleMat);
    saddle.position.set(0, 1.1, 0.46);
    saddle.castShadow = castShadows;
    const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.34, 0.82), hullMat);
    tailCowl.position.set(0, 1.16, 1.28);
    tailCowl.rotation.x = -0.14;
    tailCowl.castShadow = castShadows;
    this.bodyPivot.add(saddle, tailCowl);

    // 8. Twin side stabilizer winglets
    const wingGeo = new THREE.BoxGeometry(0.55, 0.08, 1.05);
    const leftWing = new THREE.Mesh(wingGeo, goldTrimMat);
    leftWing.position.set(-0.68, 0.92, 0.72);
    leftWing.rotation.z = 0.26;
    const rightWing = new THREE.Mesh(wingGeo, goldTrimMat);
    rightWing.position.set(0.68, 0.92, 0.72);
    rightWing.rotation.z = -0.26;
    this.bodyPivot.add(leftWing, rightWing);

    // 9. Underside glowing grav-repulsor hover rings (front & rear)
    const repGeo = new THREE.TorusGeometry(0.42, 0.065, 8, 20);
    this.frontRepulsor = new THREE.Mesh(repGeo, repulsorMat);
    this.frontRepulsor.rotation.x = Math.PI / 2;
    this.frontRepulsor.position.set(0, 0.56, -1.25);

    this.rearRepulsor = new THREE.Mesh(repGeo, repulsorMat);
    this.rearRepulsor.rotation.x = Math.PI / 2;
    this.rearRepulsor.position.set(0, 0.56, 1.05);
    this.bodyPivot.add(this.frontRepulsor, this.rearRepulsor);

    // 10 & 11. Twin rear ion thruster bells + dynamic plasma plumes
    const bellGeo = new THREE.CylinderGeometry(0.16, 0.24, 0.48, 12);
    bellGeo.rotateX(Math.PI / 2);
    const leftBell = new THREE.Mesh(bellGeo, chassisMat);
    leftBell.position.set(-0.26, 0.92, 1.72);
    const rightBell = new THREE.Mesh(bellGeo, chassisMat);
    rightBell.position.set(0.26, 0.92, 1.72);
    this.bodyPivot.add(leftBell, rightBell);

    const plumeGeo = new THREE.ConeGeometry(0.18, 1.6, 10);
    plumeGeo.rotateX(Math.PI / 2);
    plumeGeo.translate(0, 0, 0.8);
    this.leftPlume = new THREE.Mesh(plumeGeo, plumeMat);
    this.leftPlume.position.set(-0.26, 0.92, 1.9);
    this.rightPlume = new THREE.Mesh(plumeGeo, plumeMat);
    this.rightPlume.position.set(0.26, 0.92, 1.9);
    this.bodyPivot.add(this.leftPlume, this.rightPlume);

    if (includeLight) {
      this.thrusterLight = new THREE.PointLight(accentHex, 7, 16, 1.8);
      this.thrusterLight.position.set(0, 0.8, 2.2);
      this.bodyPivot.add(this.thrusterLight);
    } else {
      this.thrusterLight = null;
    }

    // Rider seat anchor
    this.seatAnchor.position.set(0, 0.72, 0.36);
    this.bodyPivot.add(this.seatAnchor);

    // Ground contact shadow (fades gently when flying high)
    this.contactShadow = createContactShadow(2.15, textures.contactShadow, 0.45);
    this.root.add(this.contactShadow);

    if (options?.scale && options.scale !== 1) {
      this.root.scale.setScalar(options.scale);
    }
  }

  public updateVisuals(
    elapsed: number,
    speedRatio: number,
    boosting: boolean,
    altitudeAboveGround: number,
    mounted: boolean,
  ): void {
    // Gentle anti-grav hover bob
    const bobAmp = mounted ? 0.08 : 0.14;
    this.bodyPivot.position.y = Math.sin(elapsed * 3.4) * bobAmp;

    // Thruster plume flare scales with speed & boost
    const flicker = 0.88 + Math.sin(elapsed * 36) * 0.12;
    const plumeScaleZ = (mounted ? 0.45 + speedRatio * 1.45 + (boosting ? 1.1 : 0) : 0.22) * flicker;
    const plumeScaleXY = boosting ? 1.28 : 0.85 + speedRatio * 0.35;
    this.leftPlume.scale.set(plumeScaleXY, plumeScaleXY, plumeScaleZ);
    this.rightPlume.scale.set(plumeScaleXY, plumeScaleXY, plumeScaleZ);
    if (this.thrusterLight) {
      this.thrusterLight.intensity = mounted ? 6 + speedRatio * 10 + (boosting ? 14 : 0) : 3.5;
    }

    // Spin underside repulsors gently
    this.frontRepulsor.rotation.z = elapsed * (2.5 + speedRatio * 5);
    this.rearRepulsor.rotation.z = -elapsed * (2.5 + speedRatio * 5);

    // Fade contact shadow gracefully as bike flies upward into the sky
    const shadowFade = Math.max(0, 1 - altitudeAboveGround / 18);
    this.contactShadow.position.y = -Math.min(altitudeAboveGround, 18) + 0.06;
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.44 * shadowFade;
  }
}
