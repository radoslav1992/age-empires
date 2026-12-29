import { TECHS } from './data';
import type { EraManager } from './EraManager';
import type { EventBus } from './EventBus';
import type { ResourceManager } from './ResourceManager';
import type { GameState, TechDef } from './types';

export type TechStatus = 'done' | 'available' | 'funded' | 'locked';

export class TechTree {
  constructor(private state: GameState, private bus: EventBus, private resources: ResourceManager, private eras: EraManager) {}

  invested(t: TechDef): number {
    return this.state.techs[t.id]?.rp ?? 0;
  }

  status(t: TechDef): TechStatus {
    if (this.state.techs[t.id]?.done) return 'done';
    if (!t.requires.every((r) => this.state.techs[r]?.done)) return 'locked';
    return this.invested(t) >= t.rp ? 'funded' : 'available';
  }

  /** Put as many research points as possible into a technology. */
  invest(t: TechDef): boolean {
    if (this.status(t) !== 'available') return false;
    const amount = Math.min(this.state.rp, t.rp - this.invested(t));
    if (amount <= 0) {
      this.bus.emit('toast', { text: 'No research points left. They arrive with time', tone: 'bad' });
      return false;
    }
    this.state.rp -= amount;
    this.state.stats.points += amount;
    this.state.techs[t.id] = { rp: this.invested(t) + amount, done: false };
    this.bus.emit('resources');
    this.bus.emit('tech', t.id);
    return true;
  }

  unlock(t: TechDef): boolean {
    if (this.status(t) !== 'funded' || !this.resources.spend(t.cost)) return false;
    this.state.techs[t.id].done = true;
    this.state.stats.techs++;
    if (t.expansion) this.resources.grant({ expansion: t.expansion });
    this.bus.emit('tech', t.id);
    if (t.advanceTo) this.eras.advance(t.advanceTo);
    this.bus.emit('resources');
    return true;
  }

  hasActionable(): boolean {
    return TECHS.some((t) => {
      const s = this.status(t);
      return (s === 'available' && this.state.rp > 0) || (s === 'funded' && this.resources.canAfford(t.cost));
    });
  }
}
