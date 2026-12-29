import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/game/battle';
import { clock } from '../src/game/clock';
import { BUILDINGS, FIRST_STEPS, PROVINCES, QUESTS } from '../src/game/data';
import { Game } from '../src/game/Game';
import { Guide, type Screen, type Step } from '../src/game/Guide';
import { createNewState, upgradeState } from '../src/game/GameState';
import type { Action } from '../src/game/actions';
import type { Category, GameState, UnitId } from '../src/game/types';

const START = Date.UTC(2026, 0, 5, 12);

/** A newcomer who taps whatever the guide points at, on a screen reduced to what is open. */
class Newcomer {
  t = START;
  taps = 0;
  said: string[] = [];
  screen: Screen = { dialog: null, sector: null, menu: null, placing: null, building: null, land: false, small: true };
  game: Game;
  guide: Guide;

  constructor(state: GameState = createNewState(START)) {
    this.game = clock.at(this.t, () => new Game(state));
    this.guide = new Guide(this.game);
  }

  look(): Step | null {
    return clock.at(this.t, () => { this.game.tick(this.t); return this.guide.step(this.screen); });
  }

  do(action: Action): void {
    expect(this.game.dispatch(action, this.t), `${JSON.stringify(action)} after "${this.said.at(-1)}"`).toBe(true);
  }

  private hold(defId: string, x: number, y: number): void {
    const { grid, roads } = this.game, def = BUILDINGS[defId];
    this.screen.placing = { defId, x, y, ok: grid.canPlace(def, x, y), linked: !def.needsRoad || roads.wouldConnect(def, x, y), moving: null, turn: 0, removing: false };
  }

  /** Follows one step, then lets a second pass. Returns false when the guide has nothing to say. */
  follow(): boolean {
    const step = this.look();
    if (!step) return false;
    if (this.said.at(-1) !== step.text) this.said.push(step.text);
    this.t += 1000;
    const { spot } = step, { screen, game } = this;
    if (!spot) { this.t += 4000; return true; }
    this.taps++;
    if ('plot' in spot) Object.assign(screen, { land: true, plot: spot.plot, building: null, menu: null });
    else if ('cell' in spot) {
      expect(screen.placing?.defId).toBe('road');
      this.do({ t: 'place', def: 'road', x: spot.cell[0], y: spot.cell[1] });
      this.hold('road', ...spot.cell);
    } else if ('building' in spot) {
      expect(screen.dialog ?? screen.placing, 'the city is covered').toBeNull();
      const b = spot.building;
      if (clock.at(this.t, () => game.buildings.readyCycles(b))) this.do({ t: 'collect', id: b.id });
      else if ((!b.built || b.queue.length) && game.quests.current().stat !== 'hurried') this.taps--;
      else Object.assign(screen, { building: b, land: false, menu: null });
    } else this.press(spot.act, spot.arg);
    return true;
  }

