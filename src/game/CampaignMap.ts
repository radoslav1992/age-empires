import { ARMY_LIMIT, PROVINCES, RAIDERS, raiders, UNIT_IDS } from './data';
import type { EventBus } from './EventBus';
import type { ResourceManager } from './ResourceManager';
import { RAIDS_FOR_TREASURE } from './treasures';
import type { Army, GameState, ProvinceDef, Reward } from './types';

export type ProvinceStatus = 'conquered' | 'open' | 'era-locked' | 'locked';

export class CampaignMap {
  constructor(private state: GameState, private bus: EventBus, private resources: ResourceManager) {}

  province(id: string): ProvinceDef | undefined {
    return id === RAIDERS ? raiders(this.state.stats.raids, this.state.era) : PROVINCES.find((p) => p.id === id);
  }

  status(p: ProvinceDef): ProvinceStatus {
    if (this.state.conquered.includes(p.id)) return 'conquered';
    if (!p.requires.every((r) => this.state.conquered.includes(r))) return 'locked';
    return p.era > this.state.era ? 'era-locked' : 'open';
  }

  negotiate(p: ProvinceDef): boolean {
    if (this.status(p) !== 'open' || !this.resources.spend(p.negotiate)) return false;
    this.conquer(p);
    return true;
  }

  /** Opens a battle. Only the server calls this, because it chooses the seed. */
  begin(p: ProvinceDef, army: Army, seed: number): boolean {
    const size = UNIT_IDS.reduce((n, u) => n + army[u], 0);
    if (this.state.battle || this.status(p) !== 'open' || size < 1 || size > ARMY_LIMIT) return false;
    if (UNIT_IDS.some((u) => army[u] > this.state.army[u])) return false;
    this.state.battle = { province: p.id, army, seed, bonus: this.resources.attackBonus() };
    return true;
  }

  /** Returns the reward it paid out, or null if the province was already taken. */
  conquer(p: ProvinceDef): Reward | null {
    if (this.status(p) !== 'open') return null;
    if (p.id === RAIDERS) this.state.stats.raids++;
    else {
      this.state.conquered.push(p.id);
      this.state.stats.conquered++;
    }
    this.resources.grant(p.reward);
    this.bus.emit('conquered', p.id);
    if (p.id === RAIDERS ? this.state.stats.raids % RAIDS_FOR_TREASURE === 0 : p.treasure) this.resources.treasure();
    return p.reward;
  }

  hasOpenSector(): boolean {
    return PROVINCES.some((p) => this.status(p) === 'open');
  }
}
