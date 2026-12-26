import * as THREE from 'three';
import { POND, pondMetric, terrainHeight } from '../layout';
import { mulberry32 } from '../util/math';
import { createGlowTexture } from '../world/textures';

export interface FirefliesHandle {
  points: THREE.Points;
  update: (elapsed: number, night: number, rain: number, reducedMotion: boolean) => void;
}

export function createFireflies(): FirefliesHandle {
  const count = 32;
  const rng = mulberry32(6321);
  const basePos = new Float32Array(count * 3);
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    let x = 0, z = 0;
    for (let tries = 0; tries < 40; tries++) {
      const a = rng() * Math.PI * 2;
      const r = 3 + rng() * 5.5;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      if (pondMetric(x, z) > 1.2 && Math.hypot(x + 1.5, z + 1.65) > 2.8) break;
    }
    basePos[i * 3] = x;
    basePos[i * 3 + 1] = terrainHeight(x, z) + 0.55 + rng() * 1.35;
    basePos[i * 3 + 2] = z;
    positions[i * 3] = basePos[i * 3];
    positions[i * 3 + 1] = basePos[i * 3 + 1];
    positions[i * 3 + 2] = basePos[i * 3 + 2];
    phases[i] = rng() * Math.PI * 2;
  }
  void POND;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 16);

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: createGlowTexture() },
      uOpacity: { value: 0 },
      uSize: { value: 21 },
      uColor: { value: new THREE.Color('#d8ee76') },
    },
    vertexShader: /* glsl */ `
      uniform float uSize;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = uSize * (12.0 / max(4.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform vec3 uColor;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a;
        if (a < 0.01 || uOpacity < 0.005) discard;
        gl_FragColor = vec4(uColor * 1.4, a * uOpacity);
      }
    `,
  });

  const points = new THREE.Points(geo, material);
  points.visible = false;
  points.frustumCulled = false;

  return {
    points,
    update(elapsed, night, rain, reducedMotion) {
      const alpha = Math.max(0, (night - 0.25) / 0.75) * (1 - rain * 0.85);
      points.visible = alpha > 0.01;
      material.uniforms.uOpacity.value = alpha * 0.92;
      if (!points.visible || reducedMotion) return;
      for (let i = 0; i < count; i++) {
        const ph = phases[i];
        positions[i * 3] = basePos[i * 3] + Math.sin(elapsed * 0.55 + ph) * 0.55;
        positions[i * 3 + 1] = basePos[i * 3 + 1] + Math.sin(elapsed * 0.9 + ph * 1.7) * 0.28;
        positions[i * 3 + 2] = basePos[i * 3 + 2] + Math.cos(elapsed * 0.48 + ph) * 0.55;
      }
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    },
  };
}
