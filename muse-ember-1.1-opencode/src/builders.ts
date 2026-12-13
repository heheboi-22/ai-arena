import * as THREE from 'three';
import { GEO, WorldMaterials, ball, box, cyl } from './assets';
import { mulberry32 } from './textures';

/**
 * Builders for the diorama's hero objects: the cottage, the windmill and
 * the variants of trees. Each returns the group plus the parts that main.ts
 * animates (swaying canopies, windmill blades, chimney tip, porch light).
 */

const rnd = mulberry32(777);

export interface BuiltHouse {
  group: THREE.Group;
  chimneyTip: THREE.Object3D;
  lanternLight: THREE.PointLight;
}

export interface BuiltWindmill {
  group: THREE.Group;
  blades: THREE.Group;
}

export interface BuiltTree {
  group: THREE.Group;
  sway: THREE.Group;
}

interface WindowOptions {
  w?: number;
  h?: number;
  shutters?: boolean;
}

/** A framed, cross-muntined window facing local +Z. Pane uses shared window material. */
export function makeWindow(mats: WorldMaterials, opts: WindowOptions = {}): THREE.Group {
  const w = opts.w ?? 0.62;
  const h = opts.h ?? 0.8;
  const g = new THREE.Group();
  box(g, w, h, 0.09, mats.darkWood, 0, 0, 0);
  const pane = box(g, w - 0.14, h - 0.14, 0.05, mats.window, 0, 0, 0.035);
  pane.castShadow = false;
  box(g, 0.045, h - 0.12, 0.03, mats.darkWood, 0, 0, 0.07);
  box(g, w - 0.12, 0.045, 0.03, mats.darkWood, 0, 0, 0.07);
  box(g, w + 0.14, 0.08, 0.15, mats.stonePath, 0, -h / 2 - 0.03, 0.03);
  if (opts.shutters) {
    const sl = box(g, 0.2, h - 0.04, 0.04, mats.sage, -w / 2 - 0.13, 0, 0.02);
    sl.rotation.y = 0.1;
    const sr = box(g, 0.2, h - 0.04, 0.04, mats.sage, w / 2 + 0.13, 0, 0.02);
    sr.rotation.y = -0.1;
  }
  return g;
}

