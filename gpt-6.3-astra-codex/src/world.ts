import * as T from "three";
export const scene = new T.Scene();
let seed = 53;
export const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mats = new Map<string, T.MeshStandardMaterial>(),
  cube = new T.BoxGeometry(),
  stone = new T.DodecahedronGeometry(1),
  round = new T.SphereGeometry(1, 24, 16);
export function group(p: T.Object3D, x: number, y: number, z: number) {
  const g = new T.Group();
  p.add(g);
  g.position.set(x, y, z);
  return g;
}
function shape(
  p: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  geo: T.BufferGeometry = cube,
) {
  if (!mats.has(c))
    mats.set(
      c,
      new T.MeshStandardMaterial({ color: c, flatShading: geo !== round }),
    );
  const m = new T.Mesh(geo, mats.get(c)!);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  p.add(m);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const pi = Math.PI,
  wood = "#794332",
  cream = "#fff0be",
  red = "#c0462a",
  glass = "#30535b";
function cone(
  p: T.Object3D,
  c: string,
  y: number,
  r: number,
  h: number,
  top = 0,
) {
  return shape(p, c, 0, y, 0, 1, 1, 1, new T.CylinderGeometry(top, r, h, 12));
}
// Irregular rings share a contour so the turf fits the cliff.
const angles = Array.from({ length: 32 }, (_, i) => [
  Math.cos((i * pi) / 16),
  Math.sin((i * pi) / 16),
  0.94 + rand() * 0.12,
]);
let prev: T.Vector3[] = [];
for (const [r, y, c] of [
  [0, 0, "#aad360"],
  [5, 0, "#aad360"],
  [5.12, -0.28, "#84b547"],
  [4.94, -0.62, "#679042"],
  [4.8, -0.84, "#a56a46"],
  [4.45, -1.6, "#865342"],
  [3.1, -2.67, "#594252"],
  [1.7, -3.25, "#433848"],
  [0, -3.85, "#373442"],
] as const) {
  const ring = angles.map(
    ([x, z, k]) =>
      new T.Vector3(
        r * k * x,
        y + (y < -0.3 ? rand() * 0.38 : 0),
        r * k * z * 0.86,
      ),
  );
  if (prev.length) {
    const points = ring.flatMap((v, i) => {
      const j = (i + 1) % 32;
      return [prev[i], ring[j], v, prev[i], prev[j], ring[j]];
    });
    const geo = new T.BufferGeometry().setFromPoints(points);
    geo.computeVertexNormals();
    shape(scene, c, 0, 0, 0, 1, 1, 1, geo);
  }
  prev = ring;
}
for (const [x, y, z, s] of [
  [-3, -2.6, 1, 0.39],
  [3, -2.5, 0, 0.28],
  [2.6, -3.12, 0.4, 0.14],
  [-2, -3.3, 0, 0.18],
])
  shape(scene, "#67505b", x, y, z, s, s * 1.45, s, stone);
export const house = group(scene, -1.32, 0, -0.62);
house.rotation.y = 0.32;
shape(house, cream, 0, 1, 0, 2.5, 2, 2);
shape(house, wood, 0, 0.13, 0, 2.58, 0.26, 2.08);
const gable = new T.Shape();
gable.moveTo(-1.25, 2);
gable.lineTo(0, 3.25);
gable.lineTo(1.25, 2);
shape(
  house,
  cream,
  0,
  0,
  -1,
  1,
  1,
  1,
  new T.ExtrudeGeometry(gable, { depth: 2, bevelEnabled: false }),
);
for (const side of [-1, 1]) {
  const roof = group(house, side * 0.76, 2.54, 0);
  roof.rotation.z = (-side * pi) / 4;
  shape(roof, wood, 0, 0, 0, 2.24, 0.17, 2.56);
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 8; j++) {
      const tile = shape(
        roof,
        ["#de5030", "#c83a24", "#ed6035"][Math.floor(rand() * 3)],
        side * (i - 3) * 0.31,
        0.12,
        (j - 3.5) * 0.321,
        0.36,
        0.11,
        0.316,
      );
      tile.rotation.z = side * 0.12;
    }
  const wall = group(house, side * 1.26, 0, 0);
  wall.rotation.y = (side * pi) / 2;
  windowAt(wall, 0, 1, 0.01, 0.87);
  for (const z of [-1, 1]) shape(house, wood, side * 1.19, 1, z, 0.13, 2, 0.14);
}
function windowAt(p: T.Object3D, x: number, y: number, z: number, w: number) {
  shape(p, wood, x, y, z, w + 0.16, w + 0.16, 0.1);
  shape(p, glass, x, y, z + 0.06, w, w, 0.05);
  shape(p, cream, x, y, z + 0.1, 0.045, w, 0.04);
  shape(p, cream, x, y, z + 0.1, w, 0.05, 0.04);
  shape(p, wood, x, y - w / 2 - 0.07, z, w + 0.28, 0.09, 0.32);
}
windowAt(house, 0.61, 1.08, 1.02, 0.62);
windowAt(house, 0, 2.39, 1.02, 0.37);
export const panes = mats.get(glass)!;
shape(house, wood, -0.54, 0.8, 1.02, 0.91, 1.6, 0.16);
shape(house, "#156961", -0.54, 0.76, 1.12, 0.72, 1.47, 0.09);
shape(house, "#ffbe47", -0.32, 0.74, 1.2, 0.065, 0.065, 0.065, round);
shape(house, wood, -0.54, 0.1, 1.38, 1.13, 0.2, 0.5);
shape(house, "#b65436", 0.77, 2.87, -0.52, 0.47, 1.43, 0.46);
shape(house, wood, 0.77, 3.55, -0.52, 0.58, 0.18, 0.58);
export const lamp = new T.PointLight(0xff9633, 0, 4);
lamp.position.set(0, 1.1, 1.68);
house.add(lamp);
const mill = group(scene, 1.84, 0, -1.62);
mill.rotation.y = 0.31;
cone(mill, cream, 1.24, 0.72, 2.48, 0.43);
cone(mill, red, 2.81, 0.7, 0.84);
cone(mill, wood, 2.38, 0.61, 0.16, 0.61);
shape(mill, wood, 0, 0.44, 0.65, 0.37, 0.88, 0.1);
export const rotor = group(mill, 0, 2.24, 0.82);
for (let i = 0; i < 4; i++) {
  const arm = group(rotor, 0, 0, 0);
  arm.rotation.z = (i * pi) / 2;
  shape(arm, wood, 0, 0.81, 0, 0.093, 1.72, 0.1);
  shape(arm, "#fff7da", 0.19, 1.09, 0, 0.31, 1.19, 0.06);
  for (let j = 0; j < 4; j++)
    shape(arm, "#b67d47", 0.18, 0.51 + j * 0.39, 0.04, 0.37, 0.035, 0.05);
}
shape(rotor, red, 0, 0, 0.09, 0.21, 0.21, 0.18, round);
export const trees: T.Group[] = [];
for (const [x, z, s] of [
  [-3.55, -0.8, 0.87],
  [-3.1, -2, 1.15],
  [-3.78, 0.58, 0.61],
  [-1.65, -3, 1.06],
  [0.18, -2.97, 0.77],
  [3.4, -0.94, 0.83],
  [3.98, 0.14, 0.6],
  [3.56, 1.4, 0.46],
  [-2.8, 2, 0.51],
]) {
  const t = group(scene, x, 0, z);
  trees.push(t);
  t.scale.setScalar(s);
  cone(t, wood, 0.52, 0.15, 1.04, 0.09);
  const colors =
    rand() > 0.5
      ? ["#196053", "#248360", "#50a95e"]
      : ["#266c51", "#459553", "#83b944"];
  colors.forEach((c, i) =>
    cone(t, c, 1.22 + i * 0.61, 0.92 - i * 0.14, 1.48 - i * 0.1),
  );
}
export const pond = group(scene, 1.42, 0, 1.68);
pond.rotation.y = 0.21;
shape(pond, "#f4d289", 0, 0.01, 0, 1.91, 0.105, 1.34, round);
shape(pond, "#379fae", 0, 0.07, 0, 1.76, 0.085, 1.21, round);
shape(pond, "#59cbd0", 0, 0.098, 0, 1.54, 0.067, 1.03, round);
for (let i = 0; i < 13; i++)
  shape(
    pond,
    "#b5f4e7",
    rand() * 2.4 - 1.2,
    0.17,
    rand() * 1.3 - 0.65,
    0.08 + rand() * 0.23,
    0.007,
    0.023,
    round,
  );
