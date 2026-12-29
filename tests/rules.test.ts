import { beforeEach, describe, expect, it } from 'vitest';
import { digest, type Action } from '../src/game/actions';
import { clock } from '../src/game/clock';
import { BUILDING_LIST, BUILDINGS, CELLAR_ROUNDS, COMFORTS, DAILY_GIFTS, ERAS, HAPPY_THRESHOLD, HARBOUR, LONG_QUEUE, MAX_BANKED_CYCLES, PLAIN_LOOKS, PROVINCES, QUESTS, raiders, ROUTES, RP_REGEN_MS, TECHS, THEMES, UNIT_IDS, UNITS, WONDER, wonderStep } from '../src/game/data';
import { Game } from '../src/game/Game';
import { createNewState, upgradeState } from '../src/game/GameState';
import { cityScore } from '../src/game/score';
import type { GameState, PlacedBuilding } from '../src/game/types';
import { publicCity, visitorState } from '../src/services/share';

const START = Date.UTC(2026, 0, 5, 12);
const DAY = 86_400_000;
const MINUTE = 60_000;
const at = (state: GameState, t: number) => clock.at(t, () => new Game(state));

let state: GameState;
let game: Game;
beforeEach(() => { state = createNewState(START); game = at(state, START); });

describe('building', () => {
  it('takes the price and refuses what cannot be paid', () => {
    expect(game.dispatch({ t: 'place', def: 'hut', x: 4, y: 4 }, START)).toBe(true);
    expect(state.coins).toBe(440);
    state.coins = 10;
    expect(game.dispatch({ t: 'place', def: 'hut', x: 4, y: 6 }, START)).toBe(false);
    expect(state.coins).toBe(10);
  });

  it('refuses occupied cells, land that is not owned and buildings of a later age', () => {
    const before = digest(state);
    for (const [def, x, y] of [['hut', 8, 7], ['hut', 0, 0], ['hut', 19, 19], ['villa', 4, 4], ['townhall', 4, 4], ['nothing', 4, 4]] as const) {
      expect(game.dispatch({ t: 'place', def, x, y }, START), `${def} at ${x},${y}`).toBe(false);
    }
    expect(digest(state)).toBe(before);
  });

  it('produces only while a road leads to the Town Hall', () => {
    const hut = state.buildings.find((b) => b.def === 'hut')!;
    expect(game.dispatch({ t: 'collect', id: hut.id }, START)).toBe(true);
    for (const b of state.buildings.filter((x) => x.def === 'road')) game.dispatch({ t: 'sell', id: b.id }, START);
    expect(game.dispatch({ t: 'collect', id: hut.id }, START + 10 * MINUTE)).toBe(false);
  });
});

/** A city of the last age that can pay for anything. */
function rich(): { state: GameState; game: Game; put(def: string, x: number, y: number, more?: Partial<PlacedBuilding>): PlacedBuilding } {
  const s = createNewState(START);
  Object.assign(s, { era: 3, coins: 1e8, supplies: 1e8, diamonds: 5000, rp: 10, conquered: PROVINCES.map((p) => p.id), techs: Object.fromEntries(TECHS.map((t) => [t.id, { rp: t.rp, done: true }])) });
  // One long road through the starting land.
  s.buildings = s.buildings.filter((b) => b.def === 'townhall');
  const hall = s.buildings[0], y = hall.y + BUILDINGS.townhall.h;
  const blank = { startedAt: START, finishAt: START, built: true, progress: 0, anchor: null, recipe: null, level: 1, queue: [], raising: null, turn: 0 };
  for (let x = 4; x < 16; x++) s.buildings.push({ id: s.nextId++, def: 'road', x, y, ...blank });
  const g = at(s, START);
  return {
    state: s, game: g,
    put(def, x, dy, more = {}) {
      expect(g.dispatch({ t: 'place', def, x, y: y + dy }, START), def).toBe(true);
      const b = s.buildings.at(-1)!;
      Object.assign(b, { finishAt: START }, more);
      clock.at(START, () => g.tick(START));
      return b;
    },
  };
}

