import { Raycaster, Vector2, type Camera, type Object3D } from 'three';

const TAP_TIME = 600;

/**
 * Turns pointer input into house taps. A gesture counts as a tap only when a
 * single pointer stays within a few pixels for its whole life, so orbiting
 * (even out and back again) or pinching never triggers it.
 */
export class HouseTap {
  private raycaster = new Raycaster();
  private ndc = new Vector2();
  private pointers = new Set<number>();
  private gesture: { id: number; x: number; y: number; time: number; valid: boolean } | null = null;
  private hover: { x: number; y: number } | null = null;

  constructor(
    private readonly element: HTMLElement,
    private readonly camera: Camera,
    /** Everything solid, so objects in front of the house block the tap. */
    private readonly solids: Object3D,
    private readonly house: Object3D,
    private readonly onTap: () => void,
  ) {
    element.addEventListener('pointerdown', this.onDown);
    element.addEventListener('pointermove', this.onMove);
    element.addEventListener('pointerup', this.onUp);
    element.addEventListener('pointercancel', this.onCancel);
    element.addEventListener('pointerleave', () => { this.hover = null; });
  }

  /** Hover feedback, at most one ray per frame. */
  update(): void {
    if (!this.hover) return;
    const over = this.hits(this.hover.x, this.hover.y);
    this.hover = null;
    this.element.classList.toggle('over-house', over);
  }

  private onDown = (e: PointerEvent): void => {
    this.pointers.add(e.pointerId);
    if (this.pointers.size > 1 || e.button !== 0) {
      if (this.gesture) this.gesture.valid = false;
      return;
    }
    this.gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, valid: true };
  };

  private onMove = (e: PointerEvent): void => {
    const g = this.gesture;
    if (g && g.id === e.pointerId) {
      const slack = e.pointerType === 'mouse' ? 5 : 11;
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > slack) g.valid = false;
    } else if (e.pointerType === 'mouse' && e.buttons === 0) {
      this.hover = { x: e.clientX, y: e.clientY };
    }
  };

  private onUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    const g = this.gesture;
    if (!g || g.id !== e.pointerId) return;
    this.gesture = null;
    if (g.valid && e.timeStamp - g.time < TAP_TIME && this.hits(e.clientX, e.clientY)) this.onTap();
  };

  private onCancel = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    this.gesture = null;
  };

  private hits(x: number, y: number): boolean {
    const rect = this.element.getBoundingClientRect();
    this.ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    let node: Object3D | null = this.raycaster.intersectObject(this.solids, true)[0]?.object ?? null;
    while (node && node !== this.house) node = node.parent;
    return node !== null;
  }
}
