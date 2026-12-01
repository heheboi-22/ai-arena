import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { EnvState } from './lighting';

const VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    // the dome is centred on the camera, so the local position is the view direction
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vDir;

  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uBelow;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uMoonDir;
  uniform float uSunGlow;
  uniform float uNight;
  uniform float uRain;
  uniform float uTime;

  float hash13(vec3 p3) {
    p3 = fract(p3 * 0.1031);
    p3 += dot(p3, p3.zyx + 31.32);
    return fract((p3.x + p3.y) * p3.z);
  }

  // Sparse points on a 3D lattice, sliced by the dome. Fades out below the horizon.
  vec3 stars(vec3 d) {
    vec3 p = d * 110.0;
    vec3 id = floor(p);
    vec3 f = fract(p) - 0.5;
    float h = hash13(id);
    float size = 0.05 + 0.1 * hash13(id + 7.0);
    float point = smoothstep(size, 0.0, length(f)) * step(0.9, h);
    float twinkle = 0.65 + 0.35 * sin(uTime * 1.7 + h * 60.0);
    float fade = smoothstep(-0.02, 0.25, d.y);
    return vec3(point * twinkle * fade * (0.6 + 0.4 * hash13(id + 3.0)));
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;

    vec3 col;
    if (h >= 0.0) {
      col = mix(uHorizon, uZenith, smoothstep(0.0, 0.6, h));
    } else {
      col = mix(uHorizon, uBelow, smoothstep(0.0, 0.6, -h));
    }

    // sun disc with a soft corona, swallowed by cloud when it rains
    float sd = max(dot(d, uSunDir), 0.0);
    float disc = smoothstep(0.9991, 0.9996, sd);
    float corona = pow(sd, 28.0) * 0.35 + pow(sd, 180.0) * 0.6;
    col += uSunColor * (disc * 1.8 + corona) * uSunGlow;

    // moon, only once the sun is gone
    float md = max(dot(d, uMoonDir), 0.0);
    float moonDisc = smoothstep(0.9988, 0.9994, md);
    float moonHalo = pow(md, 260.0) * 0.7;
    col += vec3(0.85, 0.9, 1.0) * (moonDisc * 1.1 + moonHalo) * uNight * (1.0 - uRain * 0.85);

    col += stars(d) * uNight * (1.0 - uRain * 0.95) * 0.9;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** A gradient dome with sun, moon and stars that follows the camera. */
export class SkyDome {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;

  constructor() {
    this.material = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: new Color('#5a97d0') },
        uHorizon: { value: new Color('#d3e5ef') },
        uBelow: { value: new Color('#9fb0bb') },
        uSunDir: { value: new Vector3(0, 1, 0) },
        uSunColor: { value: new Color('#fff4e0') },
        uMoonDir: { value: new Vector3(0, -1, 0) },
        uSunGlow: { value: 1 },
        uNight: { value: 0 },
        uRain: { value: 0 },
        uTime: { value: 0 },
      },
    });
    this.mesh = new Mesh(new SphereGeometry(150, 48, 32), this.material);
    this.mesh.name = 'sky';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
  }

  update(camera: { position: Vector3 }, env: EnvState, rain: number, time: number): void {
    this.mesh.position.copy(camera.position);
    const u = this.material.uniforms;
    (u.uZenith.value as Color).copy(env.zenith);
    (u.uHorizon.value as Color).copy(env.horizon);
    (u.uBelow.value as Color).copy(env.below);
    (u.uSunDir.value as Vector3).copy(env.sunDir);
    (u.uMoonDir.value as Vector3).copy(env.moonDir);
    (u.uSunColor.value as Color).copy(env.lightColor);
    u.uSunGlow.value = env.sunGlow;
    u.uNight.value = env.night * (1 - env.twilight * 0.5);
    u.uRain.value = rain;
    u.uTime.value = time;
  }
}
