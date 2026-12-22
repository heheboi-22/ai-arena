import {
  ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry,
} from 'three';
import { seeded } from '../core/math';
import { PALETTE, type Materials } from './materials';
import { lump, Sculpt, vary } from './sculpt';
import {
  colliders, GARDEN, groundHeight, HOUSE, PATHS, pathDistance, pondFraction, rimFraction, rimRadius, WINDMILL,
} from './terrain';

const inGarden = (x: number, z: number, margin: number): boolean => {
  const dx = x - GARDEN.x, dz = z - GARDEN.z, c = Math.cos(GARDEN.yaw), s = Math.sin(GARDEN.yaw);
  return Math.abs(dx * c - dz * s) < GARDEN.halfWidth + margin && Math.abs(dx * s + dz * c) < GARDEN.halfDepth + margin;
};

/** Open lawn, clear of every deliberate object. */
const isOpen = (x: number, z: number): boolean =>
  rimFraction(x, z) < 0.96
  && pondFraction(x, z) > 1.3
  && pathDistance(x, z) > 0.34
  && Math.hypot(x - HOUSE.x, z - HOUSE.z) > 1.75
  && Math.hypot(x - WINDMILL.x, z - WINDMILL.z) > 1.1
  && !inGarden(x, z, 0.16)
  && !colliders.some((c) => Math.hypot(x - c.x, z - c.z) < 0.26);

const tuftGeometry = (): BufferGeometry => {
  const s = new Sculpt();
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7;
    s.add(new ConeGeometry(0.017, 0.15 + (i % 2) * 0.05, 3), i % 2 ? PALETTE.grassLight : '#9dbd70', {
      at: [Math.cos(a) * 0.03, 0.07, Math.sin(a) * 0.03], rotate: [Math.sin(a) * 0.35, a, -Math.cos(a) * 0.35],
    });
  }
  return s.geometry();
};

