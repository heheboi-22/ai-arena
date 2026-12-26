import * as THREE from 'three';
import type { Atmosphere } from '../palette';
import { clamp } from '../util/math';

export interface SkyHandle {
  mesh: THREE.Mesh;
  update(atm: Atmosphere, elapsed: number, rain: number): void;
}

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uStars;
  uniform float uRain;
  uniform float uTime;
  varying vec3 vDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    // Wide vertical gradient so the downward-looking diorama view still
    // shows blue above and a warm horizon glow behind the island.
    float t = clamp((h + 0.8) / 1.1, 0.0, 1.0);
    vec3 col = mix(uBottom, uHorizon, smoothstep(0.0, 0.58, t));
    col = mix(col, uTop, smoothstep(0.44, 0.94, t));

    // Soft horizon band
    float band = exp(-abs(h + 0.05) * 7.0);
    col += uHorizon * band * 0.05;

    // Sun / moon disc + gentle halo
    vec3 sunDir = normalize(uSunDir);
    float sunDot = max(dot(dir, sunDir), 0.0);
    float dayDisc = smoothstep(0.9975, 0.9992, sunDot);
    float halo = pow(sunDot, 24.0) * 0.28 + pow(sunDot, 6.0) * 0.06;
    float above = smoothstep(-0.16, 0.05, sunDir.y);
    col += uSunColor * (dayDisc * 0.95 + halo) * above * (1.0 - uRain * 0.8);

    // Moon appears opposite the sun at night
    vec3 moonDir = -sunDir;
    float moonDot = max(dot(dir, moonDir), 0.0);
    float moonDisc = smoothstep(0.9985, 0.9994, moonDot);
    float moonHalo = pow(moonDot, 42.0) * 0.22;
    float night = smoothstep(0.08, -0.15, sunDir.y);
    col += vec3(0.88, 0.92, 1.0) * (moonDisc * 0.9 + moonHalo) * night * (1.0 - uRain * 0.85);

    // Procedural stars (fade out in rain and near the horizon)
    if (uStars > 0.01 && h > -0.28) {
      vec3 cell = floor(dir * 150.0);
      float n = hash(cell);
      float star = smoothstep(0.9945, 0.9995, n);
      float twinkle = 0.72 + 0.28 * sin(uTime * 1.6 + n * 120.0);
      col += vec3(0.92, 0.95, 1.0) * star * twinkle * uStars * smoothstep(-0.28, 0.12, h) * (1.0 - uRain);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function buildSky(): SkyHandle {
  const uniforms = {
    uTop: { value: new THREE.Color(0x6b9ac6) },
    uHorizon: { value: new THREE.Color(0xe9d3b8) },
    uBottom: { value: new THREE.Color(0xe8c9a5) },
    uSunDir: { value: new THREE.Vector3(0.5, 0.5, -0.7) },
    uSunColor: { value: new THREE.Color(0xffd7a0) },
    uStars: { value: 0 },
    uRain: { value: 0 },
    uTime: { value: 0 },
  };
  const geo = new THREE.SphereGeometry(95, 32, 24);
  const mat = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sky';
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  return {
    mesh,
    update(atm, elapsed, rain) {
      uniforms.uTop.value.copy(atm.skyTop);
      uniforms.uHorizon.value.copy(atm.skyHorizon);
      uniforms.uBottom.value.copy(atm.skyBottom);
      uniforms.uSunColor.value.copy(atm.sunColor);
      const elev = atm.sunElevation;
      const az = atm.sunAzimuth;
      uniforms.uSunDir.value.set(
        Math.cos(elev) * Math.cos(az),
        Math.sin(elev),
        Math.cos(elev) * Math.sin(az),
      ).normalize();
      uniforms.uStars.value = clamp(atm.stars, 0, 1);
      uniforms.uRain.value = clamp(rain, 0, 1);
      uniforms.uTime.value = elapsed;
    },
  };
}
