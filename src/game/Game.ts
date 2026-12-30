import { t } from '../i18n';
import { applyAction, type Action } from './actions';
import { clock } from './clock';
import { BuildingManager, type Yield } from './BuildingManager';
import { CampaignMap } from './CampaignMap';
import { Chronicle } from './Chronicle';
import { CityGrid } from './CityGrid';
import { COLLECT_ALL_COST, COMFORTS, PREMIUM_PLOT_COST, THEMES, type ThemeDef } from './data';
import { DailyGift } from './DailyGift';
import { EraManager } from './EraManager';
import { EventBus } from './EventBus';
import { plotKey } from './GameState';
import { Harbour } from './Harbour';
import { Orders, rollOrders } from './Orders';
import { QuestManager } from './QuestManager';
import { ResourceManager } from './ResourceManager';
import { RoadGraph } from './RoadGraph';
import { TechTree } from './TechTree';
import type { Cost, GameState, Looks, PlacedBuilding } from './types';

/** `raised` lists the wonders that gained a level, `ships` counts those that came home. */
export interface OfflineReport extends Yield { awayMs: number; raised: PlacedBuilding[]; ships: number }

/** Wires the rule modules together. Contains no rendering or DOM code. */
export class Game {
  readonly bus = new EventBus();
  readonly grid: CityGrid;
  readonly roads: RoadGraph;
  readonly resources: ResourceManager;
  readonly buildings: BuildingManager;
  readonly eras: EraManager;
  readonly tech: TechTree;
  readonly campaign: CampaignMap;
  readonly quests: QuestManager;
  readonly daily: DailyGift;
  readonly harbour: Harbour;
  readonly orders: Orders;
  readonly chronicle: Chronicle;
  readonly offline: OfflineReport | null;
  /** A look the player is trying on. Only this screen shows it, and the city itself does not know. */
  trial: ThemeDef | null = null;

  constructor(readonly state: GameState) {
    this.grid = new CityGrid(state);
    this.roads = new RoadGraph(state, this.grid);
    this.resources = new ResourceManager(state, this.bus, this.roads);
    this.buildings = new BuildingManager(state, this.bus, this.grid, this.roads, this.resources);
    this.eras = new EraManager(state, this.bus);
    this.tech = new TechTree(state, this.bus, this.resources, this.eras);
    this.campaign = new CampaignMap(state, this.bus, this.resources);
    this.quests = new QuestManager(state, this.bus, this.resources);
    this.daily = new DailyGift(state, this.bus, this.resources);
    this.harbour = new Harbour(state, this.bus, this.resources);
    this.orders = new Orders(state, this.bus, this.resources);
    this.chronicle = new Chronicle(state, this.bus, this.resources);
    this.offline = this.catchUp();
  }

  tick(now = clock.now()): void {
    this.advance(Math.max(now, this.state.lastSeen));
    this.quests.check();
    this.orders.check();
    this.bus.emit('tick', now);
  }

  /** Brings timers up to `now`. One long step gives the same city as many short ones. */
  private advance(now: number): void {
    // New orders count from what the city had at midnight, whenever it is looked at next.
    const midnight = this.orders.due(now);
    if (midnight !== null) {
      this.pass(Math.max(midnight, this.state.lastSeen));
      rollOrders(this.state, midnight);
      this.bus.emit('resources');
    }
    this.pass(now);
  }

  private pass(now: number): void {
    // The Great Library changes how fast points arrive, so they are counted up to the moment it was done.
    for (let t = this.buildings.nextWonder(now); t !== null; t = this.buildings.nextWonder(now)) {
      t = Math.max(t, this.state.lastSeen);
      this.resources.regenerate(t);
      this.buildings.tick(t);
    }
    this.buildings.tick(now);
    this.harbour.tick(now);
    this.resources.regenerate(now);
    this.state.lastSeen = now;
  }

  /**
   * The only way the UI changes a city. The browser and the server both run it: the browser for an instant
   * response, the server for the result that counts.
   */
  dispatch(action: Action, at = Math.max(clock.now(), this.state.lastSeen)): boolean {
    return clock.at(at, () => {
      this.advance(at);
      const ok = applyAction(this, action);
      if (ok) this.bus.emit('action', { at, action });
      return ok;
    });
  }

  /** Replaces the city with the server's version, touching only what differs so the 3D view stays intact. */
  adopt(next: GameState): void {
    const s = this.state;
    const { era, plots, themes } = s, harbour = JSON.stringify(s.harbour);
    const gone = new Map(s.buildings.map((b) => [b.id, b]));
    const added: PlacedBuilding[] = [], moved: PlacedBuilding[] = [], rebuilt: PlacedBuilding[] = [];
    const buildings = next.buildings.map((n) => {
      const b = gone.get(n.id);
      if (!b || b.def !== n.def) { added.push(n); return n; }
      gone.delete(n.id);
      if (b.x !== n.x || b.y !== n.y || b.turn !== n.turn) moved.push(b);
      if (b.built !== n.built || b.level !== n.level || b.raising !== n.raising) rebuilt.push(b);
      return Object.assign(b, n);
    });
    Object.assign(s, next, { buildings });
    this.grid.rebuild();
    this.roads.recompute();
    gone.forEach((b) => this.bus.emit('building:removed', b));
    added.forEach((b) => this.bus.emit('building:added', b));
    moved.forEach((b) => this.bus.emit('building:moved', b));
    rebuilt.forEach((b) => this.bus.emit('building:completed', b));
    this.bus.emit('network');
    if (plots.join() !== s.plots.join()) this.bus.emit('plots', s.plots.at(-1)!);
    if (JSON.stringify(themes) !== JSON.stringify(s.themes)) this.bus.emit('theme');
    if (era !== s.era) this.bus.emit('era', s.era);
    if (harbour !== JSON.stringify(s.harbour)) this.bus.emit('harbour');
    this.bus.emit('resources');
  }

