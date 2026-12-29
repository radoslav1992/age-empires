import { clock } from './clock';
import { HARBOUR, ROUTES, SEA_SCALE, type RouteDef } from './data';
import type { EventBus } from './EventBus';
import { festivalNow } from './festivals';
import type { ResourceManager } from './ResourceManager';
import { SEA_MINUTES, shelfSailing } from './treasures';
import type { Cost, GameState, Voyage } from './types';

/** The quay by the river mouth. Every level adds a berth with a ship, and ships earn while the player is away. */
export class Harbour {
  constructor(private state: GameState, private bus: EventBus, private resources: ResourceManager) {}

  /** Price, age and time of the next level, or null at the last one. */
  next(): (typeof HARBOUR)[number] | null { return HARBOUR[this.state.harbour.level] ?? null; }

  canBuild(): boolean {
    const step = this.next();
    return !!step && this.state.harbour.finishAt === null && this.state.era >= step.era;
  }

  /** Starts work on the next level. Ships come and go meanwhile. */
  build(): boolean {
    const step = this.next();
    if (!step || !this.canBuild() || !this.resources.spend(step.cost)) return false;
    const now = clock.now();
    Object.assign(this.state.harbour, { startedAt: now, finishAt: now + step.ms });
    this.bus.emit('harbour');
    return true;
  }

  tick(now: number): void {
    const h = this.state.harbour;
    if (h.finishAt === null || h.finishAt > now) return;
    h.finishAt = null;
    h.level++;
    h.ships.push(null);
    this.bus.emit('harbour');
    this.bus.emit('harbour:built');
  }

  /** What a route costs and brings in the city's age. Research points are worth the same in every age. */
  terms(r: RouteDef): { cost: Cost; cargo: Cost } {
    const k = SEA_SCALE[this.state.era];
    const scale = (c: Cost): Cost => ({ ...(c.coins ? { coins: c.coins * k } : {}), ...(c.supplies ? { supplies: c.supplies * k } : {}), ...(c.rp ? { rp: c.rp } : {}) });
    return { cost: scale(r.cost), cargo: scale(r.cargo) };
  }

  /** How long the way out and back takes, with the wind of the week. */
  sailMs(r: RouteDef): number { return Math.round(r.ms * (festivalNow(this.state)?.sailing ?? 1) * shelfSailing(this.state)); }

  /** Ships in port with nothing to do. */
  idle(): number { return this.state.harbour.ships.filter((v) => !v).length; }

  isHome(v: Voyage | null, now = clock.now()): boolean { return !!v && v.finishAt <= now; }

  /** Voyages that are back and not unloaded yet. */
  home(now = clock.now()): Voyage[] { return this.state.harbour.ships.filter((v): v is Voyage => this.isHome(v, now)); }

  /** Sends out the first ship in port. The cargo is agreed at departure, so a new age in between changes nothing. */
  sail(route: string): boolean {
    const r = ROUTES.find((x) => x.id === route), { ships } = this.state.harbour;
    const berth = ships.indexOf(null);
    if (!r || berth < 0 || this.state.era < r.era) return false;
    const { cost, cargo } = this.terms(r);
    if (!this.resources.spend(cost)) return false;
    const now = clock.now();
    ships[berth] = { route: r.id, startedAt: now, finishAt: now + this.sailMs(r), cargo };
    this.state.stats.voyages++;
    this.bus.emit('harbour');
    return true;
  }

  /** Brings everything ashore that ships have carried home. */
  unload(): boolean {
    const now = clock.now(), { ships } = this.state.harbour;
    const landed: { berth: number; cargo: Cost }[] = [];
    let minutes = 0;
    ships.forEach((v, berth) => {
      if (!v || !this.isHome(v, now)) return;
      ships[berth] = null;
      landed.push({ berth, cargo: v.cargo });
      minutes += Math.round((ROUTES.find((r) => r.id === v.route)?.ms ?? 0) / 60_000);
    });
    if (!landed.length) return false;
    for (const { cargo } of landed) {
      this.resources.grant(cargo);
      this.state.stats.gold += cargo.coins ?? 0;
      this.state.stats.goods += cargo.supplies ?? 0;
    }
    this.bus.emit('harbour');
    this.bus.emit('cargo', landed);
    // Sailors bring up something old now and then.
    this.state.seaMinutes += minutes;
    if (this.state.seaMinutes >= SEA_MINUTES) { this.state.seaMinutes -= SEA_MINUTES; this.resources.treasure(); }
    return true;
  }
}
