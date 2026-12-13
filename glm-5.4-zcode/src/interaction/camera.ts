import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { damp } from '../util/math';

/** Direction from the target to the camera for the opening three-quarter view. */
const HOME_DIR = new Vector3(0.56, 0.42, 0.72).normalize();
const WORLD_UP = new Vector3(0, 1, 0);
/** Orbit pivot until the scene supplies its landmarks; then it moves to their centre. */
const HOME_TARGET = new Vector3(0, -0.7, 0);
/** Opening distance on a screen with room to spare; never closer than this. */
const HOME_DISTANCE = 17.5;
/** Where the search for a fitting distance starts; also used until the scene supplies its landmarks. */
const FIT_START = 60;
/** Distance at which the pivot is balanced; the result barely depends on it. */
const BALANCE_DISTANCE = 20;
const MIN_DISTANCE = 9;
const MAX_DISTANCE = 28;
const MIN_POLAR = 0.35;
/** ~100 degrees: a little past horizontal, enough to admire the underside. */
const MAX_POLAR = Math.PI * 0.56;
const FOV = 36;
const TAN = Math.tan(MathUtils.degToRad(FOV) / 2);
/** Least breathing room, in pixels, between the island and the window edge or the panel. */
const EDGE_MARGIN = 20;
/** On roomy windows the island keeps this share of the free area to itself. */
const EDGE_SHARE = 0.035;
/** Once the docked panel hides this share of the window there is nothing left to frame. */
const COVERED_SHARE = 0.75;
/** The floating panel never counts as covering more than this share of the width. */
const MAX_SIDE_SHARE = 0.6;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Orbit camera with damping, bounded distance and angles, and no panning,
 * so the island can never be lost off-screen.
 *
 * Framing is solved rather than guessed: the scene supplies a cloud of
 * landmark points (see `setFramePoints`), and the home distance is the nearest
 * one that keeps every landmark inside the part of the window the interface
 * leaves free. That keeps the whole island on screen on any shape of window,
 * and resizing keeps the viewer's zoom relative to that framing.
 */
export class CameraRig {
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  private flight: { t: number; fromPos: Vector3 } | null = null;
  private readonly goal = new Vector3();
  private reducedMotion: boolean;
  private framePoints: Vector3[] = [];
  /** The point the camera orbits: the centre of everything that must stay in frame. */
  private readonly target = HOME_TARGET.clone();
  /** The last solved home distance, with the view it was solved for. */
  private solved: { w: number; h: number; bottom: number; left: number; distance: number } | null = null;
  private viewWidth = 0;
  private viewHeight = 0;
  /** Pixels of interface along the bottom and left edges: where they are now, and where they are heading. */
  private bottomInset = 0;
  private leftInset = 0;
  private bottomGoal = 0;
  private leftGoal = 0;
  private readonly eye = new Vector3();
  private readonly forward = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly toPoint = new Vector3();

  constructor(dom: HTMLCanvasElement, reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
    this.camera = new PerspectiveCamera(FOV, 1, 0.5, 400);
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
    // OrbitControls writes the canvas cursor as an inline style, which beats any
    // stylesheet; its own grab/grabbing pair is what we would have chosen anyway
    c.cursorStyle = 'grab';
    c.target.copy(this.target);
    // any user input takes over from an in-flight reset
    c.addEventListener('start', () => {
      this.flight = null;
    });
  }

  /**
   * World-space points that must stay on screen in the home view: the corners
   * of everything built on the island. Call once after the world is built.
   * The orbit pivot moves to their centre, so the tallest and lowest things
   * get the same room and the island fills the window as far as it can.
   */
  setFramePoints(points: Vector3[]): void {
    this.framePoints = points;
    let low = Infinity;
    let high = -Infinity;
    for (const point of points) {
      low = Math.min(low, point.y);
      high = Math.max(high, point.y);
    }
    if (points.length === 0) return;
    this.target.set(0, (low + high) / 2, 0);
    // Balance them on screen, not in space: the mill at the back and the rocks
    // below the rim sit at different depths, so their midpoint in space is
    // not their midpoint on screen. A few rounds settle it.
    for (let round = 0; round < 4; round++) {
      this.setHomePose(BALANCE_DISTANCE);
      let bottom = Infinity;
      let top = -Infinity;
      for (const point of points) {
        const d = this.toPoint.copy(point).sub(this.eye);
        const y = d.dot(this.up) / (d.dot(this.forward) * TAN);
        bottom = Math.min(bottom, y);
        top = Math.max(top, y);
      }
      const offset = (bottom + top) / 2;
      if (Math.abs(offset) < 0.001) break;
      this.target.y += (offset * TAN * BALANCE_DISTANCE) / this.up.y;
    }
  }

