import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PointLight,
  Shape,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Materials } from './materials';
import { PALETTE } from './palette';
import { box, mesh, paintVertices, place, windowParts } from './parts';

// cottage proportions (local units; origin on the ground under the front door)
const W = 2.3;
const D = 1.9;
const H = 1.25;
const PLINTH = 0.18;
const RISE = 0.85;
const OVER = 0.28;

export interface House {
  group: Group;
  /** Chimney mouth in local space; the scene converts it to world space for the smoke. */
  chimneyTop: Vector3;
  light: PointLight;
  lanternLight: PointLight;
  /** Small squash-and-spring used as click feedback. */
  press(): void;
  update(dt: number, lights: number, night: number): void;
}

/** Merge indexed and non-indexed pieces by flattening everything first. */
function solid(parts: BufferGeometry[]): BufferGeometry {
  return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)), false) as BufferGeometry;
}

export function createHouse(mats: Materials, glow: Texture): House {
  const group = new Group();
  group.name = 'house';

  const wallTop = PLINTH + H;
  const pitch = Math.atan2(RISE, D / 2);
  const slopeLen = Math.hypot(D / 2 + OVER, RISE + OVER * Math.tan(pitch));
  const slabLen = W + OVER * 2;
  const eaveZ = D / 2 + OVER;
  const eaveY = wallTop - OVER * Math.tan(pitch);
  const ridgeY = wallTop + RISE;
  const midY = (eaveY + ridgeY) / 2;

  // walls: the box plus a gable triangle on each end, merged into one plaster mesh
  const gable = new Shape();
  gable.moveTo(-D / 2, 0);
  gable.lineTo(D / 2, 0);
  gable.lineTo(0, RISE);
  gable.closePath();
  const gableGeometry = new ExtrudeGeometry(gable, { depth: 0.08, bevelEnabled: false });
  const walls = solid([
    place(new BoxGeometry(W, H, D), 0, PLINTH + H / 2, 0),
    place(gableGeometry, W / 2, wallTop, 0, 0, -Math.PI / 2, 0),
    place(gableGeometry.clone(), -W / 2, wallTop, 0, 0, Math.PI / 2, 0),
  ]);
  group.add(mesh(walls, mats.plaster));

  // stone plinth mostly sunk into the grass
  group.add(mesh(box(W + 0.1, PLINTH + 0.12, D + 0.1, 0, (PLINTH + 0.12) / 2 - 0.12, 0), mats.stone));

  // roof: two slabs meeting at a ridge, with eaves that overhang the walls
  const lift = 0.05;
  const slabP = place(
    new BoxGeometry(slabLen, 0.1, slopeLen),
    0,
    midY + lift * Math.cos(pitch),
    eaveZ / 2 + lift * Math.sin(pitch),
    pitch,
  );
  const slabN = place(
    new BoxGeometry(slabLen, 0.1, slopeLen),
    0,
    midY + lift * Math.cos(pitch),
    -eaveZ / 2 - lift * Math.sin(pitch),
    -pitch,
  );
  group.add(mesh(solid([slabP, slabN]), mats.roof));
  group.add(mesh(box(slabLen + 0.06, 0.12, 0.2, 0, ridgeY + 0.02, 0), mats.roofDark));

  // chimney: pale stone so it stands out against the red roof
  const chimneyX = 0.62;
  const chimneyZ = -0.38;
  const chimneyTopY = wallTop + 1.0;
  group.add(mesh(box(0.36, 1.1, 0.36, chimneyX, wallTop + 0.35, chimneyZ), mats.stone));
  group.add(mesh(box(0.46, 0.08, 0.46, chimneyX, chimneyTopY - 0.04, chimneyZ), mats.metal));

  // door on the front wall
  const doorX = -0.45;
  const doorY = PLINTH + 0.52;
  group.add(
    mesh(
      solid([
        box(0.08, 1.12, 0.1, doorX - 0.3, PLINTH + 0.56, D / 2 + 0.02),
        box(0.08, 1.12, 0.1, doorX + 0.3, PLINTH + 0.56, D / 2 + 0.02),
        box(0.68, 0.08, 0.1, doorX, PLINTH + 1.14, D / 2 + 0.02),
      ]),
      mats.trim,
    ),
  );
  group.add(mesh(box(0.52, 1.06, 0.06, doorX, doorY, D / 2 - 0.005), mats.woodDark));
  group.add(
    mesh(
      solid([
        box(0.34, 0.32, 0.02, doorX, PLINTH + 0.34, D / 2 + 0.03),
        box(0.34, 0.38, 0.02, doorX, PLINTH + 0.8, D / 2 + 0.03),
      ]),
      mats.wood,
    ),
  );
  group.add(mesh(place(new SphereGeometry(0.035, 10, 8), doorX + 0.19, PLINTH + 0.5, D / 2 + 0.05), mats.brass));
  group.add(mesh(box(0.76, 0.14, 0.44, doorX, 0.07, D / 2 + 0.22), mats.stone));

  // windows: one front, one back, one on each side, and a round one in the gable
  const trims: BufferGeometry[] = [];
  const panes: BufferGeometry[] = [];
  const addWindow = (w: number, h: number, x: number, y: number, z: number, ry: number) => {
    const parts = windowParts(w, h);
    trims.push(place(parts.trim, x, y, z, 0, ry, 0));
    panes.push(place(parts.glass, x, y, z, 0, ry, 0));
  };
  const frontX = 0.62;
  const frontY = PLINTH + 0.74;
  addWindow(0.5, 0.5, frontX, frontY, D / 2 + 0.01, 0);
  addWindow(0.5, 0.5, 0.2, frontY, -D / 2 - 0.01, Math.PI);
  addWindow(0.46, 0.46, W / 2 + 0.01, PLINTH + 0.7, -0.2, Math.PI / 2);
  addWindow(0.46, 0.46, -W / 2 - 0.01, PLINTH + 0.7, 0.1, -Math.PI / 2);

  const roundY = wallTop + 0.33;
  trims.push(place(new CylinderGeometry(0.17, 0.17, 0.06, 24), W / 2 + 0.01, roundY, 0, 0, 0, Math.PI / 2));
  trims.push(box(0.03, 0.26, 0.03, W / 2 + 0.05, roundY, 0));
  trims.push(box(0.03, 0.03, 0.26, W / 2 + 0.05, roundY, 0));
  panes.push(place(new CircleGeometry(0.13, 24), W / 2 + 0.045, roundY, 0, 0, Math.PI / 2, 0));

  const trimMesh = mesh(mergeGeometries(trims) as BufferGeometry, mats.trim);
  group.add(trimMesh);
  const paneMesh = mesh(mergeGeometries(panes) as BufferGeometry, mats.glass, false);
  paneMesh.name = 'windows';
  group.add(paneMesh);

  // shutters use the windmill's blue so the two buildings rhyme
  const shutters = solid([
    box(0.16, 0.6, 0.03, frontX - 0.37, frontY, D / 2 + 0.035),
    box(0.16, 0.6, 0.03, frontX + 0.37, frontY, D / 2 + 0.035),
  ]);
  group.add(mesh(shutters, mats.capBlue));
  // flower boxes under the front and side windows
  const blossoms = (cx: number, cy: number, cz: number, ry: number) => {
    const boxGeometry = place(box(0.64, 0.14, 0.2, 0, -0.42, 0.11), cx, cy, cz, 0, ry, 0);
    group.add(mesh(boxGeometry, mats.wood));
    const parts: BufferGeometry[] = [];
    const colors = [PALETTE.flower[1], PALETTE.flower[0], PALETTE.flower[2], PALETTE.flower[1], PALETTE.flower[3]];
    for (let i = 0; i < 5; i++) {
      const sphere = paintVertices(new SphereGeometry(0.045, 7, 6), (_x, _y, _z, out) => out.set(colors[i]));
      parts.push(place(sphere, -0.24 + i * 0.12, -0.32, 0.11, 0, 0, 0));
    }
    for (let i = 0; i < 4; i++) {
      const leaf = paintVertices(new SphereGeometry(0.035, 6, 5), (_x, _y, _z, out) => out.set(PALETTE.leaf[1]));
      parts.push(place(leaf, -0.18 + i * 0.12, -0.335, 0.15, 0, 0, 0));
    }
    const merged = mergeGeometries(parts.map((p) => p.toNonIndexed()));
    group.add(mesh(place(merged as BufferGeometry, cx, cy, cz, 0, ry, 0), mats.foliage, false));
  };
  blossoms(frontX, frontY, D / 2 + 0.01, 0);
  blossoms(W / 2 + 0.01, PLINTH + 0.7, -0.2, Math.PI / 2);

  // lantern on a bracket left of the door, hung below the eave
  const lanternX = -1.02;
  const lanternY = PLINTH + 0.98;
  const lanternZ = D / 2 + 0.2;
  group.add(
    mesh(
      solid([
        box(0.04, 0.04, 0.26, lanternX, lanternY + 0.16, D / 2 + 0.12),
        box(0.18, 0.04, 0.18, lanternX, lanternY + 0.12, lanternZ),
        box(0.16, 0.03, 0.16, lanternX, lanternY - 0.11, lanternZ),
      ]),
      mats.metal,
    ),
  );
  group.add(mesh(box(0.14, 0.2, 0.14, lanternX, lanternY, lanternZ), mats.lantern, false));

  // lights that come on with the windows
  const light = new PointLight(PALETTE.amber, 0, 9, 2);
  light.position.set(0.3, PLINTH + 1.0, D / 2 + 1.2);
  group.add(light);
  const lanternLight = new PointLight(PALETTE.amberHot, 0, 3.5, 2);
  lanternLight.position.set(lanternX + 0.05, lanternY, lanternZ + 0.05);
  group.add(lanternLight);

  // soft pool of light on the grass in front of the house
  const pool = new Mesh(
    place(new PlaneGeometry(4.2, 3.0), 0.3, 0.14, D / 2 + 0.9, -Math.PI / 2),
    new MeshBasicMaterial({
      map: glow,
      color: PALETTE.amber,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  pool.renderOrder = 2;
  group.add(pool);

  let pressT = 0;
  return {
    group,
    chimneyTop: new Vector3(chimneyX, chimneyTopY, chimneyZ),
    light,
    lanternLight,
    press: () => {
      pressT = 1;
    },
    update(dt, lights, night) {
      if (pressT > 0) {
        pressT = Math.max(0, pressT - dt * 3.2);
        const s = 1 - 0.035 * Math.sin(pressT * Math.PI);
        group.scale.setScalar(s);
      } else if (group.scale.x !== 1) {
        group.scale.setScalar(1);
      }
      // windows glow in daylight too, but really come alive after dark
      mats.glass.emissiveIntensity = lights * (1.3 + 1.5 * night);
      mats.lantern.emissiveIntensity = 0.15 + lights * (1.6 + 1.6 * night);
      // a warm spill rather than a floodlight: the yard brightens without blowing out
      light.intensity = lights * (2.0 + 6.5 * night);
      lanternLight.intensity = lights * (0.5 + 2.5 * night);
      (pool.material as MeshBasicMaterial).opacity = lights * (0.18 + 0.26 * night);
    },
  };
}
