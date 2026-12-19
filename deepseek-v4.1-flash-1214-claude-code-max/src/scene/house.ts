import * as THREE from 'three';
import { HOUSE } from './terrain';
import { createGrainTexture, createMasonryTexture, createRoofTexture } from '../utils/textures';

export interface HouseBuild {
  group: THREE.Group;
  pickables: THREE.Mesh[];
  chimneyTopLocal: THREE.Vector3;
  update(lightLevel: number, nightness: number, rain: number): void;
}

const W = 2.15;
const D = 1.72;
const PLINTH_H = 0.24;
const WALL_H = 1.38;
const GABLE_H = 0.8;
const WALL_TOP = PLINTH_H + WALL_H;
const RIDGE_Y = WALL_TOP + GABLE_H;
const ROOF_ANGLE = Math.atan2(GABLE_H, W / 2);
const DOOR_X = -0.43;

function archShape(width: number, height: number): THREE.Shape {
  const r = width / 2;
  const straight = height - r;
  const s = new THREE.Shape();
  s.moveTo(-r, 0);
  s.lineTo(r, 0);
  s.lineTo(r, straight);
  s.absarc(0, straight, r, 0, Math.PI, false);
  s.lineTo(-r, 0);
  return s;
}

function cloneRepeat(tex: THREE.Texture, x: number, y: number): THREE.Texture {
  const t = tex.clone();
  t.repeat.set(x, y);
  t.needsUpdate = true;
  return t;
}

interface WindowOptions {
  width?: number;
  height?: number;
  shutters?: boolean;
  flowerBox?: boolean;
}

interface HouseMaterials {
  wall: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  frame: THREE.MeshStandardMaterial;
  teal: THREE.MeshStandardMaterial;
  tealDark: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  roofTop: THREE.MeshStandardMaterial;
  roofTrim: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
}

function mesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material | THREE.Material[],
  cast = true,
  receive = true,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

function buildWindow(opts: WindowOptions, mats: HouseMaterials): THREE.Group {
  const w = opts.width ?? 0.5;
  const h = opts.height ?? 0.52;
  const g = new THREE.Group();

  // Glass pane.
  const glass = mesh(new THREE.BoxGeometry(w, h, 0.03), mats.glass, false, false);
  glass.position.z = 0.012;
  g.add(glass);

  // Outer frame.
  const frameDepth = 0.075;
  const fz = 0.038;
  const top = mesh(new THREE.BoxGeometry(w + 0.16, 0.08, frameDepth), mats.frame);
  top.position.set(0, h / 2 + 0.04, fz);
  const bottom = mesh(new THREE.BoxGeometry(w + 0.16, 0.08, frameDepth), mats.frame);
  bottom.position.set(0, -h / 2 - 0.04, fz);
  const left = mesh(new THREE.BoxGeometry(0.08, h, frameDepth), mats.frame);
  left.position.set(-w / 2 - 0.04, 0, fz);
  const right = mesh(new THREE.BoxGeometry(0.08, h, frameDepth), mats.frame);
  right.position.set(w / 2 + 0.04, 0, fz);
  g.add(top, bottom, left, right);

  // Mullions.
  const mv = mesh(new THREE.BoxGeometry(0.034, h, 0.05), mats.frame);
  mv.position.set(0, 0, 0.044);
  const mh = mesh(new THREE.BoxGeometry(w, 0.034, 0.05), mats.frame);
  mh.position.set(0, 0, 0.044);
  g.add(mv, mh);

  // Sill.
  const sill = mesh(new THREE.BoxGeometry(w + 0.26, 0.06, 0.15), mats.wood);
  sill.position.set(0, -h / 2 - 0.1, 0.06);
  g.add(sill);

  if (opts.shutters) {
    const sx = w / 2 + 0.08 + 0.105;
    for (const side of [-1, 1]) {
      const shutter = mesh(new THREE.BoxGeometry(0.19, h + 0.1, 0.036), mats.teal);
      shutter.position.set(side * sx, 0, 0.022);
      g.add(shutter);
      for (const sy of [-0.2, 0.0, 0.2]) {
        const slat = mesh(new THREE.BoxGeometry(0.135, 0.022, 0.018), mats.tealDark, false, false);
        slat.position.set(side * sx, sy * h, 0.047);
        g.add(slat);
      }
    }
  }

  if (opts.flowerBox) {
    const boxY = -h / 2 - 0.2;
    const box = mesh(new THREE.BoxGeometry(w + 0.14, 0.12, 0.16), mats.wood);
    box.position.set(0, boxY, 0.13);
    g.add(box);
    const trim = mesh(new THREE.BoxGeometry(w + 0.16, 0.026, 0.18), mats.woodDark, false, false);
    trim.position.set(0, boxY + 0.055, 0.13);
    g.add(trim);

    const leafMat = new THREE.MeshStandardMaterial({ color: '#5f8f4a', roughness: 0.9, flatShading: true });
    const leafGeo = new THREE.IcosahedronGeometry(0.055, 0);
    const petalGeo = new THREE.IcosahedronGeometry(0.034, 0);
    const palette = ['#f5958f', '#ffd56e', '#fff2dd', '#f2705a', '#f7a8c0', '#ffd56e'];
    for (let i = 0; i < 5; i++) {
      const lx = -w / 2 + 0.03 + (i / 4) * (w - 0.06);
      const leaf = mesh(leafGeo, leafMat, false, false);
      leaf.position.set(lx, boxY + 0.085, 0.13 + (i % 2 ? 0.02 : -0.015));
      leaf.scale.set(1.15, 0.7, 0.8);
      leaf.rotation.y = i * 1.3;
      g.add(leaf);

      const head = mesh(petalGeo, new THREE.MeshStandardMaterial({ color: palette[i % palette.length], roughness: 0.8, flatShading: true }), false, false);
      head.position.set(lx + (i % 2 ? 0.025 : -0.02), boxY + 0.135 + (i % 3) * 0.012, 0.155);
      g.add(head);
    }
  }

  return g;
}

