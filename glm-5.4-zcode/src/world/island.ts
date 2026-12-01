import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  MeshStandardMaterial,
  type Texture,
} from 'three';
import { clamp, fbm2, lerp, smoothstep } from '../util/math';
import { PALETTE } from './palette';

export const ISLAND_RADIUS = 5;
export const UNDERSIDE_DEPTH = 5.8;

/** The pond is an ellipse carved into the top; `level` is the water surface height. */
export const POND = { x: 1.55, z: 2.05, rx: 1.5, rz: 1.1, level: -0.14, depth: 0.42 };

/** Radius of the grassy rim at a given polar angle. */
export function rimRadius(theta: number): number {
  return (
    ISLAND_RADIUS *
    (1 + 0.08 * Math.sin(3 * theta + 0.8) + 0.045 * Math.sin(5 * theta + 2.1) + 0.025 * Math.sin(7 * theta + 4.3))
  );
}

/** ~1 at the pond's shoreline ring, <1 inside the basin, >1 on the bank. */
export function pondDistance(x: number, z: number): number {
  const dx = (x - POND.x) / POND.rx;
  const dz = (z - POND.z) / POND.rz;
  const a = Math.atan2(dz, dx);
  const wobble = 1 + 0.07 * Math.sin(a * 3 + 1.2) + 0.04 * Math.sin(a * 5 + 0.4);
  return Math.hypot(dx, dz) * wobble;
}

/** Terrain height with the pond basin carved out. Use this to sit anything on the grass. */
export function groundHeight(x: number, z: number): number {
  let h = baseHeight(x, z);
  const p = pondDistance(x, z);
  if (p < 1.6) {
    h = lerp(h, POND.level - POND.depth, smoothstep(1.55, 0.65, p));
  }
  return h;
}

function baseHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const u = r / rimRadius(Math.atan2(z, x));
  const dome = 0.5 * (1 - u * u);
  const bumps = 0.16 * (fbm2(x * 0.5 + 3.1, z * 0.5 + 7.7, 3) - 0.5) + 0.04 * (fbm2(x * 2.3, z * 2.3, 2) - 0.5);
  // a gentle knoll that lifts the windmill
  const kx = x - 2.3;
  const kz = z + 1.9;
  const knoll = 0.22 * Math.exp(-(kx * kx + kz * kz) / 1.8);
  return dome + bumps + knoll;
}

/** Radius profile of the rocky underside; s = 0 at the rim, 1 at the tip. */
function undersideRadius(s: number): number {
  return Math.pow(1 - smoothstep(0.04, 1, s), 0.85);
}

function undersideDrop(s: number): number {
  return UNDERSIDE_DEPTH * (0.35 * s + 0.65 * Math.pow(s, 1.5));
}

/**
 * Point-in-island test used by the rain so drops never fall through the land.
 * Slightly generous around the rocky underside.
 */
export function islandContains(x: number, y: number, z: number): boolean {
  const r = Math.hypot(x, z);
  const theta = Math.atan2(z, x);
  const rim = rimRadius(theta);
  if (r <= rim) return y <= groundHeight(x, z);
  if (y > 0.1 || y < -UNDERSIDE_DEPTH - 0.6) return false;

  // invert the drop profile for this height, then compare against the (widened) radius
  const target = -y / UNDERSIDE_DEPTH;
  let s = 0.5;
  for (let i = 0; i < 6; i++) {
    const f = 0.35 * s + 0.65 * Math.pow(s, 1.5) - target;
    const df = 0.35 + 0.975 * Math.sqrt(s);
    s = clamp(s - f / df, 0, 1);
  }
  const maxRadius = rim * undersideRadius(s) * 1.1 + 0.5 * s * (1 - s);
  const drift = s * s;
  return Math.hypot(x - 0.35 * drift, z + 0.25 * drift) <= maxRadius;
}

const C = {
  grassDark: new Color(PALETTE.grassDark),
  grassLight: new Color(PALETTE.grassLight),
  grassWarm: new Color(PALETTE.grassWarm),
  sand: new Color(PALETTE.sand),
  sandWet: new Color(PALETTE.sandWet),
  silt: new Color('#6f6a4c'),
  dirt: new Color(PALETTE.dirt),
  rockDark: new Color(PALETTE.rockDark),
  rockLight: new Color(PALETTE.rockLight),
};

const tmpColor = new Color();

