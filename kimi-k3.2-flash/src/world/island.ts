import * as THREE from 'three';
import { islandRadiusAt, pondMetric, terrainHeight, WATER_Y } from '../layout';
import { clamp, fbm3, lerp, mulberry32, noise2, noise3, smoothstep } from '../util/math';

export interface IslandHandle {
  group: THREE.Group;
  update: (dt: number, elapsed: number, wind: number, reducedMotion: boolean) => void;
}

interface Tri {
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  cx: number; cy: number; cz: number;
  r: number; g: number; b: number;
}

function pushQuad(
  out: Tri[],
  a: number[], b: number[], c: number[], d: number[],
  colA: THREE.Color, colB: THREE.Color,
  shadeJitter = 0,
) {
  const r = (colA.r + colB.r) * 0.5 * (1 + shadeJitter);
  const g = (colA.g + colB.g) * 0.5 * (1 + shadeJitter);
  const bl = (colA.b + colB.b) * 0.5 * (1 + shadeJitter);
  out.push({
    ax: a[0], ay: a[1], az: a[2],
    bx: b[0], by: b[1], bz: b[2],
    cx: c[0], cy: c[1], cz: c[2],
    r, g, b: bl,
  });
  const r2 = (colA.r * 0.35 + colB.r * 0.65) * (1 - shadeJitter * 0.8);
  const g2 = (colA.g * 0.35 + colB.g * 0.65) * (1 - shadeJitter * 0.8);
  const b2 = (colA.b * 0.35 + colB.b * 0.65) * (1 - shadeJitter * 0.8);
  out.push({
    ax: a[0], ay: a[1], az: a[2],
    bx: c[0], by: c[1], bz: c[2],
    cx: d[0], cy: d[1], cz: d[2],
    r: r2, g: g2, b: b2,
  });
}

// Steep, monotonically tapering crag profile shared by the cone mesh and embedded boulders.
const CONE_TOP_Y = -0.42;
const CONE_TIP_Y = -11.25;

function coneRadiusAt(u: number, theta: number): number {
  const edgeR = islandRadiusAt(theta);
  const taper = Math.pow(Math.max(0.008, 1 - u), 0.92);
  const flute =
    (0.09 * Math.sin(theta * 7 + 0.5 + u * 0.6) +
      0.062 * Math.sin(theta * 13 - 1.2 + u * 0.8) +
      0.032 * Math.cos(theta * 21 + u * 1.1)) *
    (1 - u * 0.55);
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  const crag = fbm3(ct * 1.8 + 3.1, u * 1.8, st * 1.8 - 1.4, 3) * 0.12;
  return Math.max(0.02, edgeR * taper * (1 + flute + crag));
}

function conePointAt(u: number, theta: number): number[] {
  const r = coneRadiusAt(u, theta);
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  const yJitter = noise3(ct * 4.5, u * 3.0, st * 4.5) * 0.22 * (1 - u);
  const y = lerp(CONE_TOP_Y, CONE_TIP_Y, Math.pow(u, 0.96)) + yJitter;
  return [ct * r, y, st * r];
}

