import * as THREE from 'three';
import { clamp, degToRad, smoothstep } from './utils/math';

/**
 * Time-of-day art direction. Every keyframe describes the full lighting and
 * palette mood; intermediate hours are interpolated, then a rain overlay is
 * blended on top using the smoothed rain amount.
 */

const COLOR_FIELDS = [
  'skyTop',
  'skyHorizon',
  'skyBottom',
  'sunTint',
  'sunColor',
  'moonColor',
  'hemiSky',
  'hemiGround',
  'fogColor',
  'waterDeep',
  'waterShallow',
  'cloudColor',
] as const;

const NUM_FIELDS = [
  'sunIntensity',
  'moonIntensity',
  'hemiIntensity',
  'exposure',
  'nightness',
  'stars',
  'sunGlow',
  'sunDisc',
  'fogDensity',
] as const;

type ColorField = (typeof COLOR_FIELDS)[number];
type NumField = (typeof NUM_FIELDS)[number];
type RawColors = Record<ColorField, string>;
type RawNums = Record<NumField, number>;
type RawKey = { h: number } & Partial<RawColors & RawNums>;

const NIGHT: RawColors & RawNums = {
  skyTop: '#09112b',
  skyHorizon: '#22356a',
  skyBottom: '#0f1a3a',
  sunTint: '#ff8a55',
  sunColor: '#ffd39a',
  moonColor: '#a9c0ff',
  hemiSky: '#6c82c8',
  hemiGround: '#39426c',
  fogColor: '#172247',
  waterDeep: '#11284a',
  waterShallow: '#285274',
  cloudColor: '#aab4d9',
  sunIntensity: 0,
  moonIntensity: 1.25,
  hemiIntensity: 0.62,
  exposure: 1.12,
  nightness: 1,
  stars: 1,
  sunGlow: 0,
  sunDisc: 0,
  fogDensity: 0.01,
};

