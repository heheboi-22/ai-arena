import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { POND } from './island';
import { PALETTE } from './palette';
import { SUN_STRENGTH, type EnvState } from '../environment/lighting';
import type { WorldState } from '../state';
import type { WindField } from '../environment/wind';

const VERT = /* glsl */ `
  varying vec3 vWorld;
  varying vec2 vP;
  void main() {
    vP = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vWorld;
  varying vec2 vP;

  uniform float uTime;
  uniform float uRain;
  uniform float uWind;
  uniform float uDaylight;
  uniform float uSunPower;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uFogColor;
  uniform vec3 uLightPos;
  uniform vec3 uLightColor;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  // Expanding rings left by raindrops. Each grid cell owns one drop that re-falls on a
  // hashed schedule; neighbours are sampled so rings may cross cell borders freely.
  // Returns the surface slope in xy and the ring height in z (crest positive).
  vec3 rainRings(vec2 world, float scale, float speed) {
    vec2 g = world * scale;
    vec2 cell = floor(g);
    vec2 f = fract(g);
    vec2 grad = vec2(0.0);
    float height = 0.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        vec2 id = cell + o;
        float h1 = hash12(id);
        float h2 = hash12(id + 7.1);
        float h3 = hash12(id + 19.7);
        vec2 d = (f - o) - vec2(h1, h2);
        float r = length(d);
        float phase = fract(uTime * speed + h3);
        float radius = phase * 0.8;
        float fade = (1.0 - phase) * (1.0 - phase);
        // a crest with a trough just inside it, so each ring reads as a raised lip
        float dr = r - radius;
        float dt = r - radius + 0.07;
        float crest = exp(-pow(dr * 24.0, 2.0)) * fade;
        float trough = exp(-pow(dt * 20.0, 2.0)) * fade;
        float slope = -48.0 * dr * crest + 24.0 * dt * trough;
        grad += (d / max(r, 1e-4)) * slope;
        height += crest - 0.6 * trough;
      }
    }
    return vec3(grad, height);
  }

  void main() {
    vec2 p = vWorld.xz;
    float t = uTime * (0.6 + uWind * 0.9);
    float amp = 0.035 + 0.045 * uWind;

    // broad, lazy waves: three travelling sines, with their analytic slope
    vec2 grad;
    grad.x = cos(p.x * 4.0 + t * 1.1) * 2.0 + cos((p.x + p.y) * 7.0 + t * 1.6) * 1.75;
    grad.y = cos(p.y * 5.0 - t * 0.9) * 2.5 + cos((p.x + p.y) * 7.0 + t * 1.6) * 1.75;
    grad *= amp;

    // raindrops: two layers at different scales and rates
    vec3 dropsA = rainRings(p, 3.0, 1.3);
    vec3 dropsB = rainRings(p + 13.0, 4.7, 1.8);
    grad += (dropsA.xy * 0.05 + dropsB.xy * 0.035) * uRain;
    float rings = (dropsA.z * 0.6 + dropsB.z * 0.4) * uRain;

    vec3 n = normalize(vec3(-grad.x, 1.0, -grad.y));
    vec3 viewDir = normalize(cameraPosition - vWorld);
    float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);

    float shore = smoothstep(0.4, 1.05, length(vP));
    vec3 base = mix(uDeep, uShallow, shore * shore) * (0.3 + 0.7 * uDaylight);
    vec3 sky = mix(uSkyHorizon, uSkyTop, 0.45);
    vec3 col = mix(base, sky, clamp(0.1 + fresnel * 0.6, 0.0, 1.0));

    // sun (or moon) glitter
    vec3 h = normalize(uSunDir + viewDir);
    col += uSunColor * pow(max(dot(n, h), 0.0), 160.0) * uSunPower * 1.8;

    // amber glints from the house light
    vec3 toLight = uLightPos - vWorld;
    float dist = length(toLight);
    vec3 hl = normalize(toLight / dist + viewDir);
    col += uLightColor * pow(max(dot(n, hl), 0.0), 70.0) / (1.0 + dist * dist * 0.3);

    // pale lapping line where the water meets the bank
    float edge = smoothstep(0.94, 1.04, length(vP));
    col = mix(col, mix(uSkyHorizon, vec3(1.0), 0.5) * (0.35 + 0.65 * uDaylight), edge * 0.4);

    // rain rings catch the skylight on their crests and shade their troughs,
    // so they stay readable even when the sun itself is hidden by cloud
    col *= 1.0 + rings * 0.8;
    col += vec3(0.5, 0.6, 0.7) * max(rings, 0.0) * 0.05;

    float fog = smoothstep(uFogNear, uFogFar, distance(cameraPosition, vWorld));
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(col, 0.94);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * The pond surface. Ripples from rain are computed in the shader from the
 * shared rain blend, so no ripple objects are ever created or leaked.
 */
export class Pond {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;
  private readonly lightColor = new Color();

  constructor(lightPos: Vector3) {
    const geometry = buildSurface();
    this.material = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: true,
      uniforms: {
        uTime: { value: 0 },
        uRain: { value: 0 },
        uWind: { value: 0 },
        uDaylight: { value: 1 },
        uSunPower: { value: 1 },
        uFogNear: { value: 22 },
        uFogFar: { value: 70 },
        uSunDir: { value: new Vector3(0.5, 0.8, 0.3) },
        uSunColor: { value: new Color('#fff3dd') },
        uSkyTop: { value: new Color('#5d98cf') },
        uSkyHorizon: { value: new Color('#d6e6ef') },
        uDeep: { value: new Color(PALETTE.waterDeep) },
        uShallow: { value: new Color(PALETTE.waterShallow) },
        uFogColor: { value: new Color('#d6e6ef') },
        uLightPos: { value: lightPos },
        uLightColor: { value: this.lightColor },
      },
    });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.name = 'pond';
    this.mesh.renderOrder = 1;
  }

  update(t: number, state: WorldState, wind: WindField, env: EnvState, fogNear: number, fogFar: number, lightIntensity: number): void {
    const u = this.material.uniforms;
    u.uTime.value = t;
    u.uRain.value = state.rain;
    u.uWind.value = wind.strength;
    u.uDaylight.value = env.daylight;
    u.uSunPower.value = env.lightIntensity / SUN_STRENGTH;
    u.uSunDir.value.copy(env.lightDir);
    u.uSunColor.value.copy(env.lightColor);
    u.uSkyTop.value.copy(env.zenith);
    u.uSkyHorizon.value.copy(env.horizon);
    u.uFogColor.value.copy(env.fogColor);
    u.uFogNear.value = fogNear;
    u.uFogFar.value = fogFar;
    // the house light is a point light with decay 2; approximate its reach on the water
    this.lightColor.set(PALETTE.amber).multiplyScalar(lightIntensity * 0.12);
  }
}

/** Flat fan that follows the pond's shoreline isoline, with UVs in normalised ellipse space. */
function buildSurface(): BufferGeometry {
  const segments = 96;
  const positions = new Float32Array((segments + 2) * 3);
  const uvs = new Float32Array((segments + 2) * 2);
  const indices: number[] = [];

  positions[0] = POND.x;
  positions[1] = POND.level;
  positions[2] = POND.z;

  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    // scale the ellipse so the rim sits exactly on the pondDistance = 1.04 contour
    const wobble = 1 + 0.07 * Math.sin(a * 3 + 1.2) + 0.04 * Math.sin(a * 5 + 0.4);
    const k = 1.04 / wobble;
    const dx = Math.cos(a) * k;
    const dz = Math.sin(a) * k;
    const v = i + 1;
    positions[v * 3] = POND.x + dx * POND.rx;
    positions[v * 3 + 1] = POND.level;
    positions[v * 3 + 2] = POND.z + dz * POND.rz;
    uvs[v * 2] = dx;
    uvs[v * 2 + 1] = dz;
    if (i < segments) indices.push(0, v + 1, v);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
