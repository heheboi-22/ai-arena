import * as THREE from 'three';

const TAP_SLOP_PX = 7;
const TAP_MAX_MS = 700;

export interface HousePickerOptions {
  dom: HTMLElement;
  camera: THREE.Camera;
  /** Objects a ray can hit; the nearest hit must belong to the house. */
  pickables: THREE.Object3D[];
  house: THREE.Object3D;
  onToggle(): void;
  onHover(hovering: boolean): void;
}

/**
 * Detects taps/clicks on the house while letting OrbitControls own drags. A press
 * only counts as a click if the pointer barely moved, was released quickly, and no
 * second finger joined (pinch-zoom).
 */
export class HousePicker {
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private pointers = new Map<number, { x: number; y: number; t: number; moved: boolean }>();
  private cancelled = false;
  private hoverPending: PointerEvent | null = null;
  private hovering = false;

  constructor(private opts: HousePickerOptions) {
    const { dom } = opts;
    dom.addEventListener('pointerdown', this.onDown);
    dom.addEventListener('pointermove', this.onMove);
    dom.addEventListener('pointerup', this.onUp);
    dom.addEventListener('pointercancel', this.onCancel);
    dom.addEventListener('pointerleave', this.onLeave);
  }

  private onDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), moved: false });
    // A second finger means pinch/zoom, never a tap.
    this.cancelled = this.pointers.size > 1;
    this.setHover(false);
  };

  private onMove = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    if (p) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_SLOP_PX) p.moved = true;
      return;
    }
    if (e.pointerType === 'mouse' && e.buttons === 0) this.hoverPending = e;
  };

  private onUp = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (!p) return;
    const isTap = !this.cancelled && !p.moved && performance.now() - p.t < TAP_MAX_MS;
    if (this.pointers.size === 0) this.cancelled = false;
    if (isTap && this.hitsHouse(e.clientX, e.clientY)) this.opts.onToggle();
    if (e.pointerType === 'mouse') this.hoverPending = e;
  };

  private onCancel = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    this.cancelled = true;
    if (this.pointers.size === 0) this.cancelled = false;
  };

  private onLeave = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') {
      this.hoverPending = null;
      this.setHover(false);
    }
  };

  private hitsHouse(clientX: number, clientY: number): boolean {
    const rect = this.opts.dom.getBoundingClientRect();
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.opts.camera);
    const hits = this.raycaster.intersectObjects(this.opts.pickables, true);
    const first = hits.find((h) => (h.object as THREE.Mesh).isMesh && h.object.visible);
    if (!first) return false;
    let o: THREE.Object3D | null = first.object;
    while (o) {
      if (o === this.opts.house) return true;
      o = o.parent;
    }
    return false;
  }

  private setHover(value: boolean): void {
    if (value === this.hovering) return;
    this.hovering = value;
    this.opts.dom.style.cursor = value ? 'pointer' : '';
    this.opts.onHover(value);
  }

  /** Hover ray casts are batched to at most one per frame. */
  update(): void {
    const e = this.hoverPending;
    if (!e) return;
    this.hoverPending = null;
    if (this.pointers.size > 0) return;
    this.setHover(this.hitsHouse(e.clientX, e.clientY));
  }
}