import * as THREE from 'three';
import { clamp, makeRng, TAU } from '../util/math';
import { heightAt } from './island';
import { glowTexture, plasterTexture, shingleTexture, smokeTexture, stoneTexture } from './textures';

export interface HouseHandle {
  group: THREE.Group;
  hitTargets: THREE.Object3D[];
  smokeSprites: THREE.Sprite[];
  setLighting(lights: number, darkness: number): void;
  update(dt: number, elapsed: number, wind: number, reducedMotion: boolean): void;
}

export const HOUSE_POS = { x: -1.78, z: -1.12, rotation: 0.72 };

interface SmokePuff {
  mesh: THREE.Sprite;
  age: number;
  life: number;
  speed: number;
  phase: number;
}

export function buildHouse(): HouseHandle {
  const group = new THREE.Group();
  group.name = 'house';
  const baseY = heightAt(HOUSE_POS.x, HOUSE_POS.z);
  group.position.set(HOUSE_POS.x, baseY - 0.04, HOUSE_POS.z);
  group.rotation.y = HOUSE_POS.rotation;
  const rand = makeRng(5521);

  const plaster = new THREE.MeshStandardMaterial({
    color: 0xf3e8d2,
    map: plasterTexture(),
    roughness: 0.92,
  });
  const timber = new THREE.MeshStandardMaterial({ color: 0x6b4a36, roughness: 0.88, flatShading: true });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x4f3629, roughness: 0.9, flatShading: true });
  const stone = new THREE.MeshStandardMaterial({ color: 0xbfb2a0, map: stoneTexture(), roughness: 0.96 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xc46b50,
    map: shingleTexture(),
    roughness: 0.88,
    flatShading: true,
  });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a64e, roughness: 0.35, metalness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x28394a,
    emissive: 0xffb457,
    emissiveIntensity: 0,
    roughness: 0.22,
    metalness: 0.05,
  });
  const lanternGlass = new THREE.MeshStandardMaterial({
    color: 0x3a4452,
    emissive: 0xffc273,
    emissiveIntensity: 0,
    roughness: 0.3,
  });

  const add = (mesh: THREE.Mesh, cast = true, receive = true) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    group.add(mesh);
    return mesh;
  };

  // --- Stone foundation ----------------------------------------------------
  const plinth = add(new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.24, 1.56), stone));
  plinth.position.y = 0.12;

  // --- Walls ---------------------------------------------------------------
  const wallW = 1.72;
  const wallH = 1.32;
  const wallD = 1.42;
  const wallBase = 0.24;
  const wallTop = wallBase + wallH;
  add(new THREE.Mesh(new THREE.BoxGeometry(wallW, wallH, wallD), plaster)).position.y = wallBase + wallH / 2;

  // Half-timbering: corner posts + horizontal sill & eave beams
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = add(new THREE.Mesh(new THREE.BoxGeometry(0.09, wallH + 0.02, 0.09), timber));
      post.position.set(sx * (wallW / 2 - 0.02), wallBase + wallH / 2, sz * (wallD / 2 - 0.02));
    }
    const beam = add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, wallD + 0.04), timber));
    beam.position.set(sx * (wallW / 2 - 0.02), wallTop - 0.05, 0);
  }
  for (const sz of [-1, 1]) {
    const sill = add(new THREE.Mesh(new THREE.BoxGeometry(wallW + 0.05, 0.07, 0.07), timber));
    sill.position.set(0, wallBase + 0.04, sz * (wallD / 2 - 0.02));
    const topBeam = add(new THREE.Mesh(new THREE.BoxGeometry(wallW + 0.05, 0.08, 0.08), timber));
    topBeam.position.set(0, wallTop - 0.02, sz * (wallD / 2 - 0.02));
  }

  // --- Gable triangles (front & back) -------------------------------------
  const gableRise = 0.66;
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-wallW / 2, 0);
  gableShape.lineTo(wallW / 2, 0);
  gableShape.lineTo(0, gableRise);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.06, bevelEnabled: false });
  for (const sz of [-1, 1]) {
    const gable = add(new THREE.Mesh(gableGeo, plaster));
    gable.position.set(0, wallTop, sz * (wallD / 2) - (sz > 0 ? 0.06 : 0));
  }

  // --- Pitched roof (ridge along Z) ----------------------------------------
  const overhangX = 0.19;
  const overhangZ = 0.22;
  const halfSpan = wallW / 2 + overhangX;
  const roofLen = wallD + overhangZ * 2;
  const slopeLen = Math.hypot(halfSpan, gableRise + 0.06);
  const slopeAngle = Math.atan2(gableRise + 0.06, halfSpan);
  for (const sx of [-1, 1]) {
    const slope = add(new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.11, roofLen), roofMat));
    slope.position.set(sx * halfSpan * 0.5, wallTop + (gableRise + 0.06) * 0.5, 0);
    slope.rotation.z = -sx * slopeAngle;
  }
  const ridge = add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, roofLen + 0.04), darkWood));
  ridge.position.set(0, wallTop + gableRise + 0.09, 0);
  // Decorative gable bargeboards
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const board = add(new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.04, 0.08, 0.07), darkWood));
      board.position.set(sx * halfSpan * 0.5, wallTop + (gableRise + 0.06) * 0.5, sz * (roofLen / 2 - 0.02));
      board.rotation.z = -sx * slopeAngle;
    }
  }

  // --- Chimney -------------------------------------------------------------
  const chimney = add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.08, 0.28), stone));
  chimney.position.set(-0.52, wallTop + 0.74, -0.38);
  const chimneyCap = add(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.36), darkWood));
  chimneyCap.position.set(-0.52, wallTop + 1.3, -0.38);
  const flue = new THREE.Vector3(HOUSE_POS.x, baseY, HOUSE_POS.z);
  // World position of chimney top (computed after group transform)
  group.updateMatrixWorld(true);
  const chimneyTopWorld = new THREE.Vector3(-0.52, wallTop + 1.38, -0.38).applyMatrix4(group.matrixWorld);
  flue.copy(chimneyTopWorld);

  // --- Front door ----------------------------------------------------------
  const doorW = 0.42;
  const doorH = 0.86;
  const doorZ = wallD / 2 + 0.012;
  const doorFrame = add(new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.1, doorH + 0.08, 0.07), timber));
  doorFrame.position.set(-0.3, wallBase + doorH / 2, doorZ);
  const door = add(new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.06), darkWood));
  door.position.set(-0.3, wallBase + doorH / 2, doorZ + 0.025);
  // Horizontal planks & brass handle
  for (let i = 0; i < 3; i++) {
    const trim = add(new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.04, 0.025, 0.012), timber));
    trim.position.set(-0.3, wallBase + 0.18 + i * 0.25, doorZ + 0.058);
  }
  const knob = add(new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), brass));
  knob.position.set(-0.15, wallBase + 0.44, doorZ + 0.07);
  // Stone doorstep
  const step = add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.3), stone));
  step.position.set(-0.3, 0.045, doorZ + 0.14);

  // --- Windows helper ------------------------------------------------------
  const windows: THREE.Mesh[] = [];
  const makeWindow = (
    w: number,
    h: number,
    position: THREE.Vector3,
    rotationY: number,
    withFlowerBox = false,
  ) => {
    const win = new THREE.Group();
    win.position.copy(position);
    win.rotation.y = rotationY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.06), timber);
    frame.castShadow = true;
    win.add(frame);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.025), glass);
    pane.position.z = 0.035;
    win.add(pane);
    windows.push(pane);
    // Cross mullions
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.028, h + 0.02, 0.035), timber);
    vBar.position.z = 0.05;
    win.add(vBar);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.028, 0.035), timber);
    hBar.position.z = 0.05;
    win.add(hBar);
    // Sill
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.055, 0.12), darkWood);
    sill.position.set(0, -h / 2 - 0.06, 0.05);
    sill.castShadow = true;
    win.add(sill);
    if (withFlowerBox) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.11, 0.1), timber);
      box.position.set(0, -h / 2 - 0.13, 0.09);
      box.castShadow = true;
      win.add(box);
      const flowerColors = [0xe88aa0, 0xf4d06a, 0xf2eee2, 0xc48ad8];
      for (let i = 0; i < 5; i++) {
        const f = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.035, 0),
          new THREE.MeshStandardMaterial({ color: flowerColors[i % flowerColors.length], roughness: 0.8, flatShading: true }),
        );
        f.position.set((i - 2) * (w / 5), -h / 2 - 0.06, 0.1);
        win.add(f);
      }
    }
    group.add(win);
  };

  makeWindow(0.42, 0.44, new THREE.Vector3(0.42, wallBase + 0.76, wallD / 2 + 0.02), 0, true);
  makeWindow(0.44, 0.44, new THREE.Vector3(wallW / 2 + 0.02, wallBase + 0.76, -0.06), Math.PI / 2, true);
  makeWindow(0.24, 0.24, new THREE.Vector3(0, wallTop + 0.27, wallD / 2 + 0.02), 0, false);

  // --- Porch awning & hanging lantern --------------------------------------
  const awning = add(new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.44), roofMat));
  awning.position.set(-0.3, wallBase + doorH + 0.2, doorZ + 0.2);
  awning.rotation.x = 0.18;
  for (const sx of [-0.64, 0.04]) {
    const post = add(new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.02, 0.055), timber));
    post.position.set(sx, wallBase + 0.51, doorZ + 0.36);
  }
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.1), lanternGlass);
  lantern.position.set(-0.3, wallBase + doorH + 0.08, doorZ + 0.34);
  group.add(lantern);
  const lanternCap = add(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.07, 4), darkWood));
  lanternCap.position.set(-0.3, wallBase + doorH + 0.18, doorZ + 0.34);
  lanternCap.rotation.y = Math.PI / 4;

  // --- Warm light sources (scaled by lights + darkness) ---------------------
  const interiorLight = new THREE.PointLight(0xffb86b, 0, 6.5, 1.8);
  interiorLight.position.set(0.1, wallBase + 0.85, 0.35);
  group.add(interiorLight);
  const porchLight = new THREE.PointLight(0xffc47a, 0, 4, 2);
  porchLight.position.set(-0.3, wallBase + doorH + 0.02, doorZ + 0.42);
  group.add(porchLight);

  const glowMat = new THREE.MeshBasicMaterial({
    map: glowTexture(),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0.1, 0.08, 0.35);
  group.add(glow);

  // --- Chimney smoke (pooled sprites, drifts with wind) --------------------
  const smokeMat = new THREE.SpriteMaterial({
    map: smokeTexture(),
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
    color: 0xf4f1eb,
  });
  const puffs: SmokePuff[] = [];
  for (let i = 0; i < 8; i++) {
    const mesh = new THREE.Sprite(smokeMat.clone());
    mesh.visible = false;
    puffs.push({ mesh, age: (i / 8) * 3.2, life: 3.2, speed: 0.34 + rand() * 0.12, phase: rand() * TAU });
  }

  let lightStrength = 0;
  const setLighting = (lights: number, darkness: number) => {
    const lit = clamp(lights, 0, 1);
    lightStrength = lit * (0.45 + 1.55 * darkness);
    glass.emissiveIntensity = lightStrength * 1.45;
    lanternGlass.emissiveIntensity = lightStrength * 1.2;
    interiorLight.intensity = lit * (0.35 + 2.8 * darkness);
    porchLight.intensity = lit * (0.2 + 1.1 * darkness);
    glowMat.opacity = lit * (0.08 + 0.3 * darkness);
  };

  const update = (dt: number, elapsed: number, wind: number, reducedMotion: boolean) => {
    // Smoke puffs live in world space so they can drift with the wind.
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      p.age += dt * p.speed * (reducedMotion ? 0.35 : 1);
      if (p.age >= p.life) p.age -= p.life;
      const t = p.age / p.life;
      const drift = t * (0.2 + wind * 1.25);
      p.mesh.position.set(
        flue.x + drift * 0.85 + Math.sin(elapsed * 0.7 + p.phase) * 0.06 * t,
        flue.y + t * 1.55,
        flue.z + drift * 0.32 + Math.cos(elapsed * 0.6 + p.phase) * 0.05 * t,
      );
      const s = 0.14 + t * 0.44;
      p.mesh.scale.set(s, s, 1);
      (p.mesh.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.34;
      p.mesh.visible = true;
    }
  };

  return { group, hitTargets: [group], smokeSprites: puffs.map((p) => p.mesh), setLighting, update };
}
