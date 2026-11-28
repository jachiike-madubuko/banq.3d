import * as THREE from 'three';
import { WATER_LEVEL } from './terrain';

export class WorldWater {
  public readonly mesh: THREE.Mesh;
  public readonly uniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uCollectiveCenter: { value: THREE.Vector2 };
  };

  constructor() {
    this.uniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.45, 0.78, -0.42).normalize() },
      uSunColor: { value: new THREE.Color('#fff2d4') },
      uHorizonColor: { value: new THREE.Color('#b8daf2') },
      uCollectiveCenter: { value: new THREE.Vector2(-1150, 1150) },
    };

    const geo = new THREE.PlaneGeometry(9600, 9600, 180, 180);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vWave;

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w1 = sin(wp.x * 0.08 + uTime * 1.45) * cos(wp.z * 0.07 + uTime * 1.15);
          float w2 = sin((wp.x - wp.z) * 0.14 - uTime * 1.8) * 0.45;
          float wave = (w1 + w2) * 0.18;
          wp.y += wave;
          vWave = wave;
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uHorizonColor;
        uniform vec2 uCollectiveCenter;
        varying vec3 vWorldPos;
        varying float vWave;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float dCol = length(p - uCollectiveCenter);
          float nanoMask = 1.0 - smoothstep(255.0, 435.0, dCol);

          float c1 = noise(p * 0.12 + vec2(uTime * 0.22, -uTime * 0.18));
          float c2 = noise(p * 0.24 - vec2(uTime * 0.26, uTime * 0.15));
          float ripple = smoothstep(0.58, 0.86, c1 * 0.6 + c2 * 0.4);

          vec3 n = normalize(vec3(
            (c1 - 0.5) * 0.22,
            1.0,
            (c2 - 0.5) * 0.22
          ));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.2);

          vec3 oceanDeep = vec3(0.09, 0.32, 0.44);
          vec3 oceanShallow = vec3(0.18, 0.58, 0.66);
          vec3 nanoDeep = vec3(0.06, 0.44, 0.50);
          vec3 nanoGlow = vec3(0.24, 0.88, 0.82);

          vec3 baseCol = mix(oceanDeep, nanoDeep, nanoMask);
          vec3 surfaceCol = mix(baseCol, oceanShallow, ripple * 0.35 + vWave * 1.1);

          // Concentric nanite shimmer rings pulsing gently across 480m Nanobot Lake
          float ringWave = sin(dCol * 0.22 - uTime * 1.8) * 0.5 + 0.5;
          float nanoCircuit = pow(ringWave, 5.0) * nanoMask * (0.45 + 0.55 * ripple);
          surfaceCol += nanoGlow * nanoCircuit * 0.42;

          surfaceCol = mix(surfaceCol, uHorizonColor * 0.92, clamp(fresnel * 0.72, 0.0, 0.78));
          vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
          float spec = pow(max(dot(n, halfVec), 0.0), 96.0);
          surfaceCol += uSunColor * spec * 1.15;

          float camDist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(camDist * 0.00042, 2.0));
          surfaceCol = mix(surfaceCol, uHorizonColor, clamp(fogFactor, 0.0, 1.0));

          float alpha = mix(0.84, 0.94, fresnel);
          gl_FragColor = vec4(surfaceCol, alpha);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.y = WATER_LEVEL;
    this.mesh.renderOrder = 2;
    this.mesh.name = 'NanobotLakeAndOcean';
  }

  public update(
    elapsed: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    horizonColor: THREE.Color,
  ): void {
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uSunDir.value.copy(sunDir);
    this.uniforms.uSunColor.value.copy(sunColor);
    this.uniforms.uHorizonColor.value.copy(horizonColor);
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
