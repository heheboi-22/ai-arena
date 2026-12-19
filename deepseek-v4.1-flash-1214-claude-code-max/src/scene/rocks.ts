import * as THREE from 'three';
import { hash2 } from '../utils/math';

export const rockMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.93,
  metalness: 0,
  flatShading: true,
});

export interface RockOptions {
  seed: number;
  detail?: 0 | 1;
  scale?: [number, number, number];
  mossy?: boolean;
  warm?: number;
}

const STONE_WARM = new THREE.Color('#978b7b');
const STONE_COOL = new THREE.Color('#7c7a7c');
const STONE_LIGHT = new THREE.Color('#b0a594');
const STONE_DARK = new THREE.Color('#5f5e66');
const STONE_MOSS = new THREE.Color('#7e915d');

/** Hand-chipped boulder geometry with baked, flat-shaded colour facets. */
export function createRockGeometry(opts: RockOptions): THREE.BufferGeometry {
  const detail = opts.detail ?? 0;
  const seed = opts.seed;
  const scale = opts.scale ?? [1, 1, 1];
  const base = new THREE.IcosahedronGeometry(1, detail);
  const geo = base.index ? base.toNonIndexed() : base;
  if (geo !== base) base.dispose();
  geo.deleteAttribute('uv');
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const l = Math.hypot(x, y, z) || 1;
    const nx = x / l;
    const ny = y / l;
    const nz = z / l;
    const f =
      1 +
      0.2 * Math.sin(nx * 2.3 + seed * 1.1) +
      0.15 * Math.cos(ny * 3.1 + seed * 1.7) +
      0.14 * Math.sin(nz * 2.7 + seed * 0.6) +
      0.08 * Math.sin((nx + ny + nz) * 4.2 + seed * 2.3);
    pos.setXYZ(i, nx * f * scale[0], ny * f * scale[1], nz * f * scale[2]);
  }
  geo.computeVertexNormals();

  const normals = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const warm = opts.warm ?? 0.55;
  for (let i = 0; i < pos.count; i += 3) {
    const face = i / 3;
    const ny = (normals.getY(i) + normals.getY(i + 1) + normals.getY(i + 2)) / 3;
    const nx = (normals.getX(i) + normals.getX(i + 1) + normals.getX(i + 2)) / 3;
    const tone = 1 + (hash2(seed * 1.3 + face * 0.7, face * 1.27 + 0.3) - 0.5) * 0.2;
    c.copy(STONE_COOL).lerp(STONE_WARM, warm);
    c.lerp(STONE_LIGHT, Math.max(0, ny) * 0.42 + Math.max(0, nx) * 0.1);
    c.lerp(STONE_DARK, Math.max(0, -ny) * 0.45);
    c.multiplyScalar(tone);
    if (opts.mossy && ny > 0.45 && hash2(seed, face * 2.1) > 0.32) {
      c.lerp(STONE_MOSS, 0.62);
    }
    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = c.r;
      colors[(i + k) * 3 + 1] = c.g;
      colors[(i + k) * 3 + 2] = c.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}
