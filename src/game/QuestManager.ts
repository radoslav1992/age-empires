import { BUILDINGS, decree, FIRST_STEPS, QUESTS } from './data';
import { START_PLOTS } from './GameState';
import type { EventBus } from './EventBus';
import type { ResourceManager } from './ResourceManager';
import type { GameState, QuestDef, UnitId } from './types';

export class QuestManager {
  private announced = -1;

  constructor(private state: GameState, private bus: EventBus, private resources: ResourceManager) {}

  current(): QuestDef {
    return QUESTS[this.state.quest] ?? decree(this.state.quest - QUESTS.length);
  }

  /** Still being shown around. */
  isIntro(): boolean {
    return this.state.quest < FIRST_STEPS;
  }

  progress(): number {
    const q = this.current();
    return Math.min(q.target, this.measure(q) - (q.fresh ? this.state.questFrom : 0));
  }

  isReady(): boolean {
    return this.progress() >= this.current().target;
  }

  private measure(q: QuestDef): number {
    const { state, resources } = this;
    switch (q.stat) {
      case 'built': return state.buildings.filter((b) => b.built && b.def === q.of).length;
      case 'army': return state.army[q.of as UnitId];
      case 'tech': return state.techs[q.of!]?.done ? 1 : 0;
      case 'province': return state.conquered.includes(q.of!) ? 1 : 0;
      case 'wonder': return resources.wonderLevel(q.of ?? 'obelisk');
      case 'wonders': return state.buildings.reduce((n, b) => n + (BUILDINGS[b.def].category === 'wonder' ? resources.wonderLevel(b.def) : 0), 0);
      case 'population': return resources.population().total;
      case 'happiness': return resources.happiness();
      case 'harbour': return state.harbour.level;
      case 'treasures': return state.treasures.length;
      case 'land': return state.plots.length - START_PLOTS;
      default: return state.stats[q.stat];
    }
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
    if (!this.isReady()) return false;
    this.state.quest++;
    const next = this.current();
    this.state.questFrom = next.fresh ? this.measure(next) : 0;
    this.resources.grant(q.reward);
    this.bus.emit('reward', q.reward);
    this.bus.emit('quest');
    return true;
  }
}