const KEY_DEFS: RawKey[] = [
  { h: 0, ...NIGHT },
  { h: 3.8 },
  {
    h: 4.6,
    skyTop: '#152250',
    skyHorizon: '#3a4479',
    skyBottom: '#1c284f',
    hemiSky: '#6f82bf',
    hemiGround: '#3b416a',
    fogColor: '#283462',
    waterDeep: '#152b4f',
    waterShallow: '#33557b',
    cloudColor: '#a3aed3',
    moonIntensity: 1.15,
    hemiIntensity: 0.63,
    exposure: 1.11,
    nightness: 0.92,
    stars: 0.85,
  },
  {
    h: 5.4,
    skyTop: '#33497f',
    skyHorizon: '#cf8a93',
    skyBottom: '#5f6190',
    sunTint: '#ff9a72',
    hemiSky: '#d9a9a8',
    hemiGround: '#6b6078',
    fogColor: '#6e6688',
    waterDeep: '#243c64',
    waterShallow: '#857c9e',
    cloudColor: '#d5a8b4',
    moonIntensity: 0.55,
    hemiIntensity: 0.64,
    exposure: 1.09,
    nightness: 0.7,
    stars: 0.4,
    sunGlow: 0.28,
    sunDisc: 0.25,
  },
  {
    h: 6.15,
    skyTop: '#557cb6',
    skyHorizon: '#ffc292',
    skyBottom: '#9793bf',
    sunTint: '#ffb179',
    sunColor: '#ffc491',
    moonColor: '#b3c3ea',
    hemiSky: '#f0cdc2',
    hemiGround: '#8b7a7a',
    fogColor: '#ecc0ac',
    waterDeep: '#32567d',
    waterShallow: '#c69a94',
    cloudColor: '#ffd9c2',
    sunIntensity: 2.1,
    moonIntensity: 0.15,
    hemiIntensity: 0.8,
    exposure: 1.05,
    nightness: 0.32,
    stars: 0.08,
    sunGlow: 0.75,
    sunDisc: 1,
    fogDensity: 0.008,
  },
  {
    h: 7.4,
    skyTop: '#5f96d0',
    skyHorizon: '#f8e1c5',
    skyBottom: '#a5c2dc',
    sunTint: '#ffd5a4',
    sunColor: '#ffd7a6',
    hemiSky: '#d6e4f5',
    hemiGround: '#9da47e',
    fogColor: '#e3e6db',
    waterDeep: '#346f8b',
    waterShallow: '#74adb4',
    cloudColor: '#fff5e5',
    sunIntensity: 3.0,
    moonIntensity: 0,
    hemiIntensity: 0.84,
    exposure: 1.02,
    nightness: 0.06,
    stars: 0,
    sunGlow: 0.45,
    sunDisc: 1,
    fogDensity: 0.0065,
  },
  {
    h: 12.0,
    skyTop: '#4f92d2',
    skyHorizon: '#d8ecf3',
    skyBottom: '#9ec4e0',
    sunTint: '#fff2d8',
    sunColor: '#fff3de',
    hemiSky: '#cfe6fb',
    hemiGround: '#a3aa88',
    fogColor: '#d6e7e8',
    waterDeep: '#337590',
    waterShallow: '#6fb0bd',
    cloudColor: '#fffdf8',
    sunIntensity: 3.5,
    hemiIntensity: 0.92,
    exposure: 1.0,
    nightness: 0,
    stars: 0,
    sunGlow: 0.3,
    sunDisc: 1,
    fogDensity: 0.0055,
  },
  {
    h: 14.5,
    skyTop: '#5992ce',
    skyHorizon: '#eae3d1',
    skyBottom: '#a0bfda',
    sunTint: '#ffe6c0',
    sunColor: '#ffe6c2',
    hemiSky: '#d3e3f4',
    hemiGround: '#a6a683',
    fogColor: '#e0e3d8',
    waterDeep: '#35748f',
    waterShallow: '#77b3b9',
    cloudColor: '#fff9ee',
    sunIntensity: 3.35,
    hemiIntensity: 0.88,
    exposure: 1.02,
    sunGlow: 0.38,
    sunDisc: 1,
    fogDensity: 0.006,
  },
  {
    h: 16.0,
    skyTop: '#5287c4',
    skyHorizon: '#f8d3a3',
    skyBottom: '#9db6d2',
    sunTint: '#ffd08e',
    sunColor: '#ffd096',
    hemiSky: '#d6d8ea',
    hemiGround: '#b09d7c',
    fogColor: '#ecd9be',
    waterDeep: '#356f8b',
    waterShallow: '#7fadaf',
    cloudColor: '#fff0d8',
    sunIntensity: 3.35,
    hemiIntensity: 0.82,
    exposure: 1.04,
    nightness: 0.02,
    stars: 0,
    sunGlow: 0.6,
    fogDensity: 0.0068,
  },
  {
    h: 17.2,
    skyTop: '#4c74b3',
    skyHorizon: '#fbb987',
    skyBottom: '#a79dc5',
    sunTint: '#ffb26f',
    sunColor: '#ffb576',
    hemiSky: '#e5c3c0',
    hemiGround: '#978078',
    fogColor: '#f0be9c',
    waterDeep: '#336284',
    waterShallow: '#b79897',
    cloudColor: '#ffe2c6',
    sunIntensity: 3.05,
    hemiIntensity: 0.76,
    exposure: 1.04,
    nightness: 0.08,
    stars: 0,
    sunGlow: 0.78,
    fogDensity: 0.0075,
  },
  {
    h: 18.0,
    skyTop: '#42518d',
    skyHorizon: '#ffa767',
    skyBottom: '#8f7eae',
    sunTint: '#ff9a58',
    sunColor: '#ff9c5a',
    hemiSky: '#e7a896',
    hemiGround: '#7f6a78',
    fogColor: '#eaa07d',
    waterDeep: '#304f75',
    waterShallow: '#c18c85',
    cloudColor: '#ffc6a6',
    sunIntensity: 2.85,
    hemiIntensity: 0.8,
    exposure: 1.06,
    nightness: 0.2,
    stars: 0.06,
    sunGlow: 0.95,
    fogDensity: 0.008,
  },
  {
    h: 18.8,
    skyTop: '#283469',
    skyHorizon: '#b46d80',
    skyBottom: '#4c487a',
    sunTint: '#ff7c55',
    sunColor: '#ff8e62',
    hemiSky: '#8a82b5',
    hemiGround: '#4c4868',
    fogColor: '#564b78',
    waterDeep: '#1e345d',
    waterShallow: '#646692',
    cloudColor: '#bda6c3',
    sunIntensity: 0.7,
    moonIntensity: 0.5,
    hemiIntensity: 0.64,
    exposure: 1.08,
    nightness: 0.72,
    stars: 0.55,
    sunGlow: 0.5,
    sunDisc: 0.35,
    fogDensity: 0.0092,
  },
  {
    h: 19.6,
    skyTop: '#13204d',
    skyHorizon: '#3e4a82',
    skyBottom: '#18264e',
    hemiSky: '#7084c3',
    hemiGround: '#3b426c',
    fogColor: '#2a3665',
    waterDeep: '#162c51',
    waterShallow: '#38587c',
    cloudColor: '#a8b1d5',
    sunIntensity: 0.1,
    moonIntensity: 1.0,
    hemiIntensity: 0.62,
    exposure: 1.1,
    nightness: 0.92,
    stars: 0.88,
    sunGlow: 0.15,
    sunDisc: 0.06,
    fogDensity: 0.0098,
  },
  { h: 20.5, ...NIGHT },
];

