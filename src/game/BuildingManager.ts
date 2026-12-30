import { t } from '../i18n';
import { clock } from './clock';
import { BUILDINGS, ERAS, GRID, LONG_QUEUE, QUEUE_LIMIT, SUPPLY_RECIPES, TOWNHALL_CYCLE_MS, UNITS, WONDER, wonderStep } from './data';
import { footprint, type CityGrid } from './CityGrid';
import type { EventBus } from './EventBus';
import { festivalNow } from './festivals';
import type { ResourceManager } from './ResourceManager';
import type { RoadGraph } from './RoadGraph';
import type { BuildingDef, Cost, GameState, PlacedBuilding, UnitId } from './types';

export interface Yield { coins: number; supplies: number }
export interface Upgrade { def: BuildingDef; level: number; cost: Cost; ms: number }

/** One diamond per started half minute. After ten minutes a diamond buys five minutes, and after two hours a quarter of an hour. */
export const instantCost = (ms: number) => {
  const min = ms / 60_000;
  return Math.max(1, Math.ceil(2 * Math.min(10, min) + Math.max(0, Math.min(120, min) - 10) / 5 + Math.max(0, min - 120) / 15));
};

export class BuildingManager {
  constructor(
    private state: GameState,
    private bus: EventBus,
    private grid: CityGrid,
    private roads: RoadGraph,
    private resources: ResourceManager,
  ) {}

  isUnlocked(def: BuildingDef): boolean {
    return !!def.premium || (def.era <= this.state.era && (!def.tech || !!this.state.techs[def.tech]?.done) && (!def.province || this.state.conquered.includes(def.province)));
  }

  /** How long work takes. Masons' Week halves it. */
  workMs(ms: number): number { return Math.round(ms * (festivalNow(this.state)?.building ?? 1)); }

  /** Reason the building cannot be started right now, or null if it can. */
  blocker(def: BuildingDef): string | null {
    if (!this.isUnlocked(def)) return t('Not unlocked yet');
    if (def.unique && this.state.buildings.some((b) => b.def === def.id)) return t('You already have one');
    if ((def.population ?? 0) < 0 && this.resources.population().free < -def.population!) return t('Needs {0} free workers', -def.population!);
    if (!this.resources.canAfford(def.cost)) return this.resources.shortfall(def.cost);
    return null;
  }

  place(id: string, x: number, y: number, turn = 0): PlacedBuilding | null {
    const def = BUILDINGS[id];
    if (!def) return null;
    const why = this.blocker(def);
    if (why) { this.bus.emit('toast', { text: why, tone: 'bad' }); return null; }
    if (!this.grid.canPlace(def, x, y, turn)) { this.bus.emit('toast', { text: t('Something is in the way'), tone: 'bad' }); return null; }
    if (!this.resources.spend(def.cost)) return null;
    const now = clock.now();
    const b: PlacedBuilding = {
      id: this.state.nextId++, def: id, x, y, startedAt: now, finishAt: now + this.workMs(def.buildMs),
      built: def.buildMs === 0, progress: 0, anchor: null, recipe: null, level: 1, queue: [], raising: null, turn,
    };
    this.state.buildings.push(b);
    if (def.category !== 'road') this.state.stats.works++;
    this.grid.occupy(b);
    this.refreshNetwork();
    this.bus.emit('building:added', b);
    this.bus.emit('resources');
    return b;
  }

  move(b: PlacedBuilding, x: number, y: number, turn = b.turn): boolean {
    if (!this.grid.canPlace(BUILDINGS[b.def], x, y, turn, b.id)) return false;
    this.grid.vacate(b);
    b.x = x; b.y = y; b.turn = turn;
    this.grid.occupy(b);
    this.refreshNetwork();
    this.bus.emit('building:moved', b);
    this.bus.emit('resources');
    return true;
  }

  refund(b: PlacedBuilding): Cost {
    const c = BUILDINGS[b.def].cost;
    return { coins: Math.floor((c.coins ?? 0) / 2), supplies: Math.floor((c.supplies ?? 0) / 2) };
  }

  sell(b: PlacedBuilding): boolean {
    const def = BUILDINGS[b.def];
    if (def.category === 'townhall' || def.category === 'wonder') return false;
    if (b.raising) { this.bus.emit('toast', { text: t('Wait until the work here is done'), tone: 'bad' }); return false; }
    if ((def.population ?? 0) > 0 && b.built && this.resources.population().free < def.population!) {
      this.bus.emit('toast', { text: t('Residents here still work in your city. Build more homes first'), tone: 'bad' });
      return false;
    }
    this.state.buildings.splice(this.state.buildings.indexOf(b), 1);
    this.grid.vacate(b);
    this.resources.grant(this.refund(b));
    this.refreshNetwork();
    this.bus.emit('building:removed', b);
    this.bus.emit('resources');
    return true;
  }

  // --- Production -----------------------------------------------------------

