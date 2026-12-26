import { armyOf, BUILDINGS, PLOTS } from './data';
import type { GameState, PlacedBuilding } from './types';

export const SAVE_VERSION = 5;

/** The city starts with three by three plots. */
export const START_PLOTS = 9;

/** Days since 1970, in UTC, so the browser and the server agree on when a day starts. */
export const dayOf = (t: number) => Math.floor(t / 86_400_000);

export const plotKey = (px: number, py: number) => `${px},${py}`;

export function createNewState(now: number): GameState {
  const plots: string[] = [];
  const edge = (PLOTS - 3) / 2;
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) plots.push(plotKey(x + edge, y + edge));

  let id = 1;
  const make = (def: string, x: number, y: number, readyMs = 0): PlacedBuilding => ({
    id: id++, def, x, y, startedAt: now, finishAt: now, built: true,
    progress: readyMs, anchor: now, recipe: null, level: 1, queue: [], raising: null, turn: 0,
  });

  // A tiny Stone Age settlement: hall, a short path, one hut that is ready to harvest.
  const buildings = [make('townhall', 8, 7, 60_000), make('hut', 7, 11, 30_000)];
  for (const [x, y] of [[9, 10], [9, 11], [9, 12], [10, 12], [11, 12]]) buildings.push(make('road', x, y));

  return {
    version: SAVE_VERSION,
    coins: 500, supplies: 60, diamonds: 60, rp: 4, rpAnchor: now, era: 0,
    techs: {}, plots, expansionTokens: 0, coinExpansions: 0,
    buildings, nextId: id,
    army: armyOf(() => 0),
    conquered: [], battle: null, quest: 0, questFrom: 0,
    stats: { huts: 0, roads: 0, collected: 0, workshops: 0, productions: 0, culture: 0, techs: 0, trained: 0, conquered: 0, bronze: 0, raids: 0, hurried: 0, voyages: 0 },
    themes: { owned: ['classic', 'valley'], townhall: 'classic', biome: 'valley' },
    // The first gift waits for the second day, so it is a reason to come back.
    daily: { day: dayOf(now), streak: 0 },
    harbour: { level: 0, startedAt: 0, finishAt: null, ships: [] },
    lastSeen: now,
  };
}

/** Version 1 asked for huts and a road before the first harvest, and had no quest about land. */
const questFromV1 = (n: number) => [1, 2, 3][n] ?? (n < 10 ? n : n + 1);

/** Version 2 had no quests about diamonds or about any wonder but the obelisk. Those in the decrees go to the new last quest. */
const questFromV2 = (n: number) => Math.min(36, n + Number(n > 10) + Number(n > 20) + Number(n > 26) + Number(n > 27));

/** Version 4 had no quests about the harbour. Those in the decrees go to the new last quest. */
const questFromV4 = (n: number) => Math.min(53, n + 2 * Number(n > 16) + Number(n > 31) + Number(n > 41));

/** Fills in fields added since the city was stored and drops buildings that no longer exist. */
export function upgradeState(data: GameState): GameState {
  if (!Array.isArray(data.buildings) || !data.buildings.some((b) => b.def === 'townhall')) throw new Error('Stored city is damaged');
  const base = createNewState(data.lastSeen);
  let { quest } = data;
  if (data.version < 2) quest = questFromV1(quest);
  if (data.version < 3) quest = questFromV2(quest);
  // Version 3 ended before the Renaissance. Players in the decrees go to its first quest.
  if (data.version < 4) quest = Math.min(37, quest);
  if (data.version < 5) quest = questFromV4(quest);
  return {
    ...base, ...data,
    version: SAVE_VERSION,
    quest,
    buildings: data.buildings.filter((b) => BUILDINGS[b.def]).map((b) => ({ ...b, raising: b.raising ?? null, turn: b.turn ?? 0 })),
    army: { ...base.army, ...data.army },
    battle: data.battle && { ...data.battle, army: { ...base.army, ...data.battle.army } },
    stats: { ...base.stats, ...data.stats },
    themes: { ...base.themes, ...data.themes },
    daily: { ...base.daily, ...data.daily },
  };
}
