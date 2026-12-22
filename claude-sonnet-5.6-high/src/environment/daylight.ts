/**
 * Time of day as data: keyframes around the clock, blended continuously.
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../math';

interface Key {
  hour: number;
  skyTop: string;
  skyBottom: string;
  glow: string;
  sun: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  /** 0 = daylight, 1 = night. */
  night: number;
}

const NIGHT = {
  skyTop: '#10173a',
  skyBottom: '#34467a',
  glow: '#4a5c9a',
  sun: '#9db6f5',
  sunIntensity: 1.25,
  hemiSky: '#6f86cc',
  hemiGround: '#83719c',
  hemiIntensity: 1.35,
  night: 1,
};

const KEYS: Key[] = [
  { hour: 0, ...NIGHT },
  { hour: 4.8, ...NIGHT },
  { hour: 6.2, skyTop: '#66709f', skyBottom: '#f3b8a6', glow: '#ffd9ae', sun: '#ffb084', sunIntensity: 1.6, hemiSky: '#c9bbe0', hemiGround: '#6d5a56', hemiIntensity: 1.15, night: 0.35 },
  { hour: 8, skyTop: '#8ec2d6', skyBottom: '#f6e3c6', glow: '#fff0d0', sun: '#ffe2bb', sunIntensity: 2.2, hemiSky: '#dbeeff', hemiGround: '#a5987a', hemiIntensity: 1.55, night: 0 },
  { hour: 12, skyTop: '#76b4d8', skyBottom: '#d5ecea', glow: '#f4fbf0', sun: '#fff5e4', sunIntensity: 2.35, hemiSky: '#dcefff', hemiGround: '#a89d7c', hemiIntensity: 1.65, night: 0 },
  { hour: 16, skyTop: '#85bacd', skyBottom: '#f3e5c8', glow: '#fff3cf', sun: '#ffe4bb', sunIntensity: 2.45, hemiSky: '#e2eefa', hemiGround: '#ab9772', hemiIntensity: 1.6, night: 0 },
  { hour: 18, skyTop: '#7b85b8', skyBottom: '#f9b47c', glow: '#ffd28a', sun: '#ffac6c', sunIntensity: 2.3, hemiSky: '#d3c2ee', hemiGround: '#9a7a6c', hemiIntensity: 1.6, night: 0.08 },
  { hour: 19.2, skyTop: '#424579', skyBottom: '#e27b6c', glow: '#ff9d76', sun: '#ff866a', sunIntensity: 1.5, hemiSky: '#ac9ad6', hemiGround: '#6a526a', hemiIntensity: 1.4, night: 0.5 },
  { hour: 20.6, ...NIGHT },
  { hour: 24, ...NIGHT },
];

export interface Daylight {
  skyTop: THREE.Color;
  skyBottom: THREE.Color;
  glow: THREE.Color;
  sun: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  night: number;
  /** Direction *towards* the key light (sun by day, moon by night). */
  direction: THREE.Vector3;
}

const COLOR_FIELDS = ['skyTop', 'skyBottom', 'glow', 'sun', 'hemiSky', 'hemiGround'] as const;
const PARSED = KEYS.map((k) => Object.fromEntries(COLOR_FIELDS.map((f) => [f, new THREE.Color(k[f])])));

export function createDaylight(): Daylight {
  return {
    skyTop: new THREE.Color(),
    skyBottom: new THREE.Color(),
    glow: new THREE.Color(),
    sun: new THREE.Color(),
    sunIntensity: 0,
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    hemiIntensity: 0,
    night: 0,
    direction: new THREE.Vector3(),
  };
}

const sphere = (azimuth: number, elevation: number, out: THREE.Vector3) =>
  out.set(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));

const MOON = sphere(THREE.MathUtils.degToRad(-22), THREE.MathUtils.degToRad(46), new THREE.Vector3());

export function sampleDaylight(hour: number, out: Daylight): Daylight {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && h >= KEYS[i + 1].hour) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = smoothstep(0, 1, clamp((h - a.hour) / (b.hour - a.hour)));

  for (const field of COLOR_FIELDS) out[field].lerpColors(PARSED[i][field], PARSED[i + 1][field], t);
  out.sunIntensity = lerp(a.sunIntensity, b.sunIntensity, t);
  out.hemiIntensity = lerp(a.hemiIntensity, b.hemiIntensity, t);
  out.night = lerp(a.night, b.night, t);

  // The sun swings from camera-right at dawn to camera-left at dusk.
  const day = clamp((h - 6) / 13.2);
  const azimuth = THREE.MathUtils.degToRad(lerp(100, -78, day));
  const elevation = THREE.MathUtils.degToRad(12 + 37 * Math.sin(Math.PI * day));
  sphere(azimuth, elevation, out.direction);
  out.direction.lerp(MOON, smoothstep(0.4, 0.98, out.night)).normalize();
  return out;
}

export function describeHour(hour: number): string {
  if (hour >= 5 && hour < 7) return 'Dawn';
  if (hour >= 7 && hour < 11.5) return 'Morning';
  if (hour >= 11.5 && hour < 14) return 'Midday';
  if (hour >= 14 && hour < 17.5) return 'Afternoon';
  if (hour >= 17.5 && hour < 19) return 'Sunset';
  if (hour >= 19 && hour < 20.5) return 'Dusk';
  return 'Night';
}

export function formatHour(hour: number): string {
  const minutes = Math.round(hour * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