export function buildHouse(mats: WorldMaterials): BuiltHouse {
  const g = new THREE.Group();

  // Stone foundation and cream walls with dark timber framing.
  box(g, 2.9, 0.34, 2.5, mats.stone, 0, 0.17, 0);
  box(g, 2.6, 1.9, 2.2, mats.cream, 0, 1.29, 0);
  box(g, 2.72, 0.14, 2.32, mats.darkWood, 0, 2.16, 0);
  box(g, 2.72, 0.14, 2.32, mats.darkWood, 0, 0.42, 0);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(g, 0.17, 1.9, 0.17, mats.darkWood, sx * 1.27, 1.29, sz * 1.07);
    }
  }
  for (const sx of [-0.62, 0.62]) {
    box(g, 0.11, 1.62, 0.06, mats.darkWood, sx, 1.29, 1.11);
    box(g, 0.11, 1.62, 0.06, mats.darkWood, sx, 1.29, -1.11);
  }

  // Gable triangles (front and back).
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.3, 0);
  gableShape.lineTo(1.3, 0);
  gableShape.lineTo(0, 1.15);
  gableShape.closePath();
  const gableGeo = new THREE.ShapeGeometry(gableShape);
  const gableMat = mats.cream;
  const frontGable = new THREE.Mesh(gableGeo, gableMat);
  frontGable.position.set(0, 2.24, 1.09);
  frontGable.castShadow = true;
  frontGable.receiveShadow = true;
  g.add(frontGable);
  const backGable = new THREE.Mesh(gableGeo, gableMat);
  backGable.position.set(0, 2.24, -1.09);
  backGable.rotation.y = Math.PI;
  backGable.castShadow = true;
  g.add(backGable);

  // Pitched roof: two shingled slabs, ridge beam, overhanging eaves.
  const wallTop = 2.24;
  const roofRise = 1.15;
  const halfSpan = 1.68;
  const slopeLen = Math.hypot(halfSpan, roofRise + 0.06);
  const slopeAng = Math.atan2(roofRise + 0.06, halfSpan);
  const roofDepth = 2.96;
  const slabL = box(g, slopeLen, 0.13, roofDepth, mats.roof, -halfSpan / 2, wallTop + roofRise / 2 + 0.03, 0);
  slabL.rotation.z = slopeAng;
  const slabR = box(g, slopeLen, 0.13, roofDepth, mats.roof, halfSpan / 2, wallTop + roofRise / 2 + 0.03, 0);
  slabR.rotation.z = -slopeAng;
  const ridge = cyl(g, mats.darkWood, 0.09, 0.09, 3.05, 0, wallTop + roofRise + 0.03, 0, 8);
  ridge.rotation.x = Math.PI / 2;

  // Chimney with cap; smoke tip is the emitter anchor.
  box(g, 0.5, 1.5, 0.5, mats.stone, 0.15, 3.02, -0.35);
  box(g, 0.68, 0.12, 0.68, mats.stonePath, 0.15, 3.8, -0.35);
  box(g, 0.3, 0.1, 0.3, mats.iron, 0.15, 3.88, -0.35);
  const chimneyTip = new THREE.Object3D();
  chimneyTip.position.set(0.15, 3.98, -0.35);
  g.add(chimneyTip);

  // Arched plank door, brass knob, stone step, little porch awning.
  box(g, 0.92, 1.58, 0.08, mats.darkWood, 0.58, 1.17, 1.1);
  const doorShape = new THREE.Shape();
  doorShape.moveTo(-0.34, 0);
  doorShape.lineTo(0.34, 0);
  doorShape.lineTo(0.34, 1.02);
  doorShape.absarc(0, 1.02, 0.34, 0, Math.PI, false);
  doorShape.lineTo(-0.34, 0);
  const doorGeo = new THREE.ExtrudeGeometry(doorShape, { depth: 0.07, bevelEnabled: false });
  const door = new THREE.Mesh(doorGeo, mats.wood);
  door.position.set(0.58, 0.42, 1.12);
  door.castShadow = true;
  g.add(door);
  ball(g, mats.brass, 0.83, 1.12, 1.22, 0.05, 0.05, 0.05, GEO.sphere);
  box(g, 0.16, 0.05, 0.03, mats.iron, 0.31, 0.75, 1.21);
  box(g, 0.16, 0.05, 0.03, mats.iron, 0.31, 1.45, 1.21);
  box(g, 1.15, 0.14, 0.55, mats.stonePath, 0.58, 0.07, 1.48);
  const awning = box(g, 1.35, 0.07, 0.8, mats.roof, 0.58, 2.12, 1.38);
  awning.rotation.x = 0.38;
  for (const sx of [-0.08, 1.24]) {
    const brace = box(g, 0.06, 0.55, 0.06, mats.darkWood, sx, 1.88, 1.28);
    brace.rotation.x = -0.6;
  }

  // Porch lantern: bracket, cage, glowing core and the real point light.
  box(g, 0.06, 0.06, 0.42, mats.iron, 1.28, 1.98, 1.28);
  box(g, 0.2, 0.05, 0.2, mats.iron, 1.28, 1.88, 1.46);
  box(g, 0.2, 0.05, 0.2, mats.iron, 1.28, 1.58, 1.46);
  const lampCore = ball(g, mats.lantern, 1.28, 1.73, 1.46, 0.085, 0.11, 0.085, GEO.sphere);
  lampCore.castShadow = false;
  const lanternLight = new THREE.PointLight(0xffb45c, 0, 9, 2);
  lanternLight.position.set(1.28, 1.73, 1.7);
  g.add(lanternLight);

  // Windows: front with shutters and flower box, sides, back, round attic light.
  const frontWin = makeWindow(mats, { w: 0.66, h: 0.84, shutters: true });
  frontWin.position.set(-0.62, 1.38, 1.1);
  g.add(frontWin);
  box(g, 0.84, 0.18, 0.24, mats.wood, -0.62, 0.88, 1.24);
  box(g, 0.76, 0.05, 0.18, mats.dirt, -0.62, 0.99, 1.24);
  for (let i = -2; i <= 2; i++) {
    const fm = mats.flowerMats[Math.abs(i * 2 + 1) % mats.flowerMats.length];
    ball(g, fm, -0.62 + i * 0.17, 1.07, 1.24 + (i % 2 === 0 ? 0.05 : -0.04), 0.075, 0.075, 0.075, GEO.sphere);
    ball(g, mats.leafMats[1], -0.62 + i * 0.17 + 0.08, 1.03, 1.2, 0.09, 0.07, 0.09);
  }

  const sideWinR = makeWindow(mats, { w: 0.56, h: 0.72 });
  sideWinR.position.set(1.31, 1.35, 0.5);
  sideWinR.rotation.y = Math.PI / 2;
  g.add(sideWinR);
  const sideWinR2 = makeWindow(mats, { w: 0.56, h: 0.72 });
  sideWinR2.position.set(1.31, 1.35, -0.55);
  sideWinR2.rotation.y = Math.PI / 2;
  g.add(sideWinR2);
  const sideWinL = makeWindow(mats, { w: 0.56, h: 0.72 });
  sideWinL.position.set(-1.31, 1.35, 0);
  sideWinL.rotation.y = -Math.PI / 2;
  g.add(sideWinL);
  const backWin = makeWindow(mats, { w: 0.6, h: 0.78 });
  backWin.position.set(-0.45, 1.35, -1.11);
  backWin.rotation.y = Math.PI;
  g.add(backWin);
  const backWin2 = makeWindow(mats, { w: 0.5, h: 0.62 });
  backWin2.position.set(0.68, 1.35, -1.11);
  backWin2.rotation.y = Math.PI;
  g.add(backWin2);

  const atticRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.045, 8, 20), mats.darkWood);
  atticRing.position.set(0, 2.62, 1.11);
  atticRing.castShadow = true;
  g.add(atticRing);
  const atticPane = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), mats.window);
  atticPane.position.set(0, 2.62, 1.11);
  g.add(atticPane);
  box(g, 0.04, 0.38, 0.03, mats.darkWood, 0, 2.62, 1.13);
  box(g, 0.38, 0.04, 0.03, mats.darkWood, 0, 2.62, 1.13);

  // Ivy climbing the front-left corner.
  const ivySpots: Array<[number, number, number, number]> = [
    [-1.18, 0.7, 1.13, 0.3],
    [-1.05, 1.15, 1.14, 0.24],
    [-1.24, 1.5, 1.12, 0.2],
    [-0.95, 1.7, 1.13, 0.16],
  ];
  for (const [x, y, z, s] of ivySpots) {
    ball(g, mats.leafMats[3], x, y, z, s, s * 0.85, s * 0.4);
  }

  // Firewood stack (west wall), barrel and crates (east wall).
  const logGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.85, 8);
  const logPos: Array<[number, number]> = [
    [-0.24, 0.12],
    [0, 0.12],
    [0.24, 0.12],
    [-0.12, 0.32],
    [0.12, 0.32],
    [0, 0.5],
  ];
  for (const [lx, ly] of logPos) {
    const log = new THREE.Mesh(logGeo, mats.wood);
    log.position.set(-1.72, ly + 0.11, 0.35 + lx);
    log.rotation.x = Math.PI / 2;
    log.castShadow = true;
    log.receiveShadow = true;
    g.add(log);
  }
  box(g, 0.9, 0.06, 0.7, mats.darkWood, -1.72, 0.72, 0.35);
  const barrel = cyl(g, mats.wood, 0.26, 0.26, 0.68, 1.62, 0.34, 0.78, 12);
  barrel.scale.set(1, 1, 1);
  for (const by of [0.16, 0.52]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.02, 6, 18), mats.iron);
    band.position.set(1.62, by, 0.78);
    band.rotation.x = Math.PI / 2;
    g.add(band);
  }
  const crate1 = box(g, 0.52, 0.52, 0.52, mats.wood, 1.66, 0.26, -0.65);
  crate1.rotation.y = 0.4;
  const crate2 = box(g, 0.4, 0.4, 0.4, mats.darkWood, 1.6, 0.72, -0.62);
  crate2.rotation.y = -0.2;

  return { group: g, chimneyTip, lanternLight };
}