const duck = group(pond, 0.36, 0.24, 0.04);
shape(duck, "#fffbea", 0, 0, 0, 0.25, 0.15, 0.15, round);
shape(duck, "#fffbea", -0.16, 0.18, 0, 0.133, 0.134, 0.13, round);
shape(duck, "#ff9227", -0.3, 0.15, 0, 0.11, 0.04, 0.086, round);
for (const z of [-0.11, 0.11])
  shape(duck, "#322731", -0.21, 0.212, z, 0.024, 0.024, 0.024, round);
for (let i = 0; i < 7; i++)
  shape(
    scene,
    "#e6bf89",
    -1.34 + 0.45 * Math.sin(i * 0.73),
    0.02,
    1.15 + i * 0.434,
    0.46,
    0.065,
    0.255,
    stone,
  );
for (let i = 0; i < 4; i++) {
  shape(scene, "#ba7443", -3.65 + i * 0.61, 0.32, 1.45, 0.14, 0.67, 0.14);
  if (i < 3)
    for (const y of [0.24, 0.5])
      shape(scene, "#e3a665", -3.35 + i * 0.61, y, 1.45, 0.65, 0.089, 0.09);
}
for (const [x, z] of [
  [-2.5, 2.65],
  [2.96, 2.25],
  [0.18, 2.96],
  [3.1, 0.67],
  [0.65, -0.53],
  [-3.9, 1.33],
  [-0.31, 3.59],
]) {
  for (let j = 0; j < 3; j++) {
    const s = 0.14 + rand() * 0.22;
    shape(
      scene,
      j ? "#92958b" : "#757980",
      x + rand() * 0.4,
      0.06,
      z + rand() * 0.32,
      s,
      s * 0.82,
      s * 0.73,
      stone,
    );
  }
  for (let j = 0; j < 7; j++) {
    const b = group(scene, x - rand() * 0.68, 0, z + rand() * 0.46 - 0.23);
    shape(b, "#649438", 0, 0.12, 0, 0.033, 0.24, 0.03);
    shape(
      b,
      ["#fffcec", "#ffb316", "#ff7350"][j % 3],
      0,
      0.24,
      0,
      0.088,
      0.083,
      0.084,
      stone,
    );
  }
}
export const clouds = [
  [-6, 3, -3],
  [4, 4, -4],
  [-6, -1, 3],
  [6, -1.4, 1],
].map(([x, y, z]) => {
  const cloud = group(scene, x, y, z);
  for (let i = -2; i <= 2; i++) {
    const s = 0.81 - Math.abs(i) * 0.18;
    shape(
      cloud,
      "#fffdfa",
      i * 0.59,
      s * 0.53,
      0,
      s * 1.32,
      s,
      s,
      round,
    ).castShadow = false;
  }
  return cloud;
});
export const mist = mats.get("#fffdfa")!;
