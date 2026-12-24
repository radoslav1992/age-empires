import type { EventBus } from './EventBus';
import type { Era, GameState } from './types';

export class EraManager {
  constructor(private state: GameState, private bus: EventBus) {}

  advance(era: Era): void {
    if (era <= this.state.era) return;
    this.state.era = era;
    if (era === 1) this.state.stats.bronze = 1;
    this.bus.emit('era', era);
    this.bus.emit('resources');
  }
}
