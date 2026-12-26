import * as THREE from 'three';

export interface TimeSample {
  zenith: THREE.Color;
  horizon: THREE.Color;
  groundSky: THREE.Color;
  fog: THREE.Color;
  sunColor: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  waterDeep: THREE.Color;
  waterShallow: THREE.Color;
  cloudColor: THREE.Color;
  sunIntensity: number;
  hemiIntensity: number;
  exposure: number;
  night: number;
  starIntensity: number;
  sunDiscStrength: number;
}

interface RawStop {
  h: number;
  zenith: string;
  horizon: string;
  groundSky: string;
  sun: string;
  hemiSky: string;
  hemiGround: string;
  deep: string;
  shallow: string;
  cloud: string;
  sunInt: number;
  hemiInt: number;
  exposure: number;
  night: number;
  stars: number;
  disc: number;
}

const STOPS: RawStop[] = [
  {
    h: 0,
    zenith: '#0c1734',
    horizon: '#213255',
    groundSky: '#101c36',
    sun: '#8fb4ff',
    hemiSky: '#5d7cb5',
    hemiGround: '#3b4a63',
    deep: '#1d4f63',
    shallow: '#367d8a',
    cloud: '#556685',
    sunInt: 1.65,
    hemiInt: 1.2,
    exposure: 1.12,
    night: 1,
    stars: 1,
    disc: 0,
  },
  {
    h: 4.5,
    zenith: '#101d3f',
    horizon: '#2e3d64',
    groundSky: '#152440',
    sun: '#94b6ff',
    hemiSky: '#526ea3',
    hemiGround: '#272f40',
    deep: '#1f5265',
    shallow: '#39808e',
    cloud: '#5c6d8b',
    sunInt: 1.5,
    hemiInt: 1.16,
    exposure: 1.12,
    night: 0.95,
    stars: 0.9,
    disc: 0,
  },
  {
    h: 5.7,
    zenith: '#3a5285',
    horizon: '#e39a86',
    groundSky: '#56698d',
    sun: '#ffab78',
    hemiSky: '#a7b2d6',
    hemiGround: '#5d524d',
    deep: '#2c6d7c',
    shallow: '#5ea69e',
    cloud: '#e8b8ad',
    sunInt: 1.45,
    hemiInt: 0.9,
    exposure: 1.06,
    night: 0.35,
    stars: 0.18,
    disc: 0.55,
  },
  {
    h: 6.7,
    zenith: '#628fc4',
    horizon: '#f7bf8d',
    groundSky: '#93bedd',
    sun: '#ffc27d',
    hemiSky: '#c3d4ec',
    hemiGround: '#796d55',
    deep: '#2d7786',
    shallow: '#6cb4a6',
    cloud: '#ffe0c2',
    sunInt: 2.35,
    hemiInt: 0.95,
    exposure: 1.06,
    night: 0.05,
    stars: 0,
    disc: 1,
  },
  {
    h: 9,
    zenith: '#589bd8',
    horizon: '#cde7f4',
    groundSky: '#a3d0ee',
    sun: '#fff1d6',
    hemiSky: '#c3e0f7',
    hemiGround: '#7f8772',
    deep: '#24798c',
    shallow: '#6cc0b2',
    cloud: '#fbfaf6',
    sunInt: 3.05,
    hemiInt: 1.05,
    exposure: 1.04,
    night: 0,
    stars: 0,
    disc: 1,
  },
  {
    h: 12.5,
    zenith: '#448fd6',
    horizon: '#c4e3f5',
    groundSky: '#abdcf6',
    sun: '#fff9ec',
    hemiSky: '#c9e5fa',
    hemiGround: '#858d78',
    deep: '#227b8e',
    shallow: '#72c6b8',
    cloud: '#ffffff',
    sunInt: 3.3,
    hemiInt: 1.08,
    exposure: 1.02,
    night: 0,
    stars: 0,
    disc: 1,
  },
  {
    h: 15.5,
    zenith: '#4f92cd',
    horizon: '#eddab9',
    groundSky: '#aed3ec',
    sun: '#ffe0aa',
    hemiSky: '#cadcf0',
    hemiGround: '#8c8672',
    deep: '#267b89',
    shallow: '#71bbae',
    cloud: '#fff5e4',
    sunInt: 3.05,
    hemiInt: 1.02,
    exposure: 1.04,
    night: 0,
    stars: 0,
    disc: 1,
  },
  {
    h: 16,
    zenith: '#538dc4',
    horizon: '#f2d6ad',
    groundSky: '#accfe8',
    sun: '#ffd08f',
    hemiSky: '#c8daed',
    hemiGround: '#8f8775',
    deep: '#287b88',
    shallow: '#75bdad',
    cloud: '#ffefda',
    sunInt: 2.95,
    hemiInt: 1.0,
    exposure: 1.06,
    night: 0,
    stars: 0,
    disc: 1,
  },
  {
    h: 17.7,
    zenith: '#566fa8',
    horizon: '#ffab78',
    groundSky: '#8fa6cf',
    sun: '#ff9c5a',
    hemiSky: '#cbb3c9',
    hemiGround: '#7c6350',
    deep: '#2b6f7d',
    shallow: '#79a89d',
    cloud: '#ffd0aa',
    sunInt: 2.55,
    hemiInt: 0.92,
    exposure: 1.08,
    night: 0.04,
    stars: 0,
    disc: 1,
  },
  {
    h: 18.7,
    zenith: '#35467c',
    horizon: '#e8837c',
    groundSky: '#4c5084',
    sun: '#ff8a63',
    hemiSky: '#9392c2',
    hemiGround: '#544a4e',
    deep: '#285a70',
    shallow: '#5c8f91',
    cloud: '#e8a39c',
    sunInt: 1.25,
    hemiInt: 0.85,
    exposure: 1.1,
    night: 0.38,
    stars: 0.15,
    disc: 0.6,
  },
  {
    h: 19.8,
    zenith: '#17254d',
    horizon: '#445280',
    groundSky: '#1b2a50',
    sun: '#92b2ff',
    hemiSky: '#5b74a8',
    hemiGround: '#2c3446',
    deep: '#1e5064',
    shallow: '#3a7f8c',
    cloud: '#697796',
    sunInt: 1.55,
    hemiInt: 1.15,
    exposure: 1.12,
    night: 0.92,
    stars: 0.85,
    disc: 0,
  },
  {
    h: 24,
    zenith: '#0c1734',
    horizon: '#213255',
    groundSky: '#101c36',
    sun: '#8fb4ff',
    hemiSky: '#5d7cb5',
    hemiGround: '#3b4a63',
    deep: '#1d4f63',
    shallow: '#367d8a',
    cloud: '#556685',
    sunInt: 1.65,
    hemiInt: 1.2,
    exposure: 1.12,
    night: 1,
    stars: 1,
    disc: 0,
  },
];

