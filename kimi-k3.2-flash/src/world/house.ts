import * as THREE from 'three';
import { getHousePadY, HOUSE_POS } from '../layout';
import { mulberry32 } from '../util/math';
import {
  createBrickTexture,
  createGlowTexture,
  createPlasterTexture,
  createShingleTextures,
  createWoodTexture,
} from './textures';

export interface HouseHandle {
  group: THREE.Group;
  smokeGroup: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    lightsBlend: number,
    night: number,
    wind: number,
    reducedMotion: boolean,
    smokeTint: THREE.Color,
  ) => void;
}

const UP = new THREE.Vector3(0, 1, 0);

function addBeam(
  parent: THREE.Object3D,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  thickness: number,
  depth: number,
  mat: THREE.Material,
) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, len, depth), mat);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function createHouse(): HouseHandle {
  const group = new THREE.Group();
  group.name = 'cottage';
  group.position.set(HOUSE_POS.x, getHousePadY(), HOUSE_POS.z);
  group.rotation.y = HOUSE_POS.rotY;

  const rng = mulberry32(1842);

  const shingle = createShingleTextures();
  const plasterTex = createPlasterTexture();
  const woodTex = createWoodTexture();
  const brickTex = createBrickTexture();
  const glowTex = createGlowTexture();

  const plasterMat = new THREE.MeshStandardMaterial({
    map: plasterTex,
    color: '#fbf3e4',
    roughness: 0.9,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: shingle.map,
    bumpMap: shingle.bump,
    bumpScale: 0.035,
    roughness: 0.78,
  });
  const timberMat = new THREE.MeshStandardMaterial({ color: '#6d4b32', roughness: 0.85 });
  const darkTimberMat = new THREE.MeshStandardMaterial({ color: '#553925', roughness: 0.86 });
  const trimCreamMat = new THREE.MeshStandardMaterial({ color: '#fbf5e9', roughness: 0.75 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#6b9360', roughness: 0.8 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#9b958a', roughness: 0.92 });
  const stoneMats = ['#9c968b', '#8c877e', '#aba497'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.93 }),
  );
  const doorMat = new THREE.MeshStandardMaterial({ map: woodTex, color: '#d49b6c', roughness: 0.8 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#2e2b29', roughness: 0.6, metalness: 0.45 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d9a94e', roughness: 0.35, metalness: 0.7 });
  const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.88 });

  // Shared window glass state (all windows glow together).
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: '#46586a',
    roughness: 0.16,
    metalness: 0.22,
    emissive: new THREE.Color('#ff9d2e'),
    emissiveIntensity: 0,
  });
  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: '#d8c59b',
    roughness: 0.3,
    emissive: new THREE.Color('#ffc15c'),
    emissiveIntensity: 0,
  });

  const glowSprites: THREE.Sprite[] = [];
  function makeGlowSprite(scale: number): THREE.Sprite {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#ff9d38',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.setScalar(scale);
    glowSprites.push(sprite);
    return sprite;
  }

  // ---------------- Foundation ----------------
  box(group, 3.5, 0.34, 2.72, 0, 0.12, 0, stoneMat);
  // Coursed foundation stones around the visible perimeter.
  const addStoneRow = (count: number, span: number, zOff: number, y: number, alongZ: boolean, xOff = 0) => {
    const step = span / count;
    for (let i = 0; i < count; i++) {
      const p = -span / 2 + (i + 0.5) * step;
      const s = 0.13 + rng() * 0.03;
      const b = alongZ
        ? box(group, s, 0.15, step - 0.022, xOff, y, p, stoneMats[i % 3])
        : box(group, step - 0.022, 0.15, s, p, y, zOff, stoneMats[(i + 1) % 3]);
      b.position[alongZ ? 'z' : 'x'] += (rng() - 0.5) * 0.008;
    }
  };
  addStoneRow(7, 3.42, 1.36, 0.11, false);
  addStoneRow(7, 3.42, -1.36, 0.11, false);
  addStoneRow(5, 2.66, 0, 0.11, true, 1.75);
  addStoneRow(5, 2.66, 0, 0.11, true, -1.75);

  // ---------------- Walls & gables ----------------
  const WALL_BASE = 0.29;
  const WALL_H = 2.08;
  const EAVE_Y = WALL_BASE + WALL_H; // 2.37
  box(group, 3.26, WALL_H, 2.46, 0, WALL_BASE + WALL_H / 2, 0, plasterMat);

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.63, 0);
  gableShape.lineTo(1.63, 0);
  gableShape.lineTo(0, 1.58);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.06, bevelEnabled: false });
  for (const sign of [1, -1]) {
    const gable = new THREE.Mesh(gableGeo, plasterMat);
    gable.position.set(0, EAVE_Y - 0.01, sign === 1 ? 1.2 : -1.26);
    gable.castShadow = true;
    gable.receiveShadow = true;
    group.add(gable);

    // Gable timber: king post, collar beam, diagonal struts.
    const gz = sign * 1.275;
    box(group, 0.11, 1.5, 0.08, 0, EAVE_Y + 0.75, gz, timberMat);
    box(group, 2.2, 0.1, 0.08, 0, EAVE_Y + 0.56, gz, timberMat);
    addBeam(
      group,
      new THREE.Vector3(-1.42, EAVE_Y + 0.03, gz),
      new THREE.Vector3(-0.18, EAVE_Y + 1.38, gz),
      0.09,
      0.08,
      timberMat,
    );
    addBeam(
      group,
      new THREE.Vector3(1.42, EAVE_Y + 0.03, gz),
      new THREE.Vector3(0.18, EAVE_Y + 1.38, gz),
      0.09,
      0.08,
      timberMat,
    );
  }

  // Corner posts, top plates, sill beams, side studs.
  for (const sx of [-1.62, 1.62]) {
    for (const sz of [-1.22, 1.22]) {
      box(group, 0.14, WALL_H, 0.14, sx, WALL_BASE + WALL_H / 2, sz, timberMat);
    }
    box(group, 0.11, 0.12, 2.5, sx, WALL_BASE + 0.05, 0, timberMat);
    box(group, 0.13, 0.13, 2.56, sx, EAVE_Y - 0.02, 0, timberMat);
    box(group, 0.11, 1.2, 0.11, sx, WALL_BASE + 0.6, -0.86, timberMat);
    box(group, 0.11, 1.2, 0.11, sx, WALL_BASE + 0.6, 0.86, timberMat);
  }
  box(group, 3.36, 0.12, 0.12, 0, WALL_BASE + 0.05, 1.23, timberMat);
  box(group, 3.36, 0.12, 0.12, 0, WALL_BASE + 0.05, -1.23, timberMat);
  box(group, 3.4, 0.14, 0.14, 0, EAVE_Y - 0.02, 1.24, timberMat);
  box(group, 3.4, 0.14, 0.14, 0, EAVE_Y - 0.02, -1.24, timberMat);

  // ---------------- Roof ----------------
  const RUN = 1.98;
  const RISE = 1.72;
  const slopeLen = Math.hypot(RUN, RISE);
  const slopeAngle = Math.atan2(RISE, RUN);
  const ROOF_MID_Y = EAVE_Y + RISE / 2 - 0.04;
  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.13, 3.2), roofMat);
    slab.position.set((side * RUN) / 2, ROOF_MID_Y, 0);
    slab.rotation.z = -side * slopeAngle;
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    // Eave fascia.
    box(group, 0.1, 0.16, 3.24, side * RUN, EAVE_Y - 0.09, 0, darkTimberMat);
  }
  // Bargeboards on front and back gables.
  for (const sign of [-1, 1]) {
    const bz = sign * 1.62;
    addBeam(group, new THREE.Vector3(-RUN, EAVE_Y - 0.06, bz), new THREE.Vector3(0, EAVE_Y + RISE, bz), 0.15, 0.1, darkTimberMat);
    addBeam(group, new THREE.Vector3(RUN, EAVE_Y - 0.06, bz), new THREE.Vector3(0, EAVE_Y + RISE, bz), 0.15, 0.1, darkTimberMat);
  }
  // Ridge cap.
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3.3, 12), roofMat);
  ridge.rotation.x = Math.PI / 2;
  ridge.position.set(0, EAVE_Y + RISE + 0.03, 0);
  ridge.castShadow = true;
  group.add(ridge);

  // ---------------- Windows ----------------
  function makeWindow(w: number, h: number, withShutters = true, withFlowers = true): THREE.Group {
    const win = new THREE.Group();
    // Recessed dark reveal box.
    box(win, w + 0.12, h + 0.12, 0.06, 0, 0, -0.01, timberMat);
    // Glass pane at local z = 0.025.
    box(win, w, h, 0.02, 0, 0, 0.025, windowGlassMat, false);

    // Outer cream frame (front at z ~ 0.065).
    const ft = 0.065;
    box(win, w + 0.16, ft, 0.08, 0, h / 2 + ft / 2, 0.035, trimCreamMat);
    box(win, w + 0.16, ft, 0.08, 0, -h / 2 - ft / 2, 0.035, trimCreamMat);
    box(win, ft, h, 0.08, -w / 2 - ft / 2, 0, 0.035, trimCreamMat);
    box(win, ft, h, 0.08, w / 2 + ft / 2, 0, 0.035, trimCreamMat);
    // Mullions (between glass and outer frame plane so glow sits behind them).
    box(win, 0.026, h, 0.025, -w / 6, 0, 0.045, trimCreamMat, false);
    box(win, 0.026, h, 0.025, w / 6, 0, 0.045, trimCreamMat, false);
    box(win, w, 0.028, 0.025, 0, 0, 0.045, trimCreamMat, false);

    // Sill ledge.
    box(win, w + 0.26, 0.065, 0.17, 0, -h / 2 - 0.06, 0.065, trimCreamMat);

    // Glow sprite sandwiched between glass and mullions.
    const glow = makeGlowSprite(Math.max(w, h) * 2.15);
    glow.position.set(0, 0, 0.034);
    win.add(glow);

    if (withShutters) {
      const sw = w * 0.44;
      for (const side of [-1, 1]) {
        const hinge = new THREE.Group();
        hinge.position.set(side * (w / 2 + 0.1), 0, 0.03);
        hinge.rotation.y = side * 0.2;
        const panel = box(hinge, sw, h + 0.04, 0.035, side * (sw / 2), 0, 0, shutterMat);
        void panel;
        for (let l = 0; l < 6; l++) {
          const slat = box(hinge, sw - 0.07, 0.035, 0.016, side * (sw / 2), -h / 2 + 0.09 + l * ((h - 0.12) / 5), 0.022, shutterMat, false);
          slat.rotation.x = 0.35;
        }
        win.add(hinge);
      }
    }

    if (withFlowers) {
      box(win, w + 0.18, 0.17, 0.24, 0, -h / 2 - 0.18, 0.1, darkTimberMat);
      const leafMat = new THREE.MeshStandardMaterial({ color: '#5e8d49', roughness: 0.9 });
      const petalColors = ['#e86f58', '#f4c94f', '#ef9fb4', '#f8f1de'];
      const leafGeo = new THREE.IcosahedronGeometry(0.075, 0);
      const bloomGeo = new THREE.IcosahedronGeometry(0.042, 1);
      for (let i = 0; i < 8; i++) {
        const lx = -w / 2 + (i + 0.5) * (w / 8);
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.set(lx, -h / 2 - 0.07, 0.1 + (rng() - 0.5) * 0.05);
        win.add(leaf);
        const bloom = new THREE.Mesh(
          bloomGeo,
          new THREE.MeshStandardMaterial({ color: petalColors[i % 4], roughness: 0.7 }),
        );
        bloom.position.set(lx + (rng() - 0.5) * 0.03, -h / 2 - 0.015 + rng() * 0.04, 0.11);
        win.add(bloom);
      }
    }
    return win;
  }

  // Front window (right of door).
  const frontWin = makeWindow(0.78, 0.84, true, true);
  frontWin.position.set(0.88, 1.38, 1.235);
  group.add(frontWin);

  // Side windows.
  const leftWin = makeWindow(0.8, 0.84, true, true);
  leftWin.position.set(-1.635, 1.38, 0.05);
  leftWin.rotation.y = -Math.PI / 2;
  group.add(leftWin);

  const rightWin = makeWindow(0.8, 0.84, true, true);
  rightWin.position.set(1.635, 1.38, 0.05);
  rightWin.rotation.y = Math.PI / 2;
  group.add(rightWin);

  // Attic round window in front gable.
  const attic = new THREE.Group();
  attic.position.set(0, EAVE_Y + 0.88, 1.285);
  const atticRing = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.045, 10, 28), trimCreamMat);
  attic.add(atticRing);
  const atticGlass = new THREE.Mesh(new THREE.CircleGeometry(0.25, 24), windowGlassMat);
  atticGlass.position.z = 0.005;
  attic.add(atticGlass);
  box(attic, 0.03, 0.49, 0.03, 0, 0, 0.03, trimCreamMat, false);
  box(attic, 0.49, 0.03, 0.03, 0, 0, 0.03, trimCreamMat, false);
  const atticGlow = makeGlowSprite(0.95);
  atticGlow.position.z = 0.02;
  attic.add(atticGlow);
  group.add(attic);

  // Dormer on the +x roof slope.
  const dormer = new THREE.Group();
  dormer.position.set(1.03, 3.14, 0.0);
  dormer.rotation.y = Math.PI / 2; // dormer front faces +x
  box(dormer, 0.96, 0.78, 0.95, 0, 0, -0.12, plasterMat);
  const dShape = new THREE.Shape();
  dShape.moveTo(-0.48, 0);
  dShape.lineTo(0.48, 0);
  dShape.lineTo(0, 0.44);
  dShape.closePath();
  const dGable = new THREE.Mesh(new THREE.ExtrudeGeometry(dShape, { depth: 0.92, bevelEnabled: false }), plasterMat);
  dGable.position.set(0, 0.38, -0.58);
  dormer.add(dGable);
  for (const side of [-1, 1]) {
    const dr = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 1.16), roofMat);
    dr.position.set(side * 0.28, 0.64, -0.12);
    dr.rotation.z = -side * 0.74;
    dr.castShadow = true;
    dormer.add(dr);
  }
  const dWin = makeWindow(0.48, 0.48, true, false);
  dWin.position.set(0, 0.03, 0.37);
  dormer.add(dWin);
  group.add(dormer);

  // ---------------- Door, porch & lantern ----------------
  const doorX = -0.54;
  box(group, 0.98, 1.56, 0.08, doorX, WALL_BASE + 0.78, 1.23, timberMat);
  box(group, 0.8, 1.44, 0.06, doorX, WALL_BASE + 0.72, 1.265, doorMat);
  // Plank grooves / battens.
  for (const dx of [-0.2, 0, 0.2]) {
    box(group, 0.016, 1.4, 0.012, doorX + dx, WALL_BASE + 0.72, 1.3, darkTimberMat, false);
  }
  box(group, 0.72, 0.075, 0.03, doorX, WALL_BASE + 0.24, 1.302, timberMat, false);
  box(group, 0.72, 0.075, 0.03, doorX, WALL_BASE + 1.2, 1.302, timberMat, false);
  // Iron hinges & brass knob.
  box(group, 0.28, 0.04, 0.02, doorX - 0.22, WALL_BASE + 0.24, 1.32, ironMat, false);
  box(group, 0.28, 0.04, 0.02, doorX - 0.22, WALL_BASE + 1.2, 1.32, ironMat, false);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), brassMat);
  knob.position.set(doorX + 0.27, WALL_BASE + 0.7, 1.32);
  group.add(knob);
  // Stone lintel & doorstep slabs.
  box(group, 1.14, 0.14, 0.2, doorX, WALL_BASE + 1.62, 1.27, stoneMat);
  box(group, 1.24, 0.14, 0.44, doorX, 0.25, 1.48, stoneMats[0]);
  box(group, 1.42, 0.12, 0.42, doorX, 0.1, 1.84, stoneMats[2]);

  // Porch canopy on brackets.
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.07, 0.74), roofMat);
  canopy.position.set(doorX, 2.12, 1.56);
  canopy.rotation.x = 0.34;
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  group.add(canopy);
  box(group, 1.48, 0.09, 0.06, doorX, 1.995, 1.9, darkTimberMat);
  for (const bx of [doorX - 0.58, doorX + 0.58]) {
    addBeam(group, new THREE.Vector3(bx, 1.68, 1.24), new THREE.Vector3(bx, 1.98, 1.84), 0.065, 0.065, timberMat);
  }

  // Hanging lantern to the right of the porch.
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(0.2, 1.74, 1.26);
  box(lanternGroup, 0.05, 0.05, 0.26, 0, 0.14, 0.12, ironMat);
  box(lanternGroup, 0.02, 0.12, 0.02, 0, 0.08, 0.23, ironMat);
  const lCapTop = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.11, 6), ironMat);
  lCapTop.position.set(0, 0.04, 0.23);
  lanternGroup.add(lCapTop);
  box(lanternGroup, 0.13, 0.17, 0.13, 0, -0.09, 0.23, lanternGlassMat, false);
  const lCapBot = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.07, 0.04, 6), ironMat);
  lCapBot.position.set(0, -0.19, 0.23);
  lanternGroup.add(lCapBot);
  for (const cx of [-0.065, 0.065]) {
    for (const cz of [-0.065, 0.065]) {
      box(lanternGroup, 0.016, 0.18, 0.016, cx, -0.09, 0.23 + cz, ironMat, false);
    }
  }
  const lanternGlow = makeGlowSprite(1.05);
  lanternGlow.position.set(0, -0.09, 0.23);
  lanternGroup.add(lanternGlow);
  group.add(lanternGroup);

  // ---------------- Chimney ----------------
  const chimneyX = -0.92;
  const chimneyZ = -0.62;
  box(group, 0.56, 2.25, 0.56, chimneyX, 3.78, chimneyZ, brickMat);
  box(group, 0.7, 0.1, 0.7, chimneyX, 4.94, chimneyZ, stoneMat);
  box(group, 0.58, 0.08, 0.58, chimneyX, 5.02, chimneyZ, brickMat);
  const flue = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.06, 12),
    new THREE.MeshStandardMaterial({ color: '#2b2420', roughness: 1 }),
  );
  flue.position.set(chimneyX, 5.06, chimneyZ);
  group.add(flue);

  // Lights that spill warm light around the cottage when toggled.
  const frontLight = new THREE.PointLight('#ffb659', 0, 10.5, 1.7);
  frontLight.position.set(0.15, 1.95, 2.35);
  group.add(frontLight);
  const sideLight = new THREE.PointLight('#ffae4a', 0, 8, 1.8);
  sideLight.position.set(-2.35, 1.8, 0.15);
  group.add(sideLight);

  // ---------------- Chimney smoke pool (world space) ----------------
  const smokeGroup = new THREE.Group();
  smokeGroup.name = 'chimney-smoke';
  const smokeGeo = new THREE.IcosahedronGeometry(1, 2);
  interface Puff {
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    age: number;
    seed: number;
  }
  const puffs: Puff[] = [];
  const puffCount = 16;
  const lifeSpan = 5.6;
  for (let i = 0; i < puffCount; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: '#f3f0ea',
      roughness: 1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(smokeGeo, mat);
    smokeGroup.add(mesh);
    puffs.push({
      mesh,
      mat,
      age: (i / puffCount) * lifeSpan,
      seed: rng() * 100,
    });
  }

  const chimneyLocalTip = new THREE.Vector3(chimneyX, 5.1, chimneyZ);
  const tipWorld = new THREE.Vector3();

  function placePuff(p: Puff, wind: number, tint: THREE.Color) {
    const t = p.age / lifeSpan;
    const windSpeed = 0.3 + wind * 2.6;
    const driftX = p.age * windSpeed * 0.58 + Math.sin(p.age * 1.4 + p.seed) * 0.1 * (0.3 + wind);
    const riseY = p.age * 0.58 - t * t * 0.38;
    const driftZ = p.age * (0.12 + wind * 0.32) + Math.cos(p.age * 1.1 + p.seed) * 0.08;
    p.mesh.position.set(tipWorld.x + driftX, tipWorld.y + riseY, tipWorld.z + driftZ);
    const scale = 0.13 + t * 0.44;
    p.mesh.scale.set(scale * 1.08, scale * 0.9, scale);
    p.mat.opacity = Math.sin(Math.PI * t) * 0.32;
    p.mat.color.copy(tint);
  }

  group.updateMatrixWorld(true);
  tipWorld.copy(chimneyLocalTip).applyMatrix4(group.matrixWorld);
  const initialTint = new THREE.Color('#f3f0ea');
  for (const p of puffs) placePuff(p, 0.3, initialTint);

  let lastLights = -1;
  let lastNight = -1;

  return {
    group,
    smokeGroup,
    update(dt, _elapsed, lightsBlend, night, wind, reducedMotion, smokeTint) {
      if (Math.abs(lightsBlend - lastLights) > 0.0005 || Math.abs(night - lastNight) > 0.004) {
        lastLights = lightsBlend;
        lastNight = night;
        windowGlassMat.emissiveIntensity = lightsBlend * (0.85 + night * 0.85);
        lanternGlassMat.emissiveIntensity = lightsBlend * (1.5 + night * 1.1);
        const glowOpacity = lightsBlend * (0.08 + night * 0.2);
        for (const s of glowSprites) s.material.opacity = glowOpacity;
        frontLight.intensity = lightsBlend * (5 + night * 7);
        sideLight.intensity = lightsBlend * (3 + night * 4.5);
      }

      tipWorld.copy(chimneyLocalTip).applyMatrix4(group.matrixWorld);
      for (const p of puffs) {
        if (!reducedMotion) {
          p.age = (p.age + dt) % lifeSpan;
        }
        placePuff(p, wind, smokeTint);
      }
    },
  };
}