describe('upgrading in place', () => {
  it('costs what selling and building anew would', () => {
    for (const from of BUILDING_LIST.filter((d) => d.next)) {
      const { state: s, game: g, put } = rich();
      const b = put(from.id, 4, 1, { recipe: from.supplyMult ? 0 : null });
      const { coins, supplies } = s;
      expect(g.dispatch({ t: 'upgrade', id: b.id }, START), from.id).toBe(true);
      const to = BUILDINGS[b.raising!];
      expect([to.w, to.h, to.category]).toEqual([from.w, from.h, from.category]);
      expect(to.next, 'goes straight to the best one').toBeUndefined();
      expect(coins - s.coins).toBe(to.cost.coins! - Math.floor(from.cost.coins! / 2));
      expect(supplies - s.supplies).toBe(to.cost.supplies! - Math.floor((from.cost.supplies ?? 0) / 2));
      expect(coins - s.coins).toBeGreaterThan(0);
      expect(g.dispatch({ t: 'upgrade', id: b.id }, START), 'one at a time').toBe(false);
      expect(g.dispatch({ t: 'sell', id: b.id }, START)).toBe(false);
      clock.at(START + to.buildMs, () => g.tick(START + to.buildMs));
      expect(b).toMatchObject({ def: to.id, raising: null, built: true });
      expect(g.dispatch({ t: 'upgrade', id: b.id }, START + to.buildMs)).toBe(false);
    }
  });

  it('keeps people in their homes and gold coming meanwhile', () => {
    const { state: s, game: g, put } = rich();
    s.era = 2;
    const hut = put('hut', 4, 1), people = g.resources.population().total;
    g.dispatch({ t: 'upgrade', id: hut.id }, START);
    expect(g.resources.population().total).toBe(people);
    expect(g.roads.isConnected(hut)).toBe(true);
    expect(hut.anchor).toBe(START);
    const { ms } = { ms: BUILDINGS.townhouse.buildMs };
    clock.at(START + ms - 1, () => g.tick(START + ms - 1));
    expect(g.resources.population().total).toBe(people);
    clock.at(START + ms, () => g.tick(START + ms));
    expect(g.resources.population().total).toBe(people - 14 + 55);
  });

  it('needs workers for the bigger forge from the start', () => {
    const { state: s, game: g, put } = rich();
    s.era = 2;
    const forge = put('smithy', 4, 1);
    const { free } = g.resources.population();
    g.dispatch({ t: 'upgrade', id: forge.id }, START);
    expect(g.resources.population().free).toBe(free - 18);
    const poor = structuredClone(s);
    Object.assign(poor.buildings.find((b) => b.id === forge.id)!, { raising: null });
    poor.era = 1;
    expect(at(poor, START).dispatch({ t: 'upgrade', id: forge.id }, START), 'not known yet').toBe(false);
  });

  it('only offers what has been learnt', () => {
    const { state: s, game: g, put } = rich();
    const totem = put('totem', 4, 1);
    s.techs = {};
    expect(g.buildings.upgradeOf(totem)).toBeNull();
    s.techs = { olives: { rp: 1, done: true } };
    expect(g.buildings.upgradeOf(totem)!.def.id).toBe('olive');
  });
});

