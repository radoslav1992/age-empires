import { later, low, t } from '../i18n';
import { CityGrid, footprint } from './CityGrid';
import { BUILDINGS, PROVINCES, TECHS, UNIT_IDS, UNITS } from './data';
import type { Game } from './Game';
import type { PlacementState } from './Placement';
import type { BuildingDef, Category, Cost, PlacedBuilding, UnitId } from './types';

/** What the player has open. The guide needs to know what is in the way and what is within reach. */
export interface Screen {
  dialog: 'research' | 'map' | 'other' | null;
  /** The sector shown on the map, and whether its army is being chosen. */
  sector: { id: string; picking: boolean } | null;
  /** The open tab of the build menu. */
  menu: Category | 'ornament' | null;
  placing: PlacementState | null;
  /** The building whose panel is open. */
  building: PlacedBuilding | null;
  /** The panel for unclaimed land is open. */
  land: boolean;
  /** An open panel hides the quest on this screen. */
  small: boolean;
}

/** Something to tap: a control by its `data-act`, with `or` a second one to choose from, or a place in the city. */
export type Spot = { act: string; arg?: string; or?: string } | { building: PlacedBuilding } | { cell: [number, number] } | { plot: [number, number] };
/** Without a spot there is nothing to do but wait, or something to put right by hand. */
export interface Step { text: string; spot: Spot | null }

/** How many units are enough for the first sectors. */
/** Quests from the time when building beside a road is no longer news. */
const LATER = new Set(['built', 'land', 'province', 'population', 'happiness', 'goods', 'bronze']);
const SQUADS: Record<string, number> = { reed: 3, flint: 7 };
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const TAB_NAMES: Partial<Record<Category, string>> = { residential: later('Homes'), production: later('Production'), culture: later('Culture'), military: later('Military'), road: later('Roads') };

/**
 * Leads a new player through the first quests. Every step is worked out afresh from the city and the screen, so it
 * holds up when the player wanders off, spends the gold on something else or builds where no road leads.
 */
export class Guide {
  private screen!: Screen;

  constructor(private game: Game) {}

  /** The next tap, or null when the guide should keep quiet. */
  step(screen: Screen): Step | null {
    const { quests, state, resources } = this.game;
    if (!quests.isIntro() || screen.dialog === 'other' || screen.placing?.moving) return null;
    this.screen = screen;
    const q = quests.current();
    const left = q.target - quests.progress();
    if (left <= 0) return this.claim();
    // Whatever was built away from the road gets one before anything else, or it would stand idle.
    const lost = LATER.has(q.stat) && (!screen.placing || screen.placing.defId === 'road') ? this.stranded() : null;
    if (lost && this.nextRoad(lost)) return this.pave(lost);
    switch (q.stat) {
      case 'collected': return this.harvest();
      case 'huts': return this.build('hut', left);
      case 'roads': return this.pave(this.stranded());
      case 'workshops': return this.build('workshop', left);
      case 'productions': return this.produce();
      case 'culture': return this.build('totem', left);
      case 'techs': return this.research('warfare');
      case 'trained': return this.train('club', left);
      case 'conquered': return this.conquer('reed');
      case 'bronze': return this.research('bronze');
      case 'land': return this.settle();
      case 'built': return this.build(q.of!, left);
      case 'province': return this.conquer(q.of!);
      case 'population': return this.crowd();
      case 'goods': return this.earn({ supplies: state.supplies + 1 });
      case 'happiness': return this.build(state.techs.circles?.done && resources.canAfford(BUILDINGS.circle.cost) ? 'circle' : 'totem', 1);
      case 'hurried': return this.hurry();
      default: return null;
    }
  }

  // --- Getting around the screen -----------------------------------------------------

  private claim(): Step {
    const { dialog, placing, menu, building, land, small } = this.screen;
    const covered = dialog || placing || (small && (menu || building || land));
    return covered ? { text: t('Well done! Close this and claim your reward'), spot: this.exit() } : { text: t('Well done! Claim your reward'), spot: { act: 'claim' } };
  }

  private exit(): Spot { return { act: this.screen.placing ? 'cancel' : 'close' }; }

  /** A place in the city. Dialogs cover it, and with a building in hand a tap would put that down. */
  private world(step: Step): Step {
    return this.screen.dialog || this.screen.placing ? { text: t('Close this to go on'), spot: this.exit() } : step;
  }

