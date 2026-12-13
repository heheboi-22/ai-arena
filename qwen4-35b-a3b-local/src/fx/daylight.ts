import * as THREE from 'three';
import { smoothstep, wrap } from '../lib/mathx';

/** Everything the scene needs to know about the light at a given hour. */
export interface DayLook {
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  skyBottom: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  sunColor: THREE.Color;
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  /** Direction and strength of whichever body (sun or moon) is lighting the scene. */
  keyDir: THREE.Vector3;
  keyColor: THREE.Color;
  keyIntensity: number;
  /** 0 in full daylight, 1 in deep night. */
  night: number;
  /** 0..1 how strongly the golden-hour tint applies. */
  golden: number;
  exposure: number;
}

interface Key {
  h: number;
  top: string;
  horizon: string;
  bottom: string;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  sun: string;
}

// Hand-tuned palette keyframes across the day, interpolated smoothly in between.
const KEYS: Key[] = [
  { h: 0.0, top: '#0e1631', horizon: '#26335c', bottom: '#121a36', hemiSky: '#5c70a8', hemiGround: '#373e55', hemi: 1.05, sun: '#ffb27a' },
  { h: 4.6, top: '#131c3c', horizon: '#38416d', bottom: '#161d3a', hemiSky: '#64739f', hemiGround: '#39394f', hemi: 1.0, sun: '#ffb27a' },
  { h: 5.8, top: '#31447c', horizon: '#d2988a', bottom: '#585c8a', hemiSky: '#a899b6', hemiGround: '#494040', hemi: 0.95, sun: '#ff9e6d' },
  { h: 7.0, top: '#6a97cf', horizon: '#f4d1ad', bottom: '#9ab0d4', hemiSky: '#d7d3db', hemiGround: '#695945', hemi: 1.05, sun: '#ffc690' },
  { h: 9.5, top: '#5c9dde', horizon: '#dbeaf3', bottom: '#8db5dc', hemiSky: '#e3eef9', hemiGround: '#6b6147', hemi: 1.2, sun: '#fff0da' },
  { h: 12.8, top: '#5296e1', horizon: '#d5e9f6', bottom: '#88b2df', hemiSky: '#e7f1ff', hemiGround: '#6d6349', hemi: 1.25, sun: '#fff7eb' },
  { h: 15.8, top: '#699ed7', horizon: '#f1e3ca', bottom: '#9cbbdb', hemiSky: '#ede7dd', hemiGround: '#6d5d43', hemi: 1.15, sun: '#ffe2b4' },
  { h: 17.6, top: '#5b73ad', horizon: '#f7ba87', bottom: '#a597bb', hemiSky: '#eec8af', hemiGround: '#5b4537', hemi: 1.12, sun: '#ffa55b' },
  { h: 18.7, top: '#3a417f', horizon: '#ed896b', bottom: '#695483', hemiSky: '#bf9bbb', hemiGround: '#493747', hemi: 1.05, sun: '#ff7e4d' },
  { h: 19.8, top: '#1e2757', horizon: '#6e5385', bottom: '#282859', hemiSky: '#7f77b3', hemiGround: '#312b3b', hemi: 0.95, sun: '#ff7e4d' },
  { h: 21.4, top: '#111a3a', horizon: '#323f6b', bottom: '#141c3b', hemiSky: '#6276af', hemiGround: '#373f57', hemi: 1.05, sun: '#ffb27a' },
];

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();

function mixKey(out: THREE.Color, a: string, b: string, t: number): THREE.Color {
  return out.copy(tmpA.set(a)).lerp(tmpB.set(b), t);
}

const SUNRISE = 5.6;
const SUNSET = 18.9;
// The sun climbs from behind the windmill, passes high over the island's front and
// sets to the left, keeping the cottage facade lit and throwing afternoon shadows
// across the meadow.
const SUN_EAST = new THREE.Vector3(0.93, 0, -0.37).normalize();
const SUN_SOUTH = new THREE.Vector3(0.2, 0, 0.98).normalize();
const MOON_EAST = new THREE.Vector3(-0.3, 0, -0.95).normalize();
const MOON_SOUTH = new THREE.Vector3(0.9, 0, 0.44).normalize();
const UP = new THREE.Vector3(0, 1, 0);

