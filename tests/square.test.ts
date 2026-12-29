import { beforeEach, describe, expect, it } from 'vitest';
import { digest } from '../src/game/actions';
import { CHAPTER_DIAMONDS, CHAPTERS } from '../src/game/Chronicle';
import { clock, DAY_MS, dayOf, weekOf } from '../src/game/clock';
import { ROUTES, TECHS } from '../src/game/data';
import { FESTIVALS, festivalOf } from '../src/game/festivals';
import { Game } from '../src/game/Game';
import { createNewState, upgradeState } from '../src/game/GameState';
import { orderDef, ORDERS, ORDERS_A_DAY, PRIZES } from '../src/game/Orders';
import { findTreasure, SEA_MINUTES, SHELVES, SPARE, TREASURES } from '../src/game/treasures';
import type { GameState } from '../src/game/types';

/** A Monday at noon. */
const START = Date.UTC(2026, 0, 5, 12);
const at = (state: GameState, t: number) => clock.at(t, () => new Game(state));
const tick = (g: Game, t: number) => clock.at(t, () => g.tick(t));

/** A city that has just reached the Bronze Age. */
function bronze(): { state: GameState; game: Game } {
  const state = createNewState(START);
  Object.assign(state, { coins: 1e6, supplies: 1e6, techs: Object.fromEntries(TECHS.filter((t) => t.era === 0).map((t) => [t.id, { rp: t.rp, done: t.id !== 'bronze' }])) });
  const game = at(state, START);
  expect(game.dispatch({ t: 'unlock', tech: 'bronze' }, START)).toBe(true);
  return { state, game };
}
const carryOut = (state: GameState, slot: number) => { const o = state.orders.list[slot]; state.stats[orderDef(o.kind).stat] = o.from + o.target; };

let state: GameState;
let game: Game;
beforeEach(() => { ({ state, game } = bronze()); });

describe('orders', () => {
  it('wait for the Bronze Age and hang there at once', () => {
    const young = createNewState(START), g = at(young, START);
    tick(g, START + 3 * DAY_MS);
    expect(young.orders).toMatchObject({ week: 0, list: [] });
    expect(g.dispatch({ t: 'order', n: 0 }, START + 3 * DAY_MS)).toBe(false);
    expect(state.orders.list.length).toBe(ORDERS_A_DAY);
    expect(new Set(state.orders.list.map((o) => o.kind)).size).toBe(ORDERS_A_DAY);
  });

  it('pay once, and only when they are done', () => {
    expect(game.dispatch({ t: 'order', n: 0 }, START)).toBe(false);
    carryOut(state, 0);
    const { coins, rp } = state;
    expect(game.dispatch({ t: 'order', n: 0 }, START)).toBe(true);
    expect(state.coins).toBeGreaterThan(coins);
    expect(state.rp).toBeGreaterThan(rp);
    expect(game.dispatch({ t: 'order', n: 0 }, START)).toBe(false);
    expect(state.stats.orders).toBe(1);
    expect(game.dispatch({ t: 'order', n: 7 }, START)).toBe(false);
  });

  it('change at midnight and count from there', () => {
    state.stats.collected = 500;
    const later = START + DAY_MS;
    tick(game, later);
    expect(state.orders.day).toBe(dayOf(later));
    for (const o of state.orders.list) expect(game.orders.progress(o), o.kind).toBe(0);
  });

  it('never ask for what a city cannot do', () => {
    for (let d = 0; d < 60; d++) { tick(game, START + d * DAY_MS); expect(state.orders.list.map((o) => o.kind)).not.toContain('sail'); expect(state.orders.list.map((o) => o.kind)).not.toContain('raid'); }
    state.harbour.level = 1;
    const seen = new Set<string>();
    for (let d = 60; d < 120; d++) { tick(game, START + d * DAY_MS); state.orders.list.forEach((o) => seen.add(o.kind)); }
    expect(seen).toContain('sail');
    expect(seen.size).toBe(ORDERS.length - 1);
  });

  it('are the same whether the game was open over midnight or not', () => {
    state.harbour.level = 1; state.harbour.ships = [null];
    game.dispatch({ t: 'sail', route: 'ports' }, START);
    const away = structuredClone(state), end = START + 9 * DAY_MS + 777;
    for (let t = START; t < end; t += 10 * 60_000) tick(game, t);
    tick(game, end);
    at(away, end);
    expect(digest(away)).toBe(digest(state));
  });
});

