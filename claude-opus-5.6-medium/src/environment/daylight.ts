import {
  BackSide, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import type { Climate } from '../core/climate';
import { clamp, lerp, smoothstep } from '../core/math';

interface Key {
  hour: number;
  top: string; mid: string; low: string;
  key: string; keyPower: number;
  hemiSky: string; hemiGround: string; hemiPower: number;
  cloud: string;
  night: number;
}

const SUNRISE = 5.4, SUNSET = 19.5;

const NIGHT: Omit<Key, 'hour'> = {
  top: '#121a38', mid: '#22305c', low: '#3b4a78', key: '#a9bfff', keyPower: 1.25,
  hemiSky: '#7f98dc', hemiGround: '#4c4c78', hemiPower: 1.25, cloud: '#6476a6', night: 1,
};

/**
 * The day as a set of hand-tuned moods. The key light reaches zero exactly at
 * sunrise and sunset, which is where it silently swaps between sun and moon.
 */
const KEYS: Key[] = [
  { hour: 0, ...NIGHT },
  { hour: 4, ...NIGHT },
  { hour: SUNRISE, top: '#4a5a92', mid: '#b98aa0', low: '#e8b39f', key: '#ffb58c', keyPower: 0, hemiSky: '#b5a9d6', hemiGround: '#8a7180', hemiPower: 1.5, cloud: '#d9a9b4', night: 0.55 },
  { hour: 6.6, top: '#7ea3cf', mid: '#f2c3ad', low: '#fbe0bd', key: '#ffc08c', keyPower: 2.1, hemiSky: '#dccbe0', hemiGround: '#b0958a', hemiPower: 1.5, cloud: '#ffe0d0', night: 0.1 },
  { hour: 8.5, top: '#86bfdf', mid: '#c6e3e8', low: '#f2eedb', key: '#ffe4bd', keyPower: 2.9, hemiSky: '#d8ebf6', hemiGround: '#b8a68c', hemiPower: 1.55, cloud: '#fffaf0', night: 0 },
  { hour: 12, top: '#79bade', mid: '#b9e0ec', low: '#e4f1ea', key: '#fff4e0', keyPower: 3.3, hemiSky: '#dcf0ff', hemiGround: '#b8a88e', hemiPower: 1.6, cloud: '#ffffff', night: 0 },
  { hour: 16, top: '#7fb8d2', mid: '#c4dfdc', low: '#f3e7cd', key: '#ffe2b4', keyPower: 3.2, hemiSky: '#dbeaf0', hemiGround: '#bda88a', hemiPower: 1.5, cloud: '#fff8ea', night: 0 },
  { hour: 17.8, top: '#7d9fc6', mid: '#f2cba4', low: '#fbe1b6', key: '#ffbd78', keyPower: 3.0, hemiSky: '#e0cfd6', hemiGround: '#bd9a80', hemiPower: 1.4, cloud: '#ffe4c4', night: 0.05 },
  { hour: 18.8, top: '#5c68a6', mid: '#ee9b7d', low: '#fbc48f', key: '#ff8f55', keyPower: 2.3, hemiSky: '#c9a6bd', hemiGround: '#a87c78', hemiPower: 1.4, cloud: '#ffb596', night: 0.3 },
  { hour: SUNSET, top: '#3f4886', mid: '#b8708a', low: '#ec9f88', key: '#ff8a5c', keyPower: 0, hemiSky: '#a893c8', hemiGround: '#7d6480', hemiPower: 1.5, cloud: '#cf8f9f', night: 0.6 },
  { hour: 21, ...NIGHT },
  { hour: 24, ...NIGHT },
];

const COLOR_FIELDS = ['top', 'mid', 'low', 'key', 'hemiSky', 'hemiGround', 'cloud'] as const;
type ColorField = (typeof COLOR_FIELDS)[number];
const PARSED = KEYS.map((k) => ({
  ...k,
  colors: Object.fromEntries(COLOR_FIELDS.map((f) => [f, new Color(k[f])])) as Record<ColorField, Color>,
}));

const SHADOW_EXTENT = 7.6;

/** Sky, sun, moon and ambient light, all derived from the hour and the rain. */
export class Daylight {
  readonly group = new Group();
  /** Sky dome; kept centred on the camera. */
  readonly dome: Mesh;
  readonly mood = Object.fromEntries(COLOR_FIELDS.map((f) => [f, new Color()])) as Record<ColorField, Color>;
  /** 0 by day, 1 at night. */
  night = 0;

  private sun = new DirectionalLight('#fff', 1);
  private fill = new DirectionalLight('#fff', 0.4);
  private hemi = new HemisphereLight('#fff', '#fff', 1);
  private moon: Mesh;
  private moonMaterial = new MeshBasicMaterial({ color: '#fdf0cf', toneMapped: false, transparent: true });
  private direction = new Vector3();
  private grey = new Color();
  private storm = new Color();
  private uniforms = {
    uTop: { value: this.mood.top }, uMid: { value: this.mood.mid }, uLow: { value: this.mood.low },
    uGlow: { value: new Color() }, uSunDir: { value: this.direction }, uStars: { value: 0 }, uDisc: { value: 0 }, uTime: { value: 0 },
  };

  constructor(shadowSize: number) {
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(shadowSize);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.025;
    const camera = this.sun.shadow.camera;
    camera.left = camera.bottom = -SHADOW_EXTENT;
    camera.right = camera.top = SHADOW_EXTENT;
    camera.near = 4;
    camera.far = 34;
    // A weak bounce from below and in front keeps the rocky underside legible.
    this.fill.position.set(-3, -5, 9);
    this.group.add(this.sun, this.sun.target, this.fill, this.hemi);

    this.moon = new Mesh(new SphereGeometry(0.62, 28, 20), this.moonMaterial);
    this.group.add(this.moon);

    this.dome = new Mesh(
      new SphereGeometry(90, 32, 24),
      new ShaderMaterial({
        side: BackSide, depthWrite: false, depthTest: false, toneMapped: false, uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uTop, uMid, uLow, uGlow, uSunDir;
          uniform float uStars, uDisc, uTime;
          varying vec3 vDir;
          vec3 hash3(vec3 p) {
            p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
            return fract(sin(p) * 43758.5453);
          }
          void main() {
            vec3 d = normalize(vDir);
            // The diorama is viewed from above, so the gradient lives mostly below the horizon.
            vec3 sky = mix(uLow, uMid, smoothstep(-0.62, -0.24, d.y));
            sky = mix(sky, uTop, smoothstep(-0.28, 0.3, d.y));
            float s = max(dot(d, uSunDir), 0.0);
            sky += uGlow * (pow(s, 7.0) * 0.22 + pow(s, 60.0) * 0.35);
            sky = mix(sky, vec3(1.0, 0.95, 0.8), uDisc * smoothstep(0.9982, 0.9989, s));
            if (uStars > 0.01) {
              vec3 p = d * 42.0, id = floor(p), h = hash3(id);
              float dist = length(fract(p) - 0.25 - h * 0.5);
              float twinkle = 0.7 + 0.3 * sin(uTime * (0.6 + h.y * 1.4) + h.x * 40.0);
              float star = smoothstep(0.075, 0.0, dist) * step(0.68, h.z) * twinkle;
              sky += vec3(0.85, 0.9, 1.0) * star * uStars * smoothstep(-0.55, -0.1, d.y);
            }
            gl_FragColor = vec4(sky, 1.0);
            #include <colorspace_fragment>
            // Half-LSB dither hides banding in the long gradients.
            gl_FragColor.rgb += (hash3(vec3(gl_FragCoord.xy, 1.0)).x - 0.5) / 255.0;
          }`,
      }),
    );
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
  }

  update(climate: Climate): void {
    const { hour, rain } = climate;
    let i = 0;
    while (i < PARSED.length - 2 && hour >= PARSED[i + 1].hour) i++;
    const a = PARSED[i], b = PARSED[i + 1];
    const t = smoothstep(a.hour, b.hour, hour);
    for (const f of COLOR_FIELDS) this.mood[f].lerpColors(a.colors[f], b.colors[f], t);
    this.night = lerp(a.night, b.night, t);

    // Rain pulls the sky towards a slate grey of slightly lower brightness.
    for (const f of ['top', 'mid', 'low', 'cloud', 'hemiSky'] as const) {
      const c = this.mood[f];
      const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      const dim = f === 'cloud' ? 0.42 : f === 'hemiSky' ? 0.95 : 0.62;
      this.storm.setRGB(l * 0.86, l * 0.98, l * 1.18).multiplyScalar(dim);
      c.lerp(this.storm, rain * (f === 'hemiSky' ? 0.6 : 0.8));
    }

    const isDay = hour > SUNRISE && hour < SUNSET;
    if (isDay) {
      const arc = ((hour - SUNRISE) / (SUNSET - SUNRISE)) * Math.PI;
      this.direction.set(-Math.cos(arc), Math.sin(arc) * 0.95 + 0.1, 0.42 + 0.2 * Math.sin(arc)).normalize();
    } else {
      const progress = (((hour - SUNSET) + 24) % 24) / (24 - SUNSET + SUNRISE);
      this.direction.set(lerp(-0.75, 0.75, progress), 0.95, 0.12).normalize();
    }
    const power = lerp(a.keyPower, b.keyPower, t);
    this.sun.position.copy(this.direction).multiplyScalar(18);
    this.sun.color.copy(this.mood.key).lerp(this.grey.set('#c9d3e0'), rain * 0.65);
    this.sun.intensity = power * lerp(1, isDay ? 0.3 : 0.5, rain);
    this.sun.shadow.intensity = lerp(1, 0.55, rain);
    this.sun.shadow.radius = lerp(2.2, 6, rain);

    this.hemi.color.copy(this.mood.hemiSky);
    this.hemi.groundColor.copy(this.mood.hemiGround);
    this.hemi.intensity = lerp(a.hemiPower, b.hemiPower, t) * lerp(1, 0.95, rain);
    this.fill.color.copy(this.mood.low);
    this.fill.intensity = lerp(0.9, 0.8, this.night) * lerp(1, 0.7, rain);

    // The moon is a paper ornament that rises behind the island after dusk.
    const travel = clamp((((hour - 18.5) + 24) % 24) / 12.5);
    const height = Math.sin(travel * Math.PI);
    const visible = hour > 18.5 || hour < 7 ? smoothstep(0.02, 0.25, height) : 0;
    this.moon.position.set(lerp(-7.5, 9.5, travel), lerp(-3, 4.6, Math.pow(height, 0.6)), -10);
    this.moonMaterial.opacity = visible * lerp(1, 0.12, rain);
    this.moon.visible = this.moonMaterial.opacity > 0.01;

    this.uniforms.uGlow.value.copy(this.mood.key).multiplyScalar((isDay ? clamp(power / 2) : 0) * (1 - rain * 0.9));
    this.uniforms.uDisc.value = isDay ? clamp(power) * (1 - rain) : 0;
    this.uniforms.uStars.value = smoothstep(0.55, 1, this.night) * (1 - rain);
    this.uniforms.uTime.value = climate.reducedMotion ? 0 : climate.time;
  }
}
