import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { damp, wrapDelta } from '../lib/mathx';

const FOV = 34;
/** Radius of the sphere that must stay in frame (island, windmill, underside). */
const FRAME_RADIUS = 6.4;
const TARGET = new THREE.Vector3(0, -0.55, 0);
const DEFAULT_AZIMUTH = 0.75;
const DEFAULT_POLAR = 1.18;

export interface Insets {
  left: number;
  bottom: number;
}

/**
 * Owns the camera and orbit controls. Keeps the island framed inside whatever part
 * of the screen the UI leaves free, and glides back to the opening view on reset.
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private width = 1;
  private height = 1;
  private insets: Insets = { left: 0, bottom: 0 };
  private targetInsets: Insets = { left: 0, bottom: 0 };
  private fitDistance = 20;
  private resetting = false;
  private spherical = new THREE.Spherical();
  private offset = new THREE.Vector3();

  constructor(dom: HTMLElement) {
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 260);
    this.controls = new OrbitControls(this.camera, dom);
    const c = this.controls;
    c.target.copy(TARGET);
    c.enableDamping = true;
    c.enablePan = false;
    c.rotateSpeed = 0.7;
    c.zoomSpeed = 0.8;
    c.minPolarAngle = 0.32;
    c.maxPolarAngle = 1.78;
    c.addEventListener('start', () => {
      this.resetting = false;
    });
  }

  /** Distance at which the island fits inside the free area of the viewport. */
  private computeFit(): number {
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const freeW = Math.max(160, this.width - this.insets.left);
    const freeH = Math.max(160, this.height - this.insets.bottom);
    const tanV = (tanHalf * freeH) / this.height;
    const tanH = (tanHalf * freeW) / this.height;
    return FRAME_RADIUS / Math.min(tanV, tanH) + 1.2;
  }

  setSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.applyProjection();
  }

  setInsets(insets: Insets, immediate = false): void {
    this.targetInsets = { ...insets };
    if (immediate) {
      this.insets = { ...insets };
      this.applyProjection();
    }
  }

  /** Projection with an off-centre principal point, so the island sits in the free area. */
  private applyProjection(): void {
    const { left, bottom } = this.insets;
    const fullW = this.width + left;
    const fullH = this.height + bottom;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan((tanHalf * fullH) / this.height));
    this.camera.aspect = fullW / fullH;
    this.camera.setViewOffset(fullW, fullH, 0, bottom, this.width, this.height);
    this.camera.updateProjectionMatrix();

    // Keep the user's relative zoom while the fit distance changes with the layout.
    const prevFit = this.fitDistance;
    this.fitDistance = this.computeFit();
    const c = this.controls;
    c.minDistance = this.fitDistance * 0.55;
    c.maxDistance = this.fitDistance * 1.45;
    if (prevFit > 0 && Math.abs(prevFit - this.fitDistance) > 1e-3) {
      this.offset.subVectors(this.camera.position, c.target).multiplyScalar(this.fitDistance / prevFit);
      this.camera.position.copy(c.target).add(this.offset);
    }
  }

  /** Jump straight to the opening view (used on startup). */
  placeAtDefault(): void {
    this.spherical.set(this.fitDistance, DEFAULT_POLAR, DEFAULT_AZIMUTH);
    this.camera.position.setFromSpherical(this.spherical).add(this.controls.target);
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  /** Glide back to the opening view; any user drag cancels the glide. */
  reset(): void {
    // Flush leftover orbit momentum so it doesn't fight the glide.
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = true;
    this.resetting = true;
  }

  update(dt: number): void {
    const t = this.targetInsets;
    if (t.left !== this.insets.left || t.bottom !== this.insets.bottom) {
      this.insets.left = damp(this.insets.left, t.left, 9, dt);
      this.insets.bottom = damp(this.insets.bottom, t.bottom, 9, dt);
      if (Math.abs(this.insets.left - t.left) < 0.5) this.insets.left = t.left;
      if (Math.abs(this.insets.bottom - t.bottom) < 0.5) this.insets.bottom = t.bottom;
      this.applyProjection();
    }

    const c = this.controls;
    if (this.resetting) {
      this.offset.subVectors(this.camera.position, c.target);
      this.spherical.setFromVector3(this.offset);
      const k = 1 - Math.exp(-4.5 * dt);
      const targetR = this.fitDistance;
      this.spherical.radius += (targetR - this.spherical.radius) * k;
      this.spherical.phi += (DEFAULT_POLAR - this.spherical.phi) * k;
      this.spherical.theta += wrapDelta(this.spherical.theta, DEFAULT_AZIMUTH, Math.PI * 2) * k;
      this.camera.position.setFromSpherical(this.spherical).add(c.target);
      this.camera.lookAt(c.target);
      const done =
        Math.abs(targetR - this.spherical.radius) < 0.01 &&
        Math.abs(DEFAULT_POLAR - this.spherical.phi) < 0.001 &&
        Math.abs(wrapDelta(this.spherical.theta, DEFAULT_AZIMUTH, Math.PI * 2)) < 0.001;
      if (done) this.resetting = false;
    }

    // OrbitControls damping is per call; scale it so it feels the same at any frame rate.
    c.dampingFactor = 1 - Math.pow(1 - 0.085, dt * 60);
    c.update();
  }
}