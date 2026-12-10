import { ConeGeometry, CylinderGeometry, Group, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { damp } from '../util/math';
import type { WindField } from '../environment/wind';
import type { Materials } from './materials';
import { box, mesh, place, windowParts } from './parts';

/** Rotor speed in rad/s at full wind. The default 30% breeze turns the sails about once every six seconds. */
const MAX_SPEED = 3.2;
const HUB_Y = 3.45;
const HUB_Z = 1.25;
const TILT = 0.14;

export interface Windmill {
  group: Group;
  update(dt: number, wind: WindField): void;
}

/** An octagonal smock mill. `facing` is the yaw so the sails look into the wind. */
export function createWindmill(mats: Materials, facing: number): Windmill {
  const group = new Group();
  group.name = 'windmill';
  group.rotation.y = facing;

  // octagons are turned 22.5° so a flat face points forward
  const oct = (rTop: number, rBottom: number, h: number, y: number) =>
    place(new CylinderGeometry(rTop, rBottom, h, 8), 0, y, 0, 0, Math.PI / 8, 0);

  group.add(mesh(oct(1.08, 1.16, 0.3, 0.1), mats.stone));
  group.add(mesh(oct(0.62, 0.98, 2.7, 1.65), mats.wood));
  group.add(mesh(oct(0.1, 0.72, 0.62, 3.31), mats.capBlue));
  group.add(mesh(place(new SphereGeometry(0.08, 10, 8), 0, 3.68, 0), mats.metal));

  // stage: a platform with eight posts and a rail, merged into one mesh
  const stageY = 1.95;
  const stage: BufferGeometry[] = [oct(1.0, 1.0, 0.06, stageY)];
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 8;
    stage.push(box(0.035, 0.32, 0.035, Math.sin(a) * 0.93, stageY + 0.19, Math.cos(a) * 0.93));
  }
  stage.push(place(new TorusGeometry(0.93, 0.02, 6, 8), 0, stageY + 0.34, 0, Math.PI / 2, Math.PI / 8, 0));
  group.add(mesh(mergeGeometries(stage) as BufferGeometry, mats.woodDark));

  // door and two little windows; the glass here stays dark, only the cottage lights up
  group.add(mesh(box(0.42, 0.76, 0.1, 0, 0.68, 0.86), mats.woodDark));
  group.add(mesh(box(0.54, 0.07, 0.08, 0, 1.1, 0.9), mats.trim));
  const windows = windowParts(0.28, 0.28);
  group.add(mesh(place(windows.trim, 0, 2.5, 0.65), mats.trim));
  group.add(mesh(place(windows.glass, 0, 2.5, 0.65), mats.glassDark, false));
  const sideWindow = windowParts(0.26, 0.26);
  group.add(mesh(place(sideWindow.trim, 0.67, 2.35, 0, 0, Math.PI / 2, 0), mats.trim));
  group.add(mesh(place(sideWindow.glass, 0.67, 2.35, 0, 0, Math.PI / 2, 0), mats.glassDark, false));

  // axle from the cap out to the hub, tilted up like a real mill's windshaft
  group.add(mesh(place(new CylinderGeometry(0.07, 0.085, 0.75, 8), 0, 3.375, 0.9, Math.PI / 2 - TILT, 0, 0), mats.woodDark));

  const rotor = new Group();
  // named so the camera framing knows these parts sweep a disc as they turn
  rotor.name = 'rotor';
  rotor.position.set(0, HUB_Y, HUB_Z);
  rotor.rotation.x = -TILT;
  rotor.add(mesh(place(new CylinderGeometry(0.14, 0.14, 0.42, 10), 0, 0, 0.05, Math.PI / 2, 0, 0), mats.woodDark));
  rotor.add(mesh(place(new ConeGeometry(0.14, 0.24, 10), 0, 0, 0.38, Math.PI / 2, 0, 0), mats.metal));

  // one blade = spar with crossbars plus a lattice sail; four copies share two meshes
  const spar = box(0.07, 1.8, 0.05, 0, 0.95, 0);
  const bars = [0.55, 1.0, 1.45, 1.8].map((y) => box(0.42, 0.03, 0.03, 0.21, y, 0));
  const bladeWood = mergeGeometries([spar, ...bars]) as BufferGeometry;
  const sail = box(0.4, 1.3, 0.015, 0.24, 1.12, -0.02);
  const woods: BufferGeometry[] = [];
  const sails: BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    woods.push(place(bladeWood.clone(), 0, 0, 0, 0, 0, (k * Math.PI) / 2));
    sails.push(place(sail.clone(), 0, 0, 0, 0, 0, (k * Math.PI) / 2));
  }
  rotor.add(mesh(mergeGeometries(woods) as BufferGeometry, mats.woodDark));
  rotor.add(mesh(mergeGeometries(sails) as BufferGeometry, mats.cloth));
  group.add(rotor);

  let speed = 0;
  return {
    group,
    update(dt, wind) {
      // sails have inertia: they spin up and coast down smoothly, and stop when the wind does
      speed = damp(speed, MAX_SPEED * wind.strength, 1.2, dt);
      rotor.rotation.z -= speed * dt;
    },
  };
}
