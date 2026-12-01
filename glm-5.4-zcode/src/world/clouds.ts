import { Color, Group, type Mesh, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { WindField } from '../environment/wind';
import { mulberry32 } from '../util/math';
import type { Materials } from './materials';
import { PALETTE } from './palette';
import { lumpySphere, mesh, place } from './parts';

interface Cloud {
  mesh: Mesh;
  radius: number;
  height: number;
  angle: number;
  speed: number;
  phase: number;
}

const WHITE = new Color(PALETTE.cloud);
const GRAY = new Color(PALETTE.cloudRain);

/**
 * Where each cloud starts, chosen so the opening frame is uncluttered: none
 * of them sits in front of the cottage or the mill. Angle is measured on the
 * ground plane, radius is the orbit, height is above the grass.
 */
const START = [
  { angle: 3.73, radius: 7.2, height: 3.4 }, // just above the cottage
  { angle: 5.0, radius: 8.9, height: 4.6 }, // upper right, behind the mill
  { angle: 5.9, radius: 7.0, height: 3.6 }, // right, nearer the camera
  { angle: 1.9, radius: 7.5, height: 4.4 }, // upper left
  { angle: 4.3, radius: 7.6, height: 4.8 }, // high, centre-right
  // one cloud sits low, under the rim, to sell the floating
  { angle: 2.25, radius: 6.4, height: -2.8 },
];

/**
 * Puffy clouds that orbit the island, pushed by the same wind as everything
 * else. Orbiting keeps them in the scene forever without a wrap-around pop.
 */
export class Clouds {
  readonly group = new Group();
  private readonly clouds: Cloud[] = [];

  constructor(private readonly mats: Materials, count: number, seed: number) {
    const rng = mulberry32(seed);
    this.group.name = 'clouds';
    // smaller scenes keep the first few clouds plus the low one
    const spots = count >= START.length ? START : [...START.slice(0, count - 1), START[START.length - 1]];
    for (const spot of spots) {
      const s = 0.75 + rng() * 0.7;
      const shape = mergeGeometries([
        place(lumpySphere(0.7, 2, rng() * 9, 0.35), 0, 0, 0),
        place(lumpySphere(0.55, 2, rng() * 9, 0.4), -0.8, -0.08, 0.18),
        place(lumpySphere(0.5, 2, rng() * 9, 0.4), 0.75, -0.1, -0.12),
        place(lumpySphere(0.42, 2, rng() * 9, 0.4), 0.2, 0.32, 0.2),
        place(lumpySphere(0.38, 2, rng() * 9, 0.4), -0.3, 0.3, -0.25),
      ]) as BufferGeometry;
      shape.scale(s, s * 0.8, s);
      const cloud = mesh(shape, mats.cloud, false);
      this.clouds.push({
        mesh: cloud,
        radius: spot.radius,
        height: spot.height,
        angle: spot.angle,
        speed: 0.05 + rng() * 0.03,
        phase: rng() * Math.PI * 2,
      });
      this.group.add(cloud);
    }
  }

  update(dt: number, t: number, wind: WindField, rain: number, reducedMotion: boolean): void {
    this.mats.cloud.color.copy(WHITE).lerp(GRAY, rain * 0.8);
    const motion = reducedMotion ? 0.2 : 1;
    for (const c of this.clouds) {
      c.angle += wind.strength * c.speed * dt * motion;
      c.mesh.position.set(
        Math.cos(c.angle) * c.radius,
        c.height + Math.sin(t * 0.4 + c.phase) * 0.12 * motion,
        Math.sin(c.angle) * c.radius,
      );
    }
  }
}