  private press(act: string, arg = ''): void {
    const { screen, game } = this;
    const bar = () => expect(screen.dialog ?? screen.menu ?? screen.placing ?? screen.building ?? (screen.land || null), `${act} is hidden`).toBeNull();
    switch (act) {
      case 'build': bar(); screen.menu = 'residential'; break;
      case 'research': bar(); screen.dialog = 'research'; break;
      case 'map': bar(); Object.assign(screen, { dialog: 'map', sector: { id: PROVINCES.find((p) => !game.state.conquered.includes(p.id))!.id, picking: false } }); break;
      case 'tab': expect(screen.menu).not.toBeNull(); screen.menu = arg as Category; break;
      case 'pick': {
        const def = BUILDINGS[arg];
        expect(screen.menu).toBe(def.category);
        expect(game.buildings.blocker(def)).toBeNull();
        const at = game.grid.findSpot(def, 10, 9, def.needsRoad ? (x, y) => game.roads.wouldConnect(def, x, y) : undefined)!;
        screen.menu = null;
        this.hold(arg, at.x, at.y);
        break;
      }
      case 'place': {
        const p = screen.placing!, def = BUILDINGS[p.defId];
        this.do({ t: 'place', def: p.defId, x: p.x, y: p.y });
        // Single tiles stay in hand.
        if (def.w * def.h === 1) this.hold(p.defId, p.x, p.y); else screen.placing = null;
        break;
      }
      case 'cancel': expect(screen.placing).not.toBeNull(); screen.placing = null; break;
      case 'close': Object.assign(screen, { dialog: null, sector: null, menu: null, building: null, land: false }); break;
      case 'claim': this.do({ t: 'claim' }); break;
      case 'invest': case 'unlock': expect(screen.dialog).toBe('research'); this.do({ t: act, tech: arg }); break;
      case 'finish': this.do({ t: 'finish', id: screen.building!.id }); break;
      case 'recipe': this.do({ t: 'recipe', id: screen.building!.id, recipe: Number(arg) }); break;
      case 'train': this.do({ t: 'train', id: screen.building!.id, unit: arg as UnitId }); break;
      case 'province': screen.sector = { id: arg, picking: false }; break;
      case 'army': screen.sector!.picking = true; break;
      case 'treaty': this.do({ t: 'treaty', province: screen.sector!.id }); break;
      case 'fight':
        clock.at(this.t, () => expect(game.campaign.begin(game.campaign.province(screen.sector!.id)!, { ...game.state.army }, 7)).toBe(true));
        Object.assign(screen, { dialog: null, sector: null });
        this.do({ t: 'battle', moves: null });
        break;
      case 'expand': {
        const [x, y] = (screen as unknown as { plot: [number, number] }).plot;
        this.do({ t: 'expand', x, y, with: arg as 'token' | 'coins' });
        screen.land = false;
        break;
      }
      default: throw new Error(`Nobody told the newcomer what "${act}" is`);
    }
  }

  /** Plays on until `done`, and fails if the guide goes round in circles. */
  until(done: () => boolean, limit = 400): this {
    for (let i = 0; !done(); i++) {
      if (i > limit) throw new Error(`Stuck at quest ${this.game.state.quest}. Last heard: ${this.said.slice(-6).join(' / ')}`);
      if (!this.follow()) throw new Error(`Silent at quest ${this.game.state.quest}`);
    }
    return this;
  }
}

const quest = (stat: string) => QUESTS.findIndex((q) => q.stat === stat);
const at = (stat: string, change: Partial<GameState> = {}) => Object.assign(createNewState(START), { quest: quest(stat) }, change);
const warfare = { warfare: { rp: 3, done: true } };