  cycle(b: PlacedBuilding): { ms: number; coins: number; supplies: number } | null {
    const def = BUILDINGS[b.def];
    if (def.category === 'townhall') return { ms: TOWNHALL_CYCLE_MS, coins: ERAS[this.state.era].coins, supplies: 0 };
    if (def.coins) return { ms: def.coins.ms, coins: def.coins.amount * (def.premium ? 1 + this.state.era : 1), supplies: 0 };
    if (def.supplyMult && b.recipe !== null) {
      const r = SUPPLY_RECIPES[b.recipe];
      return { ms: r.ms, coins: 0, supplies: Math.round(r.amount * def.supplyMult) };
    }
    return null;
  }

  private accrued(b: PlacedBuilding, now: number): number {
    return b.progress + (b.anchor === null ? 0 : Math.max(0, now - b.anchor));
  }

  readyCycles(b: PlacedBuilding, now = clock.now()): number {
    const c = b.built ? this.cycle(b) : null;
    return c ? Math.min(this.resources.bankedCycles(), Math.floor(this.accrued(b, now) / c.ms)) : 0;
  }

  /** Time left on the current cycle. */
  remaining(b: PlacedBuilding, now = clock.now()): number {
    const c = this.cycle(b);
    return c ? c.ms - (this.accrued(b, now) % c.ms) : 0;
  }

  pendingYield(b: PlacedBuilding, now = clock.now()): Yield {
    const n = this.readyCycles(b, now);
    const c = this.cycle(b);
    if (!n || !c) return { coins: 0, supplies: 0 };
    return {
      coins: Math.round(c.coins * n * this.resources.multiplier('coins')),
      supplies: Math.round(c.supplies * n * this.resources.multiplier('supplies')),
    };
  }

  collect(b: PlacedBuilding): Yield | null {
    const now = clock.now();
    const n = this.readyCycles(b, now);
    if (!n) return null;
    const got = this.pendingYield(b, now);
    b.progress = n >= this.resources.bankedCycles() ? 0 : this.accrued(b, now) - n * this.cycle(b)!.ms;
    if (b.anchor !== null) b.anchor = now;
    this.state.coins += got.coins;
    this.state.supplies += got.supplies;
    this.state.stats.collected++;
    this.state.stats.gold += got.coins;
    this.state.stats.goods += got.supplies;
    this.bus.emit('building:collected', { building: b, ...got });
    this.bus.emit('resources');
    return got;
  }

  ready(): PlacedBuilding[] {
    const now = clock.now();
    return this.state.buildings.filter((b) => this.readyCycles(b, now) > 0);
  }

  setRecipe(b: PlacedBuilding, recipe: number): boolean {
    if (!BUILDINGS[b.def].supplyMult || !SUPPLY_RECIPES[recipe]) return false;
    if (!b.built || !this.roads.isConnected(b)) {
      this.bus.emit('toast', { text: t('Connect this building to the Town Hall first'), tone: 'bad' });
      return false;
    }
    if (this.readyCycles(b)) this.collect(b);
    b.recipe = recipe;
    b.progress = 0;
    b.anchor = clock.now();
    this.state.stats.productions++;
    this.bus.emit('building:changed', b);
    this.bus.emit('resources');
    return true;
  }

  // --- Training -------------------------------------------------------------

  unitUnlocked(unit: UnitId): boolean {
    const u = UNITS[unit];
    return u.era <= this.state.era && (!u.tech || !!this.state.techs[u.tech]?.done);
  }

  /** How many recruits a building takes in a row. */
  queueLimit(): number { return this.state.comforts.includes('drill') ? LONG_QUEUE : QUEUE_LIMIT; }

  train(b: PlacedBuilding, unit: UnitId): boolean {
    if (!b.built || !BUILDINGS[b.def].trains?.includes(unit) || !this.unitUnlocked(unit)) return false;
    if (!this.roads.isConnected(b)) {
      this.bus.emit('toast', { text: t('Connect this building to the Town Hall first'), tone: 'bad' });
      return false;
    }
    if (b.queue.length >= this.queueLimit()) {
      this.bus.emit('toast', { text: t('The queue holds {0} units', this.queueLimit()), tone: 'bad' });
      return false;
    }
    if (!this.resources.spend(UNITS[unit].cost)) return false;
    const start = Math.max(clock.now(), b.queue.at(-1)?.finishAt ?? 0);
    b.queue.push({ unit, finishAt: start + UNITS[unit].trainMs });
    this.bus.emit('building:changed', b);
    return true;
  }

  // --- Diamonds -------------------------------------------------------------

  /** What "Instant finish" would complete on this building, if anything. */
  finishable(b: PlacedBuilding, now = clock.now()): { label: string; cost: number } | null {
    if (!b.built || b.raising) return { label: t('Finish building'), cost: instantCost(b.finishAt - now) };
    if (b.queue.length) return { label: t('Finish training'), cost: instantCost(b.queue.at(-1)!.finishAt - now) };
    if (BUILDINGS[b.def].supplyMult && b.recipe !== null && b.anchor !== null && !this.readyCycles(b, now)) {
      return { label: t('Finish batch'), cost: instantCost(this.remaining(b, now)) };
    }
    return null;
  }