interface CompiledStop {
  h: number;
  zenith: THREE.Color;
  horizon: THREE.Color;
  groundSky: THREE.Color;
  sun: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  deep: THREE.Color;
  shallow: THREE.Color;
  cloud: THREE.Color;
  sunInt: number;
  hemiInt: number;
  exposure: number;
  night: number;
  stars: number;
  disc: number;
}

const COMPILED: CompiledStop[] = STOPS.map((s) => ({
  h: s.h,
  zenith: new THREE.Color(s.zenith),
  horizon: new THREE.Color(s.horizon),
  groundSky: new THREE.Color(s.groundSky),
  sun: new THREE.Color(s.sun),
  hemiSky: new THREE.Color(s.hemiSky),
  hemiGround: new THREE.Color(s.hemiGround),
  deep: new THREE.Color(s.deep),
  shallow: new THREE.Color(s.shallow),
  cloud: new THREE.Color(s.cloud),
  sunInt: s.sunInt,
  hemiInt: s.hemiInt,
  exposure: s.exposure,
  night: s.night,
  stars: s.stars,
  disc: s.disc,
}));

const RAIN_ZENITH = new THREE.Color('#4f5f70');
const RAIN_HORIZON = new THREE.Color('#7c8993');
const RAIN_ZENITH_NIGHT = new THREE.Color('#111c33');
const RAIN_HORIZON_NIGHT = new THREE.Color('#233149');
const RAIN_CLOUD = new THREE.Color('#5e6a76');
const RAIN_CLOUD_NIGHT = new THREE.Color('#2b364b');
const RAIN_DEEP = new THREE.Color('#26545e');
const RAIN_SHALLOW = new THREE.Color('#477d7d');

