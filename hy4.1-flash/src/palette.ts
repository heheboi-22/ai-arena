import * as THREE from 'three';
import { clamp, lerp, wrapHours } from './util/math';

export interface Atmosphere {
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  skyBottom: THREE.Color;
  fog: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  ambientIntensity: number;
  water: THREE.Color;
  /** 0 = full day, 1 = deep night */
  darkness: number;
  stars: number;
  /** Sun elevation in radians, negative below horizon */
  sunElevation: number;
  sunAzimuth: number;
  /** Warmth of the scene light, used to tint window glow / accents */
  warmth: number;
}

interface Keyframe {
  hour: number;
  skyTop: number;
  skyHorizon: number;
  skyBottom: number;
  fog: number;
  sun: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  ambient: number;
  water: number;
  stars: number;
  warmth: number;
}

const KEYS: Keyframe[] = [
  { hour: 0,    skyTop: 0x101d38, skyHorizon: 0x20304c, skyBottom: 0x26334a, fog: 0x1d2b43, sun: 0x9db5e0, sunIntensity: 0.38, hemiSky: 0x5c78a8, hemiGround: 0x222b3b, hemiIntensity: 0.62, ambient: 0.28, water: 0x2c4d67, stars: 1.0, warmth: 0.0 },
  { hour: 4.5,  skyTop: 0x162442, skyHorizon: 0x3c3f5c, skyBottom: 0x494457, fog: 0x363b55, sun: 0x9ca9d4, sunIntensity: 0.32, hemiSky: 0x667ba6, hemiGround: 0x2b2b3a, hemiIntensity: 0.60, ambient: 0.26, water: 0x325068, stars: 0.85, warmth: 0.05 },
  { hour: 6.5,  skyTop: 0x5277a8, skyHorizon: 0xf0b58a, skyBottom: 0xe4be9c, fog: 0xdfb08d, sun: 0xffb774, sunIntensity: 1.25, hemiSky: 0xb2c8e2, hemiGround: 0x746352, hemiIntensity: 0.78, ambient: 0.20, water: 0x6b9aae, stars: 0.0, warmth: 0.9 },
  { hour: 9,    skyTop: 0x6ca2d3, skyHorizon: 0xd2e5ee, skyBottom: 0xe9e3d2, fog: 0xd8e5e8, sun: 0xfff0d4, sunIntensity: 1.70, hemiSky: 0xc0ddf1, hemiGround: 0x848568, hemiIntensity: 0.88, ambient: 0.16, water: 0x6ba9b8, stars: 0.0, warmth: 0.25 },
  { hour: 12,   skyTop: 0x5e9cd4, skyHorizon: 0xcbe4f0, skyBottom: 0xe8e7d9, fog: 0xd6e7ed, sun: 0xfff7e5, sunIntensity: 1.85, hemiSky: 0xc6e2f4, hemiGround: 0x8c8e6c, hemiIntensity: 0.92, ambient: 0.16, water: 0x66aebc, stars: 0.0, warmth: 0.10 },
  { hour: 16,   skyTop: 0x6b9ac6, skyHorizon: 0xe9d3b8, skyBottom: 0xe8c9a5, fog: 0xe4cfb5, sun: 0xffd7a0, sunIntensity: 1.62, hemiSky: 0xc4d8ea, hemiGround: 0x8e8060, hemiIntensity: 0.84, ambient: 0.18, water: 0x6aa3b1, stars: 0.0, warmth: 0.55 },
  { hour: 18.2, skyTop: 0x50608f, skyHorizon: 0xf0a16f, skyBottom: 0xdf8d67, fog: 0xdda07c, sun: 0xffa05e, sunIntensity: 1.20, hemiSky: 0xb7a0b5, hemiGround: 0x6e5548, hemiIntensity: 0.72, ambient: 0.20, water: 0x7a8da1, stars: 0.05, warmth: 1.0 },
  { hour: 20,   skyTop: 0x20304f, skyHorizon: 0x6d5a78, skyBottom: 0x4c445b, fog: 0x4e4962, sun: 0xa99cc4, sunIntensity: 0.42, hemiSky: 0x6b7da4, hemiGround: 0x31303f, hemiIntensity: 0.62, ambient: 0.26, water: 0x3d5b74, stars: 0.65, warmth: 0.15 },
  { hour: 24,   skyTop: 0x101d38, skyHorizon: 0x20304c, skyBottom: 0x26334a, fog: 0x1d2b43, sun: 0x9db5e0, sunIntensity: 0.38, hemiSky: 0x5c78a8, hemiGround: 0x222b3b, hemiIntensity: 0.62, ambient: 0.28, water: 0x2c4d67, stars: 1.0, warmth: 0.0 },
];

const RAIN_SKY = new THREE.Color(0x4a5a6a);
const RAIN_HORIZON = new THREE.Color(0x6a7884);
const RAIN_BOTTOM = new THREE.Color(0x6d7882);
const RAIN_FOG = new THREE.Color(0x64727e);

