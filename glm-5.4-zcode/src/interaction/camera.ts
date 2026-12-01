import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PerspectiveCamera, Vector3 } from 'three';

/** Direction from the target to the camera for the opening three-quarter view. */
const HOME_DIR = new Vector3(0.56, 0.42, 0.72).normalize();
/** Slightly below the grass so the rocky underside is part of the composition. */
const HOME_TARGET = new Vector3(0, -0.7, 0);
const HOME_DISTANCE = 17.5;
const MIN_DISTANCE = 9;
const MAX_DISTANCE = 28;
const MIN_POLAR = 0.35;
/** ~100 degrees: a little past horizontal, enough to admire the underside. */
const MAX_POLAR = Math.PI * 0.56;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Orbit camera with damping, bounded distance and angles, and no panning,
 * so the island can never be lost off-screen. Knows how to frame itself for
 * narrow screens and how to fly home for the reset button.
 */
export class CameraRig {
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  private flight: { t: number; fromPos: Vector3; fromTarget: Vector3; distance: number } | null = null;
  private reducedMotion: boolean;

  constructor(dom: HTMLCanvasElement, reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
    this.camera = new PerspectiveCamera(36, 1, 0.5, 400);
    this.controls = new OrbitControls(this.camera, dom);
    const c = this.controls;
    c.enableDamping = true;
    c.dampingFactor = 0.07;
    c.enablePan = false;
    c.minDistance = MIN_DISTANCE;
    c.maxDistance = MAX_DISTANCE;
    c.minPolarAngle = MIN_POLAR;
    c.maxPolarAngle = MAX_POLAR;
    c.rotateSpeed = 0.55;
    c.zoomSpeed = 0.9;
    c.target.copy(HOME_TARGET);
    // any user input takes over from an in-flight reset
    c.addEventListener('start', () => {
      this.flight = null;
    });
    this.jumpHome();
  }

  /** Distance at which the whole island fits a given aspect ratio. */
  private homeDistance(aspect: number): number {
    const fit = Math.max(1, 1.45 / Math.max(aspect, 0.3));
    return Math.min(MAX_DISTANCE, HOME_DISTANCE * Math.pow(fit, 0.85));
  }

  /**
   * Call on resize. `bottomInset` and `leftInset` are the pixels of UI docked
   * along those edges; the picture is shifted away from them so the island
   * sits in the free part of the window and keeps square pixels.
   */
  resize(width: number, height: number, bottomInset = 0, leftInset = 0): void {
    if (bottomInset > 0 || leftInset > 0) {
      // render a slice of a larger frame, which moves the subject within the window
      this.camera.aspect = (width + leftInset) / (height + bottomInset);
      this.camera.setViewOffset(width + leftInset, height + bottomInset, 0, bottomInset, width, height);
    } else {
      this.camera.aspect = width / height;
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  jumpHome(): void {
    const distance = this.homeDistance(this.camera.aspect);
    this.camera.position.copy(HOME_TARGET).addScaledVector(HOME_DIR, distance);
    this.controls.target.copy(HOME_TARGET);
    this.controls.update();
  }

  flyHome(): void {
    if (this.reducedMotion) {
      this.jumpHome();
      return;
    }
    this.flight = {
      t: 0,
      fromPos: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      distance: this.homeDistance(this.camera.aspect),
    };
  }

  get isFlying(): boolean {
    return this.flight !== null;
  }

  update(dt: number): void {
    const f = this.flight;
    if (f) {
      f.t = Math.min(1, f.t + dt / 1.1);
      const e = easeInOut(f.t);
      const goalPos = HOME_TARGET.clone().addScaledVector(HOME_DIR, f.distance);
      this.camera.position.lerpVectors(f.fromPos, goalPos, e);
      this.controls.target.lerpVectors(f.fromTarget, HOME_TARGET, e);
      if (f.t >= 1) this.flight = null;
    }
    this.controls.update();
  }
}
