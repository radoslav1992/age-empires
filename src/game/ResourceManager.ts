import { BUILDINGS, ERAS, HAPPY_BONUS, HAPPY_THRESHOLD, RP_CAP, RP_REGEN_MS, TECHS, WONDER } from './data';
import type { EventBus } from './EventBus';
import type { RoadGraph } from './RoadGraph';
import type { Cost, GameState, Reward } from './types';

export class ResourceManager {
  constructor(private state: GameState, private bus: EventBus, private roads: RoadGraph) {}

  canAfford(cost: Cost): boolean {
    const s = this.state;
    return s.coins >= (cost.coins ?? 0) && s.supplies >= (cost.supplies ?? 0) && s.diamonds >= (cost.diamonds ?? 0);
  }

  spend(cost: Cost): boolean {
    if (!this.canAfford(cost)) {
      this.bus.emit('toast', { text: this.shortfall(cost), tone: 'bad' });
      return false;
    }
    this.state.coins -= cost.coins ?? 0;
    this.state.supplies -= cost.supplies ?? 0;
    this.state.diamonds -= cost.diamonds ?? 0;
    this.bus.emit('resources');
    return true;
  }

  shortfall(cost: Cost): string {
    const parts: string[] = [];
    for (const [key, label] of [['coins', 'gold'], ['supplies', 'supplies'], ['diamonds', 'diamonds']] as const) {
      const need = (cost[key] ?? 0) - this.state[key];
      if (need > 0) parts.push(`${Math.ceil(need)} more ${label}`);
    }
    return `You need ${parts.join(' and ')}`;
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

  /** Passive regeneration stops at the cap; earned points may exceed it. */
  regenerate(now: number): void {
    const s = this.state;
    if (s.rp >= RP_CAP) { s.rpAnchor = now; return; }
    const gained = Math.floor((now - s.rpAnchor) / RP_REGEN_MS);
    if (gained <= 0) return;
    s.rp = Math.min(RP_CAP, s.rp + gained);
    s.rpAnchor = s.rp >= RP_CAP ? now : s.rpAnchor + gained * RP_REGEN_MS;
    this.bus.emit('resources');
  }

  nextRpMs(now: number): number | null {
    return this.state.rp >= RP_CAP ? null : Math.max(0, RP_REGEN_MS - (now - this.state.rpAnchor));
  }

  population(): { total: number; used: number; free: number } {
    let total = ERAS[this.state.era].population;
    let used = 0;
    for (const b of this.state.buildings) {
      const p = BUILDINGS[b.def].population ?? 0;
      if (p > 0 && b.built) total += p;
      if (p < 0) used -= p;
    }
    return { total, used, free: total - used };
  }

  wonderLevel(): number {
    const w = this.state.buildings.find((b) => b.def === 'obelisk');
    return w && w.built && this.roads.isConnected(w) ? w.level : 0;
  }

  /** Percentage of residents' cultural demand that is met. */
  happiness(): number {
    let points = ERAS[this.state.era].happiness + this.wonderLevel() * WONDER.happinessPerLevel;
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

  multiplier(kind: 'coins' | 'supplies'): number {
    return 1 + (this.isEnthusiastic() ? HAPPY_BONUS : 0) + this.wonderLevel() * WONDER.bonusPerLevel + this.techBonus(kind);
  }
}