interface ParsedKey {
  h: number;
  colors: Record<ColorField, THREE.Color>;
  nums: Record<NumField, number>;
}

function buildKeys(defs: RawKey[]): ParsedKey[] {
  let running: RawColors & RawNums = { ...NIGHT };
  return defs.map((def) => {
    running = { ...running, ...def };
    const colors = {} as Record<ColorField, THREE.Color>;
    const nums = {} as Record<NumField, number>;
    for (const f of COLOR_FIELDS) colors[f] = new THREE.Color(running[f]);
    for (const f of NUM_FIELDS) nums[f] = running[f];
    return { h: def.h, colors, nums };
  });
}

const KEYS = buildKeys(KEY_DEFS);

// Rain overlay targets (day / night), blended by nightness then by rain amount.
const RAIN = {
  skyTopDay: new THREE.Color('#566a80'),
  skyTopNight: new THREE.Color('#0d1424'),
  skyHorizonDay: new THREE.Color('#9eacb8'),
  skyHorizonNight: new THREE.Color('#1b2538'),
  skyBottomDay: new THREE.Color('#74879a'),
  skyBottomNight: new THREE.Color('#0d1628'),
  hemiSkyDay: new THREE.Color('#b5c4d2'),
  hemiSkyNight: new THREE.Color('#4e5d85'),
  hemiGroundDay: new THREE.Color('#6f766b'),
  hemiGroundNight: new THREE.Color('#252b40'),
  waterDeepDay: new THREE.Color('#33546b'),
  waterDeepNight: new THREE.Color('#0d1f38'),
  waterShallowDay: new THREE.Color('#6c8b98'),
  waterShallowNight: new THREE.Color('#27425f'),
  cloudDay: new THREE.Color('#8794a3'),
  cloudNight: new THREE.Color('#4e5a76'),
  sunColor: new THREE.Color('#dfe7ea'),
  keyNeutral: new THREE.Color('#c9d3dc'),
  moonDay: new THREE.Color('#a7bdff'),
  moonNight: new THREE.Color('#93a6d6'),
  rainDay: new THREE.Color('#dceaf6'),
  rainNight: new THREE.Color('#8ea6cf'),
};

