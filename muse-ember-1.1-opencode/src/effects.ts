import * as THREE from 'three';
import { POND, heightAt, pondLocalToWorld } from './world';
import { WindVector, clamp01 } from './state';
import { mulberry32, softCircleTexture } from './textures';

/**
 * Pooled environmental effects: 3D rain streaks, pond ripples, chimney
 * smoke, fireflies and butterflies. Everything is allocated once and
 * recycled — no objects are created per frame.
 */

const rnd = mulberry32(99);

export class RainSystem {
  readonly object: THREE.LineSegments;
  private readonly max: number;
  private readonly positions: Float32Array;
  private readonly speeds: Float32Array;
  private readonly drops: Float32Array; // x, y, z per drop (head position)
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.LineBasicMaterial;

  constructor(count = 850) {
    this.max = count;
    this.positions = new Float32Array(count * 2 * 3);
    this.speeds = new Float32Array(count);
    this.drops = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const p = this.randomTop(6 + rnd() * 8);
      this.drops[i * 3] = p.x;
      this.drops[i * 3 + 1] = p.y;
      this.drops[i * 3 + 2] = p.z;
      this.speeds[i] = 14 + rnd() * 5;
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.LineBasicMaterial({
      color: 0xbcd6e8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.object = new THREE.LineSegments(this.geo, this.mat);
    this.object.frustumCulled = false;
    this.object.visible = false;
  }

  private randomTop(y: number): { x: number; y: number; z: number } {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * 9.5;
    return { x: Math.cos(a) * r, y, z: Math.sin(a) * r };
  }

  update(dt: number, wind: WindVector, rainAmount: number, bobY: number): void {
    const active = Math.floor(this.max * clamp01(rainAmount));
    if (active < 2) {
      this.object.visible = false;
      this.geo.setDrawRange(0, 0);
      return;
    }
    this.object.visible = true;
    const pos = this.positions;
    for (let i = 0; i < active; i++) {
      let x = this.drops[i * 3];
      let y = this.drops[i * 3 + 1];
      let z = this.drops[i * 3 + 2];
      const fall = this.speeds[i];
      y -= fall * dt;
      x += wind.x * dt;
      z += wind.z * dt;
      const ground = heightAt(x, z) + bobY;
      if (y <= ground) {
        const p = this.randomTop(10 + rnd() * 4);
        x = p.x;
        y = p.y;
        z = p.z;
      }
      this.drops[i * 3] = x;
      this.drops[i * 3 + 1] = y;
      this.drops[i * 3 + 2] = z;
      // Tail stretches opposite the fall direction (which includes wind slant).
      const len = 0.014 * fall;
      const inv = len / Math.hypot(wind.x, fall, wind.z);
      const o = i * 6;
      pos[o] = x;
      pos[o + 1] = y;
      pos[o + 2] = z;
      pos[o + 3] = x - wind.x * inv;
      pos[o + 4] = y + fall * inv;
      pos[o + 5] = z - wind.z * inv;
    }
    this.geo.setDrawRange(0, active * 2);
    (this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.mat.opacity = 0.62 * Math.min(1, rainAmount * 1.6);
  }
}

interface Ripple {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  active: boolean;
  maxScale: number;
}

export class RipplePool {
  readonly object = new THREE.Group();
  private readonly ripples: Ripple[] = [];
  private spawnAcc = 0;

  constructor() {
    const geo = new THREE.RingGeometry(0.38, 0.5, 28);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xeaf7ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.object.add(mesh);
      this.ripples.push({ mesh, mat, age: 0, life: 1, active: false, maxScale: 1 });
    }
  }

  update(dt: number, rainAmount: number): void {
    this.spawnAcc += dt * (2 + rainAmount * 8) * clamp01(rainAmount * 1.4);
    for (const r of this.ripples) {
      if (!r.active) continue;
      r.age += dt;
      const t = r.age / r.life;
      if (t >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const s = 0.25 + t * r.maxScale;
      r.mesh.scale.set(s, 1, s);
      r.mat.opacity = (1 - t) * 0.65 * clamp01(rainAmount * 1.5);
    }
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      const r = this.ripples.find((x) => !x.active);
      if (!r) break;
      const lx = (rnd() * 2 - 1) * POND.rx * 0.8;
      const lz = (rnd() * 2 - 1) * POND.rz * 0.8;
      const w = pondLocalToWorld(lx, lz);
      r.mesh.position.set(w.x, POND.y + 0.025, w.z);
      r.age = 0;
      r.life = 0.9 + rnd() * 0.7;
      r.maxScale = 0.55 + rnd() * 0.7;
      r.active = true;
      r.mesh.visible = true;
    }
  }
}

interface SmokePuff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  age: number;
  life: number;
  active: boolean;
  spin: number;
  vx: number;
  vy: number;
  vz: number;
}

export class SmokeSystem {
  readonly object = new THREE.Group();
  private readonly puffs: SmokePuff[] = [];
  private timer = 0;

  constructor() {
    const tex = softCircleTexture();
    for (let i = 0; i < 22; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: 0xe9e6dd,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.object.add(sprite);
      this.puffs.push({
        sprite,
        mat,
        age: 0,
        life: 1,
        active: false,
        spin: 0,
        vx: 0,
        vy: 0,
        vz: 0,
      });
    }
  }