  /** A button of the bar at the bottom, which makes way for every other panel. */
  private bar(act: string, text: string): Step {
    const { menu, building, land } = this.screen;
    return menu || building || land ? { text: t('Close this to go on'), spot: this.exit() } : this.world({ text, spot: { act } });
  }

  // --- Goals --------------------------------------------------------------------------

  private harvest(): Step {
    const b = this.ready('coins');
    return b ? this.world({ text: t('Gold is waiting. Tap the floating coin'), spot: { building: b } })
      : { text: t('Nothing is ready yet. New coins appear within a minute'), spot: null };
  }

  private build(id: string, left: number): Step {
    const { buildings, resources, state } = this.game;
    const { placing, menu } = this.screen;
    const def = BUILDINGS[id];
    const sites = state.buildings.filter((b) => b.def === id && !b.built);
    if (sites.length >= left) return this.world({ text: t('Your builders are at work. It only takes a moment'), spot: { building: sites[0] } });
    if (placing?.defId === id) {
      if (placing.ok && placing.linked) return { text: t('It fits here. Press the tick to build it'), spot: { act: 'place' } };
      if (placing.ok && !this.roadside(def)) return { text: t('It fits here. The road can follow'), spot: { act: 'place' } };
      return { text: t(def.needsRoad ? 'Move it onto free ground beside a road' : 'Move it onto free ground'), spot: null };
    }
    if (!buildings.isUnlocked(def)) return this.research(def.tech!);
    if (!this.game.grid.findSpot(def, 0, 0)) return this.expand();
    if (resources.population().free < -(def.population ?? 0)) return this.crowd();
    if (!resources.canAfford(def.cost)) return this.earn(def.cost);
    if (menu === def.category) return { text: t('Pick the {0}', t(def.name)), spot: { act: 'pick', arg: id } };
    if (menu) return { text: t('Look under {0}', t(TAB_NAMES[def.category]!)), spot: { act: 'tab', arg: def.category } };
    return this.bar('build', t('Open the build menu'));
  }

  private pave(to: PlacedBuilding | null): Step {
    const cell = this.nextRoad(to);
    if (!cell) return to ? this.world({ text: t('No road can reach this. Tap it and choose Move'), spot: { building: to } }) : { text: t('There is no room for a road. Sell or move something'), spot: null };
    if (this.screen.placing?.defId !== 'road') return this.build('road', Infinity);
    if (this.screen.placing.removing) return { text: t('Switch to laying road'), spot: { act: 'lay' } };
    return { text: to ? t('Tap here to bring the road to your {0}', t(BUILDINGS[to.def].name)) : t('Tap here to lay road. You can also drag'), spot: { cell } };
  }

  private produce(): Step {
    return this.workshop() ?? { text: t('Your workshop is busy. The first batch is on its way'), spot: null };
  }

  /** What is missing before supplies are being made, or null when they are. */
  private workshop(): Step | null {
    const makes = (b: PlacedBuilding) => !!BUILDINGS[b.def].supplyMult;
    // One that stands idle comes first.
    const shop = this.owned((b) => makes(b) && b.recipe === null && this.game.roads.isConnected(b)) ?? this.owned(makes);
    if (!shop) return this.build('workshop', 1);
    if (!this.game.roads.isConnected(shop)) return this.pave(shop);
    if (shop.recipe !== null) return null;
    if (this.screen.building?.id === shop.id) return { text: t('Start with a quick batch'), spot: { act: 'recipe', arg: '0' } };
    return this.world({ text: t('Tap your {0}', t(BUILDINGS[shop.def].name)), spot: { building: shop } });
  }

  private research(id: string): Step {
    const { state, tech: tree, resources } = this.game;
    const tech = TECHS.find((x) => x.id === id)!;
    const first = tech.requires.find((r) => !state.techs[r]?.done);
    if (first) return this.research(first);
    const funded = tree.status(tech) === 'funded';
    if (funded && !resources.canAfford(tech.cost)) return this.earn(tech.cost);
    if (!funded && !state.rp) return this.meanwhile();
    if (this.screen.dialog !== 'research') return this.bar('research', t('Open Research'));
    return funded ? { text: t('Now unlock {0}', t(tech.name)), spot: { act: 'unlock', arg: id } } : { text: t('Put your points into {0}', t(tech.name)), spot: { act: 'invest', arg: id } };
  }

  /** Out of research points. There is always gold to collect, and more to build. */
  private meanwhile(): Step {
    const b = this.ready('coins') ?? this.ready('supplies');
    return b ? this.world({ text: t('Research points arrive one a minute. Collect this meanwhile'), spot: { building: b } })
      : this.wait(t('Research points arrive one a minute. Build whatever you like meanwhile'));
  }

