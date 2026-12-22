import { Color, ConeGeometry, CylinderGeometry, Group, Vector3 } from 'three';
import { WIND_DIRECTION, type Climate } from '../core/climate';
import { noise, seeded } from '../core/math';
import { PALETTE, type Materials } from './materials';
import { lump, Sculpt } from './sculpt';
import { colliders, groundHeight } from './terrain';

type Kind = 'pine' | 'oak' | 'poplar' | 'autumn';

interface Spec { kind: Kind; x: number; z: number; size: number }

const SPECS: Spec[] = [
  { kind: 'pine', x: -4.05, z: -1.75, size: 1.3 },
  { kind: 'pine', x: -3.0, z: -2.85, size: 1.05 },
  { kind: 'pine', x: -4.85, z: -0.55, size: 0.82 },
  { kind: 'autumn', x: -4.35, z: 0.95, size: 0.78 },
  { kind: 'oak', x: 0.75, z: -2.95, size: 1.2 },
  { kind: 'poplar', x: 4.75, z: -0.35, size: 0.95 },
  { kind: 'poplar', x: 5.05, z: 0.55, size: 0.68 },
];

/** Axis that tips an upright object downwind. */
const TIP_AXIS = new Vector3(WIND_DIRECTION.z, 0, -WIND_DIRECTION.x);

interface Tree { base: Group; crown: Group; phase: number; give: number }

const gradient = (low: string, high: string, from: number, to: number) => {
  const a = new Color(low), b = new Color(high);
  return (x: number, y: number, z: number, out: Color) => {
    const t = Math.min(1, Math.max(0, (y - from) / (to - from) + noise(x * 4, y * 4, z * 4) * 0.18));
    out.lerpColors(a, b, t);
  };
};

const trunk = (height: number, radius: number, hue: string = PALETTE.wood) =>
  new Sculpt()
    .add(new CylinderGeometry(radius * 0.62, radius, height, 7), hue, { at: [0, height / 2, 0] })
    .add(new CylinderGeometry(radius, radius * 1.65, height * 0.2, 7), hue, { at: [0, height * 0.08, 0] });

const pineCrown = (random: () => number): Sculpt => {
  const s = new Sculpt();
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const radius = 0.72 * (1 - t * 0.72), height = 0.72 - t * 0.12;
    const cone = new ConeGeometry(radius, height, 14, 1, false);
    const p = cone.getAttribute('position');
    // Pull alternate hem points down and out to form drooping boughs.
    for (let v = 0; v < p.count; v++) {
      if (p.getY(v) > 0) continue;
      const a = Math.atan2(p.getZ(v), p.getX(v));
      const r = Math.hypot(p.getX(v), p.getZ(v));
      if (r < 0.01) { p.setY(v, p.getY(v) + 0.16); continue; }
      const point = 1 + 0.12 * Math.cos(a * 7) + 0.05 * Math.sin(a * 3 + i);
      p.setXYZ(v, p.getX(v) * point, p.getY(v) - 0.07 * Math.cos(a * 7), p.getZ(v) * point);
    }
    const y = i * 0.36;
    s.add(cone, gradient(PALETTE.pine, PALETTE.pineLight, y - 0.45, y + 0.5), {
      at: [(random() - 0.5) * 0.04, y, (random() - 0.5) * 0.04], rotate: [0, random() * 3, 0],
    });
  }
  return s;
};

const roundCrown = (low: string, high: string, seed: number): Sculpt => {
  const s = new Sculpt();
  const paint = gradient(low, high, -0.35, 0.95);
  const puffs: [number, number, number, number][] = [
    [0, 0.35, 0, 0.62], [-0.48, 0.12, 0.12, 0.42], [0.46, 0.18, 0.08, 0.44],
    [0.08, 0.12, 0.46, 0.4], [-0.08, 0.15, -0.45, 0.42], [0.16, 0.76, -0.04, 0.4], [-0.27, 0.66, 0.1, 0.32],
  ];
  puffs.forEach(([x, y, z, r], i) => s.add(lump(r, 2, 0.22, seed + i), paint, { at: [x, y, z] }));
  return s;
};

const poplarCrown = (seed: number): Sculpt =>
  new Sculpt()
    .add(lump(0.42, 3, 0.2, seed), gradient('#6f9a5c', '#a9c274', -0.5, 1.5), { at: [0, 0.6, 0], scale: [1, 2.25, 1] })
    .add(lump(0.3, 2, 0.25, seed + 2), gradient('#6f9a5c', '#a9c274', -0.5, 1.5), { at: [0.14, 0.1, 0.1], scale: [1, 1.5, 1] });

export class Trees {
  readonly group = new Group();
  private trees: Tree[] = [];

  constructor(materials: Materials) {
    const random = seeded(42);
    SPECS.forEach(({ kind, x, z, size }, i) => {
      const height = { pine: 0.62, oak: 1.0, autumn: 0.95, poplar: 0.6 }[kind];
      const stem = trunk(height, kind === 'pine' ? 0.11 : 0.12, kind === 'poplar' ? PALETTE.woodLight : PALETTE.wood);
      const leaves =
        kind === 'pine' ? pineCrown(random)
        : kind === 'oak' ? roundCrown(PALETTE.grassDark, PALETTE.leafLight, i * 9)
        : kind === 'autumn' ? roundCrown(PALETTE.autumn, PALETTE.autumnLight, i * 9)
        : poplarCrown(i * 5);

      const base = new Group(), crown = new Group();
      const y = groundHeight(x, z);
      base.position.set(x, y - 0.04, z);
      base.scale.setScalar(size);
      crown.position.y = height * (kind === 'pine' ? 0.95 : 0.98);
      crown.add(leaves.mesh(materials.matte));
      base.add(stem.mesh(materials.matte), crown);
      this.group.add(base);
      this.trees.push({ base, crown, phase: i * 1.37 + x * 0.6, give: kind === 'poplar' ? 1.25 : kind === 'pine' ? 0.85 : 1 });

      const spread = { pine: 0.5, oak: 0.75, autumn: 0.75, poplar: 0.4 }[kind];
      const tall = { pine: 1.7, oak: 1.75, autumn: 1.7, poplar: 1.7 }[kind];
      colliders.push({ x, z, radius: spread * size, top: y + tall * size });
    });
  }

  update(climate: Climate): void {
    const { wind, gustPhase } = climate;
    const swing = wind * climate.motion;
    for (const { base, crown, phase, give } of this.trees) {
      const slow = Math.sin(gustPhase + phase);
      const quick = Math.sin(gustPhase * 2.3 + phase * 1.7);
      // Steady lean plus an oscillation; both vanish with the wind.
      base.quaternion.setFromAxisAngle(TIP_AXIS, give * (wind * 0.07 + swing * 0.045 * slow));
      crown.quaternion.setFromAxisAngle(TIP_AXIS, give * (wind * 0.08 + swing * (0.06 * slow + 0.025 * quick)));
    }
  }
}