function makeBlade(mats: WorldMaterials): THREE.Group {
  const pivot = new THREE.Group();
  box(pivot, 0.09, 1.85, 0.07, mats.darkWood, 0, 0.98, 0);
  const sail = new THREE.Group();
  sail.position.set(0.34, 1.28, -0.03);
  pivot.add(sail);
  const cloth = box(sail, 0.66, 1.25, 0.03, mats.sail, 0, 0, 0);
  cloth.castShadow = true;
  box(sail, 0.7, 0.06, 0.05, mats.darkWood, 0, 0.64, 0.01);
  box(sail, 0.7, 0.06, 0.05, mats.darkWood, 0, -0.64, 0.01);
  box(sail, 0.06, 1.32, 0.05, mats.darkWood, 0.34, 0, 0.01);
  for (const ly of [-0.36, 0, 0.36]) {
    box(sail, 0.66, 0.045, 0.045, mats.wood, 0, ly, 0.035);
  }
  return pivot;
}

export function buildWindmill(mats: WorldMaterials): BuiltWindmill {
  const g = new THREE.Group();

  const tower = cyl(g, mats.stone, 0.58, 0.92, 2.7, 0, 1.35, 0, 12);
  tower.material = mats.stone;

  // Balcony ring with railing posts about two-thirds up.
  cyl(g, mats.wood, 1.02, 1.02, 0.08, 0, 1.95, 0, 20);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    cyl(g, mats.darkWood, 0.025, 0.025, 0.34, Math.cos(a) * 0.98, 2.16, Math.sin(a) * 0.98, 6);
  }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.028, 6, 36), mats.darkWood);
  rail.position.y = 2.32;
  rail.rotation.x = Math.PI / 2;
  rail.castShadow = true;
  g.add(rail);

  // Conical cap and finial.
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.05, 12), mats.roof);
  cap.position.y = 3.2;
  cap.castShadow = true;
  cap.receiveShadow = true;
  g.add(cap);
  ball(g, mats.brass, 0, 3.85, 0, 0.09, 0.09, 0.09, GEO.sphere);

  // Axle and the four sails. The hub sits far enough forward that the
  // downward sail clears the balcony ring.
  const axle = cyl(g, mats.darkWood, 0.09, 0.09, 1.1, 0, 2.95, 0.62, 8);
  axle.rotation.x = Math.PI / 2;
  const blades = new THREE.Group();
  blades.position.set(0, 2.95, 1.08);
  g.add(blades);
  const hub = cyl(blades, mats.darkWood, 0.15, 0.15, 0.24, 0, 0, 0.02, 10);
  hub.rotation.x = Math.PI / 2;
  ball(blades, mats.wood, 0, 0, 0.18, 0.11, 0.11, 0.11, GEO.sphere);
  for (let i = 0; i < 4; i++) {
    const blade = makeBlade(mats);
    blade.rotation.z = (i * Math.PI) / 2;
    blades.add(blade);
  }

  // Tail beam and vane at the back.
  const tailBeam = box(g, 0.08, 0.08, 1.5, mats.darkWood, 0, 2.72, -1.15);
  tailBeam.rotation.x = 0.12;
  box(g, 0.62, 0.44, 0.035, mats.sail, 0, 2.8, -1.85);
  box(g, 0.66, 0.05, 0.045, mats.darkWood, 0, 3.0, -1.85);
  box(g, 0.66, 0.05, 0.045, mats.darkWood, 0, 2.6, -1.85);

  // Door and a small glowing window on the tower front.
  box(g, 0.52, 0.95, 0.08, mats.wood, 0, 0.48, 0.9);
  ball(g, mats.brass, 0.17, 0.5, 0.96, 0.04, 0.04, 0.04, GEO.sphere);
  const win = makeWindow(mats, { w: 0.42, h: 0.52 });
  win.position.set(0, 1.62, 0.74);
  g.add(win);
  const winBack = makeWindow(mats, { w: 0.42, h: 0.52 });
  winBack.position.set(0, 1.62, -0.74);
  winBack.rotation.y = Math.PI;
  g.add(winBack);

  return { group: g, blades };
}

