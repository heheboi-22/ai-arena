import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Object3D,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { WindField } from '../environment/wind';
import { fbm3, mulberry32 } from '../util/math';
import { groundHeight, pondDistance } from './island';
import type { Materials } from './materials';
import { PALETTE } from './palette';
import { lumpySphere, mesh, paintVertices, place } from './parts';

export type TreeKind = 'round' | 'pine' | 'birch' | 'bush';

export interface TreeSpec {
  x: number;
  z: number;
  kind: TreeKind;
  scale: number;
}

interface Tree {
  pivot: Group;
  inner: Group;
  phase: number;
  freq: number;
  amp: number;
}

const LEAF = PALETTE.leaf.map((c) => new Color(c));
const PINE = new Color(PALETTE.pine);
const PINE_LIGHT = new Color(PALETTE.pineLight);

/** Paint a canopy: two greens blended by noise, a little darker underneath. */
function paintCanopy(geometry: BufferGeometry, seed: number, a: Color, b: Color): BufferGeometry {
  return paintVertices(geometry, (x, y, z, out) => {
    const n = fbm3(x * 3 + seed, y * 3 + seed, z * 3, 2);
    out.copy(a).lerp(b, n);
    out.multiplyScalar(0.78 + 0.22 * Math.min(1, Math.max(0, y * 0.6 + 0.6)));
  });
}

function roundTree(seed: number): { trunk: BufferGeometry; canopy: BufferGeometry } {
  const trunk = place(new CylinderGeometry(0.09, 0.16, 1.3, 7), 0, 0.65, 0);
  const a = LEAF[seed % LEAF.length];
  const b = LEAF[(seed + 1) % LEAF.length];
  const canopy = mergeGeometries([
    paintCanopy(place(lumpySphere(0.7, 2, seed * 3.1, 0.5), 0, 1.62, 0), seed, a, b),
    paintCanopy(place(lumpySphere(0.47, 2, seed * 3.1 + 1.7, 0.55), 0.4, 1.35, 0.22), seed + 2, a, b),
    paintCanopy(place(lumpySphere(0.45, 2, seed * 3.1 + 4.2, 0.55), -0.36, 1.42, -0.18), seed + 4, b, a),
    paintCanopy(place(lumpySphere(0.4, 2, seed * 3.1 + 7.9, 0.5), 0.05, 1.38, -0.42), seed + 6, a, b),
  ]) as BufferGeometry;
  return { trunk, canopy };
}

function pineTree(seed: number): { trunk: BufferGeometry; canopy: BufferGeometry } {
  const trunk = place(new CylinderGeometry(0.07, 0.13, 1.0, 7), 0, 0.5, 0);
  const tiers = [0.64, 0.52, 0.4].map((r, i) => {
    const y = 0.9 + i * 0.52;
    const cone = new ConeGeometry(r, 0.95, 9).toNonIndexed();
    cone.computeVertexNormals();
    return paintVertices(place(cone, 0, y, 0, 0, (seed + i) * 0.7, 0), (_x, py, _z, out) => {
      out.copy(PINE).lerp(PINE_LIGHT, Math.min(1, Math.max(0, (py - 0.45) / 2.1)));
    });
  });
  return { trunk, canopy: mergeGeometries(tiers) as BufferGeometry };
}

function birchTree(seed: number): { trunk: BufferGeometry; canopy: BufferGeometry } {
  const trunk = place(new CylinderGeometry(0.05, 0.085, 1.6, 7), 0, 0.8, 0);
  const a = LEAF[3];
  const b = LEAF[1];
  const canopy = mergeGeometries([
    paintCanopy(place(lumpySphere(0.44, 2, seed * 2.3, 0.45), 0, 1.95, 0, 0, 0, 0).scale(1, 1.35, 1), seed, a, b),
    paintCanopy(place(lumpySphere(0.28, 2, seed * 2.3 + 3.3, 0.5), 0.26, 1.55, 0.14), seed + 3, b, a),
  ]) as BufferGeometry;
  return { trunk, canopy };
}

function bush(seed: number): { trunk: BufferGeometry; canopy: BufferGeometry } {
  const a = LEAF[0];
  const b = LEAF[2];
  const canopy = mergeGeometries([
    paintCanopy(place(lumpySphere(0.34, 2, seed * 1.7, 0.5), 0, 0.26, 0), seed, a, b),
    paintCanopy(place(lumpySphere(0.26, 2, seed * 1.7 + 2.9, 0.5), 0.28, 0.19, 0.14), seed + 2, b, a),
    paintCanopy(place(lumpySphere(0.22, 2, seed * 1.7 + 5.1, 0.5), -0.26, 0.17, -0.1), seed + 4, a, b),
  ]) as BufferGeometry;
  const trunk = new CylinderGeometry(0.01, 0.01, 0.01, 3);
  return { trunk, canopy };
}