describe('the guide', () => {
  it('leads a new player from the first coin through a whole Stone Age', () => {
    const p = new Newcomer();
    const times: number[] = [];
    for (let q = 1; q <= FIRST_STEPS; q++) { p.until(() => p.game.state.quest === q, 1500); times.push((p.t - START) / 60_000); }
    expect(p.game.state).toMatchObject({ era: 1, conquered: ['reed', 'flint'] });
    expect(p.game.state.plots.length).toBeGreaterThan(9);
    expect(p.look(), 'then keeps quiet').toBeNull();
    // At one tap a second. The first steps follow each other quickly, and the age is worth a first visit.
    expect(times[quest('conquered')]).toBeLessThan(3);
    expect(times.at(-1)).toBeGreaterThan(10);
    expect(times.at(-1)).toBeLessThan(25);
    const waits = times.map((t, i) => t - (times[i - 1] ?? 0));
    expect(Math.max(...waits.slice(0, -1)), `minutes per quest: ${waits.map((w) => w.toFixed(1)).join(' ')}`).toBeLessThan(4);
  });

  it('helps out when the gold is gone', () => {
    const p = new Newcomer(at('huts', { coins: 0 }));
    p.follow();
    expect(p.said).toEqual(['You need more gold. Tap the floating coin']);
    p.until(() => p.game.state.quest > quest('huts'));
  });

  it('starts a workshop when supplies are missing', () => {
    const p = new Newcomer(at('trained', { supplies: 0, techs: warfare }));
    p.until(() => p.game.state.quest > quest('trained'));
    expect(p.game.state.stats.productions).toBeGreaterThan(0);
  });

  it('brings a road to a building that has none', () => {
    const p = new Newcomer(at('productions'));
    p.do({ t: 'place', def: 'workshop', x: 4, y: 14 });
    p.t += 10_000;
    p.until(() => p.game.state.quest > quest('productions'));
    expect(p.said).toContain('Tap here to bring the road to your Flint Workshop');
  });

  it('rebuilds a path that was sold', () => {
    const p = new Newcomer(at('productions'));
    for (const b of p.game.state.buildings.filter((x) => x.def === 'road')) p.do({ t: 'sell', id: b.id });
    p.until(() => p.game.state.quest > quest('productions'));
  });

  it('sends for more units after a lost battle', () => {
    const p = new Newcomer(at('conquered', { techs: warfare, coins: 300 }));
    p.until(() => p.game.state.quest > quest('conquered'));
  });

  it('copes with points spent on something else', () => {
    const p = new Newcomer(at('trained', { techs: { circles: { rp: 3, done: true } }, rp: 0 }));
    p.until(() => p.game.state.quest > quest('trained'));
    expect(p.said.some((x) => x.startsWith('Research points arrive'))).toBe(true);
  });

  it('shows what diamonds are for', () => {
    // Nothing is running, so there is nothing to hurry yet.
    const idle = new Newcomer(at('hurried', { era: 1 }));
    idle.until(() => idle.game.state.quest > quest('hurried'));
    expect(idle.game.state.diamonds).toBeGreaterThan(50);
    // The only work is a long batch, which costs more diamonds than are left.
    const slow = new Newcomer(at('hurried', { era: 1, diamonds: 3 }));
    const spot = slow.game.grid.findSpot(BUILDINGS.workshop, 9, 10, (x, y) => slow.game.roads.wouldConnect(BUILDINGS.workshop, x, y))!;
    slow.do({ t: 'place', def: 'workshop', ...spot });
    slow.t += 10_000;
    slow.do({ t: 'recipe', id: slow.game.state.buildings.at(-1)!.id, recipe: 2 });
    slow.until(() => slow.game.state.quest > quest('hurried'));
    expect(slow.said).toContain('This batch is a long one. Start a quick one');
    // Without diamonds there is only advice.
    const broke = new Newcomer(at('hurried', { era: 1, diamonds: 0 }));
    expect(broke.look()).toEqual({ text: 'You are out of diamonds. Sectors and daily gifts bring more', spot: null });
  });

  it('gets players back on track after a random start', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rng = seededRng(seed), pick = <T,>(list: T[]) => list[Math.floor(rng() * list.length)];
      const p = new Newcomer();
      const { game } = p;
      for (let i = 0; i < 60; i++) {
        p.t += Math.floor(rng() * 20_000);
        const b = pick(game.state.buildings), x = 4 + Math.floor(rng() * 12), y = 4 + Math.floor(rng() * 12);
        game.dispatch(pick<Action>([
          { t: 'place', def: pick(['hut', 'road', 'workshop', 'totem', 'warcamp', 'circle']), x, y }, { t: 'place', def: 'hut', x, y },
          { t: 'sell', id: b.id }, { t: 'move', id: b.id, x, y }, { t: 'collect', id: b.id }, { t: 'finish', id: b.id },
          { t: 'invest', tech: pick(['warfare', 'circles', 'settling']) }, { t: 'unlock', tech: pick(['warfare', 'circles', 'settling']) },
          { t: 'recipe', id: b.id, recipe: 1 }, { t: 'train', id: b.id, unit: 'club' }, { t: 'claim' },
        ]), p.t);
      }
      try { p.until(() => game.state.quest >= FIRST_STEPS, 900); } catch (err) { throw new Error(`Seed ${seed}: ${(err as Error).message}`); }
    }
  });

  it('finds the way out of whatever is open', () => {
    const p = new Newcomer(at('techs'));
    const { screen } = p;
    const step = (change: Partial<Screen>) => { Object.assign(screen, { dialog: null, menu: null, placing: null, building: null }, change); return p.look()?.spot ?? null; };
    expect(step({ menu: 'culture' })).toEqual({ act: 'close' });
    expect(step({ dialog: 'map' })).toEqual({ act: 'close' });
    expect(step({ placing: { defId: 'hut', x: 4, y: 4, ok: true, linked: false, moving: null, turn: 0, removing: false } })).toEqual({ act: 'cancel' });
    expect(step({ dialog: 'other' }), 'the shop is none of its business').toBeNull();
    expect(step({})).toEqual({ act: 'research' });
  });
});