function treeBase(mats: WorldMaterials, s: number): { group: THREE.Group; sway: THREE.Group } {
  const group = new THREE.Group();
  const sway = new THREE.Group();
  sway.position.y = 0.06;
  group.add(sway);
  const mound = cyl(group, mats.dirt, 0.34 * s, 0.42 * s, 0.12, 0, 0.03, 0, 10);
  mound.castShadow = false;
  return { group, sway };
}

export function makeRoundTree(
  mats: WorldMaterials,
  opts: { scale?: number; apples?: boolean } = {},
): BuiltTree {
  const s = opts.scale ?? 1;
  const { group, sway } = treeBase(mats, s);
  const trunk = cyl(sway, mats.darkWood, 0.12 * s, 0.22 * s, 1.35 * s, 0, 0.66 * s, 0, 7);
  trunk.rotation.z = 0.05;
  const br1 = cyl(sway, mats.darkWood, 0.05 * s, 0.08 * s, 0.85 * s, -0.3 * s, 1.3 * s, 0.05 * s, 6);
  br1.rotation.z = 0.65;
  const br2 = cyl(sway, mats.darkWood, 0.05 * s, 0.08 * s, 0.8 * s, 0.28 * s, 1.35 * s, -0.05 * s, 6);
  br2.rotation.z = -0.6;

  const blobs: Array<[number, number, number, number]> = [
    [0, 1.95, 0, 0.95],
    [-0.62, 1.58, 0.15, 0.62],
    [0.64, 1.52, -0.12, 0.58],
    [0.12, 1.62, 0.52, 0.55],
    [-0.18, 1.42, -0.5, 0.5],
  ];
  let bi = 0;
  for (const [x, y, z, r] of blobs) {
    const mat = mats.leafMats[Math.floor(rnd() * mats.leafMats.length)];
    ball(sway, mat, x * s, y * s, z * s, r * s, r * 0.82 * s, r * s);
    bi++;
  }
  if (opts.apples) {
    for (let i = 0; i < 8; i++) {
      const a = rnd() * Math.PI * 2;
      const b = rnd() * Math.PI - Math.PI / 2;
      const rr = 0.92 * s;
      ball(
        sway,
        mats.apple,
        Math.cos(a) * Math.cos(b) * rr,
        1.95 * s + Math.sin(b) * rr * 0.75,
        Math.sin(a) * Math.cos(b) * rr,
        0.07 * s,
        0.07 * s,
        0.07 * s,
        GEO.sphere,
      );
    }
  }
  void bi;
  return { group, sway };
}