function buildTopGrass(): THREE.Mesh {
  const NA = 144;
  const NR = 46;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const lush = new THREE.Color('#6f9e4e');
  const sunlit = new THREE.Color('#98b95f');
  const deepGreen = new THREE.Color('#5f8f48');
  const sand = new THREE.Color('#d8c69a');
  const shoreGrass = new THREE.Color('#b5b578');
  const c = new THREE.Color();

  positions.push(0, terrainHeight(0, 0), 0);
  colors.push(lush.r, lush.g, lush.b);

  for (let ri = 1; ri <= NR; ri++) {
    const f = ri / NR;
    for (let ai = 0; ai < NA; ai++) {
      const theta = (ai / NA) * Math.PI * 2;
      const r = f * islandRadiusAt(theta);
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const y = terrainHeight(x, z);
      positions.push(x, y, z);

      const n1 = noise2(x * 0.34 + 3.1, z * 0.34 - 1.7) * 0.5 + 0.5;
      const n2 = noise2(x * 1.25, z * 1.25) * 0.5 + 0.5;
      c.copy(lush).lerp(sunlit, smoothstep(0.32, 0.85, n1));
      c.lerp(deepGreen, smoothstep(0.65, 1, n2) * 0.42);

      // Sandy shore band around the pond.
      const m = pondMetric(x, z);
      const heightAboveWater = y - WATER_Y;
      const shoreMix = smoothstep(1.42, 1.05, m);
      if (shoreMix > 0) c.lerp(shoreGrass, shoreMix * 0.8);
      const sandMix = smoothstep(0.22, 0.03, heightAboveWater) * smoothstep(1.34, 1.02, m);
      if (sandMix > 0) c.lerp(sand, sandMix);

      // Slightly warmer turf lip at the island rim.
      const rimMix = smoothstep(0.9, 1.0, f) * 0.18;
      c.offsetHSL(0, -0.02, rimMix * -0.05);

      colors.push(c.r, c.g, c.b);
    }
  }

  // Center fan.
  for (let ai = 0; ai < NA; ai++) {
    const next = (ai + 1) % NA;
    indices.push(0, 1 + next, 1 + ai);
  }
  // Ring quads.
  for (let ri = 1; ri < NR; ri++) {
    const ringStart = 1 + (ri - 1) * NA;
    const nextStart = 1 + ri * NA;
    for (let ai = 0; ai < NA; ai++) {
      const next = (ai + 1) % NA;
      const a = ringStart + ai;
      const b = ringStart + next;
      const cc = nextStart + ai;
      const d = nextStart + next;
      indices.push(a, b, cc);
      indices.push(b, d, cc);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

function buildUnderside(): THREE.Mesh {
  const NA = 96;
  const RINGS = 16; // ring 0 = turf lip, ring 1 = soil base, 2..RINGS = steep rock cone
  const tris: Tri[] = [];

  const soilA = new THREE.Color('#7e5b3d');
  const soilB = new THREE.Color('#5e422d');
  const rockWarm = new THREE.Color('#9a8b78');
  const rockSlate = new THREE.Color('#68737f');
  const rockLight = new THREE.Color('#bdb09b');
  const rockOchre = new THREE.Color('#9b7d56');
  const moss = new THREE.Color('#6f8b4f');
  const tmp = new THREE.Color();
  const tmp2 = new THREE.Color();
  const rng = mulberry32(7712);

  const ringPts: number[][][] = [];
  const ringCols: THREE.Color[][] = [];

  for (let ri = 0; ri <= RINGS; ri++) {
    const pts: number[][] = [];
    const cols: THREE.Color[] = [];
    for (let ai = 0; ai < NA; ai++) {
      const theta = (ai / NA) * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      const edgeR = islandRadiusAt(theta);
      const edgeY = terrainHeight(ct * edgeR * 0.995, st * edgeR * 0.995);

      if (ri === 0) {
        const r = edgeR * 1.001;
        pts.push([ct * r, edgeY - 0.012, st * r]);
        cols.push(soilA.clone().lerp(soilB, 0.25));
        continue;
      }
      if (ri === 1) {
        const crag = noise3(ct * 5, 1.3, st * 5) * 0.025;
        const r = edgeR * (0.998 + crag);
        const y = CONE_TOP_Y + noise3(ct * 4, 0, st * 4) * 0.06;
        pts.push([ct * r, y, st * r]);
        cols.push(soilA.clone().lerp(soilB, noise3(ct * 7, 2, st * 7) * 0.5 + 0.5));
        continue;
      }

      const u = (ri - 1) / (RINGS - 1); // 0 at soil base, 1 at tip
      pts.push(conePointAt(u, theta));
      const y = pts[ai][1];

      // Strata bands + facet tonal variation + mossy lip transition.
      const band = Math.sin(y * 3.3 + noise3(ct * 1.6, y * 0.8, st * 1.6) * 1.7) * 0.5 + 0.5;
      const cragTone = noise3(ct * 3.5, y * 1.3, st * 3.5) * 0.5 + 0.5;
      tmp.copy(rockWarm).lerp(rockSlate, smoothstep(0.24, 0.72, band));
      tmp2.copy(rockLight).lerp(rockOchre, band);
      tmp.lerp(tmp2, clamp(cragTone * 1.2 - 0.2, 0, 1) * 0.5);
      tmp.multiplyScalar(1 - u * 0.12);
      const mossAmt = smoothstep(-1.1, -0.42, y) * clamp(0.35 + cragTone * 0.5, 0, 1);
      tmp.lerp(moss, mossAmt * 0.5);
      cols.push(tmp.clone());
    }
    ringPts.push(pts);
    ringCols.push(cols);
  }

  for (let ri = 0; ri < RINGS; ri++) {
    for (let ai = 0; ai < NA; ai++) {
      const next = (ai + 1) % NA;
      const jitter = (rng() - 0.5) * (ri === 0 ? 0.06 : 0.2);
      pushQuad(
        tris,
        ringPts[ri][ai],
        ringPts[ri][next],
        ringPts[ri + 1][next],
        ringPts[ri + 1][ai],
        ringCols[ri][ai],
        ringCols[ri + 1][ai],
        jitter,
      );
    }
  }

  // Close the tiny bottom tip cleanly.
  const tipCenter = [0, CONE_TIP_Y - 0.04, 0];
  const lastPts = ringPts[RINGS];
  const tipCol = ringCols[RINGS][0];
  for (let ai = 0; ai < NA; ai++) {
    const next = (ai + 1) % NA;
    tris.push({
      ax: tipCenter[0], ay: tipCenter[1], az: tipCenter[2],
      bx: lastPts[next][0], by: lastPts[next][1], bz: lastPts[next][2],
      cx: lastPts[ai][0], cy: lastPts[ai][1], cz: lastPts[ai][2],
      r: tipCol.r, g: tipCol.g, b: tipCol.b,
    });
  }

  const positions = new Float32Array(tris.length * 9);
  const colors = new Float32Array(tris.length * 9);
  tris.forEach((t, i) => {
    const o = i * 9;
    positions[o] = t.ax; positions[o + 1] = t.ay; positions[o + 2] = t.az;
    positions[o + 3] = t.bx; positions[o + 4] = t.by; positions[o + 5] = t.bz;
    positions[o + 6] = t.cx; positions[o + 7] = t.cy; positions[o + 8] = t.cz;
    for (let k = 0; k < 3; k++) {
      colors[o + k * 3] = t.r;
      colors[o + k * 3 + 1] = t.g;
      colors[o + k * 3 + 2] = t.b;
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.02,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeRockOutcrop(rng: () => number, radius: number): THREE.Mesh {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = fbm3(v.x * 1.4 + radius, v.y * 1.4, v.z * 1.4, 2);
    v.multiplyScalar(1 + n * 0.38);
    v.y *= 0.78;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const hues = ['#8b8378', '#7d7f82', '#9b9183'];
  const mat = new THREE.MeshStandardMaterial({
    color: hues[Math.floor(rng() * hues.length)],
    roughness: 0.95,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeMiniIslet(radius: number, seed: number): THREE.Group {
  const rng = mulberry32(seed);
  const g = new THREE.Group();
  const rockGeo = new THREE.ConeGeometry(radius, radius * 1.65, 9, 3);
  rockGeo.rotateX(Math.PI); // tip points down
  const pos = rockGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < radius * 0.7) {
      const n = noise3(x * 3 + seed, y * 3, z * 3);
      pos.setXYZ(i, x * (1 + n * 0.25), y + n * 0.12, z * (1 + n * 0.25));
    }
  }
  rockGeo.computeVertexNormals();
  const rock = new THREE.Mesh(
    rockGeo,
    new THREE.MeshStandardMaterial({ color: '#8b8276', roughness: 0.95, flatShading: true }),
  );
  rock.position.y = -radius * 0.825 + 0.05;
  rock.castShadow = true;
  rock.receiveShadow = true;
  g.add(rock);

  const capGeo = new THREE.CylinderGeometry(radius * 0.98, radius * 1.01, 0.2, 12);
  const cap = new THREE.Mesh(
    capGeo,
    new THREE.MeshStandardMaterial({ color: rng() > 0.4 ? '#7ca457' : '#86ab5d', roughness: 0.92 }),
  );
  cap.position.y = 0.06;
  cap.castShadow = true;
  cap.receiveShadow = true;
  g.add(cap);
  return g;
}

export function createIsland(): IslandHandle {
  const group = new THREE.Group();
  group.name = 'island';

  group.add(buildTopGrass());
  group.add(buildUnderside());

  const rng = mulberry32(3105);

  // Chunky crag outcrops tucked into the upper cliff shoulder so the lower pyramid
  // silhouette stays clean and sharp. Colors harmonize with the strata cone.
  const boulderHues = ['#867a6a', '#6f7782', '#9a8d7a', '#7c7062'];
  for (let i = 0; i < 16; i++) {
    const theta = (i / 16) * Math.PI * 2 + (rng() - 0.5) * 0.22;
    const u = 0.045 + rng() * 0.09;
    const surfR = coneRadiusAt(u, theta);
    const boulder = makeRockOutcrop(rng, 0.65 + rng() * 0.55);
    (boulder.material as THREE.MeshStandardMaterial).color.set(boulderHues[i % boulderHues.length]);
    const embed = surfR * (0.85 + rng() * 0.04);
    boulder.position.set(Math.cos(theta) * embed, conePointAt(u, theta)[1] - 0.25, Math.sin(theta) * embed);
    boulder.rotation.set(rng() * 0.4, -theta + rng() * 0.5, rng() * 0.4);
    boulder.scale.set(1.0, 1.05 + rng() * 0.4, 0.78);
    group.add(boulder);
  }

  // A few turf-hanging roots below the grassy overhang.
  const rootMat = new THREE.MeshStandardMaterial({ color: '#6b5039', roughness: 0.95 });
  for (let i = 0; i < 18; i++) {
    const theta = rng() * Math.PI * 2;
    const r = islandRadiusAt(theta) * (0.965 + rng() * 0.025);
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    const len = 0.42 + rng() * 0.5;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, -0.4, z),
      new THREE.Vector3(x * 0.995, -0.4 - len * 0.5, z * 0.995),
      new THREE.Vector3(x * 0.965, -0.4 - len, z * 0.965),
    ]);
    const root = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, 0.042 + rng() * 0.022, 5, false), rootMat);
    root.castShadow = true;
    group.add(root);
  }

  // Small floating satellite rocks around the island.
  const satellites: { group: THREE.Group; baseY: number; phase: number }[] = [];
  const satSpecs = [
    { pos: [10.6, -3.6, -2.0], r: 0.8 },
    { pos: [-4.6, -3.1, 10.0], r: 0.62 },
    { pos: [6.2, 0.5, -13.2], r: 0.56 },
  ];
  satSpecs.forEach((spec, idx) => {
    const mini = makeMiniIslet(spec.r, 600 + idx * 17);
    mini.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    group.add(mini);
    satellites.push({ group: mini, baseY: spec.pos[1], phase: idx * 1.9 });
  });

  return {
    group,
    update(_dt, elapsed, wind, reducedMotion) {
      if (reducedMotion) return;
      for (const s of satellites) {
        s.group.position.y = s.baseY + Math.sin(elapsed * 0.55 + s.phase) * 0.22;
        s.group.rotation.y = Math.sin(elapsed * 0.12 + s.phase) * 0.12;
        s.group.rotation.z = Math.sin(elapsed * 0.4 + s.phase) * 0.035;
      }
      void wind;
    },
  };
}
