import * as THREE from 'three';
import { LAYOUT, fromLocal } from './layout';
import { heightAt, islandFraction, rockGeometry } from './terrain';
import type { Materials } from './materials';
import type { Footprint } from './nature';
import { isSpotBlocked } from './nature';
import { TAU, rng } from '../lib/mathx';

export interface Props {
  group: THREE.Group;
  /** Bobs the floating islets; everything else here is static. */
  update(time: number, motionScale: number): void;
}

interface Islet {
  group: THREE.Group;
  baseY: number;
  phase: number;
}

export function createProps(M: Materials, footprints: Footprint[]): Props {
  const group = new THREE.Group();
  group.name = 'props';
  const rand = rng(9182);

  // Scattered rocks, a few hugging the pond shore.
  const rockGeos = [rockGeometry(3), rockGeometry(11), rockGeometry(27)];
  let placed = 0;
  let guard = 0;
  while (placed < 9 && guard < 400) {
    guard++;
    const theta = rand() * TAU;
    const nearPond = placed >= 6;
    let x: number;
    let z: number;
    if (nearPond) {
      const a = rand() * TAU;
      const rr = LAYOUT.pond.r * (1.0 + rand() * 0.25);
      x = LAYOUT.pond.x + Math.cos(a) * rr;
      z = LAYOUT.pond.z + Math.sin(a) * rr;
    } else {
      const r = Math.sqrt(rand()) * 5.0 * 0.92;
      x = Math.cos(theta) * r;
      z = Math.sin(theta) * r;
    }
    if (!nearPond && isSpotBlocked(x, z, footprints, 0.08)) continue;
    if (islandFraction(x, z) > 0.96) continue;
    const s = 0.12 + rand() * 0.26;
    const rock = new THREE.Mesh(rockGeos[placed % rockGeos.length], placed % 2 ? M.rock : M.stone);
    rock.scale.set(s * (0.8 + rand() * 0.5), s * (0.7 + rand() * 0.5), s * (0.8 + rand() * 0.5));
    rock.rotation.set(rand() * TAU, rand() * TAU, rand() * TAU);
    rock.position.set(x, heightAt(x, z) - s * 0.35, z);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
    placed++;
  }

  // Stepping stones from the cottage towards the garden.
  const from = new THREE.Vector2(LAYOUT.cottage.x, LAYOUT.cottage.z);
  const to = new THREE.Vector2(LAYOUT.garden.x, LAYOUT.garden.z);
  const stoneGeo = new THREE.CylinderGeometry(1, 1.1, 0.05, 7);
  for (let i = 0; i < 4; i++) {
    const t = 0.42 + i * 0.14;
    const x = from.x + (to.x - from.x) * t + (rand() - 0.5) * 0.12;
    const z = from.y + (to.y - from.y) * t + (rand() - 0.5) * 0.12;
    const stone = new THREE.Mesh(stoneGeo, M.stoneLight);
    const s = 0.12 + rand() * 0.05;
    stone.scale.set(s, 1, s * (0.85 + rand() * 0.3));
    stone.rotation.y = rand() * TAU;
    stone.position.set(x, heightAt(x, z) + 0.012, z);
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }

  // Firewood stack and a barrel beside the cottage.
  const woodPile = new THREE.Group();
  const pilePos = fromLocal(1.05, 0.3, LAYOUT.cottage.x, LAYOUT.cottage.z, LAYOUT.cottage.rotY);
  woodPile.position.set(pilePos.x, heightAt(pilePos.x, pilePos.z), pilePos.z);
  woodPile.rotation.y = LAYOUT.cottage.rotY;
  const logGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.42, 7);
  const logSpots: [number, number, THREE.Material][] = [
    [0, 0.055, M.wood],
    [0.11, 0.055, M.woodDark],
    [0.055, 0.155, M.wood],
  ];
  for (const [lz, y, mat] of logSpots) {
    const log = new THREE.Mesh(logGeo, mat);
    log.rotation.z = Math.PI / 2;
    log.position.set(0, y, lz - 0.055);
    log.castShadow = true;
    log.receiveShadow = true;
    woodPile.add(log);
  }
  group.add(woodPile);

  const barrelPos = fromLocal(0.62, 0.88, LAYOUT.cottage.x, LAYOUT.cottage.z, LAYOUT.cottage.rotY);
  const barrel = new THREE.Group();
  barrel.position.set(barrelPos.x, heightAt(barrelPos.x, barrelPos.z), barrelPos.z);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.3, 10), M.woodDark);
  body.position.y = 0.15;
  body.castShadow = true;
  body.receiveShadow = true;
  barrel.add(body);
  for (const y of [0.07, 0.23]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.008, 5, 14), M.brass);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    barrel.add(band);
  }
  group.add(barrel);

  // Small islets adrift beside the main island.
  const islets: Islet[] = [];
  const isletSpots: [number, number, number, number][] = [
    [-6.5, -2.1, -1.15, 0.85],
    [6.1, 3.3, -1.95, 0.62],
    [4.7, -4.9, -0.7, 0.5],
  ];
  isletSpots.forEach(([ix, iz, iy, s], i) => {
    const islet = new THREE.Group();
    const rock = new THREE.Mesh(rockGeos[i % rockGeos.length], M.rock);
    rock.scale.set(s, s * 1.15, s * 0.9);
    rock.castShadow = true;
    islet.add(rock);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.82, s * 0.95, s * 0.22, 8), M.leafA);
    cap.position.y = s * 0.72;
    cap.castShadow = true;
    islet.add(cap);
    if (i === 0) {
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(s * 0.3, 0), M.leafC);
      bush.position.set(s * 0.2, s * 0.95, -s * 0.1);
      bush.castShadow = true;
      islet.add(bush);
    }
    islet.position.set(ix, iy, iz);
    islet.rotation.y = rand() * TAU;
    group.add(islet);
    islets.push({ group: islet, baseY: iy, phase: rand() * TAU });
  });

  return {
    group,
    update(time, motionScale) {
      for (const islet of islets) {
        islet.group.position.y = islet.baseY + Math.sin(time * 0.45 + islet.phase) * 0.11 * motionScale;
        islet.group.rotation.y += 0.0004 * motionScale;
      }
    },
  };
}