export interface EnvSample {
  hour: number;
  rain: number;
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  skyBottom: THREE.Color;
  sunTint: THREE.Color;
  /** Direction of the shadow-casting key light (optimised for modelling). */
  sunDir: THREE.Vector3;
  /** Painterly direction of the sun disc / glow in the sky backdrop. */
  skySunDir: THREE.Vector3;
  sunGlow: number;
  sunDisc: number;
  /** Direction of the cool moon key light. */
  moonDir: THREE.Vector3;
  /** Direction of the painted crescent moon. */
  skyMoonDir: THREE.Vector3;
  moonColor: THREE.Color;
  moonDisc: number;
  keyDir: THREE.Vector3;
  keyColor: THREE.Color;
  keyIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  fogColor: THREE.Color;
  fogDensity: number;
  exposure: number;
  nightness: number;
  starsAlpha: number;
  waterDeep: THREE.Color;
  waterShallow: THREE.Color;
  waterSpec: number;
  cloudColor: THREE.Color;
  smokeColor: THREE.Color;
  rainColor: THREE.Color;
}

export function createEnvSample(): EnvSample {
  return {
    hour: 16,
    rain: 0,
    skyTop: new THREE.Color(),
    skyHorizon: new THREE.Color(),
    skyBottom: new THREE.Color(),
    sunTint: new THREE.Color(),
    sunDir: new THREE.Vector3(),
    skySunDir: new THREE.Vector3(),
    sunGlow: 0,
    sunDisc: 0,
    moonDir: new THREE.Vector3(0.6, 0.62, 0.5).normalize(),
    skyMoonDir: new THREE.Vector3(-0.5248, -0.0954, -0.8563).normalize(),
    moonColor: new THREE.Color(),
    moonDisc: 0,
    keyDir: new THREE.Vector3(0, 1, 0),
    keyColor: new THREE.Color(),
    keyIntensity: 0,
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    hemiIntensity: 0,
    fogColor: new THREE.Color(),
    fogDensity: 0,
    exposure: 1,
    nightness: 0,
    starsAlpha: 0,
    waterDeep: new THREE.Color(),
    waterShallow: new THREE.Color(),
    waterSpec: 1,
    cloudColor: new THREE.Color(),
    smokeColor: new THREE.Color(),
    rainColor: new THREE.Color(),
  };
}

// Module-level scratch objects (no per-frame allocations).
const raw = {
  colors: {} as Record<ColorField, THREE.Color>,
  nums: {} as Record<NumField, number>,
};
for (const f of COLOR_FIELDS) raw.colors[f] = new THREE.Color();
const tmpA = new THREE.Color();
const tmpB = new THREE.Color();
const tmpC = new THREE.Color();

/**
 * The shadow-casting sun travels across the right-hand sky so its shadows
 * rake visibly across the lawn from the opening three-quarter view.
 */
export function getSunLightDirection(hour: number, out: THREE.Vector3): THREE.Vector3 {
  const rawSin = Math.sin((Math.PI * (hour - 6)) / 12);
  // Keep the key light a little above the horizon around sunset so the
  // low golden light keeps modelling the island instead of going flat.
  const elevDeg = rawSin >= 0 ? 8 + 57 * rawSin : 8 + 57 * rawSin * 0.55;
  const elevation = degToRad(elevDeg);
  const dayT = clamp((hour - 6) / 12, -0.2, 1.2);
  const azimuth = degToRad(30 + 54 * dayT);
  const cosE = Math.cos(elevation);
  return out.set(cosE * Math.sin(azimuth), Math.sin(elevation), cosE * Math.cos(azimuth));
}

/**
 * Painted sun position. The backdrop uses a "sea of clouds" horizon slightly
 * below eye level so the sky gradient and the low sunset stay in frame.
 */