  /** The best home there is money for. */
  private crowd(): Step {
    const { state, resources } = this.game;
    return this.build(state.techs.timber?.done && resources.canAfford(BUILDINGS.longhouse.cost) ? 'longhouse' : 'hut', 1);
  }

  /** Free land from research comes before land for gold. */
  private settle(): Step {
    const { state } = this.game;
    return state.expansionTokens || state.techs.settling?.done ? this.expand() : this.research('settling');
  }

  private train(unit: UnitId, left: number): Step {
    const { resources, roads } = this.game;
    const camp = this.owned((b) => !!BUILDINGS[b.def].trains?.includes(unit));
    if (!camp) return this.build('warcamp', 1);
    if (!roads.isConnected(camp)) return this.pave(camp);
    left -= camp.queue.length;
    if (left <= 0 || camp.queue.length >= this.game.buildings.queueLimit()) return this.wait(t('They are training. It only takes a moment'), { building: camp });
    if (!resources.canAfford(UNITS[unit].cost)) return this.earn(UNITS[unit].cost);
    if (this.screen.building?.id === camp.id) return { text: left > 1 ? t('Tap {0} times for a squad of {1}', Math.min(left, this.game.buildings.queueLimit() - camp.queue.length), low(UNITS[unit].name)) : t('One more'), spot: { act: 'train', arg: unit } };
    return this.world({ text: t('Tap your {0}', t(BUILDINGS[camp.def].name)), spot: { building: camp } });
  }

  private conquer(id: string): Step {
    const { state, campaign, resources } = this.game;
    const { dialog, sector } = this.screen;
    const p = PROVINCES.find((x) => x.id === id)!;
    // Whoever has gone another way has to win what lies before it.
    const before = p.requires.find((r) => !state.conquered.includes(r));
    if (before) return this.conquer(before);
    if (campaign.status(p) !== 'open') return this.world({ text: t('Well done'), spot: null });
    const squad = SQUADS[id] ?? 7;
    const army = UNIT_IDS.reduce((n, u) => n + state.army[u], 0);
    const strong = army >= squad;
    if (!strong && !resources.canAfford(p.negotiate)) return this.train('club', squad - army);
    if (dialog !== 'map') return this.bar('map', t('Open the Map'));
    if (sector?.id !== p.id) return { text: t('Look at {0}', t(p.name)), spot: { act: 'province', arg: p.id } };
    if (sector.picking) return { text: t('Your army is ready. Begin the battle'), spot: { act: 'fight' } };
    return strong ? { text: t('Send your army, or pay for a treaty'), spot: { act: 'army', or: 'treaty' } } : { text: t('A treaty costs gold but no lives'), spot: { act: 'treaty' } };
  }

  private expand(): Step {
    const { state, grid, resources } = this.game;
    const cost = this.game.expansionCost();
    const free = state.expansionTokens > 0;
    if (!free && !resources.canAfford(cost)) return this.earn(cost);
    if (this.screen.land) return free ? { text: t('Use your free expansion'), spot: { act: 'expand', arg: 'token' } } : { text: t('Pay with gold and supplies'), spot: { act: 'expand', arg: 'coins' } };
    const middle = ([x, y]: [number, number]) => Math.hypot(x - 2, y - 2);
    const plot = grid.expandable().sort((a, b) => middle(a) - middle(b))[0];
    return this.world({ text: t('Tap a signpost to claim the land around it'), spot: { plot } });
  }

  /** Finds the cheapest work to finish with diamonds, or starts some. */
  private hurry(): Step {
    const { state, buildings, roads } = this.game;
    const jobs = state.buildings.flatMap((b) => { const f = buildings.finishable(b); return f && f.cost <= state.diamonds ? [{ b, cost: f.cost }] : []; });
    const open = jobs.find((j) => j.b.id === this.screen.building?.id);
    if (open) return { text: t('Finish it with diamonds. The less time is left, the less it costs'), spot: { act: 'finish' } };
    const job = jobs.sort((a, b) => a.cost - b.cost)[0];
    if (job) return this.world({ text: t('Work is under way here. Tap it'), spot: { building: job.b } });
    if (!state.diamonds) return { text: t('You are out of diamonds. Sectors and daily gifts bring more'), spot: null };
    const batch = this.ready('supplies');
    if (batch) return this.world({ text: t('Collect this batch, so that the next one can be hurried'), spot: { building: batch } });
    const shop = this.owned((b) => !!BUILDINGS[b.def].supplyMult);
    // The batch under way costs more diamonds than are left. A short one is enough to try it.
    if (shop?.recipe && roads.isConnected(shop)) {
      if (this.screen.building?.id === shop.id) return { text: t('This batch is a long one. Start a quick one'), spot: { act: 'recipe', arg: '0' } };
      return this.world({ text: t('Tap your {0}', t(BUILDINGS[shop.def].name)), spot: { building: shop } });
    }
    return this.workshop() ?? this.wait(t('The next batch is starting'));
  }