  update(dt: number, wind: WindVector, origin: THREE.Vector3, reducedMotion: boolean): void {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = reducedMotion ? 0.85 : 0.42;
      const p = this.puffs.find((x) => !x.active);
      if (p) {
        p.active = true;
        p.age = 0;
        p.life = 2.6 + rnd() * 1.2;
        p.spin = (rnd() - 0.5) * 0.9;
        p.vx = 0;
        p.vy = 0.55 + rnd() * 0.15;
        p.vz = 0;
        p.sprite.position.set(
          origin.x + (rnd() - 0.5) * 0.1,
          origin.y,
          origin.z + (rnd() - 0.5) * 0.1,
        );
        p.sprite.visible = true;
      }
    }
    for (const p of this.puffs) {
      if (!p.active) continue;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      // Drift up, then gradually take on the shared wind.
      p.vx += (wind.x * 0.32 - p.vx) * dt * 0.7;
      p.vz += (wind.z * 0.32 - p.vz) * dt * 0.7;
      p.vy += (0.42 - p.vy) * dt * 0.5;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const s = 0.26 + t * 0.72;
      p.sprite.scale.set(s, s, 1);
      p.mat.opacity = Math.sin(Math.min(1, t) * Math.PI) * 0.22;
      p.mat.rotation += p.spin * dt;
    }
  }
}

export class Fireflies {
  readonly object: THREE.Points;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.PointsMaterial;
  private readonly base: Float32Array;
  private readonly phase: Float32Array;
  private readonly count: number;

  constructor(count = 44) {
    this.count = count;
    this.base = new Float32Array(count * 3);
    this.phase = new Float32Array(count);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 5.2;
      this.base[i * 3] = Math.cos(a) * r;
      this.base[i * 3 + 1] = 1.15 + rnd() * 1.7;
      this.base[i * 3 + 2] = Math.sin(a) * r;
      this.phase[i] = rnd() * Math.PI * 2;
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.PointsMaterial({
      map: softCircleTexture(),
      color: 0xffd98a,
      size: 0.16,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.object = new THREE.Points(this.geo, this.mat);
    this.object.frustumCulled = false;
    this.object.visible = false;
  }

  update(t: number, nightFactor: number, bobY: number): void {
    const vis = nightFactor > 0.04;
    this.object.visible = vis;
    if (!vis) return;
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < this.count; i++) {
      const ph = this.phase[i];
      arr[i * 3] = this.base[i * 3] + Math.sin(t * 0.6 + ph) * 0.45;
      arr[i * 3 + 1] = this.base[i * 3 + 1] + Math.sin(t * 0.9 + ph * 1.7) * 0.3 + bobY;
      arr[i * 3 + 2] = this.base[i * 3 + 2] + Math.cos(t * 0.5 + ph) * 0.45;
    }
    pos.needsUpdate = true;
    this.mat.opacity = nightFactor * (0.55 + 0.3 * Math.sin(t * 1.7));
  }
}

interface Butterfly {
  group: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  center: THREE.Vector3;
  phase: number;
  speed: number;
  radius: number;
}

export class Butterflies {
  readonly object = new THREE.Group();
  private readonly items: Butterfly[] = [];

  constructor(centers: THREE.Vector3[]) {
    const colors = [0xf2a65a, 0xf6ead2];
    for (let i = 0; i < 2; i++) {
      const group = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: colors[i], side: THREE.DoubleSide });
      const bodyMat = new THREE.MeshBasicMaterial({ color: 0x3a2f26 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.17, 6), bodyMat);
      body.rotation.x = Math.PI / 2;
      group.add(body);
      const makeWing = (side: 1 | -1) => {
        const pivot = new THREE.Group();
        const geo = new THREE.PlaneGeometry(0.17, 0.13);
        geo.translate(side * 0.085, 0, 0);
        geo.rotateX(-Math.PI / 2);
        const wing = new THREE.Mesh(geo, mat);
        pivot.add(wing);
        group.add(pivot);
        return pivot;
      };
      const wingL = makeWing(-1);
      const wingR = makeWing(1);
      this.object.add(group);
      this.items.push({
        group,
        wingL,
        wingR,
        center: centers[i % centers.length].clone(),
        phase: i * 2.4,
        speed: 0.32 + i * 0.09,
        radius: 0.85 + i * 0.25,
      });
    }
  }

  update(t: number, visible: boolean): void {
    this.object.visible = visible;
    if (!visible) return;
    const flap = Math.sin(t * 16) * 0.95;
    for (const b of this.items) {
      const a = t * b.speed + b.phase;
      const x = b.center.x + Math.cos(a) * b.radius;
      const z = b.center.z + Math.sin(a * 0.8) * b.radius * 0.75;
      const y = b.center.y + 0.35 + Math.sin(t * 1.4 + b.phase) * 0.22;
      const a2 = (t + 0.12) * b.speed + b.phase;
      const nx = b.center.x + Math.cos(a2) * b.radius;
      const nz = b.center.z + Math.sin(a2 * 0.8) * b.radius * 0.75;
      b.group.position.set(x, y, z);
      b.group.lookAt(nx, y, nz);
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    }
  }
}
