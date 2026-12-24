import { ARMY_LIMIT, PROVINCES, UNIT_IDS } from './data';
import type { EventBus } from './EventBus';
import type { ResourceManager } from './ResourceManager';
import type { Army, GameState, ProvinceDef } from './types';

export type ProvinceStatus = 'conquered' | 'open' | 'era-locked' | 'locked';

export class CampaignMap {
  constructor(private state: GameState, private bus: EventBus, private resources: ResourceManager) {}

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
    this.state.battle = { province: p.id, army, seed, bonus: this.resources.techBonus('attack') };
    return true;
  }

  conquer(p: ProvinceDef): void {
    if (this.status(p) !== 'open') return;
    this.state.conquered.push(p.id);
    this.state.stats.conquered++;
    this.resources.grant(p.reward);
    this.bus.emit('conquered', p.id);
  }

  hasOpenSector(): boolean {
    return PROVINCES.some((p) => this.status(p) === 'open');
  }
}
