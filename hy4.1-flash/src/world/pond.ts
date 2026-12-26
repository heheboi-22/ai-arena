import * as THREE from 'three';
import { clamp, makeRng, TAU } from '../util/math';
import { heightAt, POND, pondShoreRadius } from './island';

export interface PondHandle {
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  update(dt: number, elapsed: number, rain: number, wind: number): void;
}

interface Ripple {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  active: boolean;
}

export function buildPond(): PondHandle {
  const group = new THREE.Group();
  group.name = 'pond';
  const rand = makeRng(7717);

  // --- Water surface, shaped to the exact shoreline contour ----------------
  const segs = 72;
  const rings = 8;
  const positions: number[] = [];
  const indices: number[] = [];
  const contour: THREE.Vector2[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * TAU;
    const r = pondShoreRadius(a) * 0.995;
    contour.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  for (let j = 0; j <= rings; j++) {
    const f = j / rings;
    for (let i = 0; i < segs; i++) {
      const v = contour[i];
      positions.push(POND.x + v.x * f, POND.waterLevel, POND.z + v.y * f);
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < segs; i++) {
      const i2 = (i + 1) % segs;
      const a = j * segs + i;
      const b = j * segs + i2;
      const c = (j + 1) * segs + i2;
      const d = (j + 1) * segs + i;
      indices.push(a, b, c, a, c, d);
    }
  }
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  waterGeo.setIndex(indices);
  waterGeo.computeVertexNormals();
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x6aa3b1,
    roughness: 0.16,
    metalness: 0.08,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.receiveShadow = true;
  group.add(water);

  // --- Sandy shoreline band ------------------------------------------------
  const shorePos: number[] = [];
  const shoreCol: number[] = [];
  const sandA = new THREE.Color(0xc2ad84);
  const sandB = new THREE.Color(0xa8926c);
  for (let i = 0; i < segs; i++) {
    const i2 = (i + 1) % segs;
    const v0 = contour[i];
    const v1 = contour[i2];
    const a0 = (i / segs) * TAU;
    const a1 = (i2 / segs) * TAU;
    const o0 = pondShoreRadius(a0) * 1.055;
    const o1 = pondShoreRadius(a1) * 1.055;
    const p0 = new THREE.Vector3(POND.x + v0.x * 0.96, POND.waterLevel + 0.02, POND.z + v0.y * 0.96);
    const p1 = new THREE.Vector3(POND.x + v1.x * 0.96, POND.waterLevel + 0.02, POND.z + v1.y * 0.96);
    const p2 = new THREE.Vector3(POND.x + Math.cos(a1) * o1, heightAt(POND.x + Math.cos(a1) * o1, POND.z + Math.sin(a1) * o1) + 0.018, POND.z + Math.sin(a1) * o1);
    const p3 = new THREE.Vector3(POND.x + Math.cos(a0) * o0, heightAt(POND.x + Math.cos(a0) * o0, POND.z + Math.sin(a0) * o0) + 0.018, POND.z + Math.sin(a0) * o0);
    const c = sandA.clone().lerp(sandB, rand() * 0.7);
    shorePos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    shorePos.push(p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    for (let k = 0; k < 6; k++) shoreCol.push(c.r, c.g, c.b);
  }
  const shoreGeo = new THREE.BufferGeometry();
  shoreGeo.setAttribute('position', new THREE.Float32BufferAttribute(shorePos, 3));
  shoreGeo.setAttribute('color', new THREE.Float32BufferAttribute(shoreCol, 3));
  shoreGeo.computeVertexNormals();
  const shore = new THREE.Mesh(
    shoreGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
  );
  shore.receiveShadow = true;
  group.add(shore);

  // --- Pebbles along the shore ---------------------------------------------
  const pebbleGeo = new THREE.DodecahedronGeometry(1, 0);
  const pebbleMat = new THREE.MeshStandardMaterial({ color: 0x9a8f7f, roughness: 0.95, flatShading: true });
  const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, 46);
  const dummy = new THREE.Object3D();
  const pCol = new THREE.Color();
  for (let i = 0; i < 46; i++) {
    const a = rand() * TAU;
    const r = pondShoreRadius(a) * (1.01 + rand() * 0.075);
    const x = POND.x + Math.cos(a) * r;
    const z = POND.z + Math.sin(a) * r;
    dummy.position.set(x, heightAt(x, z) + 0.025, z);
    dummy.scale.set(0.04 + rand() * 0.06, 0.025 + rand() * 0.03, 0.04 + rand() * 0.055);
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);
    pCol.setHex(rand() > 0.5 ? 0xa89d8b : 0x867d70).multiplyScalar(0.9 + rand() * 0.2);
    pebbles.setColorAt(i, pCol);
  }
  pebbles.castShadow = true;
  pebbles.receiveShadow = true;
  group.add(pebbles);

  // --- Lily pads & tiny water flowers --------------------------------------
  const padGeo = new THREE.CircleGeometry(0.19, 12, 0.28, TAU - 0.56);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x4e8a57, roughness: 0.8, side: THREE.DoubleSide });
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf1b9c6, roughness: 0.75, flatShading: true });
  const padSpots = [
    { a: 2.2, f: 0.46, s: 1.05, flower: true },
    { a: 2.85, f: 0.58, s: 0.82, flower: false },
    { a: 3.8, f: 0.35, s: 0.95, flower: true },
    { a: 5.45, f: 0.52, s: 0.7, flower: false },
    { a: 0.85, f: 0.42, s: 0.78, flower: false },
  ];
  for (const spot of padSpots) {
    const r = pondShoreRadius(spot.a) * spot.f;
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(POND.x + Math.cos(spot.a) * r, POND.waterLevel + 0.018, POND.z + Math.sin(spot.a) * r);
    pad.scale.setScalar(spot.s);
    pad.rotation.y = rand() * TAU;
    pad.receiveShadow = true;
    group.add(pad);
    if (spot.flower) {
      const bloom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 0), flowerMat);
      bloom.position.set(pad.position.x + 0.03, POND.waterLevel + 0.055, pad.position.z - 0.02);
      bloom.scale.set(1, 0.7, 1);
      group.add(bloom);
    }
  }

  // --- Reeds at a couple of quiet shore corners ----------------------------
  const reedGeo = new THREE.ConeGeometry(0.018, 0.52, 4);
  reedGeo.translate(0, 0.26, 0);
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x5f7c46, roughness: 0.9, flatShading: true });
  const reeds = new THREE.InstancedMesh(reedGeo, reedMat, 28);
  for (let i = 0; i < 28; i++) {
    const cluster = i < 14 ? 3.75 : 5.25;
    const a = cluster + (rand() - 0.5) * 0.55;
    const r = pondShoreRadius(a) * (1.02 + rand() * 0.06);
    const x = POND.x + Math.cos(a) * r;
    const z = POND.z + Math.sin(a) * r;
    dummy.position.set(x, heightAt(x, z) - 0.02, z);
    dummy.scale.set(0.7 + rand() * 0.6, 0.65 + rand() * 0.8, 0.7 + rand() * 0.6);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * TAU, (rand() - 0.5) * 0.25);
    dummy.updateMatrix();
    reeds.setMatrixAt(i, dummy.matrix);
  }
  reeds.castShadow = true;
  group.add(reeds);

  // --- Tiny wooden jetty ---------------------------------------------------
  const wood = new THREE.MeshStandardMaterial({ color: 0xa3805c, roughness: 0.88, flatShading: true });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x7c6045, roughness: 0.92, flatShading: true });
  const dock = new THREE.Group();
  const dockAngle = 0.25;
  const shoreR = pondShoreRadius(dockAngle);
  dock.position.set(POND.x + Math.cos(dockAngle) * shoreR, POND.waterLevel + 0.09, POND.z + Math.sin(dockAngle) * shoreR);
  dock.rotation.y = -dockAngle + Math.PI / 2;
  // Four planks stretching inward (local -Z points toward pond center).
  for (let i = 0; i < 4; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.16), i % 2 ? wood : darkWood);
    plank.position.set(0, 0, -0.1 - i * 0.175);
    plank.castShadow = true;
    plank.receiveShadow = true;
    dock.add(plank);
  }
  for (const sx of [-0.2, 0.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.42, 6), darkWood);
    post.position.set(sx, -0.08, -0.68);
    post.castShadow = true;
    dock.add(post);
  }
  group.add(dock);

  // --- Pooled rain ripples -------------------------------------------------
  const rippleGeo = new THREE.RingGeometry(0.78, 1, 20);
  rippleGeo.rotateX(-Math.PI / 2);
  const ripples: Ripple[] = [];
  for (let i = 0; i < 18; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xd9edf2,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.visible = false;
    mesh.position.y = POND.waterLevel + 0.028;
    group.add(mesh);
    ripples.push({ mesh, mat, age: 0, life: 0.8, active: false });
  }
  let spawnAccumulator = 0;

  const spawnRipple = () => {
    const r = ripples.find((x) => !x.active);
    if (!r) return;
    const a = rand() * TAU;
    const rad = pondShoreRadius(a) * (0.15 + rand() * 0.75);
    r.mesh.position.set(POND.x + Math.cos(a) * rad, POND.waterLevel + 0.028, POND.z + Math.sin(a) * rad);
    r.age = 0;
    r.life = 0.65 + rand() * 0.45;
    r.active = true;
    r.mesh.visible = true;
  };

  const basePositions = new Float32Array(positions);

  return {
    group,
    material: waterMat,
    update(dt, elapsed, rain, wind) {
      // Gentle surface undulation, a little choppier in wind/rain.
      const amp = 0.006 + 0.008 * wind + 0.01 * rain;
      const pos = waterGeo.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const x = basePositions[i];
        const z = basePositions[i + 2];
        arr[i + 1] =
          POND.waterLevel +
          amp * Math.sin(x * 4.1 + elapsed * 1.7 + wind * 3) * Math.cos(z * 3.6 - elapsed * 1.2);
      }
      pos.needsUpdate = true;

      // Rain ripples.
      if (rain > 0.06) {
        spawnAccumulator += dt * rain * 15;
        while (spawnAccumulator >= 1) {
          spawnAccumulator -= 1;
          spawnRipple();
        }
      } else {
        spawnAccumulator = 0;
      }
      for (const r of ripples) {
        if (!r.active) continue;
        r.age += dt;
        const t = clamp(r.age / r.life, 0, 1);
        if (t >= 1) {
          r.active = false;
          r.mesh.visible = false;
          r.mat.opacity = 0;
          continue;
        }
        r.mesh.scale.setScalar(0.025 + t * (0.14 + 0.04 * rain));
        r.mat.opacity = (1 - t) * (1 - t) * 0.55 * clamp(rain * 1.6, 0, 1);
      }
    },
  };
}
