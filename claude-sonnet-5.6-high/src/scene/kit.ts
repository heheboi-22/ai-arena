/**
 * A tiny modelling kit. Parts are vertex-painted and merged per material, so a
 * detailed object still costs only a draw call or two.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash3 } from '../math';

export const materials = {
  /** Matte, faceted: the default "carved wood / clay" look. */
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0 }),
  /** Matte with smooth normals, for soft round things. */
  soft: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
};

export interface Placement {
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: number | [number, number, number];
  /** Random brightness variation applied per part or per face. */
  shade?: number;
}

const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpColor = new THREE.Color();

/** Writes a flat colour (with optional per-face variation) into `geometry`. */
export function paint(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, shade = 0): THREE.BufferGeometry {
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const pos = geometry.attributes.position;
  tmpColor.set(color);
  for (let i = 0; i < count; i += 3) {
    const k = shade ? 1 + (hash3(pos.getX(i), pos.getY(i) + 3.1, pos.getZ(i) + i * 0.013) - 0.5) * shade : 1;
    for (let j = 0; j < 3 && i + j < count; j++) {
      colors[(i + j) * 3] = tmpColor.r * k;
      colors[(i + j) * 3 + 1] = tmpColor.g * k;
      colors[(i + j) * 3 + 2] = tmpColor.b * k;
    }
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/**
 * Pushes vertices around by a position-based hash, so duplicated vertices move
 * together and the surface stays closed.
 */
export function jitter(geometry: THREE.BufferGeometry, amount: number, seed = 0): THREE.BufferGeometry {
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const kx = Math.round(x * 1000) / 1000;
    const ky = Math.round(y * 1000) / 1000;
    const kz = Math.round(z * 1000) / 1000;
    pos.setXYZ(
      i,
      x + (hash3(kx + seed, ky, kz) - 0.5) * amount,
      y + (hash3(ky, kz + seed, kx) - 0.5) * amount,
      z + (hash3(kz, kx, ky + seed) - 0.5) * amount,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

export class Builder {
  private parts: THREE.BufferGeometry[] = [];

  add(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: Placement = {}): this {
    let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    g.deleteAttribute('uv');
    paint(g, color, at.shade ?? 0);
    const [px, py, pz] = at.pos ?? [0, 0, 0];
    const [rx, ry, rz] = at.rot ?? [0, 0, 0];
    const s = at.scale ?? 1;
    const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
    tmpMatrix.compose(
      tmpPos.set(px, py, pz),
      tmpQuat.setFromEuler(tmpEuler.set(rx, ry, rz, 'YXZ')),
      tmpScale.set(sx, sy, sz),
    );
    g.applyMatrix4(tmpMatrix);
    this.parts.push(g);
    geometry.dispose();
    return this;
  }

  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, at?: Placement): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, at);
  }

  /** Box with softened edges, for the toy-block feel. */
  block(w: number, h: number, d: number, color: THREE.ColorRepresentation, at?: Placement, radius = 0.05): this {
    return this.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(radius, w / 2, h / 2, d / 2)), color, at);
  }

  cylinder(
    top: number,
    bottom: number,
    height: number,
    segments: number,
    color: THREE.ColorRepresentation,
    at?: Placement,
  ): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, height, segments), color, at);
  }

  /** A faceted pebble / foliage clump. */
  blob(radius: number, color: THREE.ColorRepresentation, at?: Placement, detail = 0, rough = 0.25): this {
    const g = new THREE.IcosahedronGeometry(radius, detail);
    jitter(g, radius * rough, at?.pos ? at.pos[0] * 7.3 + at.pos[2] : 0);
    return this.add(g, color, at);
  }

  get isEmpty(): boolean {
    return this.parts.length === 0;
  }

  build(material: THREE.Material = materials.matte, { cast = true, receive = true } = {}): THREE.Mesh {
    const merged = mergeGeometries(this.parts, false);
    for (const part of this.parts) part.dispose();
    this.parts = [];
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  }
}

/** Soft round sprite texture drawn on a canvas, used for glows and particles. */
export function glowTexture(hardness = 0): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(Math.max(0.01, hardness), 'rgba(255,255,255,0.85)');
  g.addColorStop(Math.min(0.99, hardness + 0.3), 'rgba(255,255,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