  finishNow(b: PlacedBuilding): boolean {
    const now = clock.now();
    const f = this.finishable(b, now);
    if (!f || !this.resources.spend({ diamonds: f.cost })) return false;
    this.state.stats.hurried++;
    if (!b.built || b.raising) b.finishAt = now;
    else if (b.queue.length) b.queue.forEach((q) => (q.finishAt = now));
    else b.progress += this.remaining(b, now);
    this.tick(now);
    this.bus.emit('building:changed', b);
    return true;
  }

  // --- Upgrades -------------------------------------------------------------

  /** The next level of a wonder, or the best building you can put in this one's place without clearing the ground. */
  upgradeOf(b: PlacedBuilding): Upgrade | null {
    const def = BUILDINGS[b.def];
    if (!b.built || b.raising) return null;
    if (def.category === 'wonder') return this.wonderUp(b);
    let best: BuildingDef | null = null;
    for (let d = def; d.next; ) { d = BUILDINGS[d.next]; if (this.isUnlocked(d)) best = d; }
    if (!best) return null;
    // The same as selling the old one and building anew.
    const back = this.refund(b);
    return { def: best, level: 1, cost: { coins: best.cost.coins! - back.coins!, supplies: best.cost.supplies! - back.supplies! }, ms: this.workMs(best.buildMs) };
  }

  private wonderUp(b: PlacedBuilding): Upgrade | null {
    if (b.level >= WONDER.maxLevel) return null;
    const { cost, ms } = wonderStep(b.def, b.level + 1);
    return { def: BUILDINGS[b.def], level: b.level + 1, cost, ms: this.workMs(ms) };
  }

  /** The building goes on working until the new one is ready. */
  upgrade(b: PlacedBuilding): boolean {
    const up = this.upgradeOf(b);
    if (!up) return false;
    const jobs = (BUILDINGS[b.def].population ?? 0) - (up.def.population ?? 0);
    if (jobs > 0 && this.resources.population().free < jobs) {
      this.bus.emit('toast', { text: t('Needs {0} more free workers', jobs), tone: 'bad' });
      return false;
    }
    if (!this.resources.spend(up.cost)) return false;
    if (this.readyCycles(b)) this.collect(b);
    this.state.stats.works++;
    b.raising = up.def.id;
    b.startedAt = clock.now();
    b.finishAt = b.startedAt + up.ms;
    this.bus.emit('building:raising', b);
    this.bus.emit('resources');
    return true;
  }

  /** When the next wonder is done, if that is no later than `now`. */
  nextWonder(now: number): number | null {
    let first: number | null = null;
    for (const b of this.state.buildings) {
      if ((!b.built || b.raising) && b.finishAt <= now && BUILDINGS[b.def].category === 'wonder') first = Math.min(first ?? now, b.finishAt);
    }
    return first;
  }

  // --- Time -----------------------------------------------------------------

  tick(now: number): void {
    for (const b of this.state.buildings) {
      if (!b.built && now >= b.finishAt) {
        b.built = true;
        this.syncAnchor(b, b.finishAt);
        const cat = BUILDINGS[b.def].category;
        if (b.def === 'hut') this.state.stats.huts++;
        if (b.def === 'workshop') this.state.stats.workshops++;
        if (cat === 'culture') this.state.stats.culture++;
        this.bus.emit('building:completed', b);
        this.bus.emit('resources');
      }
      if (b.raising && now >= b.finishAt) {
        if (b.raising === b.def) b.level++; else b.def = b.raising;
        b.raising = null;
        this.syncAnchor(b, b.finishAt);
        this.bus.emit('building:completed', b);
        this.bus.emit('resources');
      }
      let trained = false;
      while (b.queue.length && now >= b.queue[0].finishAt) {
        this.state.army[b.queue.shift()!.unit]++;
        this.state.stats.trained++;
        trained = true;
      }
      if (trained) {
        this.bus.emit('army');
        this.bus.emit('building:changed', b);
      }
    }
  }

  /** Runs production only while a finished building is linked to the Town Hall. */
  private syncAnchor(b: PlacedBuilding, now: number): void {
    const running = b.built && b.def !== 'road' && this.roads.isConnected(b) && this.cycle(b) !== null;
    if (running && b.anchor === null) b.anchor = now;
    if (!running && b.anchor !== null) {
      b.progress = this.accrued(b, now);
      b.anchor = null;
    }
  }

  refreshNetwork(): void {
    this.roads.recompute();
    const now = clock.now();
    for (const b of this.state.buildings) this.syncAnchor(b, now);
    this.bus.emit('network');
  }

  static center(b: { x: number; y: number; turn: number }, def: BuildingDef): { x: number; z: number } {
    const { w, h } = footprint(def, b.turn);
    return { x: b.x + w / 2 - GRID / 2, z: b.y + h / 2 - GRID / 2 };
  }
}