function topColor(x: number, z: number, h: number, out: Color): void {
  const n = fbm2(x * 0.9 + 1.7, z * 0.9 + 4.2, 3);
  const m = fbm2(x * 3.1 + 9, z * 3.1 + 2, 2);
  out.copy(C.grassDark).lerp(C.grassLight, n);
  if (m > 0.58) out.lerp(C.grassWarm, (m - 0.58) * 1.6);

  // beach and wet band around the pond
  const p = pondDistance(x, z);
  if (p < 1.8) {
    out.lerp(C.sand, smoothstep(1.8, 1.3, p));
    out.lerp(C.sandWet, smoothstep(POND.level + 0.1, POND.level - 0.02, h) * 0.85);
    out.lerp(C.silt, smoothstep(POND.level - 0.05, POND.level - 0.3, h) * 0.8);
  }

  // bare earth where the grass rolls over the rim
  const u = Math.hypot(x, z) / rimRadius(Math.atan2(z, x));
  out.lerp(C.dirt, smoothstep(0.955, 1.0, u));
}

function rockColor(theta: number, s: number, out: Color): void {
  const n = fbm2(Math.cos(theta) * 2.2 + 7.3 + s * 1.5, Math.sin(theta) * 2.2 + s * 4, 3);
  const strata = 0.5 + 0.5 * Math.sin(s * 30 + fbm2(Math.cos(theta) * 3, Math.sin(theta) * 3 + s * 2, 2) * 6);
  out.copy(C.rockDark).lerp(C.rockLight, n * 0.8 + 0.2 * (1 - s));
  out.lerp(C.rockDark, smoothstep(0.55, 1, strata) * 0.35);
  // soil layer, then the grass overhang right at the lip
  out.lerp(C.dirt, 1 - smoothstep(0.03, 0.1, s));
  out.lerp(C.grassDark, 1 - smoothstep(0.0, 0.022, s));
}

export function createIsland(grain: Texture): Mesh {
  const segments = 144;
  const topRings = 34;
  const underRings = 36;
  const rings = topRings + underRings;

  const positions = new Float32Array((rings + 1) * (segments + 1) * 3);
  const colors = new Float32Array(positions.length);
  const uvs = new Float32Array((rings + 1) * (segments + 1) * 2);
  const indices: number[] = [];

  const setVertex = (i: number, j: number, x: number, y: number, z: number, u: number, v: number, color: Color) => {
    const vertex = i * (segments + 1) + j;
    const k = vertex * 3;
    positions[k] = x;
    positions[k + 1] = y;
    positions[k + 2] = z;
    colors[k] = color.r;
    colors[k + 1] = color.g;
    colors[k + 2] = color.b;
    uvs[vertex * 2] = u;
    uvs[vertex * 2 + 1] = v;
  };

  for (let i = 0; i <= rings; i++) {
    for (let j = 0; j <= segments; j++) {
      const theta = (j / segments) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const rim = rimRadius(theta);

      if (i <= topRings) {
        const u = i / topRings;
        const rho = u * rim;
        const x = cos * rho;
        const z = sin * rho;
        const y = groundHeight(x, z);
        topColor(x, z, y, tmpColor);
        setVertex(i, j, x, y, z, x / 11 + 0.5, z / 11 + 0.5, tmpColor);
      } else {
        const s = (i - topRings) / underRings;
        const rimY = groundHeight(cos * rim, sin * rim);
        const lump = (fbm2(cos * 2.2 + 7.3 + s * 1.5, sin * 2.2 + s * 4, 3) - 0.5) * 2;
        let rho = rim * undersideRadius(s);
        rho *= 1 + 0.11 * lump * smoothstep(0, 0.18, s) * (1 - s * 0.5);
        rho += 0.22 * Math.sin(theta * 3 + 1) * s * (1 - s) * 2;
        let y = rimY - undersideDrop(s);
        y += 0.3 * (fbm2(cos * 4 + 2, sin * 4 + s * 5 + 3, 2) - 0.5) * smoothstep(0, 0.12, s) * (1 - s);
        const drift = s * s;
        const x = cos * rho + 0.35 * drift;
        const z = sin * rho - 0.25 * drift;
        rockColor(theta, s, tmpColor);
        setVertex(i, j, x, y, z, (j / segments) * 8, s * 4, tmpColor);
      }
    }
  }

  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * (segments + 1) + j;
      const b = a + 1;
      const c = a + (segments + 1);
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // the wrap seam duplicates a column of vertices; average their normals so no seam shows
  const normals = geometry.getAttribute('normal') as BufferAttribute;
  for (let i = 0; i <= rings; i++) {
    const a = (i * (segments + 1)) * 3;
    const b = (i * (segments + 1) + segments) * 3;
    for (let k = 0; k < 3; k++) {
      const avg = (normals.array[a + k] + normals.array[b + k]) / 2;
      normals.array[a + k] = avg;
      normals.array[b + k] = avg;
    }
  }
  normals.needsUpdate = true;

  const material = new MeshStandardMaterial({
    vertexColors: true,
    map: grain,
    roughness: 0.95,
    metalness: 0,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'island';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
