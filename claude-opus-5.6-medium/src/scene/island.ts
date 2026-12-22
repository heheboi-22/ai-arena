import {
  BufferAttribute, BufferGeometry, Color, Group, Mesh, Vector3,
} from 'three';
import type { Climate } from '../core/climate';
import { clamp, lerp, noise, seeded, smoothstep } from '../core/math';
import { PALETTE, type Materials } from './materials';
import { lump, Sculpt } from './sculpt';
import { groundHeight, pathDistance, pondFraction, rimRadius } from './terrain';

const color = (hex: string) => new Color(hex);

/** Builds an indexed surface from concentric rings. */
const ringSurface = (
  rings: number, segments: number, flip: boolean,
  point: (ring: number, angle: number, out: Vector3) => void,
): BufferGeometry => {
  const positions = new Float32Array((rings + 1) * segments * 3);
  const index: number[] = [];
  const p = new Vector3();
  for (let r = 0; r <= rings; r++) {
    for (let s = 0; s < segments; s++) {
      point(r / rings, (s / segments) * Math.PI * 2, p);
      p.toArray(positions, (r * segments + s) * 3);
      if (r === rings) continue;
      const a = r * segments + s, b = r * segments + ((s + 1) % segments);
      const c = a + segments, d = b + segments;
      if (flip) index.push(a, c, b, b, c, d);
      else index.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
};

const buildLawn = (materials: Materials): Mesh => {
  // The last rings tuck under the rim to form a soft, uneven turf lip.
  const rings = 64, segments = 180, lipStart = 0.92;
  const geometry = ringSurface(rings, segments, false, (t, angle, out) => {
    const rim = rimRadius(angle);
    if (t <= lipStart) {
      const r = rim * Math.pow(t / lipStart, 0.85);
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
      out.set(x, groundHeight(x, z), z);
      return;
    }
    const k = (t - lipStart) / (1 - lipStart);
    const drip = Math.max(0.24, 0.36 + 0.13 * Math.sin(angle * 17) + 0.16 * noise(angle * 6, 2.5) + 0.06 * Math.sin(angle * 41));
    const r = rim * (1 + 0.022 * Math.sin(k * Math.PI) - 0.012 * k);
    const x = Math.cos(angle) * rim, z = Math.sin(angle) * rim;
    out.set(Math.cos(angle) * r, groundHeight(x * 0.999, z * 0.999) - k * drip, Math.sin(angle) * r);
  });

  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const base = color(PALETTE.grass), light = color(PALETTE.grassLight), dark = color(PALETTE.grassDark);
  const sand = color(PALETTE.sand), bed = color('#5f7f7c'), path = color(PALETTE.path);
  const c = new Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    const patch = noise(x * 0.8 + 2, z * 0.8) * 0.65 + noise(x * 2.6, z * 2.6) * 0.35;
    c.copy(base).lerp(patch > 0 ? light : dark, Math.abs(patch) * 0.85);
    const ragged = noise(x * 5, z * 5) * 0.05;
    c.lerp(path, 0.9 * smoothstep(0.3, 0.17, pathDistance(x, z) + ragged));
    const p = pondFraction(x, z) + ragged;
    c.lerp(sand, smoothstep(1.24, 1.1, p));
    c.lerp(bed, smoothstep(1.0, 0.75, p));
    if (i >= segments * Math.floor(rings * lipStart)) c.lerp(dark, 0.45);
    c.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const mesh = new Mesh(geometry, materials.lawn);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
};

/** Depth of the underside: a few hanging peaks with terraced strata. */
const undersideDepth = (x: number, z: number, t: number): number => {
  const peak = (cx: number, cz: number, d: number, w: number) =>
    d * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * w * w));
  let depth = 0.55 + 1.35 * Math.pow(clamp(1 - t), 0.45);
  depth += peak(-0.5, 0.1, 2.5, 1.25) + peak(2.5, -0.4, 1.35, 0.85) + peak(-3.1, 0.5, 1.15, 0.8) + peak(0.9, 1.7, 0.9, 0.6);
  depth += 0.42 * noise(x * 1.1 + 11, z * 1.1) + 0.24 * noise(x * 2.6, z * 2.6 + 5);
  const step = 0.52;
  const shelf = Math.floor(depth / step) * step + step * smoothstep(0.35, 0.95, (depth / step) % 1);
  return lerp(depth, shelf, 0.6) * smoothstep(1.0, 0.9, t);
};

const buildUnderside = (materials: Materials): Mesh => {
  const smooth = ringSurface(22, 76, true, (t, angle, out) => {
    const f = 1 - Math.pow(1 - t, 1.5);
    const rim = rimRadius(angle) * 0.985;
    const jag = f > 0.3 ? 1 + 0.035 * noise(angle * 9, f * 9) : 1;
    const r = rim * f * jag;
    const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
    // The rock's upper edge follows the rolling rim, so turf and stone always meet.
    const edge = groundHeight(Math.cos(angle) * rimRadius(angle) * 0.999, Math.sin(angle) * rimRadius(angle) * 0.999) - 0.12;
    out.set(x, lerp(-0.3, edge, smoothstep(0.55, 1, f)) - undersideDepth(x, z, f), z);
  });
  const geometry = smooth.toNonIndexed();
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const soil = color(PALETTE.soil), rock = color(PALETTE.rock);
  const light = color(PALETTE.rockLight), dark = color(PALETTE.rockDark);
  const c = new Color(), random = seeded(5);
  for (let i = 0; i < position.count; i += 3) {
    // One flat colour per facet, as if each was brushed by hand.
    const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
    const x = position.getX(i), z = position.getZ(i);
    const band = Math.sin(y * 5.2 + noise(x * 0.7, z * 0.7) * 1.6);
    c.copy(rock).lerp(band > 0 ? light : dark, Math.abs(band) * 0.6);
    c.lerp(soil, smoothstep(-1.15, -0.6, y + noise(x * 2, z * 2) * 0.18));
    c.offsetHSL(0, 0, (random() - 0.5) * 0.045);
    for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const mesh = new Mesh(geometry, materials.matte);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
};

interface Pebble { mesh: Mesh; y: number; phase: number }

export class Island {
  readonly group = new Group();
  private pebbles: Pebble[] = [];

  constructor(materials: Materials) {
    this.group.add(buildLawn(materials), buildUnderside(materials));

    // Crumbs of the island that never quite fell away.
    const crumbs: [number, number, number, number][] = [
      [-5.3, -2.0, 0.6, 0.42], [-4.5, -3.0, 1.0, 0.22], [4.9, -2.3, 0.7, 0.34], [3.9, -3.5, 0.2, 0.2],
    ];
    crumbs.forEach(([x, y, z, size], i) => {
      const sculpt = new Sculpt().add(lump(size, 1, 0.5, i + 3), (_x, py, _z, out) => {
        out.set(py > size * 0.35 ? PALETTE.grass : i % 2 ? PALETTE.rock : PALETTE.rockLight);
      }, { scale: [1.15, 0.85, 1] });
      const mesh = sculpt.mesh(materials.matte);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      this.pebbles.push({ mesh, y, phase: i * 1.9 });
    });
  }

  update(climate: Climate): void {
    const amount = climate.reducedMotion ? 0 : 1;
    for (const { mesh, y, phase } of this.pebbles) {
      mesh.position.y = y + Math.sin(climate.time * 0.7 + phase) * 0.09 * amount;
      mesh.rotation.y = Math.sin(climate.time * 0.23 + phase) * 0.3 * amount;
    }
  }
}
