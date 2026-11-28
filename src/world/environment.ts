import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STORY_STATES, StoryStateId } from '../canon/wiki';
import { PainterlyUniforms } from './painterly';
import { clamp, smoothstep } from './noise';

export class WorldEnvironment {
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly skyMesh: THREE.Mesh;
  public readonly fog: THREE.FogExp2;
  public readonly sunDir = new THREE.Vector3(0.45, 0.78, -0.42).normalize();
  public timeOfDay = 10.4; // Default: bright late-morning golden daylight
  public cycleRunning = false;
  public cavernMode = false;
  public storyState: StoryStateId = 's1_semifinals';

  private readonly skyUniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGroundColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uTime: { value: number };
    uNightAmount: { value: number };
  };

  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly _tmpColorA = new THREE.Color();
  private readonly _tmpColorB = new THREE.Color();
  private readonly _dayTop = new THREE.Color('#3b7bd5');
  private readonly _dayHorizon = new THREE.Color('#b8daf2');
  private readonly _sunsetTop = new THREE.Color('#384378');
  private readonly _sunsetHorizon = new THREE.Color('#f4a26e');
  private readonly _nightTop = new THREE.Color('#0c1328');
  private readonly _nightHorizon = new THREE.Color('#1d2b4d');
  private readonly _daySun = new THREE.Color('#fff1d4');
  private readonly _sunsetSun = new THREE.Color('#ff9d57');
  private readonly _moonSun = new THREE.Color('#9dc3f5');
  private readonly _dayGround = new THREE.Color('#4a5f50');
  private readonly _nightGround = new THREE.Color('#151d30');
  private readonly _dayShadowTint = new THREE.Color('#3c4a7d');
  private readonly _sunsetShadowTint = new THREE.Color('#5a3966');
  private readonly _nightShadowTint = new THREE.Color('#182442');

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    isSoftwareGl: boolean,
  ) {
    // Mandatory Studio PMREM RoomEnvironment for crisp metallic & architectural speculars
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = this.envRT.texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();

    // Horizon-matched atmospheric fog calibrated for 4x frontier vistas
    this.fog = new THREE.FogExp2('#b8daf2', 0.00044);
    scene.fog = this.fog;

    // Warm directional key light with player-tracking shadow frustum
    this.sunLight = new THREE.DirectionalLight('#fff1d4', 2.4);
    this.sunLight.castShadow = !isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const d = 135;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 480;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Cool sky / warm ground hemisphere fill
    this.hemiLight = new THREE.HemisphereLight('#a8d4ff', '#58624d', 0.95);
    scene.add(this.hemiLight);

    // Painterly procedural sky dome (gradient + stylized drifting clouds + sun/moon + stars)
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color('#3b7bd5') },
      uHorizonColor: { value: new THREE.Color('#b8daf2') },
      uGroundColor: { value: new THREE.Color('#8eb4cf') },
      uSunDir: { value: this.sunDir.clone() },
      uSunColor: { value: new THREE.Color('#fff4d8') },
      uTime: { value: 0 },
      uNightAmount: { value: 0 },
    };

    const skyGeo = new THREE.SphereGeometry(3200, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGroundColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uTime;
        uniform float uNightAmount;
        varying vec3 vDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float cloudFbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * vnoise(p);
            p = p * 2.04 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vDir);
          float h = dir.y;
          vec3 sky = h >= 0.0
            ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.58))
            : mix(uHorizonColor, uGroundColor, clamp(-h * 3.5, 0.0, 1.0));

          // Sun / Moon glow + soft disc
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          sky += uSunColor * pow(sunDot, 12.0) * 0.28;
          float disc = smoothstep(0.9965, 0.9985, sunDot);
          sky = mix(sky, uSunColor * 1.4, disc);

          // Painterly Ghibli cumulus cloud bands above horizon
          if (h > 0.03) {
            vec2 cloudUv = dir.xz / (h + 0.22) * 1.35 + vec2(uTime * 0.008, -uTime * 0.004);
            float n = cloudFbm(cloudUv);
            float cloudMask = smoothstep(0.52, 0.72, n) * smoothstep(0.03, 0.22, h);
            // Warm lit tops, cooler shaded bottoms
            vec3 cloudBase = mix(vec3(0.98, 0.97, 0.95), uSunColor, 0.25);
            vec3 cloudNight = vec3(0.18, 0.24, 0.38);
            vec3 cloudCol = mix(cloudBase, cloudNight, uNightAmount * 0.85);
            float rimLight = pow(sunDot, 4.0) * 0.35;
            sky = mix(sky, cloudCol + uSunColor * rimLight, cloudMask * 0.72);
          }

          // Twinkling night starfield
          if (uNightAmount > 0.05 && h > 0.08) {
            vec2 starUv = floor(dir.xz / (h + 0.35) * 130.0);
            float s = hash21(starUv);
            float star = step(0.994, s) * (0.65 + 0.35 * sin(uTime * 2.5 + s * 60.0));
            sky += vec3(0.88, 0.93, 1.0) * star * uNightAmount * smoothstep(0.08, 0.35, h);
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -10;
    scene.add(this.skyMesh);
  }

  public setTimeOfDay(hours: number): void {
    this.timeOfDay = ((hours % 24) + 24) % 24;
  }

  public setStoryState(state: StoryStateId): void {
    this.storyState = state;
    const info = STORY_STATES.find((s) => s.id === state);
    if (info) {
      this.setTimeOfDay(info.defaultTimeOfDay);
    }
  }

  public setCavernMode(inCavern: boolean): void {
    this.cavernMode = inCavern;
    this.skyMesh.visible = !inCavern;
  }

  public update(
    dt: number,
    elapsed: number,
    focusPos: THREE.Vector3,
    painterly: PainterlyUniforms,
    cavernPulse = 0,
    weatherMod?: {
      sunIntensityMul: number;
      hemiIntensityMul: number;
      fogDensityMul: number;
      tintWeight: number;
      sunTint: THREE.Color;
      fogTint: THREE.Color;
      rimTint: THREE.Color;
    },
    explosionFlash = 0,
  ): void {
    if (this.cycleRunning) {
      this.timeOfDay = (this.timeOfDay + dt * 0.32) % 24;
    }

    if (this.cavernMode) {
      this.skyMesh.visible = false;
      this.fog.color.set('#0a0717');
      this.fog.density = 0.0115;
      this.sunLight.intensity = 0.06;
      this.hemiLight.color.set('#371e68');
      this.hemiLight.groundColor.set('#081e2c');
      this.hemiLight.intensity = 0.55 + cavernPulse * 0.28;

      painterly.uRimColor.value.set('#b388ff');
      painterly.uShadowTint.value.set('#140d28');
      return;
    }

    this.skyMesh.visible = true;

    // Keep sky dome centered on camera/player
    this.skyMesh.position.copy(focusPos);
    this.skyUniforms.uTime.value = elapsed;

    // Sun orbital angle: 6:00 = sunrise (0), 12:00 = zenith (PI/2), 18:00 = sunset (PI)
    const sunAngle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(sunAngle);
    const horiz = Math.cos(sunAngle);

    // Light direction always stays above horizon (moon takes over seamlessly at night)
    const isNight = elev < -0.05;
    const activeElev = isNight ? Math.max(0.24, -elev * 0.75) : Math.max(0.12, elev);
    const activeHoriz = isNight ? -horiz : horiz;

    this.sunDir.set(activeHoriz * 0.82, activeElev, -0.45).normalize();
    this.skyUniforms.uSunDir.value.copy(this.sunDir);

    const dayFactor = smoothstep(-0.12, 0.28, elev);
    const sunsetBand = Math.exp(-Math.pow((elev - 0.04) / 0.22, 2));
    const nightFactor = 1 - dayFactor;
    this.skyUniforms.uNightAmount.value = nightFactor;

    const sunMul = weatherMod ? weatherMod.sunIntensityMul : 1.0;
    const hemiMul = weatherMod ? weatherMod.hemiIntensityMul : 1.0;
    const fogMul = weatherMod ? weatherMod.fogDensityMul : 1.0;
    const tintW = weatherMod ? weatherMod.tintWeight : 0;

    // Sky gradient colors modulated gently by regional weather mood
    this._tmpColorA.copy(this._nightTop).lerp(this._dayTop, dayFactor);
    this._tmpColorA.lerp(this._sunsetTop, sunsetBand * 0.72);
    if (weatherMod && tintW > 0.01) {
      this._tmpColorA.lerp(weatherMod.fogTint, tintW * 0.35);
    }
    this.skyUniforms.uTopColor.value.copy(this._tmpColorA);

    this._tmpColorB.copy(this._nightHorizon).lerp(this._dayHorizon, dayFactor);
    this._tmpColorB.lerp(this._sunsetHorizon, sunsetBand * 0.85);
    if (weatherMod && tintW > 0.01) {
      this._tmpColorB.lerp(weatherMod.fogTint, tintW * (0.55 + dayFactor * 0.25));
    }
    this.skyUniforms.uHorizonColor.value.copy(this._tmpColorB);
    this.skyUniforms.uGroundColor.value
      .copy(this._nightGround)
      .lerp(this._dayGround, dayFactor);

    // Story State atmospheric mood shift (Ashy aftermath in S2, tension in S3 Breach)
    let storySunMul = 1.0;
    let storyFogMul = 1.0;
    if (this.storyState === 's2_aftermath') {
      storySunMul = 0.84;
      storyFogMul = 1.24;
      this._tmpColorB.lerp(new THREE.Color('#c9bdb0'), 0.28);
    } else if (this.storyState === 's3_merkle_breach') {
      storySunMul = 0.88;
      storyFogMul = 1.18;
      this._tmpColorB.lerp(new THREE.Color('#1d383c'), 0.24);
    }

    // Match fog to horizon seamlessly & scale density dynamically for 4x frontier vistas
    this.fog.color.copy(this._tmpColorB);
    const baseFog = clamp(
      0.00038 + nightFactor * 0.00018 + sunsetBand * 0.00009,
      0.00034,
      0.00066,
    );
    this.fog.density = clamp(baseFog * fogMul * storyFogMul, 0.00028, 0.00145);

    // Sun / moon color & intensities dynamically driven by regional weather + fusion flash
    const lightColor = this.sunLight.color;
    lightColor.copy(this._moonSun).lerp(this._daySun, dayFactor);
    lightColor.lerp(this._sunsetSun, sunsetBand * 0.8);
    if (weatherMod && tintW > 0.01) {
      lightColor.lerp(weatherMod.sunTint, tintW * 0.55);
    }
    this.skyUniforms.uSunColor.value.copy(lightColor);

    const baseSunIntensity = 0.75 + dayFactor * 1.75 + sunsetBand * 0.3;
    this.sunLight.intensity = baseSunIntensity * sunMul * storySunMul + explosionFlash * 2.2;

    this.hemiLight.color.copy(this._tmpColorB).lerp(this._tmpColorA, 0.35);
    this.hemiLight.groundColor.copy(this._nightGround).lerp(this._dayGround, dayFactor);
    const baseHemiIntensity = 0.45 + dayFactor * 0.58;
    this.hemiLight.intensity = baseHemiIntensity * hemiMul + explosionFlash * 1.1;

    // Track player with directional shadow light (snapped to texel grid to prevent shadow swimming)
    const snap = 2.0;
    const tx = Math.round(focusPos.x / snap) * snap;
    const tz = Math.round(focusPos.z / snap) * snap;
    this.sunLight.target.position.set(tx, focusPos.y, tz);
    this.sunLight.position
      .copy(this.sunLight.target.position)
      .addScaledVector(this.sunDir, 150);

    // Sync painterly PBR shader uniforms with regional weather rim tint
    painterly.uSunDir.value.copy(this.sunDir);
    painterly.uRimColor.value.copy(lightColor);
    if (weatherMod && tintW > 0.01) {
      painterly.uRimColor.value.lerp(weatherMod.rimTint, tintW * 0.65);
    }
    painterly.uShadowTint.value
      .copy(this._nightShadowTint)
      .lerp(this._dayShadowTint, dayFactor)
      .lerp(this._sunsetShadowTint, sunsetBand * 0.65);
  }

  public dispose(): void {
    this.envRT.dispose();
    this.skyMesh.geometry.dispose();
    (this.skyMesh.material as THREE.Material).dispose();
  }
}