describe('turning a building', () => {
  it('swaps the sides of its footprint', () => {
    const { state: s, game: g, put } = rich();
    const forge = put('smithy', 4, 1), y = forge.y;
    const covers = () => [0, 1, 2].flatMap((dy) => [0, 1, 2].filter((dx) => g.grid.at(4 + dx, y + dy) === forge).map((dx) => `${dx}${dy}`));
    expect(covers()).toEqual(['00', '10', '20', '01', '11', '21']);
    expect(g.dispatch({ t: 'move', id: forge.id, x: 4, y, turn: 1 }, START)).toBe(true);
    expect(covers()).toEqual(['00', '10', '01', '11', '02', '12']);
    expect(g.roads.isConnected(forge)).toBe(true);
    expect(g.dispatch({ t: 'move', id: forge.id, x: 4, y }, START), 'keeps its side').toBe(true);
    expect(forge.turn).toBe(1);
    // The ground it gave up is free again, and the ground it took is not.
    expect(g.dispatch({ t: 'place', def: 'totem', x: 6, y }, START)).toBe(true);
    expect(g.dispatch({ t: 'place', def: 'totem', x: 4, y: y + 2 }, START)).toBe(false);
    expect(g.dispatch({ t: 'move', id: forge.id, x: 4, y, turn: 2 }, START), 'the totem is in the way').toBe(false);
    expect(digest(structuredClone(at(structuredClone(s), START).state))).toBe(digest(s));
  });

  it('decides which roads it touches', () => {
    const { game: g, put } = rich();
    const near = put('smithy', 4, 1).y;
    // One cell short of the road, unless its long side points that way.
    expect(g.roads.wouldConnect(BUILDINGS.smithy, 10, near - 4, 0)).toBe(false);
    expect(g.roads.wouldConnect(BUILDINGS.smithy, 10, near - 4, 1)).toBe(true);
  });
});

describe('great wonders', () => {
  it('open with the sector that holds their plans', () => {
    state.era = 2;
    for (const id of ['library', 'arena', 'lighthouse']) expect(game.buildings.isUnlocked(BUILDINGS[id])).toBe(false);
    state.conquered.push('cedar');
    expect(game.buildings.isUnlocked(BUILDINGS.library)).toBe(true);
    expect(game.buildings.isUnlocked(BUILDINGS.arena)).toBe(false);
  });

  it('rise one level at a time and shine on meanwhile', () => {
    const { state: s, game: g, put } = rich();
    const b = put('obelisk', 4, 1);
    let t = START;
    for (let level = 2; level <= WONDER.maxLevel; level++) {
      const { cost, ms } = wonderStep('obelisk', level), { coins, supplies } = s;
      s.rp = 10;
      expect(g.dispatch({ t: 'upgrade', id: b.id }, t), `level ${level}`).toBe(true);
      expect([coins - s.coins, supplies - s.supplies, 10 - s.rp]).toEqual([cost.coins, cost.supplies, cost.rp ?? 0]);
      expect(g.resources.wonderLevel('obelisk')).toBe(level - 1);
      clock.at(t + ms - 1, () => g.tick(t + ms - 1));
      expect(b.level).toBe(level - 1);
      t += ms;
      clock.at(t, () => g.tick(t));
      expect(g.resources.wonderLevel('obelisk')).toBe(level);
    }
    expect(g.dispatch({ t: 'upgrade', id: b.id }, t)).toBe(false);
    expect(g.dispatch({ t: 'sell', id: b.id }, t)).toBe(false);
  });

  it('can be hurried with diamonds', () => {
    const { state: s, game: g, put } = rich();
    const b = put('library', 4, 1, { level: 4 });
    g.dispatch({ t: 'upgrade', id: b.id }, START);
    expect(g.dispatch({ t: 'finish', id: b.id }, START)).toBe(true);
    expect(b).toMatchObject({ level: 5, raising: null });
    // Three hours: twenty for the first ten minutes, then one for five minutes, and one for fifteen after two hours.
    expect(wonderStep('library', 5).ms).toBe(180 * MINUTE);
    expect(s.diamonds).toBe(5000 - (20 + 22 + 4));
    expect(s.stats.hurried).toBe(1);
  });

  it('do what they promise', () => {
    const { state: s, game: g, put } = rich();
    const before = { attack: g.resources.attackBonus(), banked: g.resources.bankedCycles(), cap: g.resources.rpCap() };
    put('arena', 4, 1, { level: 5 }); put('lighthouse', 7, 1, { level: 2 }); put('library', 10, 1, { level: 10 });
    expect(g.resources.attackBonus()).toBeCloseTo(before.attack + 0.15);
    expect(g.resources.bankedCycles()).toBe(before.banked + 12);
    expect(g.resources.rpCap()).toBe(before.cap + 10);
    Object.assign(s, { rp: 0, rpAnchor: START });
    const half = RP_REGEN_MS[3] / 2;
    clock.at(START + half, () => g.tick(START + half));
    expect(s.rp, 'twice as fast').toBe(1);
    // Without a road they are only a sight.
    for (const r of s.buildings.filter((b) => b.def === 'road')) g.dispatch({ t: 'sell', id: r.id }, START + half);
    expect(g.resources.attackBonus()).toBeCloseTo(before.attack);
  });

  it('bring travellers who work and need no homes', () => {
    const { state: s, game: g, put } = rich();
    const before = g.resources.population();
    put('cathedral', 4, 1, { level: 3 });
    const more = 3 * WONDER.cathedral.workers;
    expect(g.resources.population()).toEqual({ total: before.total, workers: before.workers + more, free: before.free + more });
    for (const r of s.buildings.filter((b) => b.def === 'road')) g.dispatch({ t: 'sell', id: r.id }, START);
    expect(g.resources.population().free, 'only by road').toBe(before.free);
  });

  it('cannot be raised without enough research points', () => {
    const { state: s, game: g, put } = rich();
    const b = put('arena', 4, 1, { level: 5 });
    s.rp = 9;
    expect(g.dispatch({ t: 'upgrade', id: b.id }, START)).toBe(false);
  });
});

