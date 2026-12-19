import * as THREE from 'three';
import { createRng } from '../utils/math';
import type { EnvSample } from '../environment';

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const skyFragment = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunDir;
  uniform vec3 uSunTint;
  uniform vec3 uMoonDir;
  uniform vec3 uMoonColor;
  uniform float uSunGlow;
  uniform float uSunDisc;
  uniform float uMoonDisc;
  varying vec3 vDir;

  void main() {
    vec3 d = normalize(vDir);
    // The painted horizon sits a little below eye level: a "sea of clouds"
    // horizon that keeps the sky gradient and sunset inside the frame.
    float hv = d.y + 0.16;

    float up = pow(clamp(hv / 0.2, 0.0, 1.0), 0.82);
    float down = smoothstep(0.0, 0.44, max(-hv, 0.0));
    vec3 col = mix(uHorizon, uTop, up);
    col = mix(col, uBottom, down);

    // Luminous mist gathered along the horizon.
    float band = exp(-abs(hv) * 9.0);
    col += uHorizon * band * 0.11;

    float above = smoothstep(-0.045, 0.005, hv);

    // --- Sun -------------------------------------------------------------
    vec3 sunDir = normalize(uSunDir);
    float sd = dot(d, sunDir);
    float s = max(sd, 0.0);
    float disc = smoothstep(0.99945, 0.9998, sd) * uSunDisc * above;
    float halo = pow(s, 240.0) * 0.85 + pow(s, 26.0) * 0.36 + pow(s, 6.0) * 0.15;
    col += uSunTint * (halo * uSunGlow + disc * 2.6);
    float horizonGlow = pow(s, 4.0) * exp(-pow(max(hv, 0.0) * 6.6, 1.3)) * uSunGlow;
    col += uSunTint * horizonGlow * 0.34;

    // --- Crescent moon ---------------------------------------------------
    vec3 moonDir = normalize(uMoonDir);
    float md = dot(d, moonDir);
    float moon = smoothstep(0.9995, 0.9998, md);
    vec3 cutDir = normalize(moonDir + vec3(0.018, 0.016, -0.004));
    float cut = smoothstep(0.99938, 0.99968, dot(d, cutDir));
    float moonShape = moon * (1.0 - cut * 0.86);
    float moonHalo = pow(max(md, 0.0), 120.0) * 0.5 + pow(max(md, 0.0), 14.0) * 0.12;
    col += uMoonColor * (moonShape * 2.2 + moonHalo) * uMoonDisc * above;

    // Interleaved gradient noise keeps the large gradients band-free without
    // leaving a visible cross-hatch in the dark night sky.
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    col += (ign - 0.5) * (0.9 / 255.0);

    gl_FragColor = vec4(max(col, 0.0), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Gradient sky dome with painted sun, crescent moon and halo glow. */
export class SkyDome {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      uniforms: {
        uTop: { value: new THREE.Color('#6a9dd0') },
        uHorizon: { value: new THREE.Color('#f5d7ae') },
        uBottom: { value: new THREE.Color('#ecd0b0') },
        uSunDir: { value: new THREE.Vector3(0.5, 0.5, 0.5).normalize() },
        uSunTint: { value: new THREE.Color('#ffd08e') },
        uMoonDir: { value: new THREE.Vector3(0.24, 0.58, 0.78).normalize() },
        uMoonColor: { value: new THREE.Color('#b9c9ff') },
        uSunGlow: { value: 0.6 },
        uSunDisc: { value: 1 },
        uMoonDisc: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    const geo = new THREE.SphereGeometry(140, 36, 20);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'sky';
    this.mesh.renderOrder = -10;
    this.mesh.frustumCulled = false;
  }

  update(env: EnvSample): void {
    const u = this.material.uniforms;
    u.uTop.value.copy(env.skyTop);
    u.uHorizon.value.copy(env.skyHorizon);
    u.uBottom.value.copy(env.skyBottom);
    u.uSunDir.value.copy(env.skySunDir);
    u.uSunTint.value.copy(env.sunTint);
    u.uMoonDir.value.copy(env.skyMoonDir);
    u.uMoonColor.value.copy(env.moonColor);
    u.uSunGlow.value = env.sunGlow;
    u.uSunDisc.value = env.sunDisc;
    u.uMoonDisc.value = env.moonDisc;
  }
}

/** Two layers of simple point stars that fade in with the night. */
export class StarField {
  readonly group = new THREE.Group();
  private readonly mats: THREE.PointsMaterial[] = [];

  constructor() {
    this.group.name = 'stars';
    const rng = createRng(808);
    const layers: Array<{ count: number; yMin: number; yMax: number; size: number; tint: string }> = [
      { count: 560, yMin: 0.025, yMax: 1.0, size: 1.5, tint: '#fff1d6' },
      { count: 90, yMin: 0.06, yMax: 1.0, size: 2.45, tint: '#dfe8ff' },
    ];
    for (const layer of layers) {
      const positions: number[] = [];
      for (let i = 0; i < layer.count; i++) {
        const y = -0.68 + rng() * 1.42;
        const angle = rng() * Math.PI * 2;
        const rXZ = Math.sqrt(Math.max(0, 1 - y * y));
        const radius = 118 + rng() * 8;
        positions.push(Math.cos(angle) * rXZ * radius, y * radius, Math.sin(angle) * rXZ * radius);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        color: layer.tint,
        size: layer.size,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: true,
        fog: false,
        blending: THREE.AdditiveBlending,
      });
      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      points.renderOrder = -5;
      points.visible = true;
      this.group.add(points);
      this.mats.push(mat);
    }
  }

  update(alpha: number): void {
    const a = THREE.MathUtils.clamp(alpha, 0, 1);
    const show = a > 0.01;
    this.group.visible = show;
    for (const child of this.group.children) child.visible = show;
    for (const mat of this.mats) mat.opacity = a;
  }
}
