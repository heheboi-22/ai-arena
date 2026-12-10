import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  PointLight,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Materials } from './materials';
import { PALETTE } from './palette';
import { box, lumpySphere, mesh, paintVertices, place, rockGeometry } from './parts';
import { LAYOUT, pathPoints } from './layout';
import { POND, groundHeight } from './island';
import { mulberry32 } from '../util/math';

export interface Props {
  group: Group;
  lanternLight: PointLight;
  update(t: number, dt: number, lights: number, night: number, reducedMotion: boolean): void;
}

interface Floater {
  group: Group;
  baseY: number;
  phase: number;
}

/** A box stretched between two points, used for fence rails. */
function railBetween(start: Vector3, end: Vector3, h: number, d: number): BufferGeometry {
  const dir = new Vector3().subVectors(end, start);
  const geometry = new BoxGeometry(dir.length(), h, d);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), dir.normalize()));
  geometry.translate((start.x + end.x) / 2, (start.y + end.y) / 2, (start.z + end.z) / 2);
  return geometry;
}

export function createProps(mats: Materials, seed: number): Props {
  const rng = mulberry32(seed);
  const group = new Group();
  group.name = 'props';

  // --- fence: posts roughly every half unit, two rails between the corners
  const fence: BufferGeometry[] = [];
  const corners = LAYOUT.fence;
  const post = (x: number, z: number) => {
    const y = groundHeight(x, z);
    fence.push(box(0.08, 0.46, 0.08, x, y + 0.2, z), box(0.11, 0.03, 0.11, x, y + 0.44, z));
  };
  for (let i = 0; i < corners.length - 1; i++) {
    const a = corners[i];
    const b = corners[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      post(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
    }
    // rails follow the ground at each end
    for (const h of [0.2, 0.36]) {
      fence.push(
        railBetween(
          new Vector3(a.x, groundHeight(a.x, a.z) + h, a.z),
          new Vector3(b.x, groundHeight(b.x, b.z) + h, b.z),
          0.045,
          0.035,
        ),
      );
    }
  }
  const last = corners[corners.length - 1];
  post(last.x, last.z);
  group.add(mesh(mergeGeometries(fence) as BufferGeometry, mats.wood));

  // --- stepping stones from the door to the dock
  const stones: BufferGeometry[] = [];
  pathPoints(9).forEach((p, i) => {
    const r = 0.17 + rng() * 0.05;
    const stone = new CylinderGeometry(r, r * 1.1, 0.07, 7);
    stone.scale(1 + (i % 2) * 0.15, 1, 0.8 + rng() * 0.3);
    const x = p.x + (rng() - 0.5) * 0.1;
    const z = p.z + (rng() - 0.5) * 0.1;
    place(stone, x, groundHeight(x, z) + 0.02, z, 0, rng() * 3, 0);
    stones.push(stone);
  });
  group.add(mesh(mergeGeometries(stones) as BufferGeometry, mats.stone));

  // --- little wooden dock reaching into the pond
  const dock = LAYOUT.dock;
  const deckY = groundHeight(dock.x, dock.z + 0.55) + 0.06;
  const planks: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    planks.push(box(0.52, 0.05, 0.19, dock.x, deckY, dock.z - 0.46 + i * 0.23));
  }
  group.add(mesh(mergeGeometries(planks) as BufferGeometry, mats.wood));
  const legs: BufferGeometry[] = [];
  for (const sx of [-0.22, 0.22]) {
    for (const sz of [-0.5, 0.5]) {
      const x = dock.x + sx;
      const z = dock.z + sz;
      const top = deckY + 0.1;
      const bottom = Math.min(groundHeight(x, z), POND.level - POND.depth) - 0.05;
      legs.push(new CylinderGeometry(0.04, 0.05, top - bottom, 7).translate(x, (top + bottom) / 2, z));
    }
  }
  group.add(mesh(mergeGeometries(legs) as BufferGeometry, mats.woodDark));

  // --- boulders around the rim and the bank
  const rocks: BufferGeometry[] = [];
  LAYOUT.rocks.forEach((r, i) => {
    const geo = rockGeometry(r.r, i * 3.7 + 1, 1);
    place(geo, r.x, groundHeight(r.x, r.z) + r.r * 0.3, r.z, 0, rng() * 6, 0);
    rocks.push(geo);
  });
  group.add(mesh(mergeGeometries(rocks) as BufferGeometry, mats.stone));

  // --- reeds and lily pads at the water's edge, one vertex-coloured mesh
  const waterside: BufferGeometry[] = [];
  const green = new Color(PALETTE.leaf[2]);
  const cattail = new Color('#6b4a2e');
  const pad = new Color(PALETTE.leaf[0]);
  for (const [x, z] of [
    [2.95, 1.35],
    [2.8, 1.1],
    [3.05, 1.6],
    [0.5, 1.2],
    [0.35, 1.45],
  ]) {
    const base = groundHeight(x, z);
    const h = 0.5 + rng() * 0.25;
    const stem = paintVertices(new CylinderGeometry(0.012, 0.02, h, 5), (_px, _py, _pz, out) => out.copy(green));
    waterside.push(place(stem, x, base + h / 2, z, (rng() - 0.5) * 0.2, 0, (rng() - 0.5) * 0.2));
    const tip = paintVertices(new CylinderGeometry(0.03, 0.03, 0.12, 6), (_px, _py, _pz, out) => out.copy(cattail));
    waterside.push(tip.translate(x, base + h + 0.04, z));
  }
  for (const [x, z, r] of [
    [1.4, 1.7, 0.12],
    [2.1, 2.3, 0.1],
    [1.8, 2.65, 0.09],
  ]) {
    const lily = paintVertices(new CircleGeometry(r, 14), (_px, _py, _pz, out) => out.copy(pad));
    waterside.push(place(lily, x, POND.level + 0.004, z, -Math.PI / 2, 0, rng() * 6));
  }
  group.add(mesh(mergeGeometries(waterside.map((g) => g.toNonIndexed())) as BufferGeometry, mats.foliage, false));

  // --- lantern post beside the path, lit with the house
  const lp = LAYOUT.lantern;
  const lpY = groundHeight(lp.x, lp.z);
  const lx = lp.x;
  const lz = lp.z + 0.3;
  group.add(
    mesh(
      mergeGeometries([
        new CylinderGeometry(0.035, 0.05, 1.35, 7).translate(lp.x, lpY + 0.67, lp.z),
        box(0.04, 0.04, 0.36, lp.x, lpY + 1.32, lp.z + 0.16),
      ]) as BufferGeometry,
      mats.woodDark,
    ),
  );
  group.add(
    mesh(mergeGeometries([box(0.2, 0.04, 0.2, lx, lpY + 1.29, lz), box(0.17, 0.03, 0.17, lx, lpY + 1.07, lz)]) as BufferGeometry, mats.metal),
  );
  group.add(mesh(box(0.14, 0.19, 0.14, lx, lpY + 1.18, lz), mats.lantern, false));
  const lanternLight = new PointLight(PALETTE.amberHot, 0, 4, 2);
  lanternLight.position.set(lx, lpY + 1.18, lz);
  group.add(lanternLight);

  // --- small rocks drifting below the island, each with a cap of grass
  const floaters: Floater[] = [];
  LAYOUT.floaters.forEach((f, i) => {
    const g = new Group();
    // named so the camera framing can tell the drifting rocks from things standing on the island
    g.name = 'floater';
    g.position.set(f.x, f.y, f.z);
    // flattened so a dome of grass can cover the whole top
    const rock = place(rockGeometry(f.r, i * 5.3 + 2, 1), 0, -f.r * 0.25, 0);
    rock.scale(1, 0.55, 1);
    g.add(mesh(rock, mats.stone));
    const capColor = new Color(i % 2 === 0 ? PALETTE.grass : PALETTE.grassLight);
    const dome = lumpySphere(f.r * 0.82, 1, i * 2.1 + 0.5, 0.3);
    dome.scale(1, 0.42, 1);
    dome.computeVertexNormals();
    paintVertices(dome, (_px, _py, _pz, out) => out.copy(capColor));
    g.add(mesh(place(dome, 0, f.r * 0.26, 0), mats.foliage, false));
    group.add(g);
    floaters.push({ group: g, baseY: f.y, phase: i * 1.9 });
  });

  return {
    group,
    lanternLight,
    update(t, dt, lights, night, reducedMotion) {
      lanternLight.intensity = lights * (0.6 + 3 * night);
      const motion = reducedMotion ? 0.15 : 1;
      for (const f of floaters) {
        f.group.position.y = f.baseY + Math.sin(t * 0.6 + f.phase) * 0.12 * motion;
        f.group.rotation.y += dt * 0.05 * motion;
      }
    },
  };
}