describe('time', () => {
  it('treats a long absence and a watched city alike while wonders rise', () => {
    const { state: s, game: g, put } = rich();
    s.rp = 40;
    const homes = [put('villa', 4, 1), put('hut', 6, 1)], library = put('library', 8, 1, { level: 2 }), light = put('lighthouse', 11, 1);
    for (const b of [...homes, library, light]) expect(g.dispatch({ t: 'upgrade', id: b.id }, START)).toBe(true);
    Object.assign(s, { rp: 0, rpAnchor: START });
    const other = structuredClone(s), end = START + 200 * MINUTE + 777;
    for (let t = START; t < end; t += 5000) clock.at(t, () => g.tick(t));
    clock.at(end, () => g.tick(end));
    const back = at(other, end);
    expect(digest(other)).toBe(digest(s));
    expect(back.offline!.raised.map((b) => [b.def, b.level])).toEqual([['library', 3], ['lighthouse', 2]]);
  });

  it('gives the same city however often the game was open', () => {
    const other = structuredClone(state);
    const watched = at(other, START);
    for (let t = START; t <= START + 5 * MINUTE; t += 250) clock.at(t, () => watched.tick(t));
    clock.at(START + 5 * MINUTE, () => game.tick(START + 5 * MINUTE));
    expect(digest(other)).toBe(digest(state));
  });

  it('replays to the same hash on the other side', () => {
    const server = structuredClone(state);
    const actions: Action[] = [{ t: 'place', def: 'hut', x: 4, y: 4 }, { t: 'collect', id: 2 }, { t: 'place', def: 'road', x: 6, y: 12 }, { t: 'invest', tech: TECHS[0].id }];
    actions.forEach((a, i) => game.dispatch(a, START + i * 700));
    const replay = at(server, START);
    actions.forEach((a, i) => replay.dispatch(a, START + i * 700));
    expect(digest(server)).toBe(digest(state));
  });
});

