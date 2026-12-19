import * as THREE from 'three';

export interface PickerOptions {
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  pickables: THREE.Object3D[];
  hint: HTMLElement | null;
  isOn: () => boolean;
  onToggle: () => void;
}

const CLICK_SLOP_PX = 7;
const CLICK_MAX_MS = 650;

/**
 * Raycast-based house interaction. A press only counts as a click when it
 * barely moves and finishes quickly, so orbiting that starts on the cottage
 * never toggles its lights.
 */
export class HousePicker {
  private readonly canvas: HTMLCanvasElement;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pickables: THREE.Object3D[];
  private readonly hint: HTMLElement | null;
  private readonly isOn: () => boolean;
  private readonly onToggle: () => void;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  private down: { id: number; x: number; y: number; t: number; button: number; moved: boolean } | null = null;
  private multiTouch = false;
  private hovering = false;
  private pointerVisible = false;

  constructor(options: PickerOptions) {
    this.canvas = options.canvas;
    this.camera = options.camera;
    this.pickables = options.pickables;
    this.hint = options.hint;
    this.isOn = options.isOn;
    this.onToggle = options.onToggle;

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);
  }

  private hitTest(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.raycaster.intersectObjects(this.pickables, false).length > 0;
  }

  private setHover(hover: boolean, x = 0, y = 0): void {
    if (hover !== this.hovering) {
      this.hovering = hover;
      this.canvas.classList.toggle('is-hovering', hover);
    }
    if (hover && this.hint) {
      this.hint.textContent = this.isOn() ? 'Click to turn lights off' : 'Click to turn lights on';
      this.hint.style.transform = `translate3d(${Math.round(x + 18)}px, ${Math.round(y - 14)}px, 0)`;
      this.hint.classList.add('is-visible');
      this.pointerVisible = true;
    } else if (this.hint && this.pointerVisible) {
      this.hint.classList.remove('is-visible');
      this.pointerVisible = false;
    }
  }

  /** Reposition/refresh the hover hint (e.g. after lights toggled by keyboard/UI). */
  refreshHint(): void {
    if (this.hovering && this.hint) {
      this.hint.textContent = this.isOn() ? 'Click to turn lights off' : 'Click to turn lights on';
    }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.down && this.down.id !== e.pointerId) {
      // Second finger down — this gesture is a pinch, never a tap.
      this.multiTouch = true;
      this.down = null;
      return;
    }
    if (e.pointerType !== 'mouse') this.multiTouch = false;
    this.down = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: performance.now(),
      button: e.button,
      moved: false,
    };
    this.canvas.classList.add('is-pressed');
    this.setHover(false);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.down && e.pointerId === this.down.id) {
      if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > CLICK_SLOP_PX) {
        this.down.moved = true;
      }
      return;
    }
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      const hit = this.hitTest(e.clientX, e.clientY);
      this.setHover(hit, e.clientX, e.clientY);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const down = this.down;
    this.canvas.classList.remove('is-pressed');
    if (!down || down.id !== e.pointerId) {
      this.down = null;
      return;
    }
    this.down = null;
    const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const elapsed = performance.now() - down.t;
    const isClick =
      !down.moved &&
      !this.multiTouch &&
      dist <= CLICK_SLOP_PX &&
      elapsed <= CLICK_MAX_MS &&
      down.button === 0;
    if (!isClick) return;
    if (this.hitTest(e.clientX, e.clientY)) {
      this.onToggle();
      if (e.pointerType === 'mouse') {
        this.setHover(true, e.clientX, e.clientY);
      }
    }
  };

  private handlePointerCancel = (): void => {
    this.down = null;
    this.multiTouch = false;
    this.canvas.classList.remove('is-pressed');
  };

  private handlePointerLeave = (): void => {
    if (!this.down) {
      this.setHover(false);
    }
  };

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
  }
}