describe('festivals', () => {
  it('last from Monday to Sunday and take turns', () => {
    const week = weekOf(dayOf(START));
    expect(weekOf(dayOf(START - DAY_MS))).toBe(week - 1);
    expect(weekOf(dayOf(START + 6 * DAY_MS))).toBe(week);
    expect(new Set(FESTIVALS.map((_, i) => festivalOf(week + i).id)).size).toBe(FESTIVALS.length);
    expect(clock.at(START, () => game.orders.ends().week)).toBe(6.5 * DAY_MS);
  });

  it('do what they promise, and only for a week', () => {
    const start = (id: string) => { let t = START; while (festivalOf(weekOf(dayOf(t))).id !== id) t += 7 * DAY_MS; return t; };
    const compare = (id: string, of: (g: Game) => number) => {
      const t = start(id), g = at(structuredClone({ ...state, lastSeen: t }), t);
      return [clock.at(t, () => of(g)), clock.at(t + 7 * DAY_MS, () => of(g))];
    };
    const [feast, usual] = compare('harvest', (g) => g.resources.multiplier('coins'));
    expect(feast - usual).toBeCloseTo(0.1);
    const [strong, weak] = compare('tournament', (g) => g.resources.attackBonus());
    expect(strong - weak).toBeCloseTo(0.1);
    const [quick, slow] = compare('regatta', (g) => g.harbour.sailMs(ROUTES[1]));
    expect(quick / slow).toBeCloseTo(0.8);
    const [short, long] = compare('masons', (g) => g.buildings.workMs(60_000));
    expect(short / long).toBeCloseTo(0.5);
  });

  it('have prizes a player can reach without playing every day', () => {
    // Three orders on five days, and the first step of the deed.
    expect(PRIZES[3].at).toBeLessThanOrEqual(5 * 3 * 10 + 20);
    expect(PRIZES[4].at).toBeLessThanOrEqual(7 * 3 * 10 + 3 * 20);
  });

  it('hand out each prize once', () => {
    expect(game.dispatch({ t: 'prize', n: 0 }, START)).toBe(false);
    carryOut(state, 0); carryOut(state, 1);
    game.dispatch({ t: 'order', n: 0 }, START); game.dispatch({ t: 'order', n: 1 }, START);
    expect(game.orders.points()).toBeGreaterThanOrEqual(20);
    expect(game.dispatch({ t: 'prize', n: 0 }, START)).toBe(true);
    expect(game.dispatch({ t: 'prize', n: 0 }, START)).toBe(false);
    expect(game.dispatch({ t: 'prize', n: 9 }, START)).toBe(false);
  });

  it('keep prizes nobody picked up for the next visit', () => {
    state.orders.done = 12;
    const later = START + 20 * DAY_MS;
    tick(game, later);
    expect(state.orders).toMatchObject({ owed: [0, 1, 2], done: 0, taken: [] });
    const { rp } = state;
    expect(game.dispatch({ t: 'owed' }, later)).toBe(true);
    expect(state.rp).toBeGreaterThan(rp);
    expect(state.treasures.length).toBe(1);
    expect(game.dispatch({ t: 'owed' }, later)).toBe(false);
  });
});

