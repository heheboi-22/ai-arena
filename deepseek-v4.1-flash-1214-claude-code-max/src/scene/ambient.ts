import * as THREE from 'three';
import { WIND_DIR } from '../effects/rain';
import { createSoftCircleTexture } from '../utils/textures';
import { createRng, smoothstep, TAU } from '../utils/math';
import { POND, terrainHeight } from './terrain';
import { createRockGeometry, rockMaterial } from './rocks';
import type { EnvSample } from '../environment';

/** Chimney smoke puffs — pooled sprites that ride the shared wind. */
export class SmokeSystem {
  readonly group = new THREE.Group();
  private readonly sprites: THREE.Sprite[] = [];
  private readonly mats: THREE.SpriteMaterial[] = [];
  private readonly ages: number[];
  private readonly phases: number[];
  private readonly origin: THREE.Vector3;
  private readonly life = 4.6;

  constructor(origin: THREE.Vector3) {
    this.group.name = 'chimney-smoke';
    this.origin = origin.clone();
    const map = createSoftCircleTexture();
    const count = 7;
    this.ages = [];
    this.phases = [];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map,
        color: '#f4ede2',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = 3;
      sprite.visible = false;
      this.group.add(sprite);
      this.sprites.push(sprite);
      this.mats.push(mat);
      this.ages.push((i / count) * this.life);
      this.phases.push(i * 1.37 + 0.4);
    }
  }

  update(dt: number, time: number, wind: number, env: EnvSample, motion: number): void {
    const w = Math.max(0, wind);
    const ageRate = (0.55 + 0.55 * w) * motion;
    for (let i = 0; i < this.sprites.length; i++) {
      this.ages[i] = (this.ages[i] + dt * ageRate) % this.life;
      const p = this.ages[i] / this.life;
      const sprite = this.sprites[i];
      const mat = this.mats[i];
      const rise = p * 1.55;
      const travel = Math.pow(p, 1.35) * (0.18 + w * 1.9);
      const wobblePhase = time * 0.6 * motion + this.phases[i];
      const wobble = Math.sin(wobblePhase + p * 5.0) * 0.07 * (0.4 + 0.6 * motion);
      const x = this.origin.x + WIND_DIR.x * travel + wobble;
      const z = this.origin.z + WIND_DIR.y * travel + Math.cos(wobblePhase * 0.8) * 0.05;
      const y = this.origin.y + rise;
      sprite.position.set(x, y, z);
      const size = (0.16 + p * 0.62) * (1 + 0.28 * w) * (1 - 0.25 * env.rain);
      sprite.scale.set(size, size, 1);
      const alpha = 0.42 * Math.pow(Math.sin(Math.PI * p), 1.15) * (1 - 0.35 * env.rain);
      mat.opacity = alpha;
      mat.color.copy(env.smokeColor);
      sprite.visible = alpha > 0.008;
    }
  }
}

/** Warm drifting fireflies that appear on clear nights. */
export class FireflyField {
  readonly points: THREE.Points;
  private readonly positions: Float32Array;
  private readonly homes: THREE.Vector3[] = [];
  private readonly phases: number[] = [];
  private readonly radii: number[] = [];

