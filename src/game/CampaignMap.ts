import { PROVINCES } from './data';
import type { EventBus } from './EventBus';
import type { ResourceManager } from './ResourceManager';
import type { GameState, ProvinceDef } from './types';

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
