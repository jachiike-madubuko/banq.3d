import * as THREE from 'three';

/**
 * Shared shader uniforms for the world-wide Ghibli/Genshin painterly PBR uplift.
 * Extending MeshStandardMaterial via onBeforeCompile preserves full PBR lighting,
 * shadows, and RoomEnvironment reflections while adding luminous sky-rim highlights
 * and cool painterly shadow color-tinting.
 */
export interface PainterlyUniforms {
  uPainterlyStrength: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uRimColor: { value: THREE.Color };
  uShadowTint: { value: THREE.Color };
}

export function createPainterlyUniforms(): PainterlyUniforms {
  return {
    uPainterlyStrength: { value: 1.0 },
    uSunDir: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() },
    uRimColor: { value: new THREE.Color('#fff2d2') },
    uShadowTint: { value: new THREE.Color('#35406b') },
  };
}

let shaderIdCounter = 0;

export function applyPainterlyUplift(
  material: THREE.MeshStandardMaterial,
  sharedUniforms: PainterlyUniforms,
  rimIntensity = 0.24,
): THREE.MeshStandardMaterial {
  const rimStr = rimIntensity.toFixed(3);
  const cacheKey = `banq_painterly_${rimStr}`;
  material.customProgramCacheKey = () => cacheKey;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPainterlyStrength = sharedUniforms.uPainterlyStrength;
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.uniforms.uRimColor = sharedUniforms.uRimColor;
    shader.uniforms.uShadowTint = sharedUniforms.uShadowTint;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBanqWorldNormal;
        varying vec3 vBanqWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 banqWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          banqWp = instanceMatrix * banqWp;
        #endif
        banqWp = modelMatrix * banqWp;
        vBanqWorldPos = banqWp.xyz;
        mat3 banqNMat = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          banqNMat = banqNMat * mat3(instanceMatrix);
        #endif
        vBanqWorldNormal = normalize(banqNMat * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uPainterlyStrength;
        uniform vec3 uSunDir;
        uniform vec3 uRimColor;
        uniform vec3 uShadowTint;
        varying vec3 vBanqWorldNormal;
        varying vec3 vBanqWorldPos;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `if (uPainterlyStrength > 0.01) {
          vec3 nW = normalize(vBanqWorldNormal);
          vec3 vW = normalize(cameraPosition - vBanqWorldPos);
          float ndl = dot(nW, normalize(uSunDir));
          // Soft Ghibli-style two-band daylight lift
          float sunBand = smoothstep(-0.18, 0.42, ndl);
          // Cool atmospheric indigo shadow tint instead of flat muddy grey
          vec3 tinted = mix(gl_FragColor.rgb * mix(vec3(1.0), uShadowTint * 1.55, 0.24), gl_FragColor.rgb * 1.08, sunBand);
          // Subtle sunlit rim highlight on grazing silhouettes
          float fresnel = pow(1.0 - max(dot(nW, vW), 0.0), 3.0);
          float rimMask = fresnel * smoothstep(-0.25, 0.65, ndl) * ${rimStr};
          tinted += uRimColor * rimMask;
          // Gentle painterly saturation boost
          float luma = dot(tinted, vec3(0.299, 0.587, 0.114));
          tinted = mix(vec3(luma), tinted, 1.12);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, tinted, uPainterlyStrength);
        }
        #include <dithering_fragment>`,
      );
  };

  material.userData.painterlyId = ++shaderIdCounter;
  return material;
}

/**
 * Create a soft contact shadow mesh placed flush at y = +0.03 above the ground
 * so composite structures and landmarks sit solidly anchored.
 */
export function createContactShadow(
  radius: number,
  texture: THREE.CanvasTexture,
  opacity = 0.46,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.04;
  mesh.renderOrder = 1;
  return mesh;
}