  constructor() {
    const rng = createRng(1337);
    const homesXZ: Array<[number, number, number]> = [
      [POND.x - 0.95, POND.z - 0.25, 0.55],
      [POND.x + 0.7, POND.z + 0.72, 0.42],
      [POND.x - 0.55, POND.z + 0.86, 0.5],
      [POND.x + 0.25, POND.z - 0.85, 0.6],
      [1.05, 1.62, 0.55],
      [2.95, 1.42, 0.5],
      [-0.9, 1.35, 0.55],
      [-2.65, 0.05, 0.55],
      [-1.35, -1.95, 0.65],
      [3.05, -1.35, 0.6],
      [-2.5, 1.75, 0.6],
      [2.35, 2.95, 0.55],
      [1.05, -1.35, 0.55],
      [-3.2, -0.75, 0.5],
    ];
    this.positions = new Float32Array(homesXZ.length * 3);
    homesXZ.forEach(([x, z, lift]) => {
      this.homes.push(new THREE.Vector3(x, terrainHeight(x, z) + lift, z));
      this.phases.push(rng() * TAU);
      this.radii.push(0.22 + rng() * 0.24);
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    const mat = new THREE.PointsMaterial({
      map: createSoftCircleTexture(),
      color: '#ffe29a',
      size: 0.4,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.name = 'fireflies';
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    this.points.visible = false;
  }

  update(time: number, nightness: number, rain: number, motion: number): void {
    const glow = smoothstep(0.35, 0.85, nightness) * (1 - rain * 0.95);
    const mat = this.points.material as THREE.PointsMaterial;
    mat.opacity = glow * 0.85;
    this.points.visible = glow > 0.015;
    if (!this.points.visible) return;
    const t = time * (0.35 + 0.65 * motion);
    for (let i = 0; i < this.homes.length; i++) {
      const h = this.homes[i];
      const ph = this.phases[i];
      const r = this.radii[i];
      this.positions[i * 3] = h.x + Math.cos(t * 0.55 + ph) * r + Math.sin(t * 0.23 + ph * 2) * 0.1;
      this.positions[i * 3 + 1] = h.y + Math.sin(t * 0.9 + ph * 1.7) * 0.16 + Math.sin(t * 2.3 + ph) * 0.04;
      this.positions[i * 3 + 2] = h.z + Math.sin(t * 0.47 + ph * 1.3) * r;
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}

interface ButterflyItem {
  group: THREE.Group;
  left: THREE.Group;
  right: THREE.Group;
  home: THREE.Vector3;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
  flap: number;
}

/** A few tiny butterflies that visit the garden on clear days. */
export class ButterflyField {
  readonly group = new THREE.Group();
  private readonly items: ButterflyItem[] = [];
  private readonly rng = createRng(606);

  constructor() {
    this.group.name = 'butterflies';
    const defs: Array<{ x: number; z: number; color: string; rx: number; rz: number; speed: number }> = [
      { x: 1.0, z: 1.52, color: '#ffd56b', rx: 0.52, rz: 0.34, speed: 1.05 },
      { x: 3.0, z: 1.45, color: '#ffb6a0', rx: 0.42, rz: 0.38, speed: 0.92 },
      { x: -0.72, z: 1.38, color: '#bfe1f7', rx: 0.48, rz: 0.42, speed: 1.14 },
    ];
    const wingGeoR = new THREE.CircleGeometry(0.062, 10);
    wingGeoR.rotateX(-Math.PI / 2);
    wingGeoR.scale(1, 1, 0.78);
    wingGeoR.translate(0.058, 0, 0);
    const wingGeoL = new THREE.CircleGeometry(0.062, 10);
    wingGeoL.rotateX(-Math.PI / 2);
    wingGeoL.scale(1, 1, 0.78);
    wingGeoL.translate(-0.058, 0, 0);
    const bodyGeo = new THREE.SphereGeometry(0.022, 6, 5);
    bodyGeo.scale(0.7, 0.7, 1.7);

    for (const def of defs) {
      const group = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: def.color,
        roughness: 0.8,
        side: THREE.DoubleSide,
        emissive: def.color,
        emissiveIntensity: 0.18,
      });
      const bodyMat = new THREE.MeshStandardMaterial({ color: '#4d3b2d', roughness: 0.9 });
      const left = new THREE.Group();
      const right = new THREE.Group();
      left.add(new THREE.Mesh(wingGeoL, mat));
      right.add(new THREE.Mesh(wingGeoR, mat));
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      group.add(left, right, body);
      group.scale.setScalar(0.001);
      this.group.add(group);
      const lift = 0.48 + this.rng() * 0.18;
      this.items.push({
        group,
        left,
        right,
        home: new THREE.Vector3(def.x, terrainHeight(def.x, def.z) + lift, def.z),
        rx: def.rx,
        rz: def.rz,
        speed: def.speed,
        phase: this.rng() * TAU,
        flap: 17 + this.rng() * 5,
      });
    }
  }

  update(time: number, nightness: number, rain: number, motion: number): void {
    const visibility = (1 - smoothstep(0.18, 0.6, nightness)) * (1 - smoothstep(0.04, 0.3, rain));
    const t = time * (0.45 + 0.55 * motion);
    for (const b of this.items) {
      if (visibility < 0.01) {
        b.group.visible = false;
        continue;
      }
      b.group.visible = true;
      b.group.scale.setScalar(visibility);
      const p = t * b.speed + b.phase;
      const x = b.home.x + Math.cos(p) * b.rx + Math.sin(p * 0.63 + b.phase) * 0.14;
      const z = b.home.z + Math.sin(p * 0.86 + b.phase) * b.rz;
      const y = b.home.y + Math.sin(p * 1.7 + b.phase) * 0.14 + Math.sin(p * 0.53) * 0.08;
      b.group.position.set(x, y, z);
      // Face the direction of travel (wings spread along local X, body along Z).
      const vx = -Math.sin(p) * b.rx * b.speed + Math.cos(p * 0.63 + b.phase) * 0.14 * 0.63;
      const vz = Math.cos(p * 0.86 + b.phase) * b.rz * 0.86;
      b.group.rotation.y = Math.atan2(vx, vz);
      const flap = 0.25 + 0.85 * (0.5 + 0.5 * Math.sin(t * b.flap + b.phase * 2.0));
      b.left.rotation.z = -flap;
      b.right.rotation.z = flap;
    }
  }
}

interface FloatingRockItem {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
  bob: number;
  spin: number;
}

/** Small rock chunks drifting beneath the island to sell the weightlessness. */
export class FloatingRocks {
  readonly group = new THREE.Group();
  private readonly items: FloatingRockItem[] = [];

  constructor() {
    this.group.name = 'floating-rocks';
    const defs: Array<{ pos: [number, number, number]; scale: [number, number, number]; seed: number; detail: 0 | 1; mossy: boolean }> = [
      { pos: [2.15, -4.15, 1.0], scale: [0.36, 0.4, 0.34], seed: 4, detail: 0, mossy: true },
      { pos: [-2.0, -3.95, 0.65], scale: [0.3, 0.26, 0.28], seed: 9, detail: 0, mossy: false },
      { pos: [0.45, -4.8, -0.3], scale: [0.22, 0.24, 0.22], seed: 14, detail: 0, mossy: false },
      { pos: [-0.55, -4.35, 1.75], scale: [0.18, 0.16, 0.16], seed: 19, detail: 0, mossy: true },
    ];
    defs.forEach((d, i) => {
      const geo = createRockGeometry({ seed: d.seed, detail: d.detail, scale: [1, 1, 1], mossy: d.mossy, warm: 0.45 });
      const mesh = new THREE.Mesh(geo, rockMaterial);
      mesh.scale.set(d.scale[0], d.scale[1], d.scale[2]);
      mesh.position.set(d.pos[0], d.pos[1], d.pos[2]);
      mesh.rotation.set(i * 0.7, i * 1.9, i * 0.4);
      this.group.add(mesh);
      this.items.push({
        mesh,
        baseY: d.pos[1],
        phase: i * 1.9 + 0.7,
        bob: 0.07 + i * 0.015,
        spin: 0.04 + i * 0.012,
      });
    });
  }

  update(time: number, dt: number, motion: number): void {
    for (const item of this.items) {
      item.mesh.position.y = item.baseY + Math.sin(time * 0.42 + item.phase) * item.bob * motion;
      item.mesh.rotation.y += dt * item.spin * motion * 0.8;
    }
  }
}