  /** Applies everything that happened while the game was closed. */
  private catchUp(): OfflineReport | null {
    const now = clock.now();
    const s = this.state;
    // A device clock set backwards must not freeze timers in the future.
    const clamp = (t: number) => Math.min(t, now);
    s.rpAnchor = clamp(s.rpAnchor);
    for (const b of s.buildings) if (b.anchor !== null) b.anchor = clamp(b.anchor);

    const before = this.totalPending(clamp(s.lastSeen)), sailing = s.harbour.ships.length - this.harbour.idle() - this.harbour.home(clamp(s.lastSeen)).length;
    const awayMs = Math.max(0, now - s.lastSeen);
    const rising = s.buildings.filter((b) => b.raising === b.def);
    s.lastSeen = clamp(s.lastSeen);
    this.advance(now);
    const after = this.totalPending(now);
    const report = { awayMs, coins: after.coins - before.coins, supplies: after.supplies - before.supplies, raised: rising.filter((b) => !b.raising), ships: 0 };
    report.ships = sailing - (s.harbour.ships.length - this.harbour.idle() - this.harbour.home(now).length);
    return awayMs > 60_000 && report.coins + report.supplies + report.raised.length + report.ships > 0 ? report : null;
  }

  totalPending(now = clock.now()): Yield {
    const sum = { coins: 0, supplies: 0 };
    for (const b of this.state.buildings) {
      const y = this.buildings.pendingYield(b, now);
      sum.coins += y.coins;
      sum.supplies += y.supplies;
    }
    return sum;
  }

  place(def: string, x: number, y: number, turn = 0): boolean {
    if (!this.buildings.place(def, x, y, turn)) return false;
    if (def === 'road') this.state.stats.roads++;
    return true;
  }

  collectAll(): boolean {
    const ready = this.buildings.ready();
    if (!ready.length) {
      this.bus.emit('toast', { text: t('Nothing is ready to harvest yet'), tone: 'info' });
      return false;
    }
    if (!this.resources.spend({ diamonds: this.collectAllCost() })) return false;
    ready.forEach((b) => this.buildings.collect(b));
    this.harbour.unload();
    return true;
  }

  /** The Town Steward does it for nothing. */
  collectAllCost(): number { return this.state.comforts.includes('steward') ? 0 : COLLECT_ALL_COST; }

  expansionCost(): Cost {
    const n = this.state.coinExpansions + 1;
    return { coins: 500 * n ** 3, supplies: 250 * n ** 3 };
  }

  /** Unlock a 4x4 plot with a free expansion, gold and supplies, or diamonds. */
  expand(px: number, py: number, method: 'token' | 'coins' | 'diamonds'): boolean {
    if (!this.grid.canExpand(px, py)) return false;
    if (method === 'token') {
      if (this.state.expansionTokens < 1) return false;
      this.state.expansionTokens--;
    } else if (method === 'coins') {
      if (!this.resources.spend(this.expansionCost())) return false;
      this.state.coinExpansions++;
    } else if (!this.resources.spend({ diamonds: PREMIUM_PLOT_COST })) return false;
    this.state.plots.push(plotKey(px, py));
    this.bus.emit('plots', plotKey(px, py));
    this.bus.emit('resources');
    return true;
  }

  /** What the city looks like on this screen: its own looks, and the one being tried on. */
  looks(): Looks { return this.trial ? { ...this.state.themes, [this.trial.slot]: this.trial.id } : this.state.themes; }

  tryOn(id: string | null): void {
    const theme = THEMES.find((t) => t.id === id) ?? null;
    if (theme === this.trial) return;
    this.trial = theme;
    this.bus.emit('theme');
  }

  buyComfort(id: string): boolean {
    const comfort = Object.values(COMFORTS).find((c) => c.id === id);
    if (!comfort || this.state.comforts.includes(id) || !this.resources.spend({ diamonds: comfort.diamonds })) return false;
    this.state.comforts.push(id);
    this.bus.emit('resources');
    return true;
  }

  /** Buys the theme if needed, then applies it. */
  applyTheme(id: string): boolean {
    const theme = THEMES.find((t) => t.id === id);
    if (!theme) return false;
    if (!this.state.themes.owned.includes(id)) {
      if (!this.resources.spend({ diamonds: theme.diamonds })) return false;
      this.state.themes.owned.push(id);
    }
    this.state.themes[theme.slot] = id;
    this.bus.emit('theme');
    this.bus.emit('resources');
    return true;
  }
}