describe('the harbour', () => {
  const HOUR = 60 * MINUTE;
  const port = (era: 1 | 2 | 3, level: number) => { Object.assign(state, { era, coins: 1e6, supplies: 1e6 }); state.harbour.level = level; state.harbour.ships = Array(level).fill(null); };

  it('waits for the Bronze Age and gains a ship with every level', () => {
    Object.assign(state, { coins: 1e6, supplies: 1e6 });
    expect(game.dispatch({ t: 'quay' }, START)).toBe(false);
    let t = START;
    HARBOUR.forEach((step, i) => {
      state.era = step.era;
      const { coins } = state;
      expect(game.dispatch({ t: 'quay' }, t)).toBe(true);
      expect(game.dispatch({ t: 'quay' }, t), 'one level at a time').toBe(false);
      expect(state.coins).toBe(coins - step.cost.coins!);
      t += step.ms;
      clock.at(t, () => game.tick(t));
      expect(state.harbour).toMatchObject({ level: i + 1, finishAt: null });
      expect(state.harbour.ships).toEqual(Array(i + 1).fill(null));
    });
    expect(game.dispatch({ t: 'quay' }, t)).toBe(false);
  });

  it('is paid when a ship leaves, and lands what was agreed then', () => {
    port(1, 1);
    const { cost, cargo } = game.harbour.terms(ROUTES[1]), { coins, supplies } = state;
    expect(game.dispatch({ t: 'sail', route: 'ports' }, START)).toBe(true);
    expect(state.supplies).toBe(supplies - cost.supplies!);
    expect(game.dispatch({ t: 'sail', route: 'ports' }, START), 'no ship left').toBe(false);
    expect(game.dispatch({ t: 'unload' }, START + HOUR - 1)).toBe(false);
    state.era = 2;
    const before = state.coins;
    expect(game.dispatch({ t: 'unload' }, START + HOUR)).toBe(true);
    expect(state.coins - before).toBe(cargo.coins);
    expect(before).toBeGreaterThanOrEqual(coins);
    expect(game.dispatch({ t: 'unload' }, START + HOUR), 'only once').toBe(false);
    expect(state.stats.voyages).toBe(1);
  });

  it('refuses routes that are unknown or not yet known, and trips nobody can pay for', () => {
    port(1, 1);
    expect(game.dispatch({ t: 'sail', route: 'atlantis' }, START)).toBe(false);
    expect(game.dispatch({ t: 'sail', route: 'jade' }, START)).toBe(false);
    state.supplies = 0;
    expect(game.dispatch({ t: 'sail', route: 'ports' }, START)).toBe(false);
    expect(state.stats.voyages).toBe(0);
  });

  it('goes on while nobody watches, and says who has come home', () => {
    port(3, 2);
    game.dispatch({ t: 'sail', route: 'ports' }, START);
    game.dispatch({ t: 'sail', route: 'jade' }, START);
    game.dispatch({ t: 'quay' }, START);
    const away = structuredClone(state), end = START + 2 * HOUR;
    for (let t = START; t <= end; t += MINUTE) clock.at(t, () => game.tick(t));
    const back = at(away, end);
    expect(digest(away)).toBe(digest(state));
    expect(away.harbour.level).toBe(3);
    expect(back.offline!.ships).toBe(1);
    expect(at(structuredClone(away), end + HOUR).offline?.ships ?? 0, 'told only once').toBe(0);
  });

  it('always earns more than it costs, and less by the hour the longer the trip', () => {
    const worth = (c: { coins?: number; supplies?: number }) => (c.coins ?? 0) + 2 * (c.supplies ?? 0);
    const rate = ROUTES.map((r) => { const { cost, cargo } = game.harbour.terms(r); return (worth(cargo) - worth(cost)) / r.ms; });
    rate.forEach((r, i) => expect(r, ROUTES[i].name).toBeGreaterThan(0));
    expect([...rate].sort((a, b) => b - a)).toEqual(rate);
  });
});

describe('daily gift', () => {
  const claim = (t: number) => game.dispatch({ t: 'daily' }, t);

  it('starts on the second day and can be taken once a day', () => {
    expect(claim(START)).toBe(false);
    expect(claim(START + DAY)).toBe(true);
    expect(state.coins).toBe(500 + DAILY_GIFTS[0].coins!);
    expect(claim(START + DAY + MINUTE)).toBe(false);
  });

  it('fills a week, then begins the next one', () => {
    const { diamonds } = state;
    for (let d = 1; d <= 7; d++) {
      expect(game.daily.step(START + d * DAY)).toBe(d - 1);
      expect(claim(START + d * DAY)).toBe(true);
    }
    expect(state.diamonds).toBe(diamonds + DAILY_GIFTS[6].diamonds!);
    expect(game.daily.step(START + 8 * DAY)).toBe(0);
  });

  it('starts over after a missed day', () => {
    claim(START + DAY);
    claim(START + 2 * DAY);
    expect(game.daily.step(START + 4 * DAY)).toBe(0);
    claim(START + 4 * DAY);
    expect(state.daily.streak).toBe(1);
  });
});