const cA = new THREE.Color();
const cB = new THREE.Color();

function sampleColor(field: keyof Keyframe, a: Keyframe, b: Keyframe, t: number, out: THREE.Color): THREE.Color {
  cA.setHex(a[field] as number);
  cB.setHex(b[field] as number);
  return out.copy(cA).lerp(cB, t);
}

function sampleScalar(field: keyof Keyframe, a: Keyframe, b: Keyframe, t: number): number {
  return lerp(a[field] as number, b[field] as number, t);
}

export function sampleAtmosphere(hour: number, rain: number, out?: Atmosphere): Atmosphere {
  const h = wrapHours(hour);
  let i = 0;
  while (i < KEYS.length - 2 && h > KEYS[i + 1].hour) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = clamp((h - a.hour) / (b.hour - a.hour), 0, 1);

  const atm: Atmosphere = out ?? {
    skyTop: new THREE.Color(),
    skyHorizon: new THREE.Color(),
    skyBottom: new THREE.Color(),
    fog: new THREE.Color(),
    sunColor: new THREE.Color(),
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    water: new THREE.Color(),
    darkness: 0,
    stars: 0,
    sunElevation: 0,
    sunAzimuth: 0,
    warmth: 0,
    sunIntensity: 0,
    hemiIntensity: 0,
    ambientIntensity: 0,
  };

  sampleColor('skyTop', a, b, t, atm.skyTop);
  sampleColor('skyHorizon', a, b, t, atm.skyHorizon);
  sampleColor('skyBottom', a, b, t, atm.skyBottom);
  sampleColor('fog', a, b, t, atm.fog);
  sampleColor('sun', a, b, t, atm.sunColor);
  sampleColor('hemiSky', a, b, t, atm.hemiSky);
  sampleColor('hemiGround', a, b, t, atm.hemiGround);
  sampleColor('water', a, b, t, atm.water);

  atm.sunIntensity = sampleScalar('sunIntensity', a, b, t);
  atm.hemiIntensity = sampleScalar('hemiIntensity', a, b, t);
  atm.ambientIntensity = sampleScalar('ambient', a, b, t);
  atm.warmth = sampleScalar('warmth', a, b, t);
  atm.stars = sampleScalar('stars', a, b, t);

  // Sun path: 6:00 sunrise, 12:00 zenith, 18:00 sunset.
  const dayAngle = ((h - 6) / 12) * Math.PI;
  atm.sunElevation = Math.sin(dayAngle) * 1.15;
  atm.sunAzimuth = ((h - 6) / 24) * Math.PI * 2 - 2.25;
  atm.darkness = clamp(1 - Math.max(0, Math.sin(dayAngle)) * 1.9, 0, 1);

  // Rain softens and cools the sky, light and fog, without brightening night.
  const rainBlend = clamp(rain, 0, 1);
  if (rainBlend > 0) {
    const nightGuard = 1 - atm.darkness * 0.65;
    const skyMix = 0.62 * rainBlend * nightGuard;
    atm.skyTop.lerp(RAIN_SKY, skyMix);
    atm.skyHorizon.lerp(RAIN_HORIZON, skyMix);
    atm.skyBottom.lerp(RAIN_BOTTOM, skyMix);
    atm.fog.lerp(RAIN_FOG, 0.7 * rainBlend * nightGuard);
    const dim = 1 - 0.3 * atm.darkness * rainBlend;
    atm.skyTop.multiplyScalar(dim);
    atm.skyHorizon.multiplyScalar(dim);
    atm.skyBottom.multiplyScalar(dim);
    atm.water.lerp(new THREE.Color(0x4c6b78), 0.4 * rainBlend);
    atm.sunIntensity *= 1 - 0.5 * rainBlend;
    atm.hemiIntensity *= 1 - 0.14 * rainBlend;
    atm.stars *= 1 - rainBlend;
    atm.warmth *= 1 - 0.7 * rainBlend;
    atm.sunColor.lerp(new THREE.Color(0xa8b8c6), 0.45 * rainBlend);
  }

  return atm;
}

export function describeTime(hour: number): string {
  const h = wrapHours(hour);
  if (h < 5) return 'Deep night';
  if (h < 6.5) return 'First light';
  if (h < 9) return 'Morning sun';
  if (h < 11.5) return 'Bright day';
  if (h < 14.5) return 'High noon';
  if (h < 17.2) return 'Afternoon light';
  if (h < 18.8) return 'Golden hour';
  if (h < 20.2) return 'Dusk';
  return 'Quiet night';
}

export function describeWind(wind: number): string {
  if (wind < 0.04) return 'Still air';
  if (wind < 0.25) return 'Gentle breeze';
  if (wind < 0.55) return 'Steady breeze';
  if (wind < 0.8) return 'Fresh wind';
  return 'Strong gusts';
}
