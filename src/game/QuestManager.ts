import { QUESTS } from './data';
import type { EventBus } from './EventBus';
import type { ResourceManager } from './ResourceManager';
import type { GameState, QuestDef } from './types';

export class QuestManager {
  private announced = -1;

  constructor(private state: GameState, private bus: EventBus, private resources: ResourceManager) {}

  current(): QuestDef | null {
    return QUESTS[this.state.quest] ?? null;
  }

  progress(): number {
    const q = this.current();
    return q ? Math.min(q.target, this.state.stats[q.stat]) : 0;
  }

  isReady(): boolean {
    const q = this.current();
    return !!q && this.progress() >= q.target;
  }

  /** Emits once when the active quest becomes claimable. */
  check(): void {
    if (this.isReady() && this.announced !== this.state.quest) {
      this.announced = this.state.quest;
      this.bus.emit('questReady');
    }
  }

  claim(): boolean {
    const q = this.current();
    if (!q || !this.isReady()) return false;
    this.state.quest++;
    this.resources.grant(q.reward);
    this.bus.emit('reward', q.reward);
    this.bus.emit('quest');
    return true;
  }
}