describe('treasures', () => {
  it('are never found twice, and pay diamonds once all are there', () => {
    const { diamonds } = state;
    for (const _ of TREASURES) game.resources.treasure();
    expect(new Set(state.treasures).size).toBe(TREASURES.length);
    expect(state.diamonds).toBe(diamonds);
    game.resources.treasure();
    expect(state.treasures.length).toBe(TREASURES.length);
    expect(state.diamonds).toBe(diamonds + SPARE.diamonds!);
  });

  it('come in an order of their own in every city', () => {
    const order = (startedAt: number) => { const s = createNewState(START); s.buildings.find((b) => b.def === 'townhall')!.startedAt = startedAt; for (const _ of TREASURES) findTreasure(s); return s.treasures.join(); };
    expect(new Set([1, 2, 3, 4, 5].map(order)).size).toBeGreaterThan(3);
  });

  it('help the city only as a full shelf', () => {
    const before = clock.at(START, () => game.resources.multiplier('coins')), [a, b, c, d] = SHELVES[0].items.map((i) => i.id);
    state.treasures = [a, b, c];
    expect(clock.at(START, () => game.resources.multiplier('coins'))).toBe(before);
    state.treasures.push(d);
    expect(clock.at(START, () => game.resources.multiplier('coins'))).toBeCloseTo(before + SHELVES[0].bonus.coins!);
  });

  it('are brought up by sailors after a long time at sea', () => {
    state.harbour.level = 1; state.harbour.ships = [null];
    const ports = ROUTES[1], trips = Math.ceil((SEA_MINUTES * 60_000) / ports.ms);
    let t = START;
    for (let i = 1; i <= trips; i++) {
      expect(state.treasures.length).toBe(0);
      game.dispatch({ t: 'sail', route: 'ports' }, t);
      t += ports.ms;
      game.dispatch({ t: 'unload' }, t);
    }
    expect(state.treasures.length).toBe(1);
  });
});

describe('the chronicle', () => {
  it('pays for every step once, also when several were reached together', () => {
    const c = CHAPTERS.find((x) => x.id === 'harvests')!, { diamonds } = state;
    expect(game.dispatch({ t: 'chapter', id: 'harvests' }, START)).toBe(false);
    state.stats.collected = c.steps[1];
    expect(game.dispatch({ t: 'chapter', id: 'harvests' }, START)).toBe(true);
    expect(state.diamonds).toBe(diamonds + CHAPTER_DIAMONDS[0] + CHAPTER_DIAMONDS[1]);
    expect(game.dispatch({ t: 'chapter', id: 'harvests' }, START)).toBe(false);
    expect(game.dispatch({ t: 'chapter', id: 'nothing' }, START)).toBe(false);
  });

  it('does not pay again after a step was lost', () => {
    state.treasures = TREASURES.slice(0, 6).map((t) => t.id);
    game.dispatch({ t: 'chapter', id: 'treasures' }, START);
    state.treasures = [];
    expect(game.dispatch({ t: 'chapter', id: 'treasures' }, START)).toBe(false);
    state.treasures = TREASURES.slice(0, 6).map((t) => t.id);
    expect(game.dispatch({ t: 'chapter', id: 'treasures' }, START)).toBe(false);
  });

  it('has steps that grow', () => {
    for (const c of CHAPTERS) expect([...c.steps].sort((a, b) => a - b), c.id).toEqual(c.steps);
  });
});

describe('cities from before the town square', () => {
  const old = (change: object) => {
    const { orders: _, treasures: __, seaMinutes: ___, chronicle: ____, ...rest } = createNewState(START);
    return upgradeState({ ...rest, version: 5, ...change } as unknown as GameState);
  };

  it('can buy at least as much as before with their savings', () => {
    expect(old({ era: 0, coins: 900, supplies: 300 })).toMatchObject({ coins: 900, supplies: 300 });
    const s = old({ era: 2, coins: 50_000, supplies: 20_000, diamonds: 77 });
    expect(s.coins).toBeGreaterThan(50_000 * 6);
    expect(s.supplies).toBeGreaterThan(20_000 * 6);
    expect(s.diamonds).toBe(77);
    expect(upgradeState(structuredClone(s)), 'only once').toMatchObject({ coins: s.coins, supplies: s.supplies });
  });

  it('get orders at once, and the treasures of what they had won', () => {
    const s = old({ era: 2, conquered: ['reed', 'flint', 'copper', 'cedar', 'citadel'] });
    expect(s.orders.list.length).toBe(ORDERS_A_DAY);
    expect(s.treasures.length).toBe(2);
    expect(old({ era: 0 }).orders.list).toEqual([]);
    expect(digest(at(s, START).state)).toBe(digest(at(old({ era: 2, conquered: ['reed', 'flint', 'copper', 'cedar', 'citadel'] }), START).state));
  });
});
