import { BUILDINGS, ERAS } from './data';
import type { GameState } from './types';

export const POINTS = { tech: 50, sector: 100, wonder: 100, harbour: 50, treasure: 25 };

/** Points for the rankings. Only what has been built up counts, so spending gold never costs any. */
export function cityScore(s: GameState): number {
  let points = ERAS[s.era].population + s.conquered.length * POINTS.sector + Object.values(s.techs).filter((t) => t.done).length * POINTS.tech + s.harbour.level * POINTS.harbour + s.treasures.length * POINTS.treasure;
  for (const b of s.buildings) {
    const def = BUILDINGS[b.def];
    if (!b.built || !def) continue;
    if (def.category === 'wonder') points += b.level * POINTS.wonder;
    points += Math.max(0, def.population ?? 0);
  }
  return points;
}