describe('battles', () => {
  it('end the same way for the same seed, and only once', () => {
    const army = { club: 4, spear: 0, archer: 0, heavy: 0 };
    const results = [7, 7].map((seed) => {
      const city = createNewState(START);
      Object.assign(city, { army: { ...army }, battle: { province: 'reed', army, seed, bonus: 0 } });
      const g = at(city, START);
      expect(g.dispatch({ t: 'battle', moves: null }, START)).toBe(true);
      expect(g.dispatch({ t: 'battle', moves: null }, START)).toBe(false);
      return digest(city);
    });
    expect(results[0]).toBe(results[1]);
  });
});

describe('points', () => {
  it('grow with what is built up, and never with gold', () => {
    const { state: s, game: g, put } = rich();
    const before = cityScore(s);
    expect(before).toBe(g.resources.population().total + PROVINCES.length * 100 + TECHS.length * 50);
    put('merchant', 4, 1); put('cathedral', 6, 1, { level: 4 });
    expect(cityScore(s)).toBe(g.resources.population().total + PROVINCES.length * 100 + TECHS.length * 50 + 400);
    s.coins = 0;
    expect(cityScore(s)).toBeGreaterThan(before);
    const built = cityScore(s);
    s.harbour.level = 2;
    expect(cityScore(s)).toBe(built + 100);
  });
});

describe('saved cities', () => {
  it('from before the wonders still open', () => {
    const old = { ...state, version: 2, buildings: state.buildings.map(({ raising: _, ...b }) => b), stats: { ...state.stats, hurried: undefined } };
    delete old.stats.hurried;
    const now = upgradeState(old as unknown as GameState);
    expect(now.buildings.every((b) => b.raising === null)).toBe(true);
    expect(now.stats.hurried).toBe(0);
  });

  it('from before the Renaissance get its quests, not a decree they already had', () => {
    const old = (quest: number) => upgradeState({ ...state, version: 3, quest, army: { club: 2, spear: 1, archer: 0, heavy: 0 } } as unknown as GameState);
    expect(QUESTS[old(20).quest].title).toBe('Take Cedar Pass');
    expect(QUESTS[old(60).quest].title).toBe('Enter the Renaissance');
    expect(old(20).army).toEqual({ club: 2, spear: 1, archer: 0, heavy: 0, musket: 0 });
  });

  it('from before the harbour keep their quest and get an empty bay', () => {
    const old = (quest: number) => { const { harbour: _, ...rest } = state; return upgradeState({ ...rest, version: 4, quest } as unknown as GameState); };
    expect(old(5).harbour).toEqual({ level: 0, startedAt: 0, finishAt: null, ships: [] });
    const titles = { 16: 'Take the Copper Coast', 31: 'Light the Great Lighthouse', 41: 'Land on the Compass Isles', 48: 'Raise 35 levels of wonders' };
    for (const [n, title] of Object.entries(titles)) expect(QUESTS[old(Number(n)).quest].title).toBe(title);
    expect(QUESTS[old(17).quest].title, 'the one after the harbour quests').toBe(`Reach ${HAPPY_THRESHOLD}% happiness`);
    expect(QUESTS[old(75).quest].title, 'decrees wait for the last quest').toBe('Send 25 ships to sea');
  });

  it('from before daily gifts still open', () => {
    const { daily: _, ...old } = state;
    expect(upgradeState(old as GameState).daily).toEqual({ day: Math.floor(START / DAY), streak: 0 });
  });

  it('show visitors the buildings but not the treasury', () => {
    Object.assign(state, { coins: 123_456, diamonds: 777 });
    state.harbour = { level: 1, startedAt: 0, finishAt: null, ships: [{ route: 'ports', startedAt: START, finishAt: START + DAY, cargo: { coins: 1800 } }] };
    const seen = publicCity(state);
    expect(JSON.stringify(seen)).not.toMatch(/123456|777|coins|army|techs/);
    const visit = at(visitorState(seen, START), START);
    expect(visit.resources.population()).toEqual(game.resources.population());
    expect(visit.state.buildings.length).toBe(state.buildings.length);
    expect(visit.state.harbour.ships[0]).toMatchObject({ startedAt: START, finishAt: START + DAY });
  });
});

