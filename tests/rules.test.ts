import { beforeEach, describe, expect, it } from 'vitest';
import { digest, type Action } from '../src/game/actions';
import { clock } from '../src/game/clock';
import { BUILDING_LIST, DAILY_GIFTS, PROVINCES, QUESTS, TECHS } from '../src/game/data';
import { Game } from '../src/game/Game';
import { createNewState, upgradeState } from '../src/game/GameState';
import type { GameState } from '../src/game/types';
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

describe('time', () => {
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

describe('saved cities', () => {
  it('from before daily gifts still open', () => {
    const { daily: _, ...old } = state;
    expect(upgradeState(old as GameState).daily).toEqual({ day: Math.floor(START / DAY), streak: 0 });
  });

  it('show visitors the buildings but not the treasury', () => {
    Object.assign(state, { coins: 123_456, diamonds: 777 });
    const seen = publicCity(state);
    expect(JSON.stringify(seen)).not.toMatch(/123456|777|coins|army|techs/);
    const visit = at(visitorState(seen, START), START);
    expect(visit.resources.population()).toEqual(game.resources.population());
    expect(visit.state.buildings.length).toBe(state.buildings.length);
  });
});

describe('content', () => {
  it('refers only to things that exist', () => {
    const techs = new Set(TECHS.map((t) => t.id)), provinces = new Set(PROVINCES.map((p) => p.id)), buildings = new Set(BUILDING_LIST.map((b) => b.id));
    for (const b of BUILDING_LIST) if (b.tech) expect(techs, b.id).toContain(b.tech);
    for (const p of PROVINCES) for (const r of p.requires) expect(provinces, p.id).toContain(r);
    for (const q of QUESTS) {
      if (q.stat === 'built') expect(buildings, q.title).toContain(q.of);
      if (q.stat === 'tech') expect(techs, q.title).toContain(q.of);
      if (q.stat === 'province') expect(provinces, q.title).toContain(q.of);
    }
  });
});