describe('cities from before the guide', () => {
  it('keep their quest', () => {
    const old = (n: number) => upgradeState({ ...createNewState(START), version: 1, quest: n }).quest;
    expect(QUESTS[old(0)].stat).toBe('huts');
    expect(QUESTS[old(1)].stat).toBe('roads');
    expect(QUESTS[old(2)].stat).toBe('workshops');
    expect(QUESTS[old(9)].stat, 'the Stone Age has more to do now').toBe('hurried');
    expect(QUESTS[old(10)]).toMatchObject({ stat: 'built', of: 'villa' });
    expect(QUESTS[old(30)]).toMatchObject({ stat: 'province', of: 'crown' });
    expect(QUESTS[old(31)].stat, 'decrees wait until the wonders are up').toBe('wonders');
    expect(upgradeState({ ...createNewState(START), quest: 5 }).quest, 'only once').toBe(5);
    expect(upgradeState({ ...createNewState(START), quest: 30 }).quest, 'only once').toBe(30);
    // Version 5 had reached the Bronze Age by the tenth quest.
    const fifth = (n: number, era: 0 | 1 | 2 | 3 = 1) => QUESTS[upgradeState({ ...createNewState(START), version: 5, quest: n, era }).quest];
    expect(fifth(8, 0).stat).toBe('conquered');
    expect(fifth(9, 0).stat).toBe('hurried');
    expect(fifth(11)).toMatchObject({ stat: 'built', of: 'villa' });
    expect(fifth(23)).toMatchObject({ stat: 'tech', of: 'iron' });
    expect(fifth(40, 2)).toMatchObject({ stat: 'tech', of: 'printing' });
    expect(fifth(52, 3)).toMatchObject({ stat: 'wonders' });
    expect(fifth(54, 3), 'the decrees wait for the new last quests').toMatchObject({ stat: 'orders', target: 100 });
    expect(fifth(80, 3), 'however many are done').toMatchObject({ stat: 'orders', target: 100 });
    const second = (n: number) => upgradeState({ ...createNewState(START), version: 2, quest: n }).quest;
    expect(QUESTS[second(10)], 'land is claimed before the Bronze Age now').toMatchObject({ stat: 'built', of: 'villa' });
    expect(QUESTS[second(11)]).toMatchObject({ stat: 'built', of: 'villa' });
    expect(QUESTS[second(20)]).toMatchObject({ stat: 'tech', of: 'iron' });
    expect(QUESTS[second(21)]).toMatchObject({ stat: 'built', of: 'townhouse' });
    expect(QUESTS[second(26)]).toMatchObject({ stat: 'province', of: 'citadel' });
    expect(QUESTS[second(27)]).toMatchObject({ stat: 'province', of: 'gull' });
    expect(QUESTS[second(28)].stat).toBe('population');
  });
});
