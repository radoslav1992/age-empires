import type { CityView } from '../game/CityView';
import { clock } from '../game/clock';
import { BUILDINGS, UNITS } from '../game/data';
import type { Game } from '../game/Game';
import type { PlacedBuilding } from '../game/types';
import { el, fmt, fmtTime } from './dom';
import { icons } from './icons';

type Kind = 'coins' | 'supplies' | 'warn' | 'idle' | 'timer';
interface Marker { node: HTMLElement; kind: Kind; b: PlacedBuilding; x: number; y: number }

/** HTML icons that follow buildings in the 3D scene. */
export class WorldOverlay {
  readonly root = el('<div class="absolute inset-0" aria-hidden="true"></div>');
  private markers = new Map<number, Marker>();

  constructor(parent: HTMLElement, private game: Game, private view: CityView) {
    parent.append(this.root);
    game.bus.on('building:collected', ({ building, coins, supplies }) => {
      if (coins) this.float(building, `+${fmt(coins)}${icons.coins}`);
      if (supplies) this.float(building, `+${fmt(supplies)}${icons.supplies}`);
      this.sync(clock.now());
    });
  }

  private kindOf(b: PlacedBuilding, now: number): Kind | null {
    if (b.def === 'road') return null;
    if (!b.built) return 'timer';
    if (this.game.buildings.readyCycles(b, now)) return BUILDINGS[b.def].supplyMult ? 'supplies' : 'coins';
    if (!this.game.roads.isConnected(b)) return 'warn';
    if (BUILDINGS[b.def].supplyMult && b.recipe === null) return 'idle';
    if (b.queue.length || b.raising) return 'timer';
    return null;
  }

  sync(now: number): void {
    const seen = new Set<number>();
    for (const b of this.game.state.buildings) {
      const kind = this.kindOf(b, now);
      if (!kind) continue;
      seen.add(b.id);
      let m = this.markers.get(b.id);
      if (m && m.kind !== kind) { m.node.remove(); m = undefined; }
      if (!m) {
        const inner =
          kind === 'timer' ? '<div class="timer"><span></span><div class="bar mt-0.5 h-1.5"><i></i></div></div>'
          : kind === 'warn' ? `<div class="bubble">${icons.noroad}</div>`
          : kind === 'idle' ? `<div class="bubble">${icons.build}</div>`
          : `<div class="bubble">${icons[kind]}</div>`;
        m = { node: el(`<div class="marker ${kind === 'coins' || kind === 'supplies' ? 'ready' : kind}">${inner}</div>`), kind, b, x: 0, y: 0 };
        this.markers.set(b.id, m);
        this.root.append(m.node);
      }
      if (kind === 'timer') {
        const [unit] = b.queue;
        const end = unit ? unit.finishAt : b.finishAt;
        const total = unit ? UNITS[unit.unit].trainMs : b.finishAt - b.startedAt;
        m.node.querySelector('span')!.textContent = fmtTime(end - now);
        m.node.querySelector<HTMLElement>('i')!.style.transform = `scaleX(${Math.min(1, Math.max(0, 1 - (end - now) / total))})`;
      }
    }
    for (const [id, m] of this.markers) if (!seen.has(id)) { m.node.remove(); this.markers.delete(id); }
  }

  frame(): void {
    const scale = Math.min(1.1, Math.max(0.62, this.view.iso.pixelsPerUnit / 62));
    for (const m of this.markers.values()) {
      const a = this.view.anchorOf(m.b);
      const p = this.view.iso.project(a.x, a.y, a.z);
      m.x = p.x; m.y = p.y;
      m.node.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) scale(${scale.toFixed(3)})`;
    }
  }

  has(b: PlacedBuilding): boolean { return this.markers.has(b.id); }

  /** The building whose icon covers the point. */
  hit = (x: number, y: number): PlacedBuilding | null => {
    for (const m of this.markers.values()) {
      if (Math.hypot(m.x - x, m.y - 24 - y) < 30) return m.b;
    }
    return null;
  };

  setVisible(v: boolean): void { this.root.classList.toggle('hidden', !v); }

  private float(b: PlacedBuilding, html: string): void {
    const a = this.view.anchorOf(b);
    const p = this.view.iso.project(a.x, a.y, a.z);
    const n = el(`<div class="floater" style="transform:translate(${p.x - 26}px,${p.y - 34}px)">${html}</div>`);
    this.root.append(n);
    n.addEventListener('animationend', () => n.remove());
  }
}