  /** How to get what a price asks for. */
  private earn(cost: Cost): Step {
    const gold = this.game.state.coins < (cost.coins ?? 0);
    const b = this.ready(gold ? 'coins' : 'supplies');
    if (b) return this.world({ text: t(gold ? 'You need more gold. Tap the floating coin' : 'You need more supplies. Collect them here'), spot: { building: b } });
    if (gold) return this.wait(t('You need more gold. New coins appear within a minute'));
    return this.workshop() ?? this.wait(t('You need more supplies. Your workshop is making them'));
  }

  private wait(text: string, spot: Spot | null = null): Step {
    return this.world({ text, spot });
  }

  // --- Looking around the city -------------------------------------------------------------

  private owned(is: (b: PlacedBuilding) => boolean): PlacedBuilding | undefined {
    const all = this.game.state.buildings.filter((b) => b.built && is(b));
    return all.find((b) => this.game.roads.isConnected(b)) ?? all[0];
  }

  private ready(kind: 'coins' | 'supplies'): PlacedBuilding | undefined {
    return this.game.buildings.ready().find((b) => !!BUILDINGS[b.def].supplyMult === (kind === 'supplies'));
  }

  private stranded(): PlacedBuilding | null {
    return this.game.state.buildings.find((b) => b.def !== 'road' && !this.game.roads.isConnected(b)) ?? null;
  }

  /** Whether there is room for a building beside a road that leads to the Town Hall. */
  private roadside(def: BuildingDef): boolean {
    const { grid, roads } = this.game;
    const linked = (x: number, y: number) => roads.wouldConnect(def, x, y);
    const spot = grid.findSpot(def, 0, 0, linked);
    return !!spot && linked(spot.x, spot.y);
  }

  /** The next cell to pave: on the shortest way to a building, or else onwards from the end of the path. */
  private nextRoad(to: PlacedBuilding | null): [number, number] | null {
    const { state, grid, roads } = this.game;
    const isRoad = (x: number, y: number) => grid.inBounds(x, y) && grid.at(x, y)?.def === 'road';
    const paths = state.buildings.filter((b) => b.def === 'road' && roads.isLinkedRoad(b.x, b.y));
    if (!to) {
      const ends = paths.reverse().flatMap((b) => DIRS.map(([dx, dy]) => ({ x: b.x + dx, y: b.y + dy, straight: isRoad(b.x - dx, b.y - dy) }))).filter((c) => grid.isFree(c.x, c.y));
      const end = ends.find((c) => c.straight) ?? ends[0];
      if (end) return [end.x, end.y];
    }
    const ground = to && footprint(BUILDINGS[to.def], to.turn);
    const goal = new Set(to ? CityGrid.perimeter(to.x, to.y, ground!.w, ground!.h).map(String) : []);
    const seen = new Set<string>();
    // `first` is the first cell on the way that still needs paving.
    const queue: { x: number; y: number; first: [number, number] | null }[] = [];
    const visit = (x: number, y: number, first: [number, number] | null) => {
      const free = grid.isFree(x, y);
      if (seen.has(`${x},${y}`) || (!free && !isRoad(x, y))) return;
      seen.add(`${x},${y}`);
      queue.push({ x, y, first: first ?? (free ? [x, y] : null) });
    };
    for (const b of paths) visit(b.x, b.y, null);
    const hall = state.buildings.find((b) => b.def === 'townhall')!;
    for (const [x, y] of CityGrid.perimeter(hall.x, hall.y, BUILDINGS.townhall.w, BUILDINGS.townhall.h)) visit(x, y, null);
    for (let i = 0; i < queue.length; i++) {
      const { x, y, first } = queue[i];
      if (first && (!to || goal.has(`${x},${y}`))) return first;
      for (const [dx, dy] of DIRS) visit(x + dx, y + dy, first);
    }
    return null;
  }
}
