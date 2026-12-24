import { BuildingManager, type Yield } from './BuildingManager';
import { CampaignMap } from './CampaignMap';
import { CityGrid } from './CityGrid';
import { COLLECT_ALL_COST, PREMIUM_PLOT_COST, THEMES } from './data';
import { EraManager } from './EraManager';
import { EventBus } from './EventBus';
import { plotKey } from './GameState';
import { QuestManager } from './QuestManager';
import { ResourceManager } from './ResourceManager';
import { RoadGraph } from './RoadGraph';
import { TechTree } from './TechTree';
import type { Cost, GameState } from './types';

export interface OfflineReport extends Yield { awayMs: number }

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
  readonly offline: OfflineReport | null;

  constructor(readonly state: GameState) {
    this.grid = new CityGrid(state);
    this.roads = new RoadGraph(state, this.grid);
    this.resources = new ResourceManager(state, this.bus, this.roads);
    this.buildings = new BuildingManager(state, this.bus, this.grid, this.roads, this.resources);
    this.eras = new EraManager(state, this.bus);
    this.tech = new TechTree(state, this.bus, this.resources, this.eras);
    this.campaign = new CampaignMap(state, this.bus, this.resources);
    this.quests = new QuestManager(state, this.bus, this.resources);
    this.offline = this.catchUp();
  }

  tick(now = Date.now()): void {
    this.buildings.tick(now);
    this.resources.regenerate(now);
    this.quests.check();
    this.state.lastSeen = now;
    this.bus.emit('tick', now);
  }

  /** Applies everything that happened while the game was closed. */
  private catchUp(): OfflineReport | null {
    const now = Date.now();
    const s = this.state;
    // A device clock set backwards must not freeze timers in the future.
    const clamp = (t: number) => Math.min(t, now);
    s.rpAnchor = clamp(s.rpAnchor);
    for (const b of s.buildings) if (b.anchor !== null) b.anchor = clamp(b.anchor);

    const before = this.totalPending(clamp(s.lastSeen));
    const awayMs = Math.max(0, now - s.lastSeen);
    this.buildings.tick(now);
    this.resources.regenerate(now);
    const after = this.totalPending(now);
    s.lastSeen = now;
    const report = { awayMs, coins: after.coins - before.coins, supplies: after.supplies - before.supplies };
    return awayMs > 60_000 && report.coins + report.supplies > 0 ? report : null;
  }

  totalPending(now = Date.now()): Yield {
    const sum = { coins: 0, supplies: 0 };
    for (const b of this.state.buildings) {
      const y = this.buildings.pendingYield(b, now);
      sum.coins += y.coins;
      sum.supplies += y.supplies;
    }
    return sum;
  }

  roadPlaced(): void {
    this.state.stats.roads++;
    this.bus.emit('quest');
  }

  collectAll(): number {
    const ready = this.buildings.ready();
    if (!ready.length) {
      this.bus.emit('toast', { text: 'Nothing is ready to harvest yet', tone: 'info' });
      return 0;
    }
    if (!this.resources.spend({ diamonds: COLLECT_ALL_COST })) return 0;
    ready.forEach((b) => this.buildings.collect(b));
    return ready.length;
  }

  expansionCost(): Cost {
    const n = this.state.coinExpansions + 1;
    return { coins: 400 * n * n, supplies: 200 * n * n };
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
