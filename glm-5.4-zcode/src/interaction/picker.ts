import { Raycaster, Vector2, type Camera, type Object3D } from 'three';

/** Movement below this many pixels still counts as a click, not an orbit drag. */
const CLICK_SLOP_MOUSE = 6;
const CLICK_SLOP_TOUCH = 12;

/**
 * Tap-to-toggle for 3D objects. A press only counts as a click when the
 * pointer is released close to where it went down, so orbiting across the
 * house never flips its lights.
 */
export class Picker {
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  private down: { x: number; y: number; slop: number } | null = null;
  private pressed = false;

  constructor(
    private readonly dom: HTMLElement,
    private readonly camera: Camera,
    private readonly targets: Object3D[],
    onPick: () => void,
    onHover: (hovering: boolean) => void,
  ) {
    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.pressed = true;
      this.down = { x: e.clientX, y: e.clientY, slop: e.pointerType === 'touch' ? CLICK_SLOP_TOUCH : CLICK_SLOP_MOUSE };
    });
    dom.addEventListener('pointermove', (e) => {
      if (this.pressed || e.pointerType !== 'mouse') return;
      onHover(this.hit(e));
    });
    const release = (e: PointerEvent) => {
      if (!this.pressed) return;
      this.pressed = false;
      const d = this.down;
      this.down = null;
      const over = this.hit(e);
      if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= d.slop && over) onPick();
      // a drag may have moved the object out from under the pointer
      if (e.pointerType === 'mouse') onHover(over);
    };
    dom.addEventListener('pointerup', release);
    dom.addEventListener('pointercancel', () => {
      this.pressed = false;
      this.down = null;
    });
    dom.addEventListener('pointerleave', () => {
      if (!this.pressed) onHover(false);
    });
  }

  private hit(e: PointerEvent): boolean {
    const rect = this.dom.getBoundingClientRect();
    this.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.raycaster.intersectObjects(this.targets, true).length > 0;
  }
}
