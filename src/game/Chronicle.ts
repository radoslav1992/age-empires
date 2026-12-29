import { BUILDINGS, TECHS, WONDER, BUILDING_LIST, PROVINCES } from './data';
import type { EventBus } from './EventBus';
import type { ResourceManager } from './ResourceManager';
import { TREASURES } from './treasures';
import type { GameState, StatKey } from './types';

const WONDERS = BUILDING_LIST.filter((b) => b.category === 'wonder').length * WONDER.maxLevel;

export interface ChapterDef {
  id: string;
  title: string;
  /** What is counted. */
  what: string;
  stat: StatKey | 'residents' | 'sectors' | 'wonders' | 'treasures';
  steps: [number, number, number, number, number];
}

/** Diamonds for each of the five steps of a chapter. */
export const CHAPTER_DIAMONDS = [5, 10, 15, 25, 40];
export const RANKS = ['Clay', 'Bronze', 'Iron', 'Silver', 'Marble'];

/** The long story of the city. Most of the last steps take months. */
export const CHAPTERS: ChapterDef[] = [
  { id: 'gifts', title: 'Faithful mayor', what: 'daily gifts collected', stat: 'gifts', steps: [3, 10, 30, 75, 150] },
  { id: 'harvests', title: 'Open hands', what: 'harvests', stat: 'collected', steps: [100, 500, 2000, 6000, 15000] },
  { id: 'gold', title: 'The treasury', what: 'gold brought in', stat: 'gold', steps: [10_000, 250_000, 5_000_000, 40_000_000, 250_000_000] },
  { id: 'goods', title: 'Full barns', what: 'supplies brought in', stat: 'goods', steps: [5_000, 150_000, 3_000_000, 25_000_000, 150_000_000] },
  { id: 'residents', title: 'A growing town', what: 'residents', stat: 'residents', steps: [100, 300, 700, 1200, 1700] },
  { id: 'techs', title: 'The learned city', what: 'technologies', stat: 'techs', steps: [5, 12, 18, 23, TECHS.length] },
  { id: 'sectors', title: 'Beyond the valley', what: 'sectors', stat: 'sectors', steps: [2, 5, 10, 15, PROVINCES.length] },
  { id: 'wonders', title: 'Reaching for the sky', what: 'levels of wonders', stat: 'wonders', steps: [1, 8, 20, 35, WONDERS] },
  { id: 'won', title: 'Victories', what: 'battles won', stat: 'won', steps: [3, 10, 30, 80, 200] },
  { id: 'trained', title: 'The long parade', what: 'units trained', stat: 'trained', steps: [10, 50, 150, 400, 1000] },
  { id: 'voyages', title: 'Seven seas', what: 'voyages', stat: 'voyages', steps: [5, 25, 100, 300, 800] },
  { id: 'orders', title: 'As good as your word', what: 'orders carried out', stat: 'orders', steps: [5, 30, 100, 250, 600] },
  { id: 'festivals', title: 'Life of the feast', what: 'festivals with every prize', stat: 'festivals', steps: [1, 4, 10, 20, 40] },
  { id: 'treasures', title: 'The collector', what: 'treasures', stat: 'treasures', steps: [1, 6, 12, 18, TREASURES.length] },
];

/** Goals that never run out for weeks, each with five steps that pay diamonds. */
export class Chronicle {
  constructor(private state: GameState, private bus: EventBus, private resources: ResourceManager) {}

  count(c: ChapterDef): number {
    const { state, resources } = this;
    switch (c.stat) {
      case 'residents': return resources.population().total;
      case 'sectors': return state.conquered.length;
      case 'wonders': return state.buildings.reduce((n, b) => n + (BUILDINGS[b.def].category === 'wonder' && b.built ? b.level : 0), 0);
      case 'treasures': return state.treasures.length;
      default: return state.stats[c.stat];
    }
  }

  /** Steps whose diamonds have been collected. */
  taken(c: ChapterDef): number { return this.state.chronicle[c.id] ?? 0; }

  /** Diamonds waiting for the steps reached since the last visit. */
  waiting(c: ChapterDef): number {
    const n = this.count(c);
    return c.steps.reduce((sum, at, i) => sum + (i >= this.taken(c) && n >= at ? CHAPTER_DIAMONDS[i] : 0), 0);
  }

  hasWaiting(): boolean { return CHAPTERS.some((c) => this.waiting(c) > 0); }

  claim(id: string): boolean {
    const c = CHAPTERS.find((x) => x.id === id);
    const diamonds = c ? this.waiting(c) : 0;
    if (!c || !diamonds) return false;
    this.state.chronicle[c.id] = Math.max(this.taken(c), c.steps.filter((at) => this.count(c) >= at).length);
    this.resources.grant({ diamonds });
    this.bus.emit('reward', { diamonds });
    return true;
  }
}
