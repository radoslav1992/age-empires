type Tween = { t: number; dur: number; step: (k: number) => void; done?: () => void };

export class Tweens {
  private list: Tween[] = [];

  add(dur: number, step: (k: number) => void, done?: () => void): void {
    step(0);
    this.list.push({ t: 0, dur, step, done });
  }

  get active(): boolean { return this.list.length > 0; }

  update(dt: number): void {
    if (!this.list.length) return;
    for (const tw of this.list.slice()) {
      tw.t += dt;
      tw.step(Math.min(1, tw.t / tw.dur));
      if (tw.t >= tw.dur) {
        this.list.splice(this.list.indexOf(tw), 1);
        tw.done?.();
      }
    }
  }
}

export const easeOutBack = (k: number) => 1 + 2.6 * (k - 1) ** 3 + 1.6 * (k - 1) ** 2;
export const easeInOut = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