export function makePineTree(mats: WorldMaterials, scale = 1): BuiltTree {
  const s = scale;
  const { group, sway } = treeBase(mats, s);
  cyl(sway, mats.darkWood, 0.09 * s, 0.16 * s, 0.95 * s, 0, 0.45 * s, 0, 7);
  const tiers: Array<[number, number, number]> = [
    [1.05, 1.0, 1.15],
    [0.8, 0.9, 1.8],
    [0.52, 0.85, 2.45],
  ];
  for (const [r, h, y] of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r * s, h * s, 9), mats.pineMat);
    cone.position.y = y * s;
    cone.castShadow = true;
    cone.receiveShadow = true;
    sway.add(cone);
  }
  return { group, sway };
}

export function makeBlossomTree(mats: WorldMaterials, scale = 1): BuiltTree {
  const s = scale;
  const { group, sway } = treeBase(mats, s);
  const trunk = cyl(sway, mats.darkWood, 0.11 * s, 0.2 * s, 1.2 * s, 0, 0.58 * s, 0, 7);
  trunk.rotation.z = -0.08;
  const br1 = cyl(sway, mats.darkWood, 0.045 * s, 0.07 * s, 0.8 * s, -0.26 * s, 1.2 * s, 0, 6);
  br1.rotation.z = 0.7;
  const br2 = cyl(sway, mats.darkWood, 0.045 * s, 0.07 * s, 0.75 * s, 0.24 * s, 1.25 * s, 0.08 * s, 6);
  br2.rotation.z = -0.65;
  const blobs: Array<[number, number, number, number]> = [
    [0, 1.78, 0, 0.88],
    [-0.58, 1.45, 0.12, 0.56],
    [0.6, 1.4, -0.1, 0.52],
    [0.05, 1.5, 0.48, 0.5],
  ];
  for (const [x, y, z, r] of blobs) {
    const mat = mats.blossomMats[Math.floor(rnd() * mats.blossomMats.length)];
    ball(sway, mat, x * s, y * s, z * s, r * s, r * 0.8 * s, r * s);
  }
  return { group, sway };
}
