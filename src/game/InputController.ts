export type Gesture = 'pan' | 'sweep' | 'paint' | 'drag' | 'none';

/** What a stage does with pointer input. Coordinates are CSS pixels. */
export interface InputTarget {
  begin(x: number, y: number, touch: boolean): Gesture;
  drag(gesture: Gesture, x: number, y: number): void;
  tap(x: number, y: number, touch: boolean): void;
  hover(x: number, y: number): void;
  pan(dx: number, dy: number): void;
  fling(vx: number, vy: number): void;
  zoom(factor: number, x: number, y: number, instant: boolean): void;
  cancel(): void;
}

const TAP_SLOP = 9;

/** Turns mouse, pen and touch events on the canvas into gestures. */
export class InputController {
  private pointers = new Map<number, { x: number; y: number }>();
  private gesture: Gesture = 'none';
  private start = { x: 0, y: 0 };
  private moved = false;
  private pinch = 0;
  private samples: { x: number; y: number; t: number }[] = [];

  constructor(private el: HTMLElement, public target: InputTarget) {
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', this.down);
    el.addEventListener('pointermove', this.move);
    el.addEventListener('pointerup', this.up);
    el.addEventListener('pointercancel', this.up);
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); this.target.cancel(); });
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
      this.target.zoom(Math.exp(Math.max(-120, Math.min(120, delta)) * 0.0022), e.clientX, e.clientY, false);
    }, { passive: false });
    // Browser page zoom and pull-to-refresh would fight the map gestures.
    for (const type of ['gesturestart', 'gesturechange', 'touchmove']) el.addEventListener(type, (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  private down = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.el.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      this.gesture = 'none';
      this.moved = true;
      this.pinch = this.spread();
      return;
    }
    if (this.pointers.size > 2) return;
    this.start = { x: e.clientX, y: e.clientY };
    this.moved = false;
    this.samples = [];
    this.target.fling(0, 0);
    this.gesture = this.target.begin(e.clientX, e.clientY, e.pointerType !== 'mouse');
  };

  private move = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') this.target.hover(e.clientX, e.clientY);
      return;
    }
    if (this.pointers.size === 2) {
      const before = this.middle();
      p.x = e.clientX; p.y = e.clientY;
      const after = this.middle();
      const spread = this.spread();
      this.target.pan(after.x - before.x, after.y - before.y);
      if (spread > 10 && this.pinch > 10) this.target.zoom(this.pinch / spread, after.x, after.y, true);
      this.pinch = spread;
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (!this.moved) {
      if (Math.hypot(e.clientX - this.start.x, e.clientY - this.start.y) < TAP_SLOP) return;
      this.moved = true;
      if (this.gesture === 'pan') this.target.pan(e.clientX - this.start.x, e.clientY - this.start.y);
      else this.target.drag(this.gesture, e.clientX, e.clientY);
      return;
    }
    if (this.gesture === 'pan') {
      this.target.pan(dx, dy);
      this.samples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (this.samples.length > 6) this.samples.shift();
    } else if (this.gesture !== 'none') this.target.drag(this.gesture, e.clientX, e.clientY);
  };

  private up = (e: PointerEvent): void => {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.pointers.size === 1) {
      // One finger left after a pinch: keep panning from where it is.
      this.gesture = 'pan';
      this.moved = true;
      this.samples = [];
      return;
    }
    if (this.pointers.size === 2) this.pinch = this.spread();
    if (this.pointers.size) return;
    if (!this.moved && e.type === 'pointerup') this.target.tap(e.clientX, e.clientY, e.pointerType !== 'mouse');
    else if (this.gesture === 'pan' && this.samples.length > 1) {
      const a = this.samples[0], b = this.samples[this.samples.length - 1];
      const dt = (b.t - a.t) / 1000;
      if (dt > 0.01 && performance.now() - b.t < 60) this.target.fling((b.x - a.x) / dt, (b.y - a.y) / dt);
    }
    this.gesture = 'none';
  };

  private spread(): number {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  private middle(): { x: number; y: number } {
    const [a, b] = [...this.pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
}
