import { later, t } from '../i18n';
import { BUILDINGS, CELLAR_ROUNDS, ERAS, HAPPY_BONUS, HAPPY_THRESHOLD, MAX_BANKED_CYCLES, RP_CAP, RP_REGEN_MS, TECHS, WONDER } from './data';
import type { EventBus } from './EventBus';
import { festivalNow } from './festivals';
import type { RoadGraph } from './RoadGraph';
import { findTreasure, shelfBonus, SPARE } from './treasures';
import type { Cost, GameState, Reward } from './types';

export class ResourceManager {
  constructor(private state: GameState, private bus: EventBus, private roads: RoadGraph) {}

  canAfford(cost: Cost): boolean {
    const s = this.state;
    return s.coins >= (cost.coins ?? 0) && s.supplies >= (cost.supplies ?? 0) && s.diamonds >= (cost.diamonds ?? 0) && s.rp >= (cost.rp ?? 0);
  }

  spend(cost: Cost): boolean {
    if (!this.canAfford(cost)) {
      this.bus.emit('toast', { text: this.shortfall(cost), tone: 'bad' });
      return false;
    }
    this.state.coins -= cost.coins ?? 0;
    this.state.supplies -= cost.supplies ?? 0;
    this.state.diamonds -= cost.diamonds ?? 0;
    this.state.rp -= cost.rp ?? 0;
    this.state.stats.points += cost.rp ?? 0;
    this.bus.emit('resources');
    return true;
  }

  shortfall(cost: Cost): string {
    const parts: string[] = [];
    for (const [key, text] of [['coins', later('{0} more gold')], ['supplies', later('{0} more supplies')], ['diamonds', later('{0} more diamonds')], ['rp', later('{0} more research points')]] as const) {
      const need = (cost[key] ?? 0) - this.state[key];
      if (need > 0) parts.push(t(text, Math.ceil(need)));
    }
    return t('You need {0}', parts.join(t(' and ')));
  }

  grant(reward: Reward): void {
    const s = this.state;
    s.coins += reward.coins ?? 0;
    s.supplies += reward.supplies ?? 0;
    s.diamonds += reward.diamonds ?? 0;
    s.expansionTokens += reward.expansion ?? 0;
    s.rp += reward.rp ?? 0;
    this.bus.emit('resources');
  }

  /** A find for the town's collection, or a few diamonds for one that is already there. */
  treasure(): void {
    const id = findTreasure(this.state);
    if (!id) this.grant(SPARE);
    this.bus.emit('treasure', id);
    this.bus.emit('resources');
  }

  /** Passive regeneration stops at the cap; earned points may exceed it. */
  regenerate(now: number): void {
    const s = this.state;
    const cap = this.rpCap(), ms = this.rpMs();
    if (s.rp >= cap) { s.rpAnchor = now; return; }
    const gained = Math.floor((now - s.rpAnchor) / ms);
    if (gained <= 0) return;
    s.rp = Math.min(cap, s.rp + gained);
    s.rpAnchor = s.rp >= cap ? now : s.rpAnchor + gained * ms;
    this.bus.emit('resources');
  }

  nextRpMs(now: number): number | null {
    return this.state.rp >= this.rpCap() ? null : Math.max(0, this.rpMs() - (now - this.state.rpAnchor));
  }

  rpCap(): number { return RP_CAP + this.wonderLevel('library') * WONDER.library.points + shelfBonus(this.state, 'store'); }
  private rpMs(): number { return Math.round(RP_REGEN_MS[this.state.era] / (1 + this.wonderLevel('library') * WONDER.library.speed)); }

  /** `workers` are the residents (`total`) and the travellers the cathedral brings. */
  population(): { total: number; workers: number; free: number } {
    let total = ERAS[this.state.era].population;
    let used = 0;
    for (const b of this.state.buildings) {
      let p = BUILDINGS[b.def].population ?? 0;
      // Homes keep their residents until the new one stands. New jobs are filled from the start, so nobody takes them.
      if (p < 0 && b.raising) p = Math.min(p, BUILDINGS[b.raising].population ?? 0);
      if (p > 0 && b.built) total += p;
      if (p < 0) used -= p;
    }
    const workers = total + this.wonderLevel('cathedral') * WONDER.cathedral.workers;
    return { total, workers, free: workers - used };
  }

  /** 0 while the wonder is missing, unfinished or without a road. */
  wonderLevel(id: string): number {
    const w = this.state.buildings.find((b) => b.def === id);
    return w && w.built && this.roads.isConnected(w) ? w.level : 0;
  }

  /** Percentage of residents' cultural demand that is met. */
  happiness(): number {
    let points = ERAS[this.state.era].happiness + this.wonderLevel('obelisk') * WONDER.obelisk.happiness;
    for (const b of this.state.buildings) {
      const h = BUILDINGS[b.def].happiness;
      if (h && b.built && this.roads.isConnected(b)) points += h;
    }
    return Math.min(200, Math.round((points / this.population().total) * 100));
  }

  isEnthusiastic(): boolean {
    return this.happiness() >= HAPPY_THRESHOLD;
  }

  techBonus(kind: 'coins' | 'supplies' | 'attack'): number {
    return TECHS.reduce((sum, t) => sum + (this.state.techs[t.id]?.done ? t.bonus?.[kind] ?? 0 : 0), 0);
  }

  attackBonus(): number {
    return this.techBonus('attack') + this.wonderLevel('arena') * WONDER.arena.attack + shelfBonus(this.state, 'attack') + (festivalNow(this.state)?.attack ?? 0);
  }

  /** Finished cycles a building can bank before it waits for a harvest. */
  bankedCycles(): number {
    return MAX_BANKED_CYCLES + this.wonderLevel('lighthouse') * WONDER.lighthouse.rounds + (this.state.comforts.includes('cellars') ? CELLAR_ROUNDS : 0);
  }

  multiplier(kind: 'coins' | 'supplies'): number {
    return 1 + (this.isEnthusiastic() ? HAPPY_BONUS : 0) + this.wonderLevel('obelisk') * WONDER.obelisk.income + this.techBonus(kind) + shelfBonus(this.state, kind) + (festivalNow(this.state)?.[kind] ?? 0);
  }
}
