import * as THREE from 'three';
import { LAYOUT } from './layout';
import { PALETTE } from './materials';
import { TAU, clamp, fbm2, lerp, noise2, noise3, smoothstep } from '../lib/mathx';

const TOP_RINGS = 24;
const SEGS = 72;
const UNDER_RINGS = 8;

/** The island's outline: a gently irregular circle. */
export function rimRadius(theta: number): number {
  return (
    5.0 +
    0.55 * Math.sin(theta * 3 + 1.7) +
    0.35 * Math.sin(theta * 5 - 0.6) +
    0.2 * Math.sin(theta * 8 + 2.2)
  );
}

/** 1.0 exactly at the rim, < 1 inside, > 1 outside. */
export function islandFraction(x: number, z: number): number {
  return Math.hypot(x, z) / rimRadius(Math.atan2(z, x));
}

/** Ground height before the cottage pad and pond bowl are carved. */
function baseHeight(x: number, z: number, f: number): number {
  let h = 0.62 * (1 - f * f * 0.85);
  h += fbm2(x * 0.55 + 13.2, z * 0.55 - 7.7) * 0.17 * (1 - f * f * 0.5);
  const dx = x - LAYOUT.windmill.x;
  const dz = z - LAYOUT.windmill.z;
  h += LAYOUT.windmill.hill * Math.exp(-(dx * dx + dz * dz) / 1.7);
  h -= 0.32 * smoothstep(0.86, 1.03, f);
  return h;
}

const PAD_Y = baseHeight(LAYOUT.cottage.x, LAYOUT.cottage.z, islandFraction(LAYOUT.cottage.x, LAYOUT.cottage.z));

/**
 * The one height function everything agrees on: props sit on it, rain lands on it,
 * the mesh is built from it. Dome + noise, a windmill hill, a flattened cottage
 * yard and a pond bowl below the waterline.
 */
export function heightAt(x: number, z: number): number {
  const f = islandFraction(x, z);
  let h = baseHeight(x, z, f);
  const dc = Math.hypot(x - LAYOUT.cottage.x, z - LAYOUT.cottage.z);
  h = lerp(h, PAD_Y, smoothstep(LAYOUT.cottage.pad + 0.75, LAYOUT.cottage.pad * 0.45, dc));
  const dp = Math.hypot(x - LAYOUT.pond.x, z - LAYOUT.pond.z);
  h = lerp(h, -0.46, smoothstep(LAYOUT.pond.r + 0.7, LAYOUT.pond.r * 0.12, dp));
  return h;
}

const cTmp = new THREE.Color();

function grassColor(x: number, z: number, y: number, f: number, out: THREE.Color): THREE.Color {
  if (f >= 1.0) return out.set(PALETTE.soilDark);
  const n = fbm2(x * 0.85 + 31.7, z * 0.85 - 12.3, 2);
  out.set(PALETTE.grass).lerp(cTmp.set(PALETTE.grassLight), clamp(0.5 + n * 0.55, 0, 1));
  const dry = smoothstep(0.34, 0.78, y) * (0.5 + 0.5 * noise2(x * 0.4 - 5.1, z * 0.4 + 9.4));
  out.lerp(cTmp.set(PALETTE.meadow), clamp(dry, 0, 1) * 0.6);

  const dp = Math.hypot(x - LAYOUT.pond.x, z - LAYOUT.pond.z);
  const sandT = smoothstep(LAYOUT.pond.r + 0.6, LAYOUT.pond.r + 0.06, dp);
  if (sandT > 0.001) {
    out.lerp(cTmp.set(PALETTE.sand), sandT * smoothstep(-0.1, 0.12, y + 0.02));
    if (y < LAYOUT.waterLevel + 0.03) {
      out.lerp(cTmp.set(PALETTE.soil), smoothstep(LAYOUT.waterLevel + 0.03, LAYOUT.waterLevel - 0.3, y) * 0.85);
    }
  }
  out.lerp(cTmp.set(PALETTE.soilDark), smoothstep(0.9, 1.0, f) * 0.85);
  return out;
}

function rockColor(k: number, theta: number, out: THREE.Color): THREE.Color {
  if (k === 0) return out.set(PALETTE.soilDark);
  if (k === 1) return out.set(PALETTE.soil).lerp(cTmp.set(PALETTE.rock), 0.55);
  const depth = (k - 1) / (UNDER_RINGS - 1);
  out.set(PALETTE.rockWarm).lerp(cTmp.set(PALETTE.rockDark), depth);
  // Strata: darker bands so the underside reads as layered stone.
  const band = 0.5 + 0.5 * Math.sin(k * 2.6 + noise2(theta * 2.2, k * 1.4) * 1.6);
  out.lerp(cTmp.set(PALETTE.rockDark), band * 0.22);
  return out;
}

function buildTopGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();

  // Ring 0 is the centre point.
  pos.push(0, heightAt(0, 0), 0);
  grassColor(0, 0, heightAt(0, 0), 0, c);
  col.push(c.r, c.g, c.b);

  const ringStart: number[] = [0];
  for (let i = 1; i <= TOP_RINGS + 1; i++) {
    ringStart.push(pos.length / 3);
    const lip = i === TOP_RINGS + 1;
    const t = Math.min(i / TOP_RINGS, 1);
    for (let j = 0; j < SEGS; j++) {
      const theta = (j / SEGS) * TAU;
      const rim = rimRadius(theta);
      const r = lip ? rim * 1.03 : rim * Math.pow(t, 0.85);
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const f = islandFraction(x, z);
      const y = lip ? heightAt(Math.cos(theta) * rim, Math.sin(theta) * rim) - 0.22 : heightAt(x, z);
      pos.push(x, y, z);
      if (lip) c.set(PALETTE.soilDark);
      else grassColor(x, z, y, f, c);
      col.push(c.r, c.g, c.b);
    }
  }

  // Centre fan.
  for (let j = 0; j < SEGS; j++) {
    idx.push(0, ringStart[1] + ((j + 1) % SEGS), ringStart[1] + j);
  }
  // Ring quads.
  for (let i = 1; i <= TOP_RINGS; i++) {
    const a0 = ringStart[i];
    const b0 = ringStart[i + 1];
    for (let j = 0; j < SEGS; j++) {
      const jn = (j + 1) % SEGS;
      idx.push(a0 + j, a0 + jn, b0 + jn);
      idx.push(a0 + j, b0 + jn, b0 + j);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildUnderGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();

  const ringStart: number[] = [];
  for (let k = 0; k <= UNDER_RINGS; k++) {
    ringStart.push(pos.length / 3);
    const lip = k === 0;
    const s = lip ? 1.03 : 1 - 0.115 * k;
    const depth = lip ? 0.22 : 5.6 * Math.pow(k / UNDER_RINGS, 1.25);
    for (let j = 0; j < SEGS; j++) {
      const theta = (j / SEGS) * TAU;
      const rim = rimRadius(theta);
      const rimY = heightAt(Math.cos(theta) * rim, Math.sin(theta) * rim);
      const wob = noise3(Math.cos(theta) * 1.9, k * 0.8, Math.sin(theta) * 1.9);
      const r = rim * s * (1 + 0.16 * wob) * (lip ? 1 : 1 + 0.05 * noise2(theta * 5.1, k * 3.3));
      const y = lip ? rimY - 0.22 : rimY - depth + 0.3 * noise2(theta * 2.7, k * 1.9);
      pos.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      rockColor(k, theta, c);
      col.push(c.r, c.g, c.b);
    }
  }

  for (let k = 0; k < UNDER_RINGS; k++) {
    const a0 = ringStart[k];
    const b0 = ringStart[k + 1];
    for (let j = 0; j < SEGS; j++) {
      const jn = (j + 1) % SEGS;
      idx.push(a0 + j, a0 + jn, b0 + jn);
      idx.push(a0 + j, b0 + jn, b0 + j);
    }
  }
  // Tip fan. Parked well below the lowest possible last-ring vertex (which dips by
  // rimY - 5.6 - 0.3 noise) so the closing triangles never invert.
  const tip = pos.length / 3;
  pos.push(0, heightAt(0, 0) - 6.8, 0);
  col.push(...rockColor(UNDER_RINGS, 0, cTmp).toArray());
  const last = ringStart[UNDER_RINGS];
  for (let j = 0; j < SEGS; j++) {
    idx.push(last + j, last + ((j + 1) % SEGS), tip);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A displaced icosahedron for scattered rocks. */
export function rockGeometry(seed: number, detail = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise3(v.x * 1.7 + seed * 13.1, v.y * 1.7 - seed * 3.7, v.z * 1.7 + seed * 7.9);
    v.multiplyScalar(1 + n * 0.34);
    v.y *= 0.82;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export interface Island {
  group: THREE.Group;
  /** Solid terrain the pick ray must hit before a click can reach the house. */
  occluders: THREE.Object3D[];
}

export function createIsland(): Island {
  const group = new THREE.Group();
  group.name = 'island';

  const top = new THREE.Mesh(
    buildTopGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
  );
  top.castShadow = true;
  top.receiveShadow = true;
  top.name = 'island-top';

  const under = new THREE.Mesh(
    buildUnderGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, flatShading: true }),
  );
  under.castShadow = true;
  under.receiveShadow = false;
  under.name = 'island-underside';

  group.add(top, under);
  return { group, occluders: [top, under] };
}