import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  IcosahedronGeometry,
  Material,
  Mesh,
  PlaneGeometry,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm3 } from '../util/math';

/** Bake a transform into a geometry so several pieces can be merged into one draw call. */
export function place(
  geometry: BufferGeometry,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
): BufferGeometry {
  if (rx) geometry.rotateX(rx);
  if (ry) geometry.rotateY(ry);
  if (rz) geometry.rotateZ(rz);
  geometry.translate(x, y, z);
  return geometry;
}

/** BoxGeometry with a baked position and rotation, ready to merge with its siblings. */
export function box(w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): BufferGeometry {
  return place(new BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
}

export function mesh(geometry: BufferGeometry, material: Material, shadows = true): Mesh {
  const m = new Mesh(geometry, material);
  m.castShadow = shadows;
  m.receiveShadow = shadows;
  return m;
}

/**
 * A window facing +z: cream frame plate, sill and cross mullions around a glass pane.
 * Returned in local space so callers can place, rotate and merge them freely.
 */
export function windowParts(w: number, h: number): { trim: BufferGeometry; glass: BufferGeometry } {
  const trim = mergeGeometries([
    new BoxGeometry(w + 0.12, h + 0.12, 0.06),
    box(w + 0.22, 0.06, 0.12, 0, -h / 2 - 0.09, 0.03),
    box(0.035, h, 0.03, 0, 0, 0.04),
    box(w, 0.035, 0.03, 0, 0, 0.04),
  ]);
  const glass = place(new PlaneGeometry(w, h), 0, 0, 0.035);
  return { trim: trim as BufferGeometry, glass };
}

/**
 * A sphere pulled into a lumpy, hand-made shape. Polyhedra come non-indexed,
 * so it is re-indexed first and the displaced surface keeps smooth normals.
 */
export function lumpySphere(radius: number, detail: number, seed: number, lump = 0.5): BufferGeometry {
  const base = new IcosahedronGeometry(1, detail);
  base.deleteAttribute('uv');
  const geometry = mergeVertices(base);
  const position = geometry.getAttribute('position') as BufferAttribute;
  const v = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < position.count; i++) {
    v.x = position.getX(i);
    v.y = position.getY(i);
    v.z = position.getZ(i);
    const n = fbm3(v.x * 1.5 + seed, v.y * 1.5 + seed * 0.7, v.z * 1.5 + seed * 1.3, 3);
    const scale = radius * (1 + (n - 0.5) * lump);
    position.setXYZ(i, v.x * scale, v.y * scale, v.z * scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A faceted rock: displaced icosahedron with flat normals. */
export function rockGeometry(radius: number, seed: number, detail = 1): BufferGeometry {
  const base = new IcosahedronGeometry(1, detail);
  const position = base.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const n = fbm3(x * 1.8 + seed, y * 1.8 + seed * 0.3, z * 1.8 + seed * 0.9, 3);
    const scale = radius * (0.85 + (n - 0.5) * 0.7);
    position.setXYZ(i, x * scale, y * scale * 0.8, z * scale);
  }
  const flat = base.index ? base.toNonIndexed() : base;
  flat.computeVertexNormals();
  return flat;
}

/** Add a per-vertex colour attribute from a callback. */
export function paintVertices(geometry: BufferGeometry, color: (x: number, y: number, z: number, out: Color) => void): BufferGeometry {
  const position = geometry.getAttribute('position') as BufferAttribute;
  const colors = new Float32Array(position.count * 3);
  const c = new Color();
  for (let i = 0; i < position.count; i++) {
    color(position.getX(i), position.getY(i), position.getZ(i), c);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}
