import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { damp } from '../core/math';

/** Screen space covered by the interface, in CSS pixels. */
export interface Insets { left: number; bottom: number }

const TARGET = new Vector3(0, 0.35, 0);
const HOME = { theta: 0.06, phi: 1.24 };
/** Half extents of the composition at the target plane, including clouds. */
const FRAME = { width: 6.9, height: 5.75, depth: 2.6 };

/**
 * Orbit camera that always frames the island within the part of the window
 * the interface leaves free, whatever the aspect ratio.
 */
export class CameraRig {
  readonly camera = new PerspectiveCamera(28, 1, 1, 220);
  private controls: OrbitControls;
  private fit = 26;
  private size = { width: 1, height: 1 };
  private shift = { x: 0, y: 0 };
  private shiftGoal = { x: 0, y: 0 };
  /** Non-null while the rig, not the user, is steering. */
  private goal: Spherical | null = null;
  private spherical = new Spherical();
  private started = false;

  constructor(element: HTMLElement) {
    this.controls = new OrbitControls(this.camera, element);
    this.controls.target.copy(TARGET);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.rotateSpeed = 0.75;
    this.controls.zoomSpeed = 0.8;
    this.controls.minPolarAngle = 0.5;
    this.controls.maxPolarAngle = 1.78;
    // Grabbing the world always wins over an automatic move.
    this.controls.addEventListener('start', () => { this.goal = null; });
    element.addEventListener('keydown', this.onKey);
  }

  /** Refit after a window or panel change, preserving the user's relative zoom. */
  layout(width: number, height: number, insets: Insets): void {
    const zoom = this.started ? this.offset().radius / this.fit : 1;
    const goalZoom = this.goal ? this.goal.radius / this.fit : 1;
    const freeWidth = Math.max(160, width - insets.left), freeHeight = Math.max(160, height - insets.bottom);
    const tan = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    this.fit = FRAME.depth + Math.max(
      (FRAME.width * height) / (tan * freeWidth),
      (FRAME.height * height) / (tan * freeHeight),
    );
    this.controls.minDistance = this.fit * 0.42;
    this.controls.maxDistance = this.fit * 1.45;
    this.size = { width, height };
    this.camera.aspect = width / height;
    this.shiftGoal = { x: -insets.left / 2, y: insets.bottom / 2 };

    if (!this.started) {
      this.shift = { ...this.shiftGoal };
      this.place(new Spherical(this.fit, HOME.phi, HOME.theta));
      this.started = true;
    } else {
      const s = this.offset();
      s.radius = this.fit * zoom;
      this.place(s);
      if (this.goal) this.goal.radius = this.fit * goalZoom;
    }
    this.applyShift();
  }

  /** Glide back to the opening view. */
  reset(): void {
    // Flush leftover orbit momentum so it cannot fight the return.
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = true;
    this.goal = new Spherical(this.fit, HOME.phi, HOME.theta);
  }

  /** Pixels covered by one world unit at a distance of one unit. */
  get pixelsPerUnit(): number {
    return this.size.height / (2 * Math.tan(MathUtils.degToRad(this.camera.fov / 2)));
  }

  update(dt: number): void {
    if (this.goal) {
      const s = this.offset();
      const turn = MathUtils.euclideanModulo(this.goal.theta - s.theta + Math.PI, Math.PI * 2) - Math.PI;
      s.theta += damp(0, turn, 5, dt);
      s.phi = damp(s.phi, this.goal.phi, 5, dt);
      s.radius = damp(s.radius, this.goal.radius, 5, dt);
      this.place(s);
      if (Math.abs(turn) < 1e-3 && Math.abs(s.phi - this.goal.phi) < 1e-3 && Math.abs(s.radius - this.goal.radius) < 1e-2) this.goal = null;
    }
    this.controls.update(dt);

    if (this.shift.x !== this.shiftGoal.x || this.shift.y !== this.shiftGoal.y) {
      const next = {
        x: damp(this.shift.x, this.shiftGoal.x, 7, dt),
        y: damp(this.shift.y, this.shiftGoal.y, 7, dt),
      };
      this.shift = next;
      this.applyShift();
    }
  }

  private offset(): Spherical {
    return this.spherical.setFromVector3(this.camera.position.clone().sub(TARGET));
  }

  private place(s: Spherical): void {
    this.camera.position.setFromSpherical(s).add(TARGET);
    this.camera.lookAt(TARGET);
  }

  private applyShift(): void {
    const { width, height } = this.size;
    this.camera.setViewOffset(width, height, this.shift.x, this.shift.y, width, height);
  }

  private onKey = (event: KeyboardEvent): void => {
    const turn = 0.22;
    const moves: Record<string, [number, number, number]> = {
      ArrowLeft: [-turn, 0, 1], ArrowRight: [turn, 0, 1], ArrowUp: [0, -turn * 0.6, 1], ArrowDown: [0, turn * 0.6, 1],
      '+': [0, 0, 0.88], '=': [0, 0, 0.88], '-': [0, 0, 1.14],
    };
    const move = moves[event.key];
    if (!move || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    const from = this.goal ?? this.offset().clone();
    this.goal = new Spherical(
      MathUtils.clamp(from.radius * move[2], this.controls.minDistance, this.controls.maxDistance),
      MathUtils.clamp(from.phi + move[1], this.controls.minPolarAngle, this.controls.maxPolarAngle),
      from.theta + move[0],
    );
  };
}