export function createTimeSample(): TimeSample {
  return {
    zenith: new THREE.Color(),
    horizon: new THREE.Color(),
    groundSky: new THREE.Color(),
    fog: new THREE.Color(),
    sunColor: new THREE.Color(),
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    waterDeep: new THREE.Color(),
    waterShallow: new THREE.Color(),
    cloudColor: new THREE.Color(),
    sunIntensity: 1,
    hemiIntensity: 1,
    exposure: 1,
    night: 0,
    starIntensity: 0,
    sunDiscStrength: 0,
  };
}

const tmpColor = new THREE.Color();

export function sampleTimeOfDay(hour: number, rain: number, out: TimeSample): TimeSample {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < COMPILED.length - 2 && h >= COMPILED[i + 1].h) i++;
  const a = COMPILED[i];
  const b = COMPILED[i + 1];
  const rawT = (h - a.h) / Math.max(1e-5, b.h - a.h);
  // Smoothstep between stops gives natural easing into sunset/night without stalls.
  const t = rawT * rawT * (3 - 2 * rawT);

  out.zenith.lerpColors(a.zenith, b.zenith, t);
  out.horizon.lerpColors(a.horizon, b.horizon, t);
  out.groundSky.lerpColors(a.groundSky, b.groundSky, t);
  out.sunColor.lerpColors(a.sun, b.sun, t);
  out.hemiSky.lerpColors(a.hemiSky, b.hemiSky, t);
  out.hemiGround.lerpColors(a.hemiGround, b.hemiGround, t);
  out.waterDeep.lerpColors(a.deep, b.deep, t);
  out.waterShallow.lerpColors(a.shallow, b.shallow, t);
  out.cloudColor.lerpColors(a.cloud, b.cloud, t);
  out.sunIntensity = a.sunInt + (b.sunInt - a.sunInt) * t;
  out.hemiIntensity = a.hemiInt + (b.hemiInt - a.hemiInt) * t;
  out.exposure = a.exposure + (b.exposure - a.exposure) * t;
  out.night = a.night + (b.night - a.night) * t;
  out.starIntensity = a.stars + (b.stars - a.stars) * t;
  out.sunDiscStrength = a.disc + (b.disc - a.disc) * t;

  if (rain > 0.001) {
    tmpColor.lerpColors(RAIN_ZENITH_NIGHT, RAIN_ZENITH, 1 - out.night);
    out.zenith.lerp(tmpColor, rain * 0.82);
    tmpColor.lerpColors(RAIN_HORIZON_NIGHT, RAIN_HORIZON, 1 - out.night);
    out.horizon.lerp(tmpColor, rain * 0.84);
    out.groundSky.lerp(out.horizon, rain * 0.72);
    out.cloudColor.lerp(tmpColor.lerpColors(RAIN_CLOUD_NIGHT, RAIN_CLOUD, 1 - out.night), rain * 0.88);
    out.waterDeep.lerp(RAIN_DEEP, rain * 0.6 * (1 - out.night * 0.7));
    out.waterShallow.lerp(RAIN_SHALLOW, rain * 0.6 * (1 - out.night * 0.7));
    out.sunColor.lerp(tmpColor.set('#cfd8e2'), rain * 0.45);
    out.sunIntensity *= 1 - 0.68 * rain;
    out.hemiIntensity *= 1 + 0.08 * rain;
    out.hemiSky.lerp(out.horizon, rain * 0.35);
    out.starIntensity *= 1 - rain;
    out.sunDiscStrength *= 1 - rain;
  }

  out.fog.copy(out.horizon);
  return out;
}

export function formatTime(hour: number): string {
  const totalMinutes = Math.round((((hour % 24) + 24) % 24) * 60);
  const wrapped = totalMinutes % (24 * 60);
  const hh = Math.floor(wrapped / 60);
  const mm = wrapped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function phaseLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h < 4.8 || h >= 22.3) return 'Starry night';
  if (h < 6.2) return 'First light';
  if (h < 7.6) return 'Sunrise';
  if (h < 11) return 'Morning light';
  if (h < 13.8) return 'Midday sun';
  if (h < 15.6) return 'Afternoon light';
  if (h < 16.8) return 'Golden afternoon';
  if (h < 18.3) return 'Golden hour';
  if (h < 19.6) return 'Sunset glow';
  if (h < 22.3) return 'Blue hour';
  return 'Starry night';
}

export function windLabel(percent: number): string {
  if (percent <= 3) return 'Calm';
  if (percent < 20) return 'Light air';
  if (percent < 46) return 'Gentle breeze';
  if (percent < 76) return 'Brisk wind';
  return 'Strong gusts';
}