  /**
   * Nearest camera distance that keeps every landmark in the free part of the
   * window. Solved once per view: a flight asks for it every frame.
   */
  private homeDistance(): number {
    if (this.viewWidth === 0 || this.viewHeight === 0) return HOME_DISTANCE;
    if (this.framePoints.length === 0) return FIT_START;
    const solved = this.solved;
    if (solved && solved.w === this.viewWidth && solved.h === this.viewHeight && solved.bottom === this.bottomInset && solved.left === this.leftInset) {
      return solved.distance;
    }
    // widen until everything fits, then halve the gap; the start suits a desktop window
    let hi = FIT_START;
    while (hi < 2000 && !this.fitsAt(hi)) hi *= 2;
    if (hi >= 2000) return FIT_START;
    let lo = MIN_DISTANCE;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      if (this.fitsAt(mid)) hi = mid;
      else lo = mid;
    }
    const distance = Math.max(HOME_DISTANCE, hi);
    this.solved = { w: this.viewWidth, h: this.viewHeight, bottom: this.bottomInset, left: this.leftInset, distance };
    return distance;
  }

  /**
   * Project every landmark through a camera placed at the home pose and the
   * given distance, into the coordinates of the larger frame described in
   * `applyProjection`. The window is that frame's bottom-left rectangle, so
   * the free area of the window starts `bottomInset` below the frame's top.
   */
  private fitsAt(distance: number): boolean {
    const fullWidth = this.viewWidth + this.leftInset;
    const fullHeight = this.viewHeight + this.bottomInset;
    const aspect = fullWidth / fullHeight;
    this.setHomePose(distance);

    const freeWidth = this.viewWidth - this.leftInset;
    const freeHeight = this.viewHeight - this.bottomInset;
    const margin = Math.max(EDGE_MARGIN, EDGE_SHARE * Math.min(freeWidth, freeHeight));
    const minX = this.leftInset + margin;
    const maxX = this.viewWidth - margin;
    const minY = this.bottomInset + margin;
    const maxY = this.viewHeight - margin;

    for (const point of this.framePoints) {
      const d = this.toPoint.copy(point).sub(this.eye);
      const depth = d.dot(this.forward);
      if (depth <= 0.1) return false;
      const px = ((d.dot(this.right) / (depth * TAN * aspect)) + 1) * 0.5 * fullWidth;
      const py = (1 - d.dot(this.up) / (depth * TAN)) * 0.5 * fullHeight;
      if (px < minX || px > maxX || py < minY || py > maxY) return false;
    }
    return true;
  }

  /** Put the scratch frame at the home pose, `distance` away from the pivot. */
  private setHomePose(distance: number): void {
    this.eye.copy(this.target).addScaledVector(HOME_DIR, distance);
    this.forward.copy(HOME_DIR).multiplyScalar(-1);
    this.right.crossVectors(this.forward, WORLD_UP).normalize();
    this.up.crossVectors(this.right, this.forward);
  }

  /**
   * Aim the lens so the subject sits in the part of the window the interface
   * leaves free, without stretching anything: the camera renders the
   * bottom-left `viewWidth × viewHeight` rectangle of a taller, wider frame.
   */
  private applyProjection(): void {
    const width = this.viewWidth;
    const height = this.viewHeight;
    const bottom = this.bottomInset;
    const left = this.leftInset;
    if (bottom > 0.5 || left > 0.5) {
      this.camera.aspect = (width + left) / (height + bottom);
      this.camera.setViewOffset(width + left, height + bottom, 0, bottom, width, height);
    } else {
      this.camera.aspect = width / height;
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  /**
   * The home distance for the current window, having let the viewer zoom out
   * a little past it but never so far that the island is lost.
   */
  private framing(): number {
    const home = this.homeDistance();
    this.controls.maxDistance = Math.max(MAX_DISTANCE, home * 1.3);
    return home;
  }

  /**
   * Keep the viewer's zoom relative to the framing: if the home distance
   * changed, move the camera proportionally.
   */
  private reframe(before: number): void {
    const after = this.framing();
    const scale = after / before;
    if (Math.abs(scale - 1) > 0.001) {
      const offset = this.camera.position.clone().sub(this.controls.target).multiplyScalar(scale);
      offset.setLength(MathUtils.clamp(offset.length(), this.controls.minDistance, this.controls.maxDistance));
      this.camera.position.copy(this.controls.target).add(offset);
      this.controls.update();
    }
  }

  /**
   * Call on resize. `bottomInset` and `leftInset` are the pixels of UI docked
   * along those edges; the picture is shifted away from them so the island
   * sits in the free part of the window and keeps square pixels. The first
   * call frames the island; later calls keep the viewer's zoom relative to
   * that framing, so rotating a phone never crops or loses the island. When
   * only the interface changes (the panel folding out), the shift glides.
   */
  resize(width: number, height: number, bottomInset = 0, leftInset = 0): void {
    const isFirst = this.viewWidth === 0;
    const before = this.homeDistance();
    this.viewWidth = width;
    this.viewHeight = height;
    // a panel covering nearly everything leaves the framing as it was rather
    // than shrinking the island into the sliver left above it
    this.bottomGoal = bottomInset > height * COVERED_SHARE ? this.bottomGoal : bottomInset;
    this.leftGoal = Math.min(leftInset, width * MAX_SIDE_SHARE);
    if (isFirst) {
      this.bottomInset = this.bottomGoal;
      this.leftInset = this.leftGoal;
      this.applyProjection();
      this.jumpHome();
      return;
    }
    this.applyProjection();
    this.reframe(before);
  }

  private stepInsets(dt: number): void {
    const bottom = this.bottomInset;
    const left = this.leftInset;
    if (bottom === this.bottomGoal && left === this.leftGoal) return;
    const before = this.homeDistance();
    if (this.reducedMotion) {
      this.bottomInset = this.bottomGoal;
      this.leftInset = this.leftGoal;
    } else {
      this.bottomInset = damp(bottom, this.bottomGoal, 9, dt);
      this.leftInset = damp(left, this.leftGoal, 9, dt);
      if (Math.abs(this.bottomInset - this.bottomGoal) < 0.5) this.bottomInset = this.bottomGoal;
      if (Math.abs(this.leftInset - this.leftGoal) < 0.5) this.leftInset = this.leftGoal;
    }
    this.applyProjection();
    this.reframe(before);
  }

  jumpHome(): void {
    this.camera.position.copy(this.target).addScaledVector(HOME_DIR, this.framing());
    this.controls.target.copy(this.target);
    this.controls.update();
  }

  flyHome(): void {
    // settle whatever is still gliding from the last drag or zoom (OrbitControls
    // only clears its momentum when damping is off), so it cannot nudge the
    // camera after the flight lands
    const damping = this.controls.enableDamping;
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = damping;
    if (this.reducedMotion) {
      this.jumpHome();
      return;
    }
    this.framing();
    this.flight = { t: 0, fromPos: this.camera.position.clone() };
  }

  get isFlying(): boolean {
    return this.flight !== null;
  }

  /**
   * How much farther the air should look than on the opening view. The haze
   * is tuned for that view, and on a tall phone the island starts twice as
   * far away to fit the width; without this it would sit inside the fog.
   */
  get fogScale(): number {
    return Math.max(0.6, this.camera.position.distanceTo(this.target) / HOME_DISTANCE);
  }

  update(dt: number): void {
    this.stepInsets(dt);
    const f = this.flight;
    if (f) {
      f.t = Math.min(1, f.t + dt / 1.1);
      const e = easeInOut(f.t);
      // solved every frame, so folding the panel mid-flight still lands on a well-framed view
      this.goal.copy(this.target).addScaledVector(HOME_DIR, this.homeDistance());
      this.camera.position.lerpVectors(f.fromPos, this.goal, e);
      this.controls.target.copy(this.target);
      if (f.t >= 1) this.flight = null;
    }
    this.controls.update();
  }
}
