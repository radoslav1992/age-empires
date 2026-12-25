import { clock } from './clock';
import { DAILY_GIFTS, DAILY_SCALE } from './data';
import type { EventBus } from './EventBus';
import { dayOf } from './GameState';
import type { ResourceManager } from './ResourceManager';
import type { GameState, Reward } from './types';

/** One gift per calendar day (UTC). Seven days in a row fill a week, and a missed day starts again at the first gift. */
export class DailyGift {
  constructor(private state: GameState, private bus: EventBus, private resources: ResourceManager) {}

  isReady(now = clock.now()): boolean { return dayOf(now) > this.state.daily.day; }

  /** Place in the week, 0 to 6, of the gift that is ready now or was collected last. */
  step(now = clock.now()): number {
    const { day, streak } = this.state.daily;
    const today = dayOf(now);
    const count = today === day + 1 ? streak + 1 : today > day ? 1 : streak;
    return Math.max(0, count - 1) % DAILY_GIFTS.length;
  }

  gifts(): Reward[] {
    const k = DAILY_SCALE[this.state.era];
    return DAILY_GIFTS.map((g) => ({ ...g, ...(g.coins ? { coins: g.coins * k } : {}), ...(g.supplies ? { supplies: g.supplies * k } : {}) }));
  }

  claim(): boolean {
    const now = clock.now();
    if (!this.isReady(now)) return false;
    const reward = this.gifts()[this.step(now)];
    const today = dayOf(now);
    this.state.daily = { day: today, streak: today === this.state.daily.day + 1 ? this.state.daily.streak + 1 : 1 };
    this.resources.grant(reward);
    this.bus.emit('reward', reward);
    return true;
  }
}
