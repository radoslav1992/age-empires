import { clock, dayOf, weekOf } from './clock';
import type { Era, GameState, StatKey } from './types';

/** A quarter of what the later ages need is plenty in the Bronze Age, so goals are given for each age from the Bronze Age on. */
export type ByAge<T> = [bronze: T, iron: T, renaissance: T];
export const forAge = <T,>(list: ByAge<T>, era: Era): T => list[Math.max(0, era - 1)];

export interface FestivalDef {
  id: string;
  name: string;
  blurb: string;
  /** What everyone enjoys while it lasts. */
  perk: string;
  coins?: number;
  supplies?: number;
  attack?: number;
  /** Part of the usual time that a voyage or building work takes. */
  sailing?: number;
  building?: number;
  /** Extra research points for every order. */
  points?: number;
  /** The deed of the week, counted from Monday, in three stages. */
  stat: StatKey;
  deed: string;
  stages: ByAge<[number, number, number]>;
}

/** One festival a week, from Monday to Sunday (UTC), the same for every city. */
export const FESTIVALS: FestivalDef[] = [
  { id: 'harvest', name: 'Harvest Feast', blurb: 'Long tables in every street, and nobody counts the loaves.', perk: 'Homes pay 10% more gold', coins: 0.1, stat: 'collected', deed: 'Collect from buildings', stages: [[40, 90, 160], [60, 140, 240], [60, 140, 240]] },
  { id: 'fair', name: 'Smiths’ Fair', blurb: 'Hammers from dawn to dusk. The loudest forge wins a pig.', perk: 'Workshops make 10% more supplies', supplies: 0.1, stat: 'goods', deed: 'Bring in supplies', stages: [[20000, 60000, 130000], [150000, 400000, 800000], [500000, 1300000, 2500000]] },
  { id: 'regatta', name: 'Regatta', blurb: 'Every hull is painted, and some of the paint is dry.', perk: 'Ships are home in four fifths of the time', sailing: 0.8, stat: 'voyages', deed: 'Send ships to sea', stages: [[4, 9, 15], [6, 14, 24], [6, 16, 30]] },
  { id: 'tournament', name: 'Tournament', blurb: 'Blunted swords, sharp tongues and a crowd that takes sides.', perk: 'All units hit 10% harder', attack: 0.1, stat: 'trained', deed: 'Train units', stages: [[8, 18, 30], [10, 22, 40], [10, 22, 40]] },
  { id: 'masons', name: 'Masons’ Week', blurb: 'The guild has sworn an oath: no lunch until the roof is on.', perk: 'Building and upgrading take half the time', building: 0.5, stat: 'works', deed: 'Build or upgrade', stages: [[5, 11, 18], [4, 9, 15], [3, 7, 12]] },
  { id: 'lanterns', name: 'Night of Lanterns', blurb: 'The scholars read aloud on the steps until the oil runs out.', perk: 'Every order brings 1 more research point', points: 1, stat: 'points', deed: 'Spend research points', stages: [[40, 90, 160], [60, 130, 220], [60, 130, 220]] },
];

export const festivalOf = (week: number): FestivalDef => FESTIVALS[week % FESTIVALS.length];

/** The festival under way in a city, or null before the Bronze Age, when nobody has the time. */
export const festivalNow = (state: GameState, now = clock.now()): FestivalDef | null => (state.era ? festivalOf(weekOf(dayOf(now))) : null);