describe('the shop', () => {
  const buy = (g: Game, a: Action) => g.dispatch(a, START);

  it('sells every look once, and dresses the city in it for nothing after that', () => {
    const { state: s, game: g } = rich();
    s.diamonds = 100_000;
    for (const t of THEMES) {
      const had = s.diamonds;
      expect(buy(g, { t: 'theme', id: t.id }), t.id).toBe(true);
      expect(had - s.diamonds, t.id).toBe(t.diamonds);
      expect(s.themes[t.slot]).toBe(t.id);
    }
    const left = s.diamonds;
    for (const t of THEMES) expect(buy(g, { t: 'theme', id: t.id })).toBe(true);
    expect(s.diamonds).toBe(left);
    expect(new Set(s.themes.owned).size).toBe(s.themes.owned.length);
  });

  it('starts every city in looks that cost nothing', () => {
    for (const [slot, id] of Object.entries(PLAIN_LOOKS)) expect(THEMES.find((t) => t.id === id), slot).toMatchObject({ slot, diamonds: 0 });
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
  });

  it('sells nothing without the diamonds for it', () => {
    const { state: s, game: g } = rich();
    s.diamonds = 14;
    const before = digest(s);
    for (const t of THEMES.filter((x) => x.diamonds)) expect(buy(g, { t: 'theme', id: t.id }), t.id).toBe(false);
    for (const id of Object.keys(COMFORTS)) expect(buy(g, { t: 'comfort', id }), id).toBe(false);
    for (const d of BUILDING_LIST.filter((x) => x.ornament)) expect(buy(g, { t: 'place', def: d.id, x: 4, y: 4 }), d.id).toBe(false);
    expect(digest(s)).toBe(before);
  });

  it('lets a look be tried on without touching the city', () => {
    const before = digest(state);
    for (const t of THEMES.filter((x) => x.diamonds)) {
      game.tryOn(t.id);
      expect(game.looks()).toMatchObject({ ...PLAIN_LOOKS, [t.slot]: t.id });
    }
    game.tryOn(null);
    expect(game.looks()).toMatchObject(PLAIN_LOOKS);
    expect(digest(state)).toBe(before);
  });

  it('sells ornaments for diamonds alone, as many as wanted, and away from any road', () => {
    const { state: s, game: g } = rich();
    const ornaments = BUILDING_LIST.filter((d) => d.ornament);
    expect(ornaments.length).toBe(12);
    const before = { coins: s.coins, supplies: s.supplies };
    s.diamonds = 1000;
    expect(buy(g, { t: 'place', def: 'spheres', x: 4, y: 4 })).toBe(true);
    expect(buy(g, { t: 'place', def: 'spheres', x: 7, y: 4 }), 'only one of these').toBe(false);
    expect(buy(g, { t: 'place', def: 'cherry', x: 7, y: 4 })).toBe(true);
    expect(buy(g, { t: 'place', def: 'cherry', x: 8, y: 4 })).toBe(true);
    expect(s.diamonds).toBe(1000 - 400 - 25 - 25);
    expect(s).toMatchObject(before);
    const happy = g.resources.happiness();
    clock.at(START + DAY, () => g.tick(START + DAY));
    expect(g.resources.happiness()).toBeGreaterThan(happy);
    // Less for the money than the Golden Garden, and nothing at all in the rankings.
    const worth = (id: string) => BUILDINGS[id].happiness! / BUILDINGS[id].cost.diamonds!;
    for (const d of ornaments) expect(worth(d.id), d.id).toBeLessThan(worth('goldgarden'));
    expect(cityScore(s)).toBe(cityScore({ ...s, buildings: s.buildings.filter((b) => !BUILDINGS[b.def].ornament) }));
  });

  it('sells comforts once and for good', () => {
    const { state: s, game: g } = rich();
    expect([g.buildings.queueLimit(), g.resources.bankedCycles(), g.collectAllCost()]).toEqual([5, MAX_BANKED_CYCLES, 5]);
    for (const { id, diamonds } of Object.values(COMFORTS)) {
      const had = s.diamonds;
      expect(buy(g, { t: 'comfort', id }), id).toBe(true);
      expect(buy(g, { t: 'comfort', id }), id).toBe(false);
      expect(had - s.diamonds, id).toBe(diamonds);
    }
    expect([g.buildings.queueLimit(), g.resources.bankedCycles(), g.collectAllCost()]).toEqual([LONG_QUEUE, MAX_BANKED_CYCLES + CELLAR_ROUNDS, 0]);
    expect(buy(g, { t: 'comfort', id: 'toString' })).toBe(false);
  });

  it('collects the whole city for nothing with a steward', () => {
    const { state: s, game: g, put } = rich();
    const home = put('hut', 4, 1), later = START + DAY;
    clock.at(later, () => g.tick(later));
    buy(g, { t: 'comfort', id: 'steward' });
    const { diamonds, coins } = s;
    expect(g.dispatch({ t: 'harvest' }, later)).toBe(true);
    expect(s.coins).toBeGreaterThan(coins);
    expect(s.diamonds).toBe(diamonds);
    expect(g.buildings.readyCycles(home, later)).toBe(0);
  });

  it('pays out diamonds before the quest that needs one', () => {
    // They may all have gone on ornaments.
    expect(QUESTS[QUESTS.findIndex((q) => q.stat === 'hurried') - 1].reward.diamonds).toBeGreaterThan(0);
  });

  it('opens cities from before there was so much in it', () => {
    const { comforts: _, themes, ...old } = state;
    const { townhall, owned } = themes;
    const now = upgradeState({ ...old, themes: { townhall, biome: 'autumn', owned: [...owned, 'autumn'] } } as unknown as GameState);
    expect(now.themes).toMatchObject({ ...PLAIN_LOOKS, biome: 'autumn' });
    expect(now.comforts).toEqual([]);
    const seen = publicCity(now);
    expect(JSON.stringify(seen)).not.toContain('owned');
    expect(at(visitorState({ ...seen, themes: { townhall, biome: 'autumn' } } as unknown as typeof seen, START), START).looks()).toMatchObject({ ...PLAIN_LOOKS, biome: 'autumn' });
  });
});

