import * as THREE from 'three';
import {
  HOUSE_POS,
  getHousePadY,
  isInsideIsland,
  pondMetric,
  terrainHeight,
  WATER_Y,
} from '../layout';
import { mulberry32 } from '../util/math';

export interface RainHandle {
  group: THREE.Group;
  update: (dt: number, rainIntensity: number, wind: number) => void;
  setNightTint: (night: number) => void;
  getActiveDrops: () => number;
  getActiveRipples: () => number;
  getSlantDx: () => number;
}

interface RingSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  maxScale: number;
  active: boolean;
}

export function createRain(maxDrops: number): RainHandle {
  const group = new THREE.Group();
  group.name = 'rain-effects';
  group.visible = false;
  const rng = mulberry32(5150);

  // --- Rain streaks (pooled LineSegments) ---
  const positions = new Float32Array(maxDrops * 6);
  const xs = new Float32Array(maxDrops);
  const ys = new Float32Array(maxDrops);
  const zs = new Float32Array(maxDrops);
  const lens = new Float32Array(maxDrops);
  const speedJitter = new Float32Array(maxDrops);

  const SPAWN_HALF = 13.2;
  const resetDrop = (i: number, initial: boolean) => {
    xs[i] = (rng() * 2 - 1) * SPAWN_HALF;
    zs[i] = (rng() * 2 - 1) * SPAWN_HALF;
    ys[i] = initial ? -2 + rng() * 17 : 10.5 + rng() * 5.5;
    lens[i] = 0.42 + rng() * 0.3;
    speedJitter[i] = 14.5 + rng() * 3.5;
  };
  for (let i = 0; i < maxDrops; i++) resetDrop(i, true);

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  lineGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), 32);
  const lineMat = new THREE.LineBasicMaterial({
    color: '#d4e5f2',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(lineGeo, lineMat);
  lines.frustumCulled = false;
  group.add(lines);

  // --- Reusable ring pools (pond ripples + land splashes) ---
  const makePool = (count: number, inner: number, segs: number, color: string): RingSlot[] => {
    const geo = new THREE.RingGeometry(inner, 1, segs);
    geo.rotateX(-Math.PI / 2);
    const slots: RingSlot[] = [];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      group.add(mesh);
      slots.push({ mesh, mat, age: 0, duration: 1, maxScale: 0.4, active: false });
    }
    return slots;
  };

  const pondPool = makePool(48, 0.84, 28, '#e8f6f4');
  const splashPool = makePool(40, 0.68, 14, '#e6eef4');
  let pondCursor = 0;
  let splashCursor = 0;

  const triggerRing = (pool: RingSlot[], cursor: number, x: number, y: number, z: number, duration: number, maxScale: number): number => {
    const s = pool[cursor];
    s.age = 0;
    s.duration = duration;
    s.maxScale = maxScale;
    s.active = true;
    s.mesh.position.set(x, y, z);
    s.mesh.scale.setScalar(0.04);
    s.mesh.visible = true;
    return (cursor + 1) % pool.length;
  };

  const updatePool = (pool: RingSlot[], dt: number, baseOpacity: number, fadePow: number) => {
    for (const s of pool) {
      if (!s.active) continue;
      s.age += dt;
      const t = s.age / s.duration;
      if (t >= 1) {
        s.active = false;
        s.mesh.visible = false;
        s.mat.opacity = 0;
        continue;
      }
      const sc = 0.05 + s.maxScale * Math.sqrt(t);
      s.mesh.scale.set(sc, 1, sc);
      s.mat.opacity = baseOpacity * Math.pow(1 - t, fadePow);
    }
  };

  let wasActive = false;
  let activeDrops = 0;
  let lastSlantDx = 0;
  const housePadY = getHousePadY();
  const streakColorDay = new THREE.Color('#d8e8f4');
  const streakColorNight = new THREE.Color('#8eaac8');
  const targetColor = new THREE.Color();

  return {
    group,
    update(dt, rainIntensity, wind) {
      if (rainIntensity < 0.006) {
        group.visible = false;
        lineGeo.setDrawRange(0, 0);
        activeDrops = 0;
        wasActive = false;
        for (const p of pondPool) { p.active = false; p.mesh.visible = false; }
        for (const p of splashPool) { p.active = false; p.mesh.visible = false; }
        return;
      }

      group.visible = true;
      if (!wasActive) {
        // Fresh activation: stagger drops through the volume and clear stale rings.
        for (let i = 0; i < maxDrops; i++) resetDrop(i, true);
        for (const p of pondPool) { p.active = false; p.mesh.visible = false; }
        for (const p of splashPool) { p.active = false; p.mesh.visible = false; }
        pondCursor = 0;
        splashCursor = 0;
        wasActive = true;
      }

      activeDrops = Math.floor(maxDrops * Math.min(1, rainIntensity * 1.1));
      const wx = wind * 7.2;
      const wz = wind * 1.55;
      const vyBase = 15.8;
      const speedLen = Math.hypot(wx, -vyBase, wz);
      const dirX = wx / speedLen;
      const dirY = -vyBase / speedLen;
      const dirZ = wz / speedLen;
      lastSlantDx = dirX;

      for (let i = 0; i < activeDrops; i++) {
        const vy = speedJitter[i];
        xs[i] += wx * (speedJitter[i] / vyBase) * dt;
        zs[i] += wz * (speedJitter[i] / vyBase) * dt;
        ys[i] -= vy * dt;

        // Recycle if blown outside rain volume horizontally.
        if (Math.abs(xs[i]) > SPAWN_HALF + 3) xs[i] = -SPAWN_HALF + rng() * 2;

        let hit = false;
        const x = xs[i];
        const y = ys[i];
        const z = zs[i];

        if (isInsideIsland(x, z, 0.985)) {
          const pm = pondMetric(x, z);
          if (pm < 0.96 && y <= WATER_Y) {
            pondCursor = triggerRing(pondPool, pondCursor, x, WATER_Y + 0.012, z, 1.05, 0.42);
            hit = true;
          } else {
            const gy = terrainHeight(x, z);
            // Coarse roof collision so streaks vanish on the cottage rather than inside it.
            const hDist = Math.hypot(x - HOUSE_POS.x, z - HOUSE_POS.z);
            const roofY = housePadY + 3.95 - hDist * 0.78;
            if (hDist < 2.0 && y < roofY) {
              if (i % 3 === 0) splashCursor = triggerRing(splashPool, splashCursor, x, roofY, z, 0.32, 0.16);
              hit = true;
            } else if (y <= gy) {
              if (i % 3 === 0) splashCursor = triggerRing(splashPool, splashCursor, x, gy + 0.025, z, 0.34, 0.2);
              hit = true;
            }
          }
        } else if (y < -8.5) {
          // Drops outside the silhouette fall past the island and recycle below it.
          hit = true;
        }

        if (hit) resetDrop(i, false);

        const len = lens[i] * (0.8 + rainIntensity * 0.35);
        const o = i * 6;
        positions[o] = xs[i];
        positions[o + 1] = ys[i];
        positions[o + 2] = zs[i];
        positions[o + 3] = xs[i] - dirX * len;
        positions[o + 4] = ys[i] - dirY * len;
        positions[o + 5] = zs[i] - dirZ * len;
      }

      lineGeo.setDrawRange(0, activeDrops * 2);
      (lineGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      lineMat.opacity = Math.min(0.62, rainIntensity * 0.62);
      updatePool(pondPool, dt, 0.58 * Math.min(1, rainIntensity * 1.4), 1.7);
      updatePool(splashPool, dt, 0.4 * rainIntensity, 1.3);
    },
    getActiveDrops() {
      return group.visible ? activeDrops : 0;
    },
    getActiveRipples() {
      let n = 0;
      for (const p of pondPool) if (p.active) n++;
      return n;
    },
    getSlantDx() {
      return lastSlantDx;
    },
    setNightTint(night: number) {
      targetColor.lerpColors(streakColorDay, streakColorNight, night);
      lineMat.color.copy(targetColor);
    },
  };
}