export function buildHouse(): HouseBuild {
  const group = new THREE.Group();
  group.name = 'house';
  group.position.set(HOUSE.x, HOUSE.padY, HOUSE.z);
  group.rotation.y = HOUSE.rotY;

  const stucco = createGrainTexture(7, 1.4, 1.1, 0.075);
  const roofTex = createRoofTexture(1.6, 1.75);
  const masonryBase = createMasonryTexture(2, 1);
  const masonryTall = cloneRepeat(masonryBase, 1, 2.2);

  const coolGlass = new THREE.Color('#738a93');
  const warmGlass = new THREE.Color('#ffd88a');
  const emissiveDay = new THREE.Color('#ffc062');
  const emissiveNight = new THREE.Color('#ffab3f');

  const mats: HouseMaterials = {
    wall: new THREE.MeshStandardMaterial({ color: '#f2dfc0', map: stucco, roughness: 0.95 }),
    wood: new THREE.MeshStandardMaterial({ color: '#6f4b35', roughness: 0.84 }),
    woodDark: new THREE.MeshStandardMaterial({ color: '#573a2a', roughness: 0.86 }),
    frame: new THREE.MeshStandardMaterial({ color: '#6a4833', roughness: 0.82 }),
    teal: new THREE.MeshStandardMaterial({ color: '#437476', roughness: 0.76 }),
    tealDark: new THREE.MeshStandardMaterial({ color: '#30595d', roughness: 0.8 }),
    stone: new THREE.MeshStandardMaterial({ map: masonryBase, roughness: 0.93 }),
    roofTop: new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.82 }),
    roofTrim: new THREE.MeshStandardMaterial({ color: '#8d3e2d', roughness: 0.84 }),
    glass: new THREE.MeshStandardMaterial({
      color: coolGlass.clone(),
      roughness: 0.24,
      metalness: 0.12,
      emissive: emissiveDay.clone(),
      emissiveIntensity: 0,
    }),
    metal: new THREE.MeshStandardMaterial({ color: '#3f3a35', roughness: 0.55, metalness: 0.35 }),
    gold: new THREE.MeshStandardMaterial({ color: '#d8a343', roughness: 0.34, metalness: 0.6 }),
    brick: new THREE.MeshStandardMaterial({ map: masonryTall, roughness: 0.93 }),
  };

  // ---- Plinth & walls -----------------------------------------------------
  const plinth = mesh(new THREE.BoxGeometry(W + 0.18, 0.26, D + 0.18), mats.stone);
  plinth.position.y = 0.12;
  group.add(plinth);

  const walls = mesh(new THREE.BoxGeometry(W, WALL_H, D), mats.wall);
  walls.position.y = PLINTH_H + WALL_H / 2;
  group.add(walls);

  // Timber corner posts.
  const postGeo = new THREE.BoxGeometry(0.105, WALL_H + 0.02, 0.105);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = mesh(postGeo, mats.wood);
      post.position.set(sx * (W / 2 - 0.03), PLINTH_H + WALL_H / 2, sz * (D / 2 - 0.03));
      group.add(post);
    }
  }

  // Wall plates under the eaves.
  const plateFB = new THREE.BoxGeometry(W + 0.08, 0.11, 0.09);
  for (const sz of [-1, 1]) {
    const beam = mesh(plateFB, mats.wood);
    beam.position.set(0, WALL_TOP - 0.035, sz * (D / 2 + 0.005));
    group.add(beam);
  }
  const plateLR = new THREE.BoxGeometry(0.09, 0.11, D + 0.08);
  for (const sx of [-1, 1]) {
    const beam = mesh(plateLR, mats.wood);
    beam.position.set(sx * (W / 2 + 0.005), WALL_TOP - 0.035, 0);
    group.add(beam);
  }

  // Gables (front and back).
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-W / 2, 0);
  gableShape.lineTo(W / 2, 0);
  gableShape.lineTo(0, GABLE_H);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.1, bevelEnabled: false });
  gableGeo.translate(0, 0, -0.05);
  const gableFront = mesh(gableGeo, mats.wall);
  gableFront.position.set(0, WALL_TOP, D / 2 - 0.05);
  const gableBack = mesh(gableGeo, mats.wall);
  gableBack.position.set(0, WALL_TOP, -D / 2 + 0.05);
  group.add(gableFront, gableBack);

  // A little vertical timber + collar beam in the gable for cottage character.
  const kingPost = mesh(new THREE.BoxGeometry(0.07, GABLE_H - 0.28, 0.07), mats.wood);
  kingPost.position.set(0, WALL_TOP + 0.36 + (GABLE_H - 0.28) / 2, D / 2 + 0.02);
  group.add(kingPost);

  // ---- Roof ----------------------------------------------------------------
  const slopeLen = Math.hypot(W / 2, GABLE_H) + 0.27;
  const roofDepth = D + 0.56;
  const roofThick = 0.095;
  const ridgeY = RIDGE_Y + 0.02;
  const roofMats: THREE.Material[] = [
    mats.roofTrim,
    mats.roofTrim,
    mats.roofTop,
    mats.roofTrim,
    mats.roofTrim,
    mats.roofTrim,
  ];
  const slabGeo = new THREE.BoxGeometry(slopeLen, roofThick, roofDepth);

  for (const side of [1, -1]) {
    const dirDown = new THREE.Vector3(side * Math.cos(ROOF_ANGLE), -Math.sin(ROOF_ANGLE), 0);
    const normalUp = new THREE.Vector3(side * Math.sin(ROOF_ANGLE), Math.cos(ROOF_ANGLE), 0);
    const center = new THREE.Vector3(0, ridgeY, 0)
      .addScaledVector(dirDown, slopeLen / 2)
      .addScaledVector(normalUp, -roofThick / 2);

    const slab = mesh(slabGeo, roofMats);
    slab.position.copy(center);
    slab.rotation.z = -side * ROOF_ANGLE;
    group.add(slab);

    // Barge boards on the front and back gable overhangs.
    const bargeGeo = new THREE.BoxGeometry(slopeLen - 0.02, 0.085, 0.06);
    for (const fz of [1, -1]) {
      const barge = mesh(bargeGeo, mats.wood);
      barge.position
        .set(0, ridgeY, 0)
        .addScaledVector(dirDown, slopeLen / 2 + 0.01)
        .addScaledVector(normalUp, -0.085);
      barge.position.z = fz * (roofDepth / 2 - 0.03);
      barge.rotation.z = -side * ROOF_ANGLE;
      group.add(barge);
    }

    // Eave fascia along the side.
    const eave = mesh(new THREE.BoxGeometry(0.06, 0.085, roofDepth + 0.02), mats.woodDark);
    eave.position.copy(
      new THREE.Vector3(0, ridgeY, 0)
        .addScaledVector(dirDown, slopeLen - 0.03)
        .addScaledVector(normalUp, -0.06),
    );
    group.add(eave);
  }

  // Ridge roll.
  const ridgeGeo = new THREE.CylinderGeometry(0.078, 0.078, roofDepth + 0.03, 10);
  ridgeGeo.rotateX(Math.PI / 2);
  const ridge = mesh(ridgeGeo, mats.roofTrim);
  ridge.position.set(0, ridgeY + 0.03, 0);
  group.add(ridge);

  // ---- Chimney -------------------------------------------------------------
  const chimneyX = 0.62;
  const chimneyZ = -0.35;
  const chimneyShaft = mesh(new THREE.BoxGeometry(0.34, 1.26, 0.34), mats.brick);
  chimneyShaft.position.set(chimneyX, 2.07, chimneyZ);
  group.add(chimneyShaft);

  const chimneyCap = mesh(new THREE.BoxGeometry(0.46, 0.075, 0.46), mats.roofTrim);
  chimneyCap.position.set(chimneyX, 2.735, chimneyZ);
  group.add(chimneyCap);

  const stoneCap = mesh(new THREE.BoxGeometry(0.33, 0.06, 0.33), mats.stone);
  stoneCap.position.set(chimneyX, 2.8, chimneyZ);
  group.add(stoneCap);

  const potMat = new THREE.MeshStandardMaterial({ color: '#a5563c', roughness: 0.85 });
  const pot = mesh(new THREE.CylinderGeometry(0.105, 0.085, 0.2, 10), potMat);
  pot.position.set(chimneyX, 2.91, chimneyZ);
  group.add(pot);

  const chimneyTopLocal = new THREE.Vector3(chimneyX, 3.03, chimneyZ);

  // ---- Door ----------------------------------------------------------------
  const doorFrontZ = D / 2;
  const doorFrameGeo = new THREE.ExtrudeGeometry(archShape(0.63, 0.99), { depth: 0.055, bevelEnabled: false });
  const doorFrame = mesh(doorFrameGeo, mats.wood);
  doorFrame.position.set(DOOR_X, 0.22, doorFrontZ - 0.012);
  group.add(doorFrame);

  const doorGeo = new THREE.ExtrudeGeometry(archShape(0.49, 0.87), { depth: 0.05, bevelEnabled: false });
  const door = mesh(doorGeo, mats.teal);
  door.position.set(DOOR_X, 0.25, doorFrontZ - 0.02);
  group.add(door);

  // Plank grooves.
  for (const gx of [-0.085, 0.085]) {
    const groove = mesh(new THREE.BoxGeometry(0.014, 0.58, 0.014), mats.tealDark, false, false);
    groove.position.set(DOOR_X + gx, 0.25 + 0.31, doorFrontZ + 0.032);
    group.add(groove);
  }
  // Porthole window.
  const portGlass = mesh(new THREE.CircleGeometry(0.085, 20), mats.glass, false, false);
  portGlass.position.set(DOOR_X, 0.25 + 0.64, doorFrontZ + 0.034);
  group.add(portGlass);
  const portRing = mesh(new THREE.TorusGeometry(0.092, 0.024, 8, 22), mats.woodDark);
  portRing.position.set(DOOR_X, 0.25 + 0.64, doorFrontZ + 0.044);
  group.add(portRing);
  const portBar = mesh(new THREE.BoxGeometry(0.012, 0.17, 0.018), mats.woodDark, false, false);
  portBar.position.set(DOOR_X, 0.25 + 0.64, doorFrontZ + 0.049);
  group.add(portBar);

  const knob = mesh(new THREE.SphereGeometry(0.03, 12, 10), mats.gold, false, false);
  knob.position.set(DOOR_X + 0.17, 0.61, doorFrontZ + 0.052);
  group.add(knob);

  // Stone steps.
  const stepLower = mesh(new THREE.BoxGeometry(0.78, 0.09, 0.44), mats.stone);
  stepLower.position.set(DOOR_X, 0.045, D / 2 + 0.26);
  const stepUpper = mesh(new THREE.BoxGeometry(0.66, 0.09, 0.29), mats.stone);
  stepUpper.position.set(DOOR_X, 0.135, D / 2 + 0.15);
  group.add(stepLower, stepUpper);

  // Small shingled porch canopy.
  const canopyLen = 0.5;
  const canopyGeo = new THREE.BoxGeometry(1.0, 0.065, canopyLen);
  const canopy = mesh(canopyGeo, [mats.roofTrim, mats.roofTrim, mats.roofTop, mats.roofTrim, mats.roofTrim, mats.roofTrim]);
  canopy.position.set(DOOR_X, 1.3, D / 2 + 0.19);
  canopy.rotation.x = 0.42;
  group.add(canopy);

  for (const bx of [-0.4, 0.4]) {
    const bracket = mesh(new THREE.BoxGeometry(0.045, 0.045, 0.48), mats.woodDark);
    bracket.position.set(DOOR_X + bx, 1.08, D / 2 + 0.17);
    bracket.rotation.x = 0.86;
    group.add(bracket);
  }

  // ---- Windows -------------------------------------------------------------
  const frontWindow = buildWindow({ width: 0.5, height: 0.52, shutters: true, flowerBox: true }, mats);
  frontWindow.position.set(0.47, 1.04, D / 2);
  group.add(frontWindow);

  const sideWindow = buildWindow({ width: 0.46, height: 0.5, shutters: true, flowerBox: false }, mats);
  sideWindow.position.set(W / 2, 1.04, 0.02);
  sideWindow.rotation.y = Math.PI / 2;
  group.add(sideWindow);

  // Round attic window in the front gable.
  const atticY = 2.02;
  const atticZ = D / 2;
  const atticGlass = mesh(new THREE.CircleGeometry(0.145, 24), mats.glass, false, false);
  atticGlass.position.set(0, atticY, atticZ + 0.016);
  group.add(atticGlass);
  const atticRing = mesh(new THREE.TorusGeometry(0.15, 0.038, 10, 28), mats.frame);
  atticRing.position.set(0, atticY, atticZ + 0.035);
  group.add(atticRing);
  const atticBarV = mesh(new THREE.BoxGeometry(0.028, 0.3, 0.04), mats.frame, false, false);
  atticBarV.position.set(0, atticY, atticZ + 0.045);
  const atticBarH = mesh(new THREE.BoxGeometry(0.3, 0.028, 0.04), mats.frame, false, false);
  atticBarH.position.set(0, atticY, atticZ + 0.045);
  group.add(atticBarV, atticBarH);

  // ---- Porch lantern -------------------------------------------------------
  const lanternZ = D / 2 + 0.14;
  const lanternX = -0.9;
  const bracketArm = mesh(new THREE.BoxGeometry(0.035, 0.035, 0.19), mats.metal, false, false);
  bracketArm.position.set(lanternX, 1.46, D / 2 + 0.075);
  const lanternTop = mesh(new THREE.ConeGeometry(0.095, 0.07, 4), mats.metal, false, false);
  lanternTop.rotation.y = Math.PI / 4;
  lanternTop.position.set(lanternX, 1.43, lanternZ);
  const lanternGlass = mesh(new THREE.BoxGeometry(0.085, 0.125, 0.085), mats.glass, false, false);
  lanternGlass.position.set(lanternX, 1.335, lanternZ);
  const lanternBase = mesh(new THREE.BoxGeometry(0.105, 0.03, 0.105), mats.metal, false, false);
  lanternBase.position.set(lanternX, 1.262, lanternZ);
  for (const cx of [-0.048, 0.048]) {
    for (const cz of [-0.048, 0.048]) {
      const bar = mesh(new THREE.BoxGeometry(0.016, 0.14, 0.016), mats.metal, false, false);
      bar.position.set(lanternX + cx, 1.335, lanternZ + cz);
      group.add(bar);
    }
  }
  group.add(bracketArm, lanternTop, lanternGlass, lanternBase);

  // ---- Practical light for lit windows / porch ----------------------------
  const porchLight = new THREE.PointLight('#ffb55c', 0, 8.5, 2);
  porchLight.position.set(0.05, 1.35, D / 2 + 0.78);
  group.add(porchLight);

  // Collect pickable meshes and make sure shadows are set sensibly.
  const pickables: THREE.Mesh[] = [];
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      pickables.push(m);
      if (m.material === mats.glass) {
        m.castShadow = false;
        m.receiveShadow = false;
      }
    }
  });

  const update = (lightLevel: number, nightness: number, rain: number): void => {
    const on = THREE.MathUtils.clamp(lightLevel, 0, 1);
    const glow = on * (0.8 + 1.55 * nightness + 0.22 * rain);
    mats.glass.emissive.copy(emissiveDay).lerp(emissiveNight, nightness);
    mats.glass.emissiveIntensity = glow * 2.45;
    mats.glass.color.copy(coolGlass).lerp(warmGlass, on * 0.92);
    porchLight.intensity = on * (1.0 + 12.5 * nightness + 2.2 * rain);
  };

  return { group, pickables, chimneyTopLocal, update };
}