function arc(out: THREE.Vector3, phase: number, east: THREE.Vector3, south: THREE.Vector3, height: number): THREE.Vector3 {
  const c = Math.cos(phase);
  const s = Math.sin(phase);
  return out
    .copy(east)
    .multiplyScalar(c)
    .addScaledVector(south, s * Math.sqrt(1 - height * height))
    .addScaledVector(UP, s * height)
    .normalize();
}

export function createDayLook(): DayLook {
  return {
    skyTop: new THREE.Color(),
    skyHorizon: new THREE.Color(),
    skyBottom: new THREE.Color(),
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    hemiIntensity: 1,
    sunColor: new THREE.Color(),
    sunDir: new THREE.Vector3(),
    moonDir: new THREE.Vector3(),
    keyDir: new THREE.Vector3(),
    keyColor: new THREE.Color(),
    keyIntensity: 1,
    night: 0,
    golden: 0,
    exposure: 1,
  };
}

/** Fill `out` with the look for a given hour (0..24). */
export function computeDayLook(hour: number, out: DayLook): DayLook {
  const h = wrap(hour, 24);
  let i = KEYS.length - 1;
  for (let k = 0; k < KEYS.length; k++) if (KEYS[k].h <= h) i = k;
  const a = KEYS[i];
  const b = KEYS[(i + 1) % KEYS.length];
  const span = wrap(b.h - a.h, 24) || 24;
  const raw = wrap(h - a.h, 24) / span;
  const t = raw * raw * (3 - 2 * raw);

  mixKey(out.skyTop, a.top, b.top, t);
  mixKey(out.skyHorizon, a.horizon, b.horizon, t);
  mixKey(out.skyBottom, a.bottom, b.bottom, t);
  mixKey(out.hemiSky, a.hemiSky, b.hemiSky, t);
  mixKey(out.hemiGround, a.hemiGround, b.hemiGround, t);
  mixKey(out.sunColor, a.sun, b.sun, t);
  out.hemiIntensity = a.hemi + (b.hemi - a.hemi) * t;

  const sunPhase = ((h - SUNRISE) / (SUNSET - SUNRISE)) * Math.PI;
  arc(out.sunDir, sunPhase, SUN_EAST, SUN_SOUTH, 0.78);
  const nightLength = 24 - (SUNSET - SUNRISE);
  const moonPhase = (wrap(h - SUNSET, 24) / nightLength) * Math.PI;
  arc(out.moonDir, moonPhase, MOON_EAST, MOON_SOUTH, 0.8);
  if (wrap(h - SUNSET, 24) > nightLength) out.moonDir.y = -Math.abs(out.moonDir.y);

  const sunUp = out.sunDir.y;
  const moonUp = wrap(h - SUNSET, 24) <= nightLength ? out.moonDir.y : -1;
  const sunStrength = smoothstep(-0.02, 0.24, sunUp) * (2.8 - 0.55 * smoothstep(0.5, 0.95, sunUp));
  const moonStrength = smoothstep(0.0, 0.25, moonUp) * 0.8;

  if (sunUp >= moonUp) {
    out.keyDir.copy(out.sunDir);
    out.keyColor.copy(out.sunColor);
    out.keyIntensity = sunStrength;
  } else {
    out.keyDir.copy(out.moonDir);
    out.keyColor.set('#a8bbff');
    out.keyIntensity = moonStrength;
  }

  out.night = 1 - smoothstep(-0.18, 0.12, sunUp);
  out.golden = smoothstep(0.55, 0.12, sunUp) * smoothstep(-0.12, 0.05, sunUp);
  out.exposure = 1 + out.night * 0.16;
  return out;
}

/** Human-friendly name for the period of the day. */
export function phaseName(hour: number): string {
  const h = wrap(hour, 24);
  if (h < 4.5) return 'Night';
  if (h < 6.5) return 'Dawn';
  if (h < 11) return 'Morning';
  if (h < 14) return 'Midday';
  if (h < 17) return 'Afternoon';
  if (h < 18.3) return 'Golden hour';
  if (h < 19.3) return 'Sunset';
  if (h < 20.5) return 'Dusk';
  return 'Night';
}

export function formatTime(hour: number): string {
  const total = Math.round(hour * 60) % (24 * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}