import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp, damp, degToRad, easeInOutCubic, lerp, shortestAngleDelta } from '../utils/math';

interface FitResult {
  fov: number;
  distance: number;
  phi: number;
}

interface CameraTween {
  elapsed: number;
  duration: number;
  from: THREE.Spherical;
  to: THREE.Spherical;
  target: THREE.Vector3;
}

const TARGET = new THREE.Vector3(0, -0.32, 0);
const AZIMUTH = degToRad(38);

/**
 * Wraps OrbitControls with:
 *  - viewport-aware framing (keeps the island whole from phone to ultrawide)
 *  - a smooth, interruptible reset tween
 *  - a smooth projection shift so the island stays centred in the space the
 *    control panel does not cover.
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private width = 1;
  private height = 1;
  private fit: FitResult;
  private tween: CameraTween | null = null;

  private targetOffX = 0;
  private targetOffY = 0;
  private curOffX = 0;
  private curOffY = 0;
  private offsetDirty = true;

  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpSph = new THREE.Spherical();

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.fit = this.computeFit(this.width, this.height);

    this.camera = new THREE.PerspectiveCamera(this.fit.fov, this.width / this.height, 0.1, 400);
    this.applySpherical(this.fit.distance, this.fit.phi, AZIMUTH);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.58;
    this.controls.zoomSpeed = 0.82;
    this.controls.minPolarAngle = degToRad(24);
    this.controls.maxPolarAngle = degToRad(96.5);
    this.controls.minDistance = this.fit.distance * 0.5;
    this.controls.maxDistance = this.fit.distance * 1.45;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.update();

    // Grabbing or scrolling during the reset tween cancels it cleanly.
    this.controls.addEventListener('start', () => {
      if (this.tween) this.tween = null;
    });
  }

  private computeFit(width: number, height: number): FitResult {
    const aspect = width / height;
    // Narrow portrait screens get a slightly wider lens and a higher vantage.
    const fov = aspect < 0.8 ? 44 : aspect < 1.2 ? 39 : 36;
    // Short, wide windows pair with a compact bottom bar, so pull back a
    // little to leave breathing room above and below the island.
    const shortWide = height <= 520 && aspect > 1.4;
    const radius = shortWide ? 7.35 : aspect < 0.8 ? 6.55 : aspect < 1.2 ? 6.3 : 5.95;
    const vHalf = degToRad(fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    const halfAngle = Math.min(vHalf, hHalf);
    const distance = radius / Math.sin(halfAngle);
    const phi = aspect < 0.8 ? degToRad(66) : degToRad(69.5);
    return { fov, distance, phi };
  }

  private applySpherical(radius: number, phi: number, theta: number, target: THREE.Vector3 = TARGET): void {
    this.tmpSph.set(radius, phi, theta);
    this.tmpVec.setFromSpherical(this.tmpSph).add(target);
    this.camera.position.copy(this.tmpVec);
    this.camera.lookAt(target);
  }

  /**
   * Offsets (in CSS pixels) applied to the projection centre. Pass
   * `immediate` on first layout / resize so composition snaps into place;
   * panel collapse uses the smooth default.
   */
  setViewOffsets(offsetX: number, offsetY: number, immediate = false): void {
    this.targetOffX = offsetX;
    this.targetOffY = offsetY;
    if (immediate) {
      this.curOffX = offsetX;
      this.curOffY = offsetY;
    }
    this.offsetDirty = true;
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    if (w === this.width && h === this.height) return;
    const oldFit = this.fit;
    const newFit = this.computeFit(w, h);
    const ratio = newFit.distance / oldFit.distance;
    this.width = w;
    this.height = h;
    this.fit = newFit;

    this.camera.aspect = w / h;
    this.camera.fov = newFit.fov;
    this.camera.updateProjectionMatrix();

    // Scale the current orbit radius with the viewport so the composition
    // stays intact across resize and orientation changes.
    const offset = this.tmpVec.copy(this.camera.position).sub(this.controls.target).multiplyScalar(ratio);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.minDistance = newFit.distance * 0.5;
    this.controls.maxDistance = newFit.distance * 1.45;
    if (this.tween) {
      this.tween.from.radius *= ratio;
      this.tween.to.radius *= ratio;
      this.tween.to.phi = newFit.phi;
    }
    this.offsetDirty = true;
    this.controls.update();
  }

  /** Smoothly return to the opening three-quarter view. */
  resetView(duration = 1.05): void {
    const offset = this.tmpVec.copy(this.camera.position).sub(TARGET);
    const current = new THREE.Spherical().setFromVector3(offset);
    const targetTheta = current.theta + shortestAngleDelta(current.theta, AZIMUTH);
    const from = new THREE.Spherical(current.radius, current.phi, current.theta);
    const to = new THREE.Spherical(this.fit.distance, this.fit.phi, targetTheta);
    this.tween = { elapsed: 0, duration, from, to, target: TARGET.clone() };
  }

  get isResetting(): boolean {
    return this.tween !== null;
  }

  update(dt: number): void {
    // Smoothly slide the off-axis projection into place.
    const nextX = damp(this.curOffX, this.targetOffX, 7.5, dt, 0.05);
    const nextY = damp(this.curOffY, this.targetOffY, 7.5, dt, 0.05);
    if (Math.abs(nextX - this.curOffX) > 0.001 || Math.abs(nextY - this.curOffY) > 0.001 || this.offsetDirty) {
      this.curOffX = nextX;
      this.curOffY = nextY;
      this.camera.setViewOffset(this.width, this.height, this.curOffX, this.curOffY, this.width, this.height);
      this.offsetDirty = Math.abs(nextX - this.targetOffX) > 0.01 || Math.abs(nextY - this.targetOffY) > 0.01;
    }

    if (this.tween) {
      const tw = this.tween;
      tw.elapsed += dt;
      const t = clamp(tw.elapsed / tw.duration, 0, 1);
      const e = easeInOutCubic(t);
      const radius = lerp(tw.from.radius, tw.to.radius, e);
      const phi = lerp(tw.from.phi, tw.to.phi, e);
      const theta = lerp(tw.from.theta, tw.to.theta, e);
      this.applySpherical(radius, phi, theta, tw.target);
      if (t >= 1) this.tween = null;
    }
    this.controls.update();
  }
}
