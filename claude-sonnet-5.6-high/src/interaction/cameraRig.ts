/**
 * Orbit camera with limits, responsive framing and a smooth, interruptible reset.
 *
 * Framing works by projecting the island's extremes: the camera distance is
 * chosen so they fit in the screen area not covered by the panel, and a view
 * offset centres them there without tilting the camera.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { damp, TAU } from '../math';
import { heightAt, outlineRadius, polar, WINDMILL, HOUSE } from '../scene/terrain';

const TARGET = new THREE.Vector3(0, -0.9, 0);
const AZIMUTH = THREE.MathUtils.degToRad(27);
const POLAR = THREE.MathUtils.degToRad(66);

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function framingPoints(): THREE.Vector3[] {
  const points = Array.from({ length: 36 }, (_, i) => {
    const theta = (i / 36) * TAU;
    const [x, z] = polar(theta, outlineRadius(theta) * 1.03);
    return new THREE.Vector3(x, heightAt(x * 0.95, z * 0.95), z);
  });
  points.push(
    new THREE.Vector3(0.3, -7.65, -0.2),
    new THREE.Vector3(WINDMILL.x, 4.75, WINDMILL.z),
    new THREE.Vector3(HOUSE.x + 0.8, 3.9, HOUSE.z),
    new THREE.Vector3(-3.55, 3.55, -0.45),
    new THREE.Vector3(-2.75, 3.2, -3.05),
  );
  return points;
}

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(31, 1, 0.5, 220);
  readonly controls: OrbitControls;
  private points = framingPoints();
  private fitDistance = 24;
  private viewport = { width: 1, height: 1 };
  private offset = new THREE.Vector2();
  private offsetGoal = new THREE.Vector2();
  private resetting = false;
  private framed = false;
  private spherical = new THREE.Spherical();
  private scratch = new THREE.Vector3();

  constructor(element: HTMLElement) {
    this.camera.position.setFromSphericalCoords(this.fitDistance, POLAR, AZIMUTH).add(TARGET);
    const controls = new OrbitControls(this.camera, element);
    controls.target.copy(TARGET);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.rotateSpeed = 0.65;
    controls.zoomSpeed = 0.85;
    controls.minPolarAngle = THREE.MathUtils.degToRad(22);
    controls.maxPolarAngle = THREE.MathUtils.degToRad(100);
    controls.addEventListener('start', () => (this.resetting = false));
    controls.update();
    this.controls = controls;
  }

  /** Re-frames for a new window size or panel position, keeping the user's angle and zoom. */
  frame(width: number, height: number, free: Rect, immediate: boolean): void {
    this.viewport = { width, height };
    const camera = this.camera;
    const probe = camera.clone();
    probe.aspect = width / height;
    probe.clearViewOffset();
    probe.updateProjectionMatrix();

    const bounds = (distance: number) => {
      probe.position.setFromSphericalCoords(distance, POLAR, AZIMUTH).add(TARGET);
      probe.lookAt(TARGET);
      probe.updateMatrixWorld();
      const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
      for (const p of this.points) {
        this.scratch.copy(p).project(probe);
        const x = ((this.scratch.x + 1) / 2) * width;
        const y = ((1 - this.scratch.y) / 2) * height;
        box.minX = Math.min(box.minX, x);
        box.maxX = Math.max(box.maxX, x);
        box.minY = Math.min(box.minY, y);
        box.maxY = Math.max(box.maxY, y);
      }
      return box;
    };

    let near = 10;
    let far = 220;
    for (let i = 0; i < 32; i++) {
      const mid = (near + far) / 2;
      const b = bounds(mid);
      const fits = b.maxX - b.minX <= free.width * 0.95 && b.maxY - b.minY <= free.height * 0.92;
      if (fits) far = mid;
      else near = mid;
    }

    const zoom = this.framed ? this.distance / this.fitDistance : 1;
    this.fitDistance = far;
    const box = bounds(far);
    this.offsetGoal.set(
      (box.minX + box.maxX) / 2 - (free.x + free.width / 2),
      (box.minY + box.maxY) / 2 - (free.y + free.height / 2),
    );

    camera.aspect = width / height;
    camera.far = far * 4 + 100;
    this.controls.minDistance = far * 0.5;
    this.controls.maxDistance = far * 1.35;
    this.setDistance(far * zoom);
    if (immediate || !this.framed) this.offset.copy(this.offsetGoal);
    this.framed = true;
    this.applyOffset();
  }

  get distance(): number {
    return this.camera.position.distanceTo(this.controls.target);
  }

  /** Screen position (0..1, origin bottom-left) of the island's centre. */
  get centre(): { x: number; y: number } {
    const p = this.scratch.copy(TARGET).project(this.camera);
    return { x: (p.x + 1) / 2, y: (p.y + 1) / 2 };
  }

  private setDistance(distance: number): void {
    const d = THREE.MathUtils.clamp(distance, this.controls.minDistance, this.controls.maxDistance);
    this.scratch.copy(this.camera.position).sub(this.controls.target).setLength(d);
    this.camera.position.copy(this.controls.target).add(this.scratch);
  }

  private applyOffset(): void {
    const { width, height } = this.viewport;
    this.camera.setViewOffset(width, height, this.offset.x, this.offset.y, width, height);
  }

  /** Discards any leftover damping momentum from an earlier drag. */
  private stopMomentum(): void {
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = true;
  }

  reset(): void {
    this.stopMomentum();
    this.resetting = true;
  }

  /** Keyboard orbiting and zooming. */
  nudge(azimuth: number, polarAngle: number, zoom = 1): void {
    this.resetting = false;
    this.stopMomentum();
    const s = this.spherical.setFromVector3(this.scratch.copy(this.camera.position).sub(this.controls.target));
    s.theta += azimuth;
    s.phi = THREE.MathUtils.clamp(s.phi + polarAngle, this.controls.minPolarAngle, this.controls.maxPolarAngle);
    s.radius = THREE.MathUtils.clamp(s.radius * zoom, this.controls.minDistance, this.controls.maxDistance);
    this.camera.position.setFromSpherical(s).add(this.controls.target);
    this.controls.update();
  }

  /** Current angles in radians, plus distance relative to the default framing. */
  describe(): { azimuth: number; polar: number; zoom: number } {
    return {
      azimuth: this.controls.getAzimuthalAngle(),
      polar: this.controls.getPolarAngle(),
      zoom: this.distance / this.fitDistance,
    };
  }

  update(dt: number, reducedMotion: boolean): void {
    if (this.resetting) {
      const rate = reducedMotion ? 30 : 5;
      const s = this.spherical.setFromVector3(this.scratch.copy(this.camera.position).sub(this.controls.target));
      const turn = THREE.MathUtils.euclideanModulo(AZIMUTH - s.theta + Math.PI, TAU) - Math.PI;
      s.theta = damp(s.theta, s.theta + turn, rate, dt);
      s.phi = damp(s.phi, POLAR, rate, dt);
      s.radius = damp(s.radius, this.fitDistance, rate, dt);
      this.camera.position.setFromSpherical(s).add(this.controls.target);
      if (Math.abs(turn) < 0.001 && Math.abs(s.phi - POLAR) < 0.001 && Math.abs(s.radius - this.fitDistance) < 0.01) {
        this.camera.position.setFromSphericalCoords(this.fitDistance, POLAR, AZIMUTH).add(this.controls.target);
        this.resetting = false;
      }
    }

    // OrbitControls damps per frame; derive the factor from dt to keep the feel consistent.
    this.controls.dampingFactor = 1 - Math.exp(-6 * dt);
    this.controls.update(dt);

    if (this.offset.distanceToSquared(this.offsetGoal) > 0.01) {
      this.offset.lerp(this.offsetGoal, 1 - Math.exp(-8 * dt));
      this.applyOffset();
    }
  }
}