const SWAY: Record<TreeKind, { amp: number; freq: number }> = {
  round: { amp: 0.085, freq: 1.0 },
  pine: { amp: 0.045, freq: 1.3 },
  birch: { amp: 0.11, freq: 1.2 },
  bush: { amp: 0.07, freq: 1.6 },
};

export interface Vegetation {
  group: Group;
  update(wind: WindField): void;
}

/**
 * Trees, blossom clusters and grass tufts. Each tree pivots at its root and
 * leans downwind by an amount proportional to the shared wind strength, so at
 * zero wind everything stands still.
 */
export function createVegetation(
  mats: Materials,
  specs: TreeSpec[],
  flowerSpots: ReadonlyArray<{ x: number; z: number }>,
  isClear: (x: number, z: number) => boolean,
  seed: number,
): Vegetation {
  const rng = mulberry32(seed);
  const group = new Group();
  group.name = 'vegetation';
  const trees: Tree[] = [];

  specs.forEach((spec, i) => {
    const pivot = new Group();
    pivot.position.set(spec.x, groundHeight(spec.x, spec.z) - 0.06, spec.z);
    const inner = new Group();
    inner.rotation.y = rng() * Math.PI * 2;
    pivot.add(inner);

    const parts =
      spec.kind === 'pine' ? pineTree(i) : spec.kind === 'birch' ? birchTree(i) : spec.kind === 'bush' ? bush(i) : roundTree(i);
    if (spec.kind !== 'bush') inner.add(mesh(parts.trunk, spec.kind === 'birch' ? mats.birch : mats.bark));
    inner.add(mesh(parts.canopy, mats.foliage));
    inner.scale.setScalar(spec.scale);
    group.add(pivot);
    trees.push({ pivot, inner, phase: rng() * Math.PI * 2, ...SWAY[spec.kind] });
  });

  // blossoms in loose clusters, one colour per patch
  const blossomGeo = new SphereGeometry(0.05, 6, 5).scale(1, 0.7, 1);
  const blossoms = new InstancedMesh(blossomGeo, mats.flower, 140);
  const tuftGeo = new ConeGeometry(0.05, 0.2, 5).translate(0, 0.1, 0);
  const tufts = new InstancedMesh(tuftGeo, mats.tuft, 320);
  blossoms.castShadow = tufts.castShadow = false;
  const dummy = new Object3D();
  const color = new Color();

  let n = 0;
  flowerSpots.forEach((spot, i) => {
    for (let k = 0; k < 20 && n < 140; k++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 0.42;
      const x = spot.x + Math.cos(a) * r;
      const z = spot.z + Math.sin(a) * r;
      if (!isClear(x, z)) continue;
      dummy.position.set(x, groundHeight(x, z) + 0.06, z);
      dummy.rotation.set(0, rng() * 6, 0);
      dummy.scale.setScalar(0.8 + rng() * 0.5);
      dummy.updateMatrix();
      blossoms.setMatrixAt(n, dummy.matrix);
      color.set(PALETTE.flower[i % PALETTE.flower.length]).offsetHSL(0, 0, (rng() - 0.5) * 0.08);
      blossoms.setColorAt(n, color);
      n++;
    }
  });
  blossoms.count = n;

  let m = 0;
  for (let k = 0; k < 1600 && m < 320; k++) {
    const x = (rng() - 0.5) * 9.6;
    const z = (rng() - 0.5) * 9.6;
    if (!isClear(x, z) || pondDistance(x, z) < 1.35) continue;
    dummy.position.set(x, groundHeight(x, z) - 0.01, z);
    dummy.rotation.set((rng() - 0.5) * 0.5, rng() * 6, (rng() - 0.5) * 0.5);
    dummy.scale.set(0.7 + rng() * 0.5, 0.55 + rng() * 0.6, 0.7 + rng() * 0.5);
    dummy.updateMatrix();
    tufts.setMatrixAt(m, dummy.matrix);
    m++;
  }
  tufts.count = m;
  blossoms.instanceMatrix.needsUpdate = true;
  tufts.instanceMatrix.needsUpdate = true;
  if (blossoms.instanceColor) blossoms.instanceColor.needsUpdate = true;
  group.add(blossoms, tufts);

  const axis = new Vector3();
  const quaternion = new Quaternion();
  return {
    group,
    update(wind) {
      // lean around the axis perpendicular to the wind, so tops tip the way the air moves
      axis.set(wind.direction.z, 0, -wind.direction.x).normalize();
      for (const tree of trees) {
        const lean = wind.strength * tree.amp * (0.55 + 0.45 * Math.sin(wind.phase * tree.freq + tree.phase));
        quaternion.setFromAxisAngle(axis, lean);
        tree.pivot.quaternion.copy(quaternion);
        tree.inner.rotation.z = wind.strength * 0.035 * Math.sin(wind.phase * tree.freq * 1.4 + tree.phase * 2.3);
      }
    },
  };
}
