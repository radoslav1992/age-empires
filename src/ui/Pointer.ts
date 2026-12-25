import type { CityView } from '../game/CityView';
import { GRID, PLOT } from '../game/data';
import type { Spot, Step } from '../game/Guide';
import type { PlacedBuilding } from '../game/types';
import { el, onScreen, say } from './dom';

interface Area { x: number; y: number; w: number; h: number; round?: boolean; below?: boolean }

const GAP = 16;
const EDGE = 8;

/** Rings the next thing to tap and says why. It never blocks a tap itself. */
export class Pointer {
  private root = el('<div class="pointer-events-none absolute inset-0 z-[45] hidden"><i class="guide-ring"></i><p class="guide-tip" role="status"></p></div>');
  private ring = this.root.querySelector<HTMLElement>('.guide-ring')!;
  private tip = this.root.querySelector<HTMLElement>('.guide-tip')!;
  private step: Step | null = null;
  private key = '';

  /** `dock` is where a tip goes that points at nothing. `icon` tells whether an icon floats over a building. */
  constructor(private parent: HTMLElement, private view: CityView, private dock: () => DOMRect, private icon: (b: PlacedBuilding) => boolean) {
    parent.append(this.root);
  }

  show(step: Step | null): void {
    this.step = step;
    const key = step ? JSON.stringify([step.text, name(step.spot)]) : '';
    if (key === this.key) return;
    this.key = key;
    if (step?.spot) this.bringIntoView(step.spot);
  }

  /** Called every frame, because panels scroll and the city moves. */
  frame(): void {
    const area = this.step?.spot ? this.find(this.step.spot) : null;
    this.draw(this.step && (area || !this.step.spot) ? this.step.text : null, area);
  }

  /** Points at a place that is not part of the city or its panels. */
  at(tip: { text: string; x: number; y: number } | null): void {
    this.draw(tip?.text ?? null, tip && { x: tip.x - 26, y: tip.y - 20, w: 52, h: 40, round: true });
  }

  private draw(text: string | null, a: Area | null): void {
    this.root.classList.toggle('hidden', !text);
    if (!text) return;
    const words = say(text);
    if (this.tip.textContent !== words) this.tip.textContent = words;
    const W = window.innerWidth, H = window.innerHeight, w = this.tip.offsetWidth, h = this.tip.offsetHeight;
    const place = (x: number, y: number) => { this.tip.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; };
    this.ring.classList.toggle('hidden', !a);
    this.tip.dataset.side = '';
    if (!a) {
      const d = this.dock();
      return place(Math.max(EDGE, Math.min(W - w - EDGE, d.left)), d.bottom + 10);
    }
    Object.assign(this.ring.style, { transform: `translate(${a.x.toFixed(1)}px,${a.y.toFixed(1)}px)`, width: `${a.w}px`, height: `${a.h}px`, borderRadius: a.round ? '50%' : '12px' });
    const mid = a.x + a.w / 2;
    const x = Math.max(EDGE, Math.min(W - w - EDGE, mid - w / 2));
    // Below in dialogs and the quest panel, where the words that explain a button stand above it.
    const above = a.y - GAP - h >= EDGE && ((a.y > H * 0.45 && !a.below) || a.y + a.h + GAP + h > H - EDGE);
    this.tip.dataset.side = above ? 'above' : 'below';
    this.tip.style.setProperty('--at', `${Math.max(18, Math.min(w - 18, mid - x))}px`);
    place(x, above ? a.y - GAP - h : Math.min(H - h - EDGE, a.y + a.h + GAP));
  }

  // --- Finding things ----------------------------------------------------------------------

  private find(spot: Spot): Area | null {
    if ('act' in spot) {
      const c = this.control(spot);
      if (!c) return null;
      const other = spot.or && this.control({ act: spot.or });
      const r = [c, ...(other ? [other] : [])].map((n) => n.getBoundingClientRect());
      const x = Math.min(...r.map((q) => q.left)) - 4, y = Math.min(...r.map((q) => q.top)) - 4;
      return { x, y, w: Math.max(...r.map((q) => q.right)) + 4 - x, h: Math.max(...r.map((q) => q.bottom)) + 4 - y, below: !!c.closest('.modal-scrim, .quest') };
    }
    const p = this.project(spot);
    if (p.x < 0 || p.y < 0 || p.x > window.innerWidth || p.y > window.innerHeight) return null;
    // Floating icons stand on their point, so their middle is a little higher.
    return 'building' in spot && this.icon(spot.building) ? { x: p.x - 31, y: p.y - 55, w: 62, h: 62, round: true } : { x: p.x - 28, y: p.y - 21, w: 56, h: 42, round: true };
  }

  private control(spot: { act: string; arg?: string }): Element | undefined {
    const dialogs = this.parent.querySelectorAll('.modal-scrim:not(.hidden)');
    const within = dialogs[dialogs.length - 1] ?? this.parent;
    return [...within.querySelectorAll(`[data-act="${spot.act}"]${spot.arg === undefined ? '' : `[data-arg="${spot.arg}"]`}`)].find(onScreen);
  }

  private ground(spot: Exclude<Spot, { act: string }>): { x: number; y: number; z: number } {
    if ('building' in spot) {
      const a = this.view.anchorOf(spot.building);
      return this.icon(spot.building) ? a : { ...a, y: a.y * 0.35 };
    }
    const [x, y] = 'cell' in spot ? [spot.cell[0] + 0.5, spot.cell[1] + 0.5] : [(spot.plot[0] + 0.5) * PLOT, (spot.plot[1] + 0.5) * PLOT];
    return { x: x - GRID / 2, y: 'plot' in spot ? 0.7 : 0, z: y - GRID / 2 };
  }

  private project(spot: Exclude<Spot, { act: string }>): { x: number; y: number } {
    const g = this.ground(spot);
    return this.view.iso.project(g.x, g.y, g.z);
  }

  /** Once per step, so the player can still look elsewhere. */
  private bringIntoView(spot: Spot): void {
    if ('act' in spot) {
      this.control(spot)?.scrollIntoView({ block: 'nearest', inline: 'center' });
      return;
    }
    const p = this.project(spot);
    const top = Math.max(120, this.dock().bottom + 60);
    if (p.x < 50 || p.x > window.innerWidth - 50 || p.y < Math.min(top, window.innerHeight * 0.45) || p.y > window.innerHeight * 0.72) {
      const g = this.ground(spot);
      this.view.iso.focusOn(g.x, g.z);
    }
  }
}

function name(spot: Spot | null): unknown {
  return spot && 'building' in spot ? spot.building.id : spot;
}
