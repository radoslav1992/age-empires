import type { CityView } from '../game/CityView';
import { clock } from '../game/clock';
import { BUILDINGS, UNITS } from '../game/data';
import type { Game } from '../game/Game';
import type { PlacedBuilding } from '../game/types';
import { costHtml, el, fmt, fmtTime } from './dom';
import { icons } from './icons';

type Kind = 'coins' | 'supplies' | 'warn' | 'idle' | 'port' | 'timer';
/** An icon above a building, or above a berth in the harbour if that is a number. */
interface Marker { node: HTMLElement; kind: Kind; of: PlacedBuilding | number; x: number; y: number }

const BUBBLE: Record<Exclude<Kind, 'timer'>, keyof typeof icons> = { coins: 'coins', supplies: 'supplies', warn: 'noroad', idle: 'build', port: 'ship' };

/** HTML icons that follow buildings and ships in the 3D scene. */
export class WorldOverlay {
  readonly root = el('<div class="absolute inset-0" aria-hidden="true"></div>');
  private markers = new Map<string, Marker>();

  constructor(parent: HTMLElement, private game: Game, private view: CityView) {
    parent.append(this.root);
    game.bus.on('building:collected', ({ building, coins, supplies }) => {
      if (coins) this.float(view.anchorOf(building), `+${fmt(coins)}${icons.coins}`);
      if (supplies) this.float(view.anchorOf(building), `+${fmt(supplies)}${icons.supplies}`);
      this.sync(clock.now());
    });
    game.bus.on('cargo', (landed) => {
      for (const { berth, cargo } of landed) this.float(view.berthAnchor(berth), costHtml(cargo));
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
    const seen = new Set<string>();
    for (const b of this.game.state.buildings) {
      const kind = this.kindOf(b, now);
      if (!kind) continue;
      const [unit] = b.queue;
      const end = unit ? unit.finishAt : b.finishAt;
      this.mark(seen, `b${b.id}`, b, kind, end - now, unit ? UNITS[unit.unit].trainMs : b.finishAt - b.startedAt);
    }
    this.berths(seen, now);
    for (const [id, m] of this.markers) if (!seen.has(id)) { m.node.remove(); this.markers.delete(id); }
  }

  /** Ships that are at sea, back with cargo or waiting for orders, and building work. */
  private berths(seen: Set<string>, now: number): void {
    const { harbour, era } = this.game.state;
    harbour.ships.forEach((v, i) => {
      if (!v) this.mark(seen, `h${i}`, i, 'port');
      else if (v.finishAt > now) this.mark(seen, `h${i}`, i, 'timer', v.finishAt - now, v.finishAt - v.startedAt);
      else this.mark(seen, `h${i}`, i, v.cargo.coins ? 'coins' : 'supplies');
    });
    if (harbour.finishAt !== null) this.mark(seen, `h${harbour.level}`, harbour.level, 'timer', harbour.finishAt - now, harbour.finishAt - harbour.startedAt);
    else if (!harbour.level && era) this.mark(seen, 'h0', 0, 'port');
  }

  /** Shows an icon, or a countdown with `left` of `total` milliseconds to go. */
  private mark(seen: Set<string>, id: string, of: PlacedBuilding | number, kind: Kind, left = 0, total = 1): void {
    seen.add(id);
    let m = this.markers.get(id);
    if (m && m.kind !== kind) { m.node.remove(); m = undefined; }
    if (!m) {
      const inner = kind === 'timer' ? '<div class="timer"><span></span><div class="bar mt-0.5 h-1.5"><i></i></div></div>' : `<div class="bubble">${icons[BUBBLE[kind]]}</div>`;
      m = { node: el(`<div class="marker ${kind === 'coins' || kind === 'supplies' ? 'ready' : kind === 'port' ? 'idle' : kind}">${inner}</div>`), kind, of, x: 0, y: 0 };
      this.markers.set(id, m);
      this.root.append(m.node);
    }
    if (kind !== 'timer') return;
    m.node.querySelector('span')!.textContent = fmtTime(left);
    m.node.querySelector<HTMLElement>('i')!.style.transform = `scaleX(${Math.min(1, Math.max(0, 1 - left / total))})`;
  }

  frame(): void {
    const scale = Math.min(1.1, Math.max(0.62, this.view.iso.pixelsPerUnit / 62));
    for (const m of this.markers.values()) {
      const a = typeof m.of === 'number' ? this.view.berthAnchor(m.of) : this.view.anchorOf(m.of);
      const p = this.view.iso.project(a.x, a.y, a.z);
      m.x = p.x; m.y = p.y;
      m.node.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) scale(${scale.toFixed(3)})`;
    }
  }

  has(b: PlacedBuilding): boolean { return this.markers.has(`b${b.id}`); }

  /** The building whose icon covers the point. */
  hit = (x: number, y: number): PlacedBuilding | null => {
    for (const { of } of this.under(x, y)) if (typeof of !== 'number') return of;
    return null;
  };

  /** The berth whose icon covers the point. */
  hitBerth = (x: number, y: number): number | null => {
    for (const { of } of this.under(x, y)) if (typeof of === 'number') return of;
    return null;
  };

  private under(x: number, y: number): Marker[] { return [...this.markers.values()].filter((m) => Math.hypot(m.x - x, m.y - 24 - y) < 30); }

  setVisible(v: boolean): void { this.root.classList.toggle('hidden', !v); }

  private float(at: { x: number; y: number; z: number }, html: string): void {
    const p = this.view.iso.project(at.x, at.y, at.z);
    const n = el(`<div class="floater" style="transform:translate(${p.x - 26}px,${p.y - 34}px)">${html}</div>`);
    this.root.append(n);
    n.addEventListener('animationend', () => n.remove());
  }
}
