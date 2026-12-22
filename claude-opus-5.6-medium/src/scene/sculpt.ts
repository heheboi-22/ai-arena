import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, Euler, IcosahedronGeometry,
  Matrix4, Mesh, Quaternion, Vector3, type ColorRepresentation, type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise } from '../core/math';

type Vec = readonly [number, number, number];

export interface Placement {
  at?: Vec;
  rotate?: Vec;
  scale?: Vec | number;
}

/** Returns a colour for a vertex at (x, y, z) in the sculpt's own space. */
export type Paint = ColorRepresentation | ((x: number, y: number, z: number, out: Color) => void);

const matrixOf = ({ at = [0, 0, 0], rotate = [0, 0, 0], scale = 1 }: Placement): Matrix4 => {
  const s: Vec = typeof scale === 'number' ? [scale, scale, scale] : scale;
  return new Matrix4().compose(
    new Vector3(...at),
    new Quaternion().setFromEuler(new Euler(...rotate)),
    new Vector3(...s),
  );
};

/**
 * Collects many small shapes, paints them with vertex colours and fuses them
 * into one geometry. A whole house wall ends up as a single draw call.
 */
export class Sculpt {
  private parts: BufferGeometry[] = [];

  add(source: BufferGeometry, paint: Paint, placement: Placement = {}): this {
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
    }
    geometry.clearGroups();
    geometry.applyMatrix4(matrixOf(placement));

    const position = geometry.getAttribute('position');
    const colors = new Float32Array(position.count * 3);
    const color = new Color();
    if (typeof paint !== 'function') color.set(paint);
    for (let i = 0; i < position.count; i++) {
      if (typeof paint === 'function') paint(position.getX(i), position.getY(i), position.getZ(i), color);
      color.toArray(colors, i * 3);
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    this.parts.push(geometry);
    return this;
  }

  /** Soft-edged block, the "carved wood" workhorse. */
  block(size: Vec, paint: Paint, placement: Placement = {}, bevel = 0.02): this {
    const r = Math.min(bevel, Math.min(...size) * 0.45);
    return this.add(new RoundedBoxGeometry(...size, 1, r), paint, placement);
  }

  /** Plain box, for small or numerous pieces. */
  box(size: Vec, paint: Paint, placement: Placement = {}): this {
    return this.add(new BoxGeometry(...size), paint, placement);
  }

  geometry(): BufferGeometry {
    const merged = mergeGeometries(this.parts);
    this.parts.forEach((part) => part.dispose());
    this.parts = [];
    return merged;
  }

  mesh(material: Material, shadows = true): Mesh {
    const mesh = new Mesh(this.geometry(), material);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    return mesh;
  }
}

/** An irregular rounded lump: rocks, foliage and cloud puffs. */
export const lump = (radius: number, detail: number, roughness: number, seed: number, smooth = false): BufferGeometry => {
  let geometry: BufferGeometry = new IcosahedronGeometry(radius, detail);
  if (smooth) {
    // Shared vertices give rounded shading instead of facets.
    geometry.deleteAttribute('uv');
    geometry.deleteAttribute('normal');
    geometry = mergeVertices(geometry);
  }
  const position = geometry.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const n = v.clone().divideScalar(radius);
    v.multiplyScalar(1 + roughness * noise(n.x * 1.9 + seed * 7.3, n.y * 1.9 + seed * 3.1, n.z * 1.9 + seed));
    position.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
};

/** A slight random lightness shift, so repeated parts look hand-painted. */
export const vary = (base: ColorRepresentation, random: () => number, amount = 0.05): Color =>
  new Color(base).offsetHSL((random() - 0.5) * amount * 0.25, 0, (random() - 0.5) * amount * 2);
