import * as THREE from 'three';
import { dotTexture } from '../scene/textures';
import { rng } from '../lib/mathx';

export interface Sky {
  group: THREE.Group;
  uniforms: {
    uTop: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uBottom: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSunGlow: { value: number };
    uMoonDir: { value: THREE.Vector3 };
    uMoonGlow: { value: number };
  };
  stars: THREE.PointsMaterial;
}

const vertexShader = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uBottom;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunGlow;
uniform vec3 uMoonDir;
uniform float uMoonGlow;
varying vec3 vWorld;

void main() {
  vec3 d = normalize(vWorld - cameraPosition);
  // The camera mostly looks down at the island, so most of the backdrop is the
  // "lower sky": a warm horizon band fading into open sky above and below.
  float up = smoothstep(-0.02, 0.6, d.y);
  float down = smoothstep(0.0, -0.7, d.y);
  vec3 col = mix(uHorizon, uTop, pow(up, 0.7));
  col = mix(col, uBottom, pow(down, 0.75));

  float s = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(s, 6.0) * 0.28 + pow(s, 48.0) * 0.35 + smoothstep(0.9993, 0.9997, s) * 0.8) * uSunGlow;

  float m = max(dot(d, uMoonDir), 0.0);
  col += vec3(0.86, 0.9, 1.0) * (smoothstep(0.99955, 0.9998, m) * 0.85 + pow(m, 90.0) * 0.12) * uMoonGlow;

  // A little dithering keeps the gradient from banding.
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  col += (n - 0.5) / 255.0;

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createSky(): Sky {
  const group = new THREE.Group();
  group.name = 'sky';

  const uniforms: Sky['uniforms'] = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uBottom: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color() },
    uSunGlow: { value: 1 },
    uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
    uMoonGlow: { value: 0 },
  };

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(90, 32, 20),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  group.add(dome);

  // Stars over the whole sphere — the camera can peek under the island.
  const rand = rng(3);
  const count = 540;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const u = rand() * 2 - 1;
    const yBias = u * 0.75 + 0.25 * Math.sign(u) * Math.abs(u);
    const theta = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - yBias * yBias);
    positions.set([Math.cos(theta) * r * 82, yBias * 82 + 5, Math.sin(theta) * r * 82], i * 3);
    const b = 0.55 + rand() * 0.45;
    c.setRGB(b, b, b * (0.94 + rand() * 0.12));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const stars = new THREE.PointsMaterial({
    size: 2.2,
    sizeAttenuation: false,
    map: dotTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const points = new THREE.Points(starGeo, stars);
  points.renderOrder = -9;
  points.frustumCulled = false;
  group.add(points);

  return { group, uniforms, stars };
}