const flowerGeometry = (petal: string): BufferGeometry => {
  const s = new Sculpt().add(new CylinderGeometry(0.007, 0.009, 0.16, 4), PALETTE.pineLight, { at: [0, 0.08, 0] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    s.add(lump(0.025, 0, 0, 1), petal, { at: [Math.cos(a) * 0.028, 0.168, Math.sin(a) * 0.028], scale: [1, 0.55, 1] });
  }
  return s.add(lump(0.018, 0, 0, 1), petal === PALETTE.flowerGold ? PALETTE.wood : PALETTE.flowerGold, { at: [0, 0.178, 0] }).geometry();
};

export const buildDetails = (materials: Materials): Group => {
  const group = new Group();
  const random = seeded(1234);
  const s = new Sculpt();

  // Stepping stones along the paths.
  for (const [path, count] of [[PATHS.front, 12], [PATHS.pond, 3], [PATHS.mill, 9]] as const) {
    path.getSpacedPoints(count).forEach((p, i) => {
      if (i === 0) return;
      const x = p.x + (random() - 0.5) * 0.12, z = p.z + (random() - 0.5) * 0.1;
      if (rimFraction(x, z) > 0.93) return;
      const r = 0.11 + random() * 0.05;
      s.add(lump(r, 1, 0.3, i), vary(PALETTE.stone, random, 0.06), {
        at: [x, groundHeight(x, z) + 0.004, z], rotate: [0, random() * 6, 0], scale: [1.2, 0.26, 0.95],
      });
    });
  }

  // Fence following the front-left rim.
  const posts: Vector3[] = [];
  for (let a = 2.08; a < 3.02; a += 0.118) {
    const r = rimRadius(a) * 0.9;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    posts.push(new Vector3(x, groundHeight(x, z), z));
  }
  posts.forEach((p, i) => {
    s.block([0.075, 0.5, 0.075], vary(PALETTE.woodLight, random), { at: [p.x, p.y + 0.2, p.z], rotate: [(random() - 0.5) * 0.08, random(), (random() - 0.5) * 0.08] });
    const next = posts[i + 1];
    if (!next) return;
    const mid = p.clone().add(next).multiplyScalar(0.5);
    const span = next.clone().sub(p);
    const flat = Math.hypot(span.x, span.z);
    for (const h of [0.16, 0.33]) {
      s.block([flat + 0.08, 0.05, 0.035], vary(PALETTE.woodLight, random), {
        at: [mid.x, mid.y + h + (random() - 0.5) * 0.02, mid.z],
        rotate: [0, -Math.atan2(span.z, span.x), Math.atan2(span.y, flat)],
      }, 0.012);
    }
  });

  // Kitchen garden: framed soil, cabbages and a few pumpkins.
  {
    const c = Math.cos(GARDEN.yaw), n = Math.sin(GARDEN.yaw), y = groundHeight(GARDEN.x, GARDEN.z);
    const at = (u: number, h: number, v: number): [number, number, number] =>
      [GARDEN.x + u * c + v * n, y + h, GARDEN.z - u * n + v * c];
    const rotate: [number, number, number] = [0, GARDEN.yaw, 0];
    const { halfWidth: hw, halfDepth: hd } = GARDEN;
    s.block([hw * 2, 0.16, hd * 2], '#7a5841', { at: at(0, 0, 0), rotate });
    for (const v of [-1, 1]) s.block([hw * 2 + 0.1, 0.2, 0.06], PALETTE.wood, { at: at(0, 0.02, v * hd), rotate });
    for (const u of [-1, 1]) s.block([0.06, 0.2, hd * 2 + 0.1], PALETTE.wood, { at: at(u * hw, 0.02, 0), rotate });
    for (let row = -1; row <= 1; row++) {
      s.block([hw * 1.8, 0.07, 0.17], PALETTE.soil, { at: at(0, 0.085, row * 0.33), rotate }, 0.03);
      for (let i = 0; i < 5; i++) {
        const u = -0.6 + i * 0.3, pumpkin = row === 1;
        if (pumpkin) {
          if (i % 2) { s.add(lump(0.05, 1, 0.4, i), PALETTE.leaf, { at: at(u, 0.14, 0.33) }); continue; }
          s.add(lump(0.095, 2, 0.1, i), '#dd9150', { at: at(u, 0.17, 0.33), scale: [1, 0.78, 1] });
          s.box([0.02, 0.05, 0.02], PALETTE.pine, { at: at(u, 0.255, 0.33) });
        } else {
          s.add(lump(0.085, 1, 0.35, i + row * 7), row ? PALETTE.pineLight : PALETTE.leafLight, { at: at(u, 0.15, row * 0.33), scale: [1, 0.75, 1] });
        }
      }
    }
  }

  // Letterbox where the path leaves the garden.
  {
    const x = -0.2, z = 2.75, y = groundHeight(x, z);
    s.block([0.05, 0.42, 0.05], PALETTE.wood, { at: [x, y + 0.2, z] });
    s.block([0.15, 0.13, 0.24], PALETTE.teal, { at: [x, y + 0.45, z], rotate: [0, 0.35, 0] }, 0.04);
    s.box([0.014, 0.1, 0.05], PALETTE.roof, { at: [x + 0.085, y + 0.52, z] });
  }

  // A few grouped boulders anchor the empty corners.
  const boulders: [number, number, number][] = [
    [-5.0, 0.25, 0.27], [-5.2, 0.52, 0.15], [4.25, -2.35, 0.3], [4.55, -2.0, 0.17], [1.75, -0.98, 0.16],
    [-1.7, -3.7, 0.3], [-1.35, -3.85, 0.18], [4.3, 2.2, 0.24], [4.45, 1.9, 0.13], [-2.35, 3.55, 0.14], [0.75, 4.05, 0.2], [1.05, 4.15, 0.12],
  ];
  boulders.forEach(([x, z, r], i) => {
    const y = groundHeight(x, z);
    s.add(lump(r, 1, 0.45, i + 50), (_x, py, _z, out) => { out.set(py > y + r * 0.62 ? '#a7b187' : i % 2 ? PALETTE.stone : PALETTE.rockLight); }, {
      at: [x, y + r * 0.3, z], scale: [1.15, 0.85, 1],
    });
  });
  group.add(s.mesh(materials.matte));

  // Scattered plants: three flower colours in loose drifts, plus grass tufts.
  const scatter = (geometry: BufferGeometry, count: number, pick: () => [number, number], scale: number) => {
    const mesh = new InstancedMesh(geometry, materials.flora, count);
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0);
    let placed = 0;
    for (let tries = 0; placed < count && tries < count * 40; tries++) {
      const [x, z] = pick();
      if (!isOpen(x, z)) continue;
      q.setFromAxisAngle(up, random() * Math.PI * 2);
      m.compose(new Vector3(x, groundHeight(x, z) - 0.01, z), q, new Vector3().setScalar(scale * (0.75 + random() * 0.6)));
      mesh.setMatrixAt(placed++, m);
    }
    mesh.count = placed;
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    group.add(mesh);
  };
  const drift = (centres: [number, number][], spread: number) => (): [number, number] => {
    const [cx, cz] = centres[Math.floor(random() * centres.length)];
    const a = random() * Math.PI * 2, d = Math.sqrt(random()) * spread;
    return [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
  };
  scatter(tuftGeometry(), 320, () => [(random() - 0.5) * 12, (random() - 0.5) * 10], 1);
  scatter(flowerGeometry(PALETTE.flowerPink), 34, drift([[-1.75, 1.6], [1.0, 3.75], [1.2, -1.2]], 0.55), 1);
  scatter(flowerGeometry(PALETTE.flowerWhite), 38, drift([[0.75, 0.05], [-3.6, 0.2], [3.9, 0.65]], 0.6), 1);
  scatter(flowerGeometry(PALETTE.flowerGold), 26, drift([[0.1, 3.8], [-2.2, 1.0], [2.9, 0.2]], 0.5), 1);
  return group;
};