describe('content', () => {
  it('gives every age something to build, research and conquer', () => {
    ERAS.forEach((e, era) => {
      expect(BUILDING_LIST.filter((b) => b.era === era).length, e.name).toBeGreaterThan(3);
      expect(PROVINCES.some((p) => p.era === era), e.name).toBe(true);
      if (era) expect(TECHS.filter((t) => t.advanceTo === era).length, e.name).toBe(1);
    });
    for (const u of UNIT_IDS) expect(BUILDING_LIST.some((b) => b.trains?.includes(u)), UNITS[u].name).toBe(true);
  });

  it('sends raiders worth the age', () => {
    expect(raiders(0, 2).army.musket ?? 0).toBe(0);
    expect(raiders(4, 3).army.musket).toBeGreaterThan(0);
    expect(raiders(0, 3).reward.coins!).toBeGreaterThan(raiders(0, 2).reward.coins!);
  });

  it('refers only to things that exist', () => {
    const techs = new Set(TECHS.map((t) => t.id)), provinces = new Set(PROVINCES.map((p) => p.id)), buildings = new Set(BUILDING_LIST.map((b) => b.id));
    for (const b of BUILDING_LIST) {
      if (b.tech) expect(techs, b.id).toContain(b.tech);
      if (b.province) expect(provinces, b.id).toContain(b.province);
      if (b.next) expect(buildings, b.id).toContain(b.next);
    }
    for (const p of PROVINCES) for (const r of p.requires) expect(provinces, p.id).toContain(r);
    for (const q of QUESTS) {
      if (q.stat === 'built' || q.of && q.stat === 'wonder') expect(buildings, q.title).toContain(q.of);
      if (q.stat === 'tech') expect(techs, q.title).toContain(q.of);
      if (q.stat === 'province') expect(provinces, q.title).toContain(q.of);
    }
  });
});
