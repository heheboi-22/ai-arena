import { fbm2D } from './noise';
import { clamp01, smoothstep } from '../state/worldState';

export const WATER_LEVEL = -0.3;

export const HOUSE_POS = { x: -0.42, z: 0.14, rotY: 0.56 };
export const WINDMILL_POS = { x: -3.05, z: -1.55, rotY: 0.44 };
export const POND_POS = { x: 1.98, z: 1.24, rx: 1.66, rz: 1.24 };

// Irregular organic contour radius shared by terrain, turf lip, soil, rock, and rain clipping.
export function getIslandRadius(angle: number): number {
  const base = 5.3;
  const lobes =
    0.42 * Math.cos(angle * 2 - 1.1) +
    0.34 * Math.sin(angle * 3 + 0.55) +
    0.18 * Math.cos(angle * 5 + 1.8) +
    0.1 * Math.sin(angle * 7 - 0.7);
  // Subtle outward swell under windmill knoll and pond shore.
  const windmillDir = Math.atan2(WINDMILL_POS.z, WINDMILL_POS.x);
  const pondDir = Math.atan2(POND_POS.z, POND_POS.x);
  const windmillLobe = 0.48 * Math.exp(-Math.pow(angleDiff(angle, windmillDir), 2) / 0.45);
  const pondLobe = 0.34 * Math.exp(-Math.pow(angleDiff(angle, pondDir), 2) / 0.55);
  return base + lobes + windmillLobe + pondLobe;
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function getPondSignedDistance(x: number, z: number): number {
  // Slight organic wobble on the pond outline for a natural shoreline.
  const dx = x - POND_POS.x;
  const dz = z - POND_POS.z;
  const cos = Math.cos(0.32);
  const sin = Math.sin(0.32);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  const angle = Math.atan2(lz, lx);
  const wobble = 1 + 0.085 * Math.sin(angle * 2 + 0.4) + 0.055 * Math.cos(angle * 3 - 0.9);
  const nx = lx / (POND_POS.rx * wobble);
  const nz = lz / (POND_POS.rz * wobble);
  return Math.hypot(nx, nz) - 1;
}

export function isInsidePond(x: number, z: number, margin = 0): boolean {
  return getPondSignedDistance(x, z) < -margin;
}

export function isInsideIsland(x: number, z: number, margin = 0): boolean {
  const r = Math.hypot(x, z);
  const angle = Math.atan2(z, x);
  return r <= getIslandRadius(angle) - margin;
}

export function getTerrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const angle = Math.atan2(z, x);
  const maxR = getIslandRadius(angle);
  const rn = r / maxR;

  let h = 0.08 + 0.14 * fbm2D(x * 0.36 + 2.1, z * 0.36 - 1.4, 3);

  // Windmill knoll gives the back-left corner height above the cottage roofline.
  const dw = Math.hypot(x - WINDMILL_POS.x, z - WINDMILL_POS.z);
  const knoll = Math.exp(-(dw * dw) / 4.2) * 0.62;
  h += knoll;

  // Softly flatten windmill stone pad right at the top of the knoll.
  const wmPad = 1 - smoothstep(0.6, 1.35, dw);
  h = h * (1 - wmPad * 0.65) + 0.68 * (wmPad * 0.65);

  // Gentle cottage terrace for level stone plinth seating.
  const dh = Math.hypot(x - HOUSE_POS.x, z - HOUSE_POS.z);
  const housePad = 1 - smoothstep(0.95, 2.0, dh);
  h = h * (1 - housePad * 0.85) + 0.2 * (housePad * 0.85);

  // Slight back-edge ridge for backdrop depth behind the cottage.
  const backRidge = smoothstep(-0.6, -2.9, z) * (1 - smoothstep(2.0, 5.2, Math.abs(x - 0.5)));
  h += backRidge * 0.24;

  // Carve the pond basin cleanly below WATER_LEVEL.
  const pondSd = getPondSignedDistance(x, z);
  if (pondSd < 0.38) {
    const shoreBlend = 1 - smoothstep(-0.22, 0.38, pondSd);
    const basinDepth = clamp01(-pondSd * 1.65);
    const pondFloor = WATER_LEVEL - 0.12 - Math.pow(basinDepth, 0.72) * 0.62;
    h = h * (1 - shoreBlend) + pondFloor * shoreBlend;
  }

  // Softly round down the outer rim just before the turf overhang.
  const rimBevel = smoothstep(0.84, 1.02, rn);
  h -= rimBevel * 0.26;

  return h;
}

export function getUndersideDepth(angle: number, t: number): number {
  const baseDepth = 4.65;
  const ridge =
    0.26 * Math.sin(angle * 3 + 0.4) +
    0.18 * Math.cos(angle * 5 - 1.2) +
    0.1 * Math.sin(angle * 7 + 2.1);
  // Taper smoothly to a sculpted craggy underside tip slightly offset toward back-left.
  return baseDepth * (1 + ridge * 0.22 * (1 - t * 0.65));
}