export const SKY_HORIZON_SHIFT = -0.16;

export function getSkySunDirection(hour: number, out: THREE.Vector3): THREE.Vector3 {
  const rawSin = Math.sin((Math.PI * (hour - 6)) / 12);
  const dayT = clamp((hour - 6) / 12, -0.1, 1.1);
  // Azimuth of a point in the backdrop behind the island: it drifts from
  // left of the opening view (sunrise) to just right of centre (sunset).
  const beta = degToRad(58 - 32 * dayT);
  const y = clamp(SKY_HORIZON_SHIFT + 0.42 * rawSin, -0.62, 0.5);
  const c = Math.sqrt(Math.max(0.0001, 1 - y * y));
  return out.set(-c * Math.sin(beta), y, -c * Math.cos(beta));
}

function pickWeightedColor(a: THREE.Color, b: THREE.Color, wA: number, wB: number, out: THREE.Color): THREE.Color {
  const sum = wA + wB;
  if (sum <= 1e-5) return out.copy(a);
  return out.copy(a).multiplyScalar(wA / sum).add(tmpC.copy(b).multiplyScalar(wB / sum));
}

export function sampleEnvironment(hour: number, rain: number, out: EnvSample): EnvSample {
  const h = ((hour % 24) + 24) % 24;
  const rainT = clamp(rain, 0, 1);

  // Locate the surrounding keyframes (wrapping past the last key to the first).
  let a = KEYS[0];
  let b = KEYS[1];
  let span = 1;
  let t = 0;
  const last = KEYS[KEYS.length - 1];
  if (h >= last.h) {
    a = last;
    b = KEYS[0];
    span = 24 + b.h - a.h;
    t = (h - a.h) / span;
  } else {
    for (let i = 0; i < KEYS.length - 1; i++) {
      if (h >= KEYS[i].h && h < KEYS[i + 1].h) {
        a = KEYS[i];
        b = KEYS[i + 1];
        span = b.h - a.h;
        t = (h - a.h) / span;
        break;
      }
    }
  }
  const w = smoothstep(0, 1, t);

  for (const f of COLOR_FIELDS) raw.colors[f].copy(a.colors[f]).lerp(b.colors[f], w);
  for (const f of NUM_FIELDS) raw.nums[f] = a.nums[f] + (b.nums[f] - a.nums[f]) * w;

  out.hour = h;
  out.rain = rainT;
  const night = raw.nums.nightness;
  out.nightness = night;

  // Base sky / world colours.
  out.skyTop.copy(raw.colors.skyTop);
  out.skyHorizon.copy(raw.colors.skyHorizon);
  out.skyBottom.copy(raw.colors.skyBottom);
  out.sunTint.copy(raw.colors.sunTint);
  out.hemiSky.copy(raw.colors.hemiSky);
  out.hemiGround.copy(raw.colors.hemiGround);
  out.fogColor.copy(raw.colors.fogColor);
  out.waterDeep.copy(raw.colors.waterDeep);
  out.waterShallow.copy(raw.colors.waterShallow);
  out.cloudColor.copy(raw.colors.cloudColor);

  // Geometry of the lights.
  const rawSin = Math.sin((Math.PI * (h - 6)) / 12);
  getSunLightDirection(h, out.sunDir);
  getSkySunDirection(h, out.skySunDir);
  const sunAlt = smoothstep(-0.2, 0.06, rawSin);
  const moonAlt = smoothstep(0.02, 0.16, -rawSin);

  const sunIntensity = raw.nums.sunIntensity;
  const moonIntensity = raw.nums.moonIntensity;

  // Rain overlay. Targets themselves depend on how dark the hour is.
  if (rainT > 0.0001) {
    tmpA.copy(RAIN.skyTopDay).lerp(RAIN.skyTopNight, night);
    out.skyTop.lerp(tmpA, rainT * 0.92);
    tmpA.copy(RAIN.skyHorizonDay).lerp(RAIN.skyHorizonNight, night);
    out.skyHorizon.lerp(tmpA, rainT * 0.9);
    tmpA.copy(RAIN.skyBottomDay).lerp(RAIN.skyBottomNight, night);
    out.skyBottom.lerp(tmpA, rainT * 0.9);

    tmpA.copy(RAIN.hemiSkyDay).lerp(RAIN.hemiSkyNight, night);
    out.hemiSky.lerp(tmpA, rainT * 0.85);
    tmpA.copy(RAIN.hemiGroundDay).lerp(RAIN.hemiGroundNight, night);
    out.hemiGround.lerp(tmpA, rainT * 0.85);

    tmpA.copy(RAIN.waterDeepDay).lerp(RAIN.waterDeepNight, night);
    out.waterDeep.lerp(tmpA, rainT * 0.85);
    tmpA.copy(RAIN.waterShallowDay).lerp(RAIN.waterShallowNight, night);
    out.waterShallow.lerp(tmpA, rainT * 0.85);

    tmpA.copy(RAIN.cloudDay).lerp(RAIN.cloudNight, night);
    out.cloudColor.lerp(tmpA, rainT * 0.88);

    out.fogColor.lerp(out.skyHorizon, rainT * 0.55);
    out.sunTint.lerp(out.skyHorizon, rainT * 0.5);
  }

  const sunColor = raw.colors.sunColor;
  const moonColor = raw.colors.moonColor;

  // Key (shadow-casting) light blends between sun and moon through twilight.
  const sunW = sunIntensity * sunAlt * (1 - 0.68 * rainT);
  const moonW = moonIntensity * moonAlt * (1 - 0.45 * rainT);
  out.keyIntensity = sunW + moonW;

  if (sunW > 0.0001) {
    tmpA.copy(sunColor).lerp(RAIN.sunColor, rainT * 0.55);
    if (moonW > 0.0001) {
      tmpB.copy(moonColor).lerp(RAIN.moonNight, rainT * 0.4);
      pickWeightedColor(tmpA, tmpB, sunW, moonW, out.keyColor);
    } else {
      out.keyColor.copy(tmpA);
    }
  } else if (moonW > 0.0001) {
    out.keyColor.copy(moonColor).lerp(RAIN.moonNight, rainT * 0.4);
  } else {
    out.keyColor.copy(RAIN.keyNeutral).multiplyScalar(0.7);
  }
  out.keyDir.copy(sunW >= moonW ? out.sunDir : out.moonDir);

  out.hemiIntensity = raw.nums.hemiIntensity * (1 - 0.08 * rainT);
  out.fogDensity = raw.nums.fogDensity * (1 + 0.9 * rainT);
  out.exposure = raw.nums.exposure;

  out.sunGlow = raw.nums.sunGlow * (1 - 0.8 * rainT);
  out.sunDisc = raw.nums.sunDisc * (1 - 0.92 * rainT);
  out.moonColor.copy(raw.colors.moonColor);
  out.moonDisc = smoothstep(0.25, 0.8, night) * (1 - 0.8 * rainT);
  out.starsAlpha = raw.nums.stars * (1 - 0.95 * rainT);

  out.waterSpec = (0.55 + 0.55 * (1 - night)) * (1 - 0.7 * rainT);

  // Derived tints.
  out.smokeColor.copy(out.cloudColor).lerp(out.skyHorizon, 0.25);
  tmpA.copy(RAIN.rainDay).lerp(RAIN.rainNight, night);
  out.rainColor.copy(tmpA);

  return out;
}

/** Human-readable wind descriptor for aria value text / UI. */
export function describeWind(wind: number): string {
  if (wind < 0.02) return 'Still';
  if (wind < 0.22) return 'Light air';
  if (wind < 0.48) return 'Gentle breeze';
  if (wind < 0.74) return 'Fresh breeze';
  return 'Strong wind';
}
