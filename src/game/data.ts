import { t } from '../i18n';
import type { Army, BuildingDef, Cost, Era, Looks, LookSlot, ProvinceDef, QuestDef, Reward, TechDef, UnitId } from './types';

export const GRID = 20;
export const PLOT = 4;
export const PLOTS = GRID / PLOT;

export const RP_CAP = 10;
/** How long one research point takes in each age. The store then fills in ten minutes at first and in two hours at last, which is what a visit is worth. */
export const RP_REGEN_MS = [60_000, 300_000, 600_000, 720_000];
/** Buildings bank at most this many finished cycles before they need a harvest. The Great Lighthouse adds to it. */
export const MAX_BANKED_CYCLES = 20;
export const COLLECT_ALL_COST = 5;
export const PREMIUM_PLOT_COST = 60;
export const HAPPY_THRESHOLD = 120;
export const HAPPY_BONUS = 0.2;
export const ARMY_LIMIT = 8;
export const QUEUE_LIMIT = 5;

export const ERAS: { name: string; townHall: string; population: number; happiness: number; coins: number }[] = [
  { name: 'Stone Age', townHall: 'Palisade Hall', population: 20, happiness: 35, coins: 30 },
  { name: 'Bronze Age', townHall: 'Forum', population: 45, happiness: 70, coins: 70 },
  { name: 'Iron Age', townHall: 'Fortified Keep', population: 80, happiness: 120, coins: 150 },
  { name: 'Renaissance', townHall: 'Palazzo', population: 130, happiness: 200, coins: 300 },
];

/** A week of daily gifts. Gold and supplies grow with the age. */
export const DAILY_GIFTS: Reward[] = [{ coins: 150 }, { supplies: 80 }, { rp: 3 }, { coins: 300 }, { supplies: 160 }, { rp: 5 }, { diamonds: 15 }];
export const DAILY_SCALE = [1, 10, 50, 200];

export const TOWNHALL_CYCLE_MS = 60_000;

export const SUPPLY_RECIPES = [
  { name: 'Quick batch', ms: 30_000, amount: 10 },
  { name: 'Steady work', ms: 300_000, amount: 80 },
  { name: 'Long shift', ms: 3_600_000, amount: 400 },
];

const defs: BuildingDef[] = [
  { id: 'townhall', name: 'Town Hall', blurb: 'The heart of your city. Every road must lead here.', category: 'townhall', era: 0, w: 3, h: 3, cost: {}, buildMs: 0, needsRoad: false, unique: true },
  { id: 'road', name: 'Road', blurb: 'Links buildings to the Town Hall. Upgrades with each age.', category: 'road', era: 0, w: 1, h: 1, cost: { coins: 5 }, buildMs: 0, needsRoad: false },

  { id: 'hut', name: 'Thatch Hut', blurb: 'Shelters a few families who pay in shells and coin.', category: 'residential', era: 0, w: 2, h: 2, cost: { coins: 60 }, buildMs: 5_000, population: 14, coins: { amount: 9, ms: 30_000 }, needsRoad: true, next: 'villa' },
  { id: 'workshop', name: 'Flint Workshop', blurb: 'Knaps flint and cures hides into supplies.', category: 'production', era: 0, w: 2, h: 2, cost: { coins: 120 }, buildMs: 8_000, population: -10, supplyMult: 1, needsRoad: true },
  { id: 'longhouse', name: 'Longhouse', blurb: 'Three families, one hearth, and no secrets.', category: 'residential', era: 0, w: 3, h: 2, cost: { coins: 260, supplies: 110 }, buildMs: 25_000, population: 34, coins: { amount: 50, ms: 60_000 }, needsRoad: true, tech: 'timber' },
  { id: 'kiln', name: 'Pottery Kiln', blurb: 'Fired jars keep the grain dry and the traders keen.', category: 'production', era: 0, w: 3, h: 2, cost: { coins: 320, supplies: 140 }, buildMs: 30_000, population: -14, supplyMult: 1.6, needsRoad: true, tech: 'pottery', next: 'smithy' },
  { id: 'totem', name: 'Totem', blurb: 'A carved guardian. Needs no road.', category: 'culture', era: 0, w: 1, h: 1, cost: { coins: 50, supplies: 15 }, buildMs: 4_000, happiness: 14, needsRoad: false, next: 'olive' },
  { id: 'circle', name: 'Stone Circle', blurb: 'Standing stones for solstice feasts.', category: 'culture', era: 0, w: 2, h: 2, cost: { coins: 200, supplies: 100 }, buildMs: 20_000, happiness: 42, needsRoad: true, tech: 'circles', next: 'fountain' },
  { id: 'warcamp', name: 'War Camp', blurb: 'Trains Clubmen.', category: 'military', era: 0, w: 2, h: 2, cost: { coins: 180, supplies: 40 }, buildMs: 12_000, population: -10, trains: ['club'], needsRoad: true, tech: 'warfare' },

  { id: 'villa', name: 'Terracotta Villa', blurb: 'Limestone walls around a sunny courtyard.', category: 'residential', era: 1, w: 2, h: 2, cost: { coins: 900, supplies: 350 }, buildMs: 60_000, population: 30, coins: { amount: 150, ms: 300_000 }, needsRoad: true, next: 'townhouse' },
  { id: 'smithy', name: 'Bronze Smithy', blurb: 'Pours bronze day and night.', category: 'production', era: 1, w: 3, h: 2, cost: { coins: 1500, supplies: 700 }, buildMs: 120_000, population: -22, supplyMult: 2.5, needsRoad: true, next: 'foundry' },
  { id: 'yard', name: 'Training Yard', blurb: 'Trains Spearmen, and Archers once researched.', category: 'military', era: 1, w: 3, h: 2, cost: { coins: 1400, supplies: 900 }, buildMs: 120_000, population: -18, trains: ['spear', 'archer'], needsRoad: true },
  { id: 'olive', name: 'Olive Tree', blurb: 'Shade and gossip. Needs no road.', category: 'culture', era: 1, w: 1, h: 1, cost: { coins: 500, supplies: 200 }, buildMs: 20_000, happiness: 28, needsRoad: false, tech: 'olives', next: 'banner' },
  { id: 'fountain', name: 'Forum Fountain', blurb: 'Running water, the envy of the coast.', category: 'culture', era: 1, w: 2, h: 2, cost: { coins: 2000, supplies: 1000 }, buildMs: 180_000, happiness: 95, needsRoad: true, tech: 'aqueducts', next: 'chapel' },
  { id: 'obelisk', name: 'Sun Obelisk', blurb: 'Its light falls on every home and workshop.', category: 'wonder', era: 1, w: 3, h: 3, cost: { coins: 6000, supplies: 4500 }, buildMs: 900_000, needsRoad: true, tech: 'monuments', unique: true },
  { id: 'library', name: 'Great Library', blurb: 'The monks of Cedar Pass brought their scrolls along.', category: 'wonder', era: 1, w: 3, h: 3, cost: { coins: 9000, supplies: 6500 }, buildMs: 1_200_000, needsRoad: true, province: 'cedar', unique: true },

  { id: 'townhouse', name: 'Timber House', blurb: 'Three storeys of oak beams and warm windows.', category: 'residential', era: 2, w: 2, h: 2, cost: { coins: 8000, supplies: 3600 }, buildMs: 600_000, population: 55, coins: { amount: 500, ms: 600_000 }, needsRoad: true, next: 'merchant' },
  { id: 'foundry', name: 'Iron Foundry', blurb: 'Water-driven hammers and a tall brick stack.', category: 'production', era: 2, w: 3, h: 2, cost: { coins: 12000, supplies: 6000 }, buildMs: 900_000, population: -40, supplyMult: 5, needsRoad: true, next: 'windmill' },
  { id: 'barracks', name: 'Stone Barracks', blurb: 'Trains Heavy Infantry behind thick walls.', category: 'military', era: 2, w: 3, h: 3, cost: { coins: 10000, supplies: 7000 }, buildMs: 900_000, population: -32, trains: ['heavy', 'archer', 'spear'], needsRoad: true },
  { id: 'banner', name: 'Heraldic Banner', blurb: 'Your colours in the wind. Needs no road.', category: 'culture', era: 2, w: 1, h: 1, cost: { coins: 3000, supplies: 1500 }, buildMs: 120_000, happiness: 48, needsRoad: false, tech: 'heraldry', next: 'rider' },
  { id: 'chapel', name: 'Hill Chapel', blurb: 'Bells that carry across the valley.', category: 'culture', era: 2, w: 2, h: 2, cost: { coins: 14000, supplies: 8000 }, buildMs: 1_200_000, happiness: 180, needsRoad: true, tech: 'orders', next: 'playhouse' },
  { id: 'arena', name: 'Grand Arena', blurb: 'Where soldiers become heroes, in front of everyone.', category: 'wonder', era: 2, w: 3, h: 3, cost: { coins: 45000, supplies: 32000 }, buildMs: 3_600_000, needsRoad: true, province: 'citadel', unique: true },
  { id: 'lighthouse', name: 'Great Lighthouse', blurb: 'Ships come and go all night, and the stores never overflow.', category: 'wonder', era: 2, w: 3, h: 3, cost: { coins: 60000, supplies: 42000 }, buildMs: 5_400_000, needsRoad: true, province: 'gull', unique: true },

  { id: 'merchant', name: 'Merchant House', blurb: 'Stepped gables, tall windows and a hoist for the attic.', category: 'residential', era: 3, w: 2, h: 2, cost: { coins: 50000, supplies: 25000 }, buildMs: 2_400_000, population: 90, coins: { amount: 1600, ms: 1_200_000 }, needsRoad: true },
  { id: 'windmill', name: 'Great Windmill', blurb: 'Saws, grinds and pumps for as long as the wind blows.', category: 'production', era: 3, w: 3, h: 2, cost: { coins: 80000, supplies: 42000 }, buildMs: 3_600_000, population: -70, supplyMult: 10, needsRoad: true },
  { id: 'fort', name: 'Star Fort', blurb: 'Trains Musketeers. No ram ever built can get near its walls.', category: 'military', era: 3, w: 3, h: 3, cost: { coins: 85000, supplies: 60000 }, buildMs: 3_600_000, population: -55, trains: ['musket', 'heavy', 'archer', 'spear'], needsRoad: true, tech: 'gunpowder' },
  { id: 'rider', name: 'Bronze Rider', blurb: 'Nobody agrees who it is. Needs no road.', category: 'culture', era: 3, w: 1, h: 1, cost: { coins: 18000, supplies: 10000 }, buildMs: 600_000, happiness: 85, needsRoad: false, tech: 'sculpture' },
  { id: 'playhouse', name: 'Playhouse', blurb: 'Comedy at noon, tragedy by dusk.', category: 'culture', era: 3, w: 2, h: 2, cost: { coins: 85000, supplies: 55000 }, buildMs: 3_600_000, happiness: 330, needsRoad: true, tech: 'theatre' },
  { id: 'cathedral', name: 'Grand Cathedral', blurb: 'Travellers see its dome a day before the city, and half of them stay.', category: 'wonder', era: 3, w: 3, h: 3, cost: { coins: 250000, supplies: 160000 }, buildMs: 14_400_000, needsRoad: true, tech: 'architecture', unique: true },

  { id: 'goldvilla', name: 'Golden Villa', blurb: 'Houses more, pays more, and earns extra in every age.', category: 'residential', era: 0, w: 2, h: 2, cost: { diamonds: 150 }, buildMs: 5_000, population: 60, coins: { amount: 400, ms: 300_000 }, needsRoad: true, premium: true },
  { id: 'goldgarden', name: 'Golden Garden', blurb: 'Gilded hedges and a mirror pool. Needs no road.', category: 'culture', era: 0, w: 2, h: 2, cost: { diamonds: 120 }, buildMs: 5_000, happiness: 220, needsRoad: false, premium: true },

  { id: 'rosearch', name: 'Rose Arch', blurb: 'Everyone takes the long way round to walk through it.', category: 'culture', era: 0, w: 1, h: 1, cost: { diamonds: 15 }, buildMs: 3_000, happiness: 12, needsRoad: false, premium: true, ornament: true },
  { id: 'sundial', name: 'Sundial', blurb: 'Right whenever the sun is, which is more than the miller can say.', category: 'culture', era: 0, w: 1, h: 1, cost: { diamonds: 15 }, buildMs: 3_000, happiness: 12, needsRoad: false, premium: true, ornament: true },
  { id: 'topiary', name: 'Clipped Hedges', blurb: 'A spiral, a ball and a gardener with opinions.', category: 'culture', era: 0, w: 1, h: 1, cost: { diamonds: 20 }, buildMs: 3_000, happiness: 16, needsRoad: false, premium: true, ornament: true },
  { id: 'cherry', name: 'Cherry Tree', blurb: 'In blossom all year. Nobody has asked how.', category: 'culture', era: 0, w: 1, h: 1, cost: { diamonds: 25 }, buildMs: 3_000, happiness: 20, needsRoad: false, premium: true, ornament: true },
  { id: 'lanterns', name: 'Lantern Tree', blurb: 'Paper lamps on every branch. Best under a night sky.', category: 'culture', era: 0, w: 1, h: 1, cost: { diamonds: 30 }, buildMs: 3_000, happiness: 24, needsRoad: false, premium: true, ornament: true },
  { id: 'well', name: 'Wishing Well', blurb: 'Most wishes are about the weather.', category: 'culture', era: 0, w: 1, h: 1, cost: { diamonds: 30 }, buildMs: 3_000, happiness: 24, needsRoad: false, premium: true, ornament: true },
  { id: 'pond', name: 'Swan Pond', blurb: 'Two swans, one pond and a lot of dignity.', category: 'culture', era: 0, w: 2, h: 2, cost: { diamonds: 60 }, buildMs: 5_000, happiness: 50, needsRoad: false, premium: true, ornament: true },
  { id: 'maze', name: 'Hedge Maze', blurb: 'The baker went in on Tuesday.', category: 'culture', era: 0, w: 2, h: 2, cost: { diamonds: 75 }, buildMs: 5_000, happiness: 60, needsRoad: false, premium: true, ornament: true },
  { id: 'pavilion', name: 'Music Pavilion', blurb: 'A copper dome on marble columns, and a lute on Sundays.', category: 'culture', era: 0, w: 2, h: 2, cost: { diamonds: 100 }, buildMs: 5_000, happiness: 80, needsRoad: false, premium: true, ornament: true },
  { id: 'balloon', name: 'Painted Balloon', blurb: 'A few centuries early, and very proud of it.', category: 'culture', era: 0, w: 2, h: 2, cost: { diamonds: 150 }, buildMs: 5_000, happiness: 115, needsRoad: false, premium: true, ornament: true },
  { id: 'carousel', name: 'Carousel', blurb: 'Six wooden horses that have never been anywhere, at full gallop.', category: 'culture', era: 0, w: 2, h: 2, cost: { diamonds: 200 }, buildMs: 5_000, happiness: 150, needsRoad: false, premium: true, ornament: true },
  { id: 'spheres', name: 'The Golden Spheres', blurb: 'Sun, moon and stars in moving rings of gold. The largest ever made, and you can have only one.', category: 'culture', era: 0, w: 3, h: 3, cost: { diamonds: 400 }, buildMs: 10_000, happiness: 300, needsRoad: false, premium: true, ornament: true, unique: true },
];

export const BUILDINGS: Record<string, BuildingDef> = Object.fromEntries(defs.map((d) => [d.id, d]));
export const BUILDING_LIST = defs;

/** What each level of a wonder adds. */
export const WONDER = {
  maxLevel: 10,
  obelisk: { income: 0.06, happiness: 40 },
  library: { speed: 0.1, points: 1 },
  arena: { attack: 0.03 },
  lighthouse: { rounds: 6 },
  cathedral: { workers: 40 },
};
const WONDER_PRICE: Record<string, [coins: number, supplies: number]> = { obelisk: [5000, 3800], library: [6500, 4800], arena: [15000, 11000], lighthouse: [18000, 14000], cathedral: [32000, 24000] };
const MIN = 60_000;
const RAISE_MS = [0, 0, 15 * MIN, 45 * MIN, 90 * MIN, 180 * MIN, 300 * MIN, 480 * MIN, 720 * MIN, 1080 * MIN, 1440 * MIN];

/** Price and time of the step up to `level`. The last five levels are the long game: each costs three times the one before, and a little more in gold, which cities have in plenty. */
export function wonderStep(id: string, level: number): { cost: Cost; ms: number } {
  const price = (base: number, growth: number) => Math.round((base * (level <= 5 ? level : 5 * growth ** (level - 5))) / 100) * 100;
  const coins = price(WONDER_PRICE[id][0], 3.5), supplies = price(WONDER_PRICE[id][1], 3);
  return { cost: level <= 5 ? { coins, supplies } : { coins, supplies, rp: 10 }, ms: RAISE_MS[level] };
}

export function wonderEffect(id: string, level: number): string {
  const { obelisk, library, arena, lighthouse, cathedral } = WONDER;
  switch (id) {
    case 'library': return t('Research points arrive {0}% faster, and {1} more fit in store', Math.round(library.speed * 100 * level), library.points * level);
    case 'arena': return t('+{0}% attack for all units', Math.round(arena.attack * 100 * level));
    case 'lighthouse': return t('Buildings store {0} more rounds while you are away', lighthouse.rounds * level);
    case 'cathedral': return t('{0} travellers stay to work, and need no homes', cathedral.workers * level);
    default: return t('+{0}% gold and supplies, +{1} happiness', Math.round(obelisk.income * 100 * level), obelisk.happiness * level);
  }
}

/** The levels of the harbour. Each adds a berth, and the ship that belongs to it. */
export const HARBOUR: { era: Era; cost: Cost; ms: number }[] = [
  { era: 1, cost: { coins: 2500, supplies: 1200 }, ms: 120_000 },
  { era: 2, cost: { coins: 40000, supplies: 28000 }, ms: 1_800_000 },
  { era: 3, cost: { coins: 400000, supplies: 260000 }, ms: 7_200_000 },
];

export interface RouteDef { id: string; name: string; blurb: string; era: Era; ms: number; cost: Cost; cargo: Cost }

/** What voyages cost and bring is given for the Bronze Age. Later ages multiply it, all but the research points. */
export const SEA_SCALE = [1, 1, 5, 12];
/** The longer a ship is away the less it earns by the hour, so that short trips suit a busy player and long ones a night's sleep. */
export const ROUTES: RouteDef[] = [
  { id: 'banks', name: 'Herring Banks', blurb: 'Full nets, and home again before the tide turns.', era: 1, ms: 5 * MIN, cost: { coins: 60 }, cargo: { supplies: 220 } },
  { id: 'ports', name: 'Olive Ports', blurb: 'They pay well for tools and tiles.', era: 1, ms: 60 * MIN, cost: { supplies: 400 }, cargo: { coins: 3000 } },
  { id: 'spice', name: 'Spice Islands', blurb: 'You smell them before you see them.', era: 2, ms: 240 * MIN, cost: { supplies: 1000 }, cargo: { coins: 7500, rp: 3 } },
  { id: 'jade', name: 'Jade Coast', blurb: 'So far east that the maps are blank.', era: 3, ms: 480 * MIN, cost: { supplies: 1800 }, cargo: { coins: 12000, rp: 6 } },
];

export interface UnitDef {
  id: UnitId;
  name: string;
  era: Era;
  hp: number;
  attack: number;
  range: number;
  move: number;
  initiative: number;
  strongAgainst: UnitId;
  cost: { coins: number; supplies: number };
  trainMs: number;
  tech?: string;
}

/** Counter cycle: Clubmen > Archers > Spearmen > Heavy Infantry > Clubmen. Musketeers stand outside it: they pierce armour and fall quickly up close. */
export const UNITS: Record<UnitId, UnitDef> = {
  club: { id: 'club', name: 'Clubmen', era: 0, hp: 46, attack: 17, range: 1, move: 4, initiative: 8, strongAgainst: 'archer', cost: { coins: 40, supplies: 15 }, trainMs: 10_000 },
  spear: { id: 'spear', name: 'Spearmen', era: 1, hp: 66, attack: 23, range: 1, move: 3, initiative: 6, strongAgainst: 'heavy', cost: { coins: 300, supplies: 200 }, trainMs: 30_000 },
  archer: { id: 'archer', name: 'Archers', era: 1, hp: 46, attack: 21, range: 3, move: 2, initiative: 5, strongAgainst: 'spear', cost: { coins: 380, supplies: 240 }, trainMs: 40_000, tech: 'archery' },
  heavy: { id: 'heavy', name: 'Heavy Infantry', era: 2, hp: 108, attack: 32, range: 1, move: 2, initiative: 3, strongAgainst: 'club', cost: { coins: 2200, supplies: 1700 }, trainMs: 120_000 },
  musket: { id: 'musket', name: 'Musketeers', era: 3, hp: 54, attack: 40, range: 2, move: 3, initiative: 4, strongAgainst: 'heavy', cost: { coins: 9000, supplies: 6500 }, trainMs: 300_000 },
};
export const UNIT_IDS: UnitId[] = ['club', 'spear', 'archer', 'heavy', 'musket'];
/** An army with `count` of every unit. */
export const armyOf = (count: (u: UnitId) => number): Army => Object.fromEntries(UNIT_IDS.map((u) => [u, count(u)])) as Army;

export const TECHS: TechDef[] = [
  { id: 'warfare', name: 'Tribal Warfare', era: 0, col: 0, row: 0, rp: 3, cost: { coins: 80 }, requires: [], effect: 'War Camp and Clubmen', building: 'warcamp', unit: 'club' },
  { id: 'circles', name: 'Stone Circles', era: 0, col: 0, row: 1, rp: 3, cost: { coins: 90, supplies: 20 }, requires: [], effect: 'Stone Circle', building: 'circle' },
  { id: 'settling', name: 'Land Clearing', era: 0, col: 1, row: 1, rp: 5, cost: { coins: 250, supplies: 80 }, requires: ['circles'], effect: '1 Land Expansion', expansion: 1 },
  { id: 'timber', name: 'Post and Beam', era: 0, col: 1, row: 0, rp: 4, cost: { coins: 180, supplies: 60 }, requires: ['warfare'], effect: 'Longhouse', building: 'longhouse' },
  { id: 'pottery', name: 'Pottery', era: 0, col: 2, row: 0, rp: 6, cost: { coins: 350, supplies: 150 }, requires: ['timber'], effect: 'Pottery Kiln', building: 'kiln' },
  { id: 'tally', name: 'Tally Sticks', era: 0, col: 2, row: 1, rp: 6, cost: { coins: 400, supplies: 150 }, requires: ['settling'], effect: '+10% gold', bonus: { coins: 0.1 } },
  { id: 'bronze', name: 'Bronze Working', era: 0, col: 3, row: 0, rp: 9, cost: { coins: 800, supplies: 380 }, requires: ['pottery', 'settling'], effect: 'Advance to the Bronze Age', advanceTo: 1 },

  { id: 'archery', name: 'Archery', era: 1, col: 4, row: 0, rp: 8, cost: { coins: 1800, supplies: 900 }, requires: ['bronze'], effect: 'Archers', unit: 'archer' },
  { id: 'olives', name: 'Olive Groves', era: 1, col: 4, row: 1, rp: 6, cost: { coins: 1500, supplies: 700 }, requires: ['bronze'], effect: 'Olive Tree', building: 'olive' },
  { id: 'monuments', name: 'Monument Building', era: 1, col: 5, row: 0, rp: 12, cost: { coins: 4000, supplies: 2600 }, requires: ['archery'], effect: 'Sun Obelisk (Great Wonder)', building: 'obelisk' },
  { id: 'aqueducts', name: 'Aqueducts', era: 1, col: 5, row: 1, rp: 12, cost: { coins: 3500, supplies: 2000 }, requires: ['olives'], effect: 'Forum Fountain', building: 'fountain' },
  { id: 'weights', name: 'Weights and Measures', era: 1, col: 6, row: 0, rp: 12, cost: { coins: 5000, supplies: 3000 }, requires: ['monuments'], effect: '+10% supplies', bonus: { supplies: 0.1 } },
  { id: 'surveying', name: 'Surveying', era: 1, col: 6, row: 1, rp: 14, cost: { coins: 6000, supplies: 3500 }, requires: ['aqueducts'], effect: '1 Land Expansion', expansion: 1 },
  { id: 'iron', name: 'Iron Smelting', era: 1, col: 7, row: 0, rp: 25, cost: { coins: 20000, supplies: 13000 }, requires: ['weights', 'surveying'], effect: 'Advance to the Iron Age', advanceTo: 2 },

  { id: 'heraldry', name: 'Heraldry', era: 2, col: 8, row: 1, rp: 24, cost: { coins: 20000, supplies: 12000 }, requires: ['iron'], effect: 'Heraldic Banner', building: 'banner' },
  { id: 'plate', name: 'Plate Armour', era: 2, col: 8, row: 0, rp: 28, cost: { coins: 28000, supplies: 22000 }, requires: ['iron'], effect: '+20% attack for all units', bonus: { attack: 0.2 } },
  { id: 'orders', name: 'Monastic Orders', era: 2, col: 9, row: 1, rp: 36, cost: { coins: 35000, supplies: 22000 }, requires: ['heraldry'], effect: 'Hill Chapel', building: 'chapel' },
  { id: 'guilds', name: 'Guild Charters', era: 2, col: 9, row: 0, rp: 40, cost: { coins: 45000, supplies: 30000 }, requires: ['plate'], effect: '+15% supplies', bonus: { supplies: 0.15 } },
  { id: 'reclaim', name: 'Marsh Drainage', era: 2, col: 10, row: 1, rp: 44, cost: { coins: 55000, supplies: 38000 }, requires: ['orders'], effect: '2 Land Expansions', expansion: 2 },
  { id: 'banking', name: 'Merchant Banking', era: 2, col: 10, row: 0, rp: 48, cost: { coins: 75000, supplies: 55000 }, requires: ['guilds'], effect: '+15% gold', bonus: { coins: 0.15 } },
  { id: 'printing', name: 'Printing Press', era: 2, col: 11, row: 0, rp: 80, cost: { coins: 200000, supplies: 140000 }, requires: ['banking', 'reclaim'], effect: 'Advance to the Renaissance', advanceTo: 3 },

  { id: 'gunpowder', name: 'Gunpowder', era: 3, col: 12, row: 0, rp: 60, cost: { coins: 300000, supplies: 200000 }, requires: ['printing'], effect: 'Star Fort and Musketeers', building: 'fort', unit: 'musket' },
  { id: 'sculpture', name: 'Bronze Casting', era: 3, col: 12, row: 1, rp: 50, cost: { coins: 240000, supplies: 150000 }, requires: ['printing'], effect: 'Bronze Rider', building: 'rider' },
  { id: 'architecture', name: 'Architecture', era: 3, col: 13, row: 0, rp: 80, cost: { coins: 700000, supplies: 480000 }, requires: ['gunpowder'], effect: 'Grand Cathedral (Great Wonder)', building: 'cathedral' },
  { id: 'theatre', name: 'Theatre', era: 3, col: 13, row: 1, rp: 70, cost: { coins: 600000, supplies: 400000 }, requires: ['sculpture'], effect: 'Playhouse', building: 'playhouse' },
  { id: 'exchange', name: 'Stock Exchange', era: 3, col: 14, row: 0, rp: 100, cost: { coins: 1400000, supplies: 950000 }, requires: ['architecture'], effect: '+20% gold and supplies', bonus: { coins: 0.2, supplies: 0.2 } },
  { id: 'cartography', name: 'Cartography', era: 3, col: 14, row: 1, rp: 90, cost: { coins: 1200000, supplies: 850000 }, requires: ['theatre'], effect: '2 Land Expansions', expansion: 2 },
];

export const PROVINCES: ProvinceDef[] = [
  { id: 'reed', name: 'Reed Marsh', era: 0, lore: 'Fisher clans hold the shallows west of your valley.', army: { club: 2 }, negotiate: { coins: 250, supplies: 120 }, reward: { coins: 300, supplies: 100, diamonds: 10, rp: 2 }, requires: [] },
  { id: 'flint', name: 'Flint Hills', era: 0, lore: 'Good stone, stubborn neighbours.', army: { club: 5 }, negotiate: { coins: 600, supplies: 300 }, reward: { coins: 350, expansion: 1, rp: 3 }, requires: ['reed'] },
  { id: 'copper', name: 'Copper Coast', era: 1, lore: 'Harbours rich with ore and hired spears.', army: { spear: 3, archer: 2 }, negotiate: { coins: 8100, supplies: 4500 }, reward: { coins: 5400, supplies: 3600, diamonds: 25, rp: 3 }, requires: ['reed'] },
  { id: 'cedar', name: 'Cedar Pass', era: 1, lore: 'Archers watch every bend of the mountain road.', army: { spear: 3, archer: 4 }, negotiate: { coins: 14000, supplies: 8100 }, reward: { supplies: 6800, expansion: 1, rp: 4 }, requires: ['flint', 'copper'], treasure: true },
  { id: 'march', name: 'Iron March', era: 2, lore: 'A frontier of forts and heavy boots.', army: { heavy: 3, spear: 2, archer: 2 }, negotiate: { coins: 56000, supplies: 36000 }, reward: { coins: 40000, supplies: 24000, diamonds: 40, rp: 5 }, requires: ['cedar'] },
  { id: 'citadel', name: 'High Citadel', era: 2, lore: 'The last banner on the continent that is not yours.', army: { heavy: 5, archer: 3 }, negotiate: { coins: 110000, supplies: 72000 }, reward: { coins: 64000, diamonds: 100, expansion: 1, rp: 6 }, requires: ['march'], treasure: true },

  // Across the sea, once the continent is yours.
  { id: 'gull', name: 'Gull Harbour', era: 2, lore: 'A pirate port, and the only safe landing on the far shore.', army: { spear: 7, archer: 3 }, negotiate: { coins: 140000, supplies: 96000 }, reward: { coins: 72000, supplies: 48000, diamonds: 30, rp: 4 }, requires: ['citadel'] },
  { id: 'salt', name: 'Salt Steppe', era: 2, lore: 'White plains where armoured columns can be seen a day away.', army: { heavy: 6, spear: 3 }, negotiate: { coins: 180000, supplies: 120000 }, reward: { supplies: 80000, expansion: 1 }, requires: ['gull'] },
  { id: 'amber', name: 'Amber Forest', era: 2, lore: 'Bowmen in every tree, and a fortune in resin under the roots.', army: { archer: 6, spear: 3 }, negotiate: { coins: 180000, supplies: 120000 }, reward: { coins: 96000, expansion: 1 }, requires: ['gull'] },
  { id: 'storm', name: 'Storm Cape', era: 2, lore: 'Black cliffs, bad weather and worse company.', army: { heavy: 4, archer: 5 }, negotiate: { coins: 240000, supplies: 160000 }, reward: { coins: 110000, supplies: 72000, diamonds: 40 }, requires: ['salt'] },
  { id: 'ember', name: 'Ember Mountain', era: 2, lore: 'The spear clans say the mountain fights on their side.', army: { spear: 9, archer: 3 }, negotiate: { coins: 240000, supplies: 160000 }, reward: { coins: 80000, supplies: 96000, expansion: 1 }, requires: ['amber'] },
  { id: 'crown', name: 'Crown Isle', era: 2, lore: 'Every king across the sea was crowned here. You could be the last.', army: { heavy: 6, archer: 3, club: 2 }, negotiate: { coins: 400000, supplies: 280000 }, reward: { coins: 200000, supplies: 120000, diamonds: 60 }, requires: ['storm', 'ember'], treasure: true },

  // The New World, for cities that have learnt to sail beyond the charts.
  { id: 'compass', name: 'Compass Isles', era: 3, lore: 'Three islets where every chart ends. Their wreckers would like it to stay that way.', army: { archer: 5, musket: 2 }, negotiate: { coins: 1000000, supplies: 720000 }, reward: { coins: 520000, supplies: 320000, diamonds: 30, rp: 5 }, requires: ['crown'] },
  { id: 'mist', name: 'Mist Highlands', era: 3, lore: 'You hear the archers long before you see them, if you see them.', army: { archer: 6, musket: 3 }, negotiate: { coins: 1400000, supplies: 980000 }, reward: { supplies: 520000, expansion: 1 }, requires: ['compass'] },
  { id: 'glass', name: 'Glass Desert', era: 3, lore: 'Lightning turned the sand to glass. Men in full armour guard every well.', army: { heavy: 6, musket: 2 }, negotiate: { coins: 1400000, supplies: 980000 }, reward: { coins: 650000, expansion: 1 }, requires: ['compass'] },
  { id: 'thunder', name: 'Thunder Falls', era: 3, lore: 'The river drops half a mile, and nobody below can hear an order.', army: { spear: 6, musket: 4 }, negotiate: { coins: 2100000, supplies: 1400000 }, reward: { coins: 780000, supplies: 520000, diamonds: 40 }, requires: ['mist'] },
  { id: 'painted', name: 'Painted Cliffs', era: 3, lore: 'A harbour cut into red rock, with a gun behind every window.', army: { heavy: 5, musket: 4 }, negotiate: { coins: 2100000, supplies: 1400000 }, reward: { coins: 780000, supplies: 520000, diamonds: 40 }, requires: ['glass'] },
  { id: 'cloud', name: 'Cloud Terraces', era: 3, lore: 'Fields stacked up to the snow line. The way up is one stair wide.', army: { heavy: 5, archer: 2, musket: 2 }, negotiate: { coins: 2900000, supplies: 2000000 }, reward: { coins: 1000000, supplies: 780000, diamonds: 50 }, requires: ['thunder'] },
  { id: 'horizon', name: 'World’s End', era: 3, lore: 'The last port on the last coast. Beyond it there is only the sunrise.', army: { heavy: 5, archer: 1, musket: 5 }, negotiate: { coins: 5200000, supplies: 3600000 }, reward: { coins: 2000000, supplies: 1300000, diamonds: 100 }, requires: ['cloud', 'painted'], treasure: true },
];

export const RAIDERS = 'raiders';

/** Raiders are never conquered. They return with one of three armies, which grow over the first twelve wins. In the last age they bring guns and richer ships. */
export function raiders(wins: number, era: Era = 2): ProvinceDef {
  const grow = Math.min(4, Math.floor(wins / 3)), late = era > 2, more = Math.floor(grow / 2);
  const army = late
    ? [{ spear: 4 + grow, musket: 3 }, { archer: 3 + grow, musket: 3 }, { heavy: 4 + more, musket: 2 + more }][wins % 3]
    : [{ club: 5 + grow, archer: 3 }, { spear: 5 + grow, archer: 3 }, { heavy: 4 + more, spear: 3 }][wins % 3];
  return {
    id: RAIDERS, name: 'Raider Isles', era: 2, lore: 'Beat them and they scatter. By the time you have counted the loot, another fleet is on the horizon.',
    army, negotiate: {}, reward: { coins: (12000 + 2400 * grow) * (late ? 10 : 1), supplies: (8000 + 1600 * grow) * (late ? 10 : 1) }, requires: ['crown'],
  };
}

/** How many of the first quests introduce the game. `Guide` leads the way through them. */
export const FIRST_STEPS = 20;

export const QUESTS: QuestDef[] = [
  { title: 'Collect your first gold', hint: 'Tap a floating coin, or drag across several at once.', lesson: 'Your buildings fill up again on their own, even while you are away.', stat: 'collected', target: 2, reward: { coins: 80, rp: 1 } },
  { title: 'Build 2 Huts', hint: 'Open Build, pick the Thatch Hut and place it beside the path.', lesson: 'More people pay more gold, and some of them can go to work.', stat: 'huts', target: 2, reward: { coins: 100 }, help: 'build' },
  { title: 'Connect a road', hint: 'Homes and workshops only work beside a road to the Town Hall. Lay 2 tiles.', lesson: 'You now have room for more buildings along the road.', stat: 'roads', target: 2, reward: { coins: 80, supplies: 20 }, help: 'build' },
  { title: 'Build a Flint Workshop', hint: 'You will find it under Production.', lesson: 'It keeps 10 of your people busy. Homes bring more.', stat: 'workshops', target: 1, reward: { supplies: 40 }, help: 'build' },
  { title: 'Start a production', hint: 'Tap the finished workshop and choose a timer.', lesson: 'Supplies pay for better buildings. Before you leave the game, pick the longest timer.', stat: 'productions', target: 1, reward: { supplies: 30, diamonds: 5 } },
  { title: 'Raise a Totem', hint: 'You will find it under Culture. It makes people happy.', lesson: `At ${HAPPY_THRESHOLD}% happiness the whole city earns 20% more.`, stat: 'culture', target: 1, reward: { coins: 100, rp: 1 }, help: 'build' },
  { title: 'Research a technology', hint: 'Open Research and invest points in Tribal Warfare.', lesson: 'Research points arrive on their own. You can store up to 10.', stat: 'techs', target: 1, reward: { coins: 100, supplies: 40, rp: 1 }, help: 'research' },
  { title: 'Train 3 Clubmen', hint: 'Build a War Camp, then tap it to train.', lesson: 'Units you lose in battle are gone. Those that survive heal.', stat: 'trained', target: 3, reward: { coins: 100, supplies: 60, rp: 1 }, help: 'build' },
  { title: 'Conquer your first sector', hint: 'Open the Map and take Reed Marsh by treaty or battle.', lesson: 'Every sector pays a reward and opens the way to the next.', stat: 'conquered', target: 1, reward: { coins: 150, supplies: 60, rp: 1, diamonds: 5 }, help: 'map' },
  { title: 'Hurry a job', hint: 'Diamonds finish any work at once. Tap a busy building to see the price.', lesson: 'Quests, sectors and daily gifts bring more diamonds.', stat: 'hurried', target: 1, reward: { coins: 150, diamonds: 10 } },
  { title: 'Raise a Stone Circle', hint: 'Research Stone Circles first. Then you will find it under Culture.', lesson: 'Most buildings have to be learnt before they can be built.', stat: 'built', of: 'circle', target: 1, reward: { coins: 150, supplies: 60 }, help: 'build' },
  { title: 'Claim new land', hint: 'Land Clearing gives you a free piece. Tap a signpost at the edge of your city.', lesson: 'Some technologies and sectors give you land for free.', stat: 'land', target: 1, reward: { coins: 200, supplies: 80 } },
  { title: 'Build a Longhouse', hint: 'Research Post and Beam first. It holds more people than two huts.', lesson: 'The later the age, the more gold a home can keep for you while you are away.', stat: 'built', of: 'longhouse', target: 1, reward: { coins: 200, supplies: 80 }, help: 'build' },
  { title: 'Take the Flint Hills', hint: 'Train a few more Clubmen, or save up for the treaty.', lesson: 'A bigger army wins more easily and loses fewer men.', stat: 'province', of: 'flint', target: 1, reward: { coins: 250, supplies: 120 }, help: 'map' },
  { title: 'Fire up a Pottery Kiln', hint: 'Research Pottery first. The kiln needs 14 free workers.', lesson: 'It makes more than a workshop, and can be turned into a smithy later.', stat: 'built', of: 'kiln', target: 1, reward: { coins: 200, supplies: 120, rp: 2 }, help: 'build' },
  { title: 'Open a second workshop', hint: 'Another Flint Workshop needs 10 free workers.', lesson: 'Set one to a quick batch and the other to a long one, and you will rarely wait.', stat: 'built', of: 'workshop', target: 2, reward: { coins: 200, supplies: 120, rp: 1 }, help: 'build' },
  { title: 'Grow to 120 residents', hint: 'Huts and longhouses bring people. Culture keeps them happy.', lesson: 'More people pay more, and more of them are free to work.', stat: 'population', target: 120, reward: { coins: 250, supplies: 100, rp: 2 }, help: 'build' },
  { title: 'Reach 90% happiness', hint: 'Totems and stone circles lift the mood. Totems need no road.', lesson: `Keep going. At ${HAPPY_THRESHOLD}% everyone works harder, and you earn 20% more.`, stat: 'happiness', target: 90, reward: { coins: 250, supplies: 100, rp: 1, diamonds: 5 }, help: 'build' },
  { title: 'Bring in 400 supplies', hint: 'Keep the kiln and the workshops busy. Everything you have collected so far counts.', lesson: 'You have all it takes for the next age now.', stat: 'goods', target: 400, reward: { coins: 300, supplies: 120, rp: 2 } },
  { title: 'Reach the Bronze Age', hint: 'Research Bronze Working to raise a new Town Hall.', lesson: 'Research now takes longer, but your points add up while you are away. Come back later and spend them.', stat: 'bronze', target: 1, reward: { coins: 1500, supplies: 700, diamonds: 40 }, help: 'research' },

  { title: 'Build 2 Terracotta Villas', hint: 'They pay far more than huts. Tap a hut to turn it into one, or build new ones.', stat: 'built', of: 'villa', target: 2, reward: { coins: 1400, supplies: 450 }, help: 'build' },
  { title: 'Open a Bronze Smithy', hint: 'It needs 22 free workers. Pick a timer once it stands.', stat: 'built', of: 'smithy', target: 1, reward: { supplies: 1100, rp: 2 }, help: 'build' },
  { title: 'Carry out an order', hint: 'Three new orders hang in the town square every day.', stat: 'orders', target: 1, reward: { coins: 1500, supplies: 900, rp: 2 }, help: 'square' },
  { title: 'Have 4 Spearmen ready', hint: 'Build a Training Yard, then tap it to train.', stat: 'army', of: 'spear', target: 4, reward: { coins: 1800, supplies: 900 }, help: 'build' },
  { title: 'Take the Copper Coast', hint: 'Open the Map and win it by treaty or battle.', stat: 'province', of: 'copper', target: 1, reward: { coins: 2200, supplies: 1400, diamonds: 10 }, help: 'map' },
  { title: 'Build the harbour', hint: 'The river mouth below your city is deep enough for ships.', stat: 'harbour', target: 1, reward: { coins: 1800, supplies: 1100 }, help: 'harbour' },
  { title: 'Send a ship to sea', hint: 'Open the harbour and choose where it should go.', stat: 'voyages', target: 1, reward: { coins: 1800, supplies: 900, rp: 2 }, help: 'harbour' },
  { title: 'Research 9 technologies', hint: 'Research points add up while you are away.', stat: 'techs', target: 9, reward: { coins: 2200, rp: 2 }, help: 'research' },
  { title: `Reach ${HAPPY_THRESHOLD}% happiness`, hint: 'More culture, or fewer residents. The city then earns 20% more.', stat: 'happiness', target: HAPPY_THRESHOLD, reward: { coins: 2700, rp: 2 }, help: 'build' },
  { title: 'Grow to 300 residents', hint: 'Villas are the quickest way. Culture has to keep up.', stat: 'population', target: 300, reward: { coins: 3200, supplies: 1800 }, help: 'build' },
  { title: 'Raise the Sun Obelisk', hint: 'Research Monument Building, then connect the wonder by road.', stat: 'wonder', target: 1, reward: { coins: 3600, supplies: 2700, diamonds: 15 }, help: 'build' },
  { title: 'Take Cedar Pass', hint: 'Flint Hills and the Copper Coast come first.', stat: 'province', of: 'cedar', target: 1, reward: { coins: 4500, supplies: 2700, rp: 3 }, help: 'map' },
  { title: 'Find 2 treasures', hint: 'Festivals bring them, and so do ships and some sectors.', stat: 'treasures', target: 2, reward: { coins: 5000, supplies: 3000, rp: 4 }, help: 'square' },
  { title: 'Reach the Iron Age', hint: 'Research Iron Smelting.', stat: 'tech', of: 'iron', target: 1, reward: { coins: 6800, supplies: 4500, diamonds: 40 }, help: 'research' },
  { title: 'Found the Great Library', hint: 'Cedar Pass gave you the plans. Research points will arrive faster.', stat: 'wonder', of: 'library', target: 1, reward: { coins: 4500, supplies: 2700, rp: 5 }, help: 'build' },

  { title: 'Build 2 Timber Houses', hint: 'Each holds 55 people.', stat: 'built', of: 'townhouse', target: 2, reward: { coins: 9600, supplies: 4800 }, help: 'build' },
  { title: 'Light an Iron Foundry', hint: 'It needs 40 free workers and outproduces everything else.', stat: 'built', of: 'foundry', target: 1, reward: { supplies: 9600, rp: 3 }, help: 'build' },
  { title: 'Have 5 Heavy Infantry ready', hint: 'Build Stone Barracks, then tap them to train.', stat: 'army', of: 'heavy', target: 5, reward: { coins: 12000, supplies: 8000 }, help: 'build' },
  { title: 'Research Plate Armour', hint: 'All your units hit 20% harder.', stat: 'tech', of: 'plate', target: 1, reward: { coins: 16000, supplies: 8000 }, help: 'research' },
  { title: 'Raise the obelisk to level 3', hint: 'Tap the Sun Obelisk to raise it.', stat: 'wonder', target: 3, reward: { coins: 16000, supplies: 12000, diamonds: 20 } },
  { title: 'Take the High Citadel', hint: 'The Iron March stands in the way.', stat: 'province', of: 'citadel', target: 1, reward: { coins: 32000, supplies: 20000, diamonds: 25 }, help: 'map' },
  { title: 'Open the Grand Arena', hint: 'A wonder that makes every unit hit harder.', stat: 'wonder', of: 'arena', target: 1, reward: { coins: 24000, supplies: 16000, diamonds: 10 }, help: 'build' },
  { title: 'Carry out 20 orders', hint: 'Every one counts, whatever the day.', stat: 'orders', target: 20, reward: { coins: 40000, supplies: 25000, diamonds: 15 }, help: 'square' },
  { title: 'Land at Gull Harbour', hint: 'Open the Map and look across the sea.', stat: 'province', of: 'gull', target: 1, reward: { coins: 32000, supplies: 24000 }, help: 'map' },
  { title: 'Light the Great Lighthouse', hint: 'A wonder that lets buildings store more while you are away.', stat: 'wonder', of: 'lighthouse', target: 1, reward: { coins: 32000, supplies: 24000, diamonds: 10 }, help: 'build' },
  { title: 'Enlarge the harbour', hint: 'Room for a second ship, so two can be at sea at once.', stat: 'harbour', target: 2, reward: { coins: 32000, supplies: 20000, diamonds: 10 }, help: 'harbour' },
  { title: 'Grow to 500 residents', hint: 'Claim more land if you run out of room.', stat: 'population', target: 500, reward: { coins: 40000, supplies: 24000, diamonds: 20 }, help: 'build' },
  { title: 'Research 21 technologies', hint: 'The last ones of the Iron Age raise gold and supplies for good.', stat: 'techs', target: 21, reward: { coins: 48000, supplies: 32000, diamonds: 30 }, help: 'research' },
  { title: 'Raise the obelisk to level 5', hint: 'Every level takes longer than the one before. The obelisk shines on meanwhile.', stat: 'wonder', target: 5, reward: { coins: 64000, supplies: 40000 } },
  { title: 'Find 8 treasures', hint: 'A full shelf in the collection helps the city for good.', stat: 'treasures', target: 8, reward: { coins: 60000, supplies: 40000, diamonds: 20 }, help: 'square' },
  { title: 'Rule Crown Isle', hint: 'Storm Cape and Ember Mountain guard the crossing.', stat: 'province', of: 'crown', target: 1, reward: { coins: 120000, supplies: 80000, diamonds: 60 }, help: 'map' },
  { title: 'Raise 20 levels of wonders', hint: `All your wonders count together. Each can reach level ${WONDER.maxLevel}.`, stat: 'wonders', target: 20, reward: { coins: 160000, supplies: 120000, diamonds: 60 } },

  { title: 'Enter the Renaissance', hint: 'Research the Printing Press.', stat: 'tech', of: 'printing', target: 1, reward: { coins: 200000, supplies: 130000, diamonds: 40 }, help: 'research' },
  { title: 'Build 2 Merchant Houses', hint: 'Each holds 90 people. Timber Houses can be upgraded where they stand.', stat: 'built', of: 'merchant', target: 2, reward: { coins: 130000, supplies: 78000 }, help: 'build' },
  { title: 'Set a Great Windmill turning', hint: 'It needs 70 free workers.', stat: 'built', of: 'windmill', target: 1, reward: { supplies: 160000, rp: 4 }, help: 'build' },
  { title: 'Have 5 Musketeers ready', hint: 'Research Gunpowder, build a Star Fort, then tap it to train.', stat: 'army', of: 'musket', target: 5, reward: { coins: 200000, supplies: 130000 }, help: 'build' },
  { title: 'Land on the Compass Isles', hint: 'Open the Map and turn to the New World.', stat: 'province', of: 'compass', target: 1, reward: { coins: 260000, supplies: 160000, diamonds: 15 }, help: 'map' },
  { title: 'Complete the harbour', hint: 'A third berth, and a customs house to count it all.', stat: 'harbour', target: 3, reward: { coins: 260000, supplies: 180000, diamonds: 15 }, help: 'harbour' },
  { title: 'Raise the Grand Cathedral', hint: 'Research Architecture. Travellers who stay will work without asking for a home.', stat: 'wonder', of: 'cathedral', target: 1, reward: { coins: 320000, supplies: 200000, diamonds: 15 }, help: 'build' },
  { title: 'Open a Playhouse', hint: 'Research Theatre. A Hill Chapel can be turned into one.', stat: 'built', of: 'playhouse', target: 1, reward: { coins: 260000, supplies: 180000 }, help: 'build' },
  { title: 'Grow to 1,200 residents', hint: 'Upgrade your homes, and give them culture to match.', stat: 'population', target: 1200, reward: { coins: 390000, supplies: 260000, diamonds: 20 }, help: 'build' },
  { title: 'Research every technology', hint: 'The Stock Exchange raises gold and supplies for good.', stat: 'techs', target: TECHS.length, reward: { coins: 520000, supplies: 320000, diamonds: 30 }, help: 'research' },
  { title: 'Raise the cathedral to level 5', hint: 'Watch its dome close over the city.', stat: 'wonder', of: 'cathedral', target: 5, reward: { coins: 650000, supplies: 460000 } },
  { title: 'Reach World’s End', hint: 'The Cloud Terraces and the Painted Cliffs guard the last coast.', stat: 'province', of: 'horizon', target: 1, reward: { coins: 1300000, supplies: 910000, diamonds: 80 }, help: 'map' },
  { title: 'Raise 35 levels of wonders', hint: 'All five wonders count together.', stat: 'wonders', target: 35, reward: { coins: 1600000, supplies: 1000000, diamonds: 80 } },
  { title: 'Send 25 ships to sea', hint: 'Every ship that has ever left your harbour counts.', stat: 'voyages', target: 25, reward: { coins: 1000000, supplies: 650000, diamonds: 40 }, help: 'harbour' },
  { title: 'Carry out 100 orders', hint: 'Every one counts, whatever the day.', stat: 'orders', target: 100, reward: { coins: 1500000, supplies: 1000000, diamonds: 50 }, help: 'square' },
  { title: 'Find 20 treasures', hint: 'Long voyages and full festival weeks bring the most.', stat: 'treasures', target: 20, reward: { coins: 2000000, supplies: 1400000, diamonds: 60 }, help: 'square' },
];

/** Royal decrees follow the last quest without end. Each round of three asks for a little more, up to a limit. */
export function decree(n: number): QuestDef {
  const round = Math.min(5, Math.floor(n / 3));
  const reward = { coins: 200_000 + 40_000 * round, supplies: 130_000 + 26_000 * round };
  const hint = 'A royal decree. There is always another.';
  switch (n % 3) {
    case 0: return { title: t('Harvest {0} buildings', 20 + 4 * round), hint, stat: 'collected', target: 20 + 4 * round, reward, fresh: true };
    case 1: return { title: t('Train {0} units', 5 + round), hint, stat: 'trained', target: 5 + round, reward, fresh: true };
    default: return { title: 'Drive off the raiders', hint: 'Find them on the Map, across the sea.', stat: 'raids', target: 1, reward: { ...reward, diamonds: 5 }, help: 'map', fresh: true };
  }
}

export interface ThemeDef {
  id: string;
  name: string;
  slot: LookSlot;
  blurb: string;
  diamonds: number;
}
/** The looks every city starts with. They cost nothing. */
export const PLAIN_LOOKS: Looks = { townhall: 'classic', biome: 'valley', sky: 'day', roofs: 'plain', roads: 'town', sails: 'linen' };
/** Looks for diamonds change nothing but what a city looks like. Each is bought once, and every one can be tried on first. */
export const THEMES: ThemeDef[] = [
  { id: 'classic', name: 'Classic Hall', slot: 'townhall', blurb: 'The natural materials of each age.', diamonds: 0 },
  { id: 'rose', name: 'Rose Palace', slot: 'townhall', blurb: 'Blushing plaster, plum roofs and a great deal of copper.', diamonds: 90 },
  { id: 'marble', name: 'Royal Marble', slot: 'townhall', blurb: 'White marble, lapis roofs and gilded trim in every age.', diamonds: 120 },
  { id: 'jade', name: 'Jade Court', slot: 'townhall', blurb: 'Dark timber under roofs as green as the river.', diamonds: 140 },
  { id: 'midnight', name: 'Midnight Keep', slot: 'townhall', blurb: 'Black stone and silver. Nobody arrives late to a meeting here.', diamonds: 180 },
  { id: 'gilded', name: 'House of Gold', slot: 'townhall', blurb: 'The roof is gold. So is the trim. Restraint was discussed.', diamonds: 400 },

  { id: 'valley', name: 'Green Valley', slot: 'biome', blurb: 'The coast in early summer.', diamonds: 0 },
  { id: 'south', name: 'Southern Summer', slot: 'biome', blurb: 'Bleached grass, silver olives and red earth.', diamonds: 80 },
  { id: 'autumn', name: 'Autumn Valley', slot: 'biome', blurb: 'Copper woods and golden meadows.', diamonds: 100 },
  { id: 'lavender', name: 'Lavender Hills', slot: 'biome', blurb: 'Purple meadows that the bees talk about for weeks.', diamonds: 120 },
  { id: 'spring', name: 'Blossom Valley', slot: 'biome', blurb: 'Every tree on the coast in flower at once.', diamonds: 140 },
  { id: 'winter', name: 'First Snow', slot: 'biome', blurb: 'White fields and frosted pines. The deer look splendid.', diamonds: 180 },

  { id: 'day', name: 'Fair Weather', slot: 'sky', blurb: 'A warm afternoon with a few clouds.', diamonds: 0 },
  { id: 'dawn', name: 'Rosy Dawn', slot: 'sky', blurb: 'Pink light, long shadows and the first bread.', diamonds: 90 },
  { id: 'dusk', name: 'Golden Evening', slot: 'sky', blurb: 'The hour painters wait for, all day long.', diamonds: 120 },
  { id: 'night', name: 'Moonlit Night', slot: 'sky', blurb: 'Blue moonlight, and a lamp in every window.', diamonds: 220 },

  { id: 'plain', name: 'Natural Roofs', slot: 'roofs', blurb: 'Straw, clay and slate, as they come.', diamonds: 0 },
  { id: 'saffron', name: 'Saffron Roofs', slot: 'roofs', blurb: 'The whole town in warm yellow.', diamonds: 70 },
  { id: 'azure', name: 'Azure Roofs', slot: 'roofs', blurb: 'Blue as the bay on a clear morning.', diamonds: 70 },
  { id: 'verdigris', name: 'Copper Roofs', slot: 'roofs', blurb: 'Green with age, from the first day.', diamonds: 80 },
  { id: 'plum', name: 'Plum Roofs', slot: 'roofs', blurb: 'A colour the neighbours cannot afford.', diamonds: 90 },

  { id: 'town', name: 'Town Roads', slot: 'roads', blurb: 'Earth, cobbles, paving and brick, one for each age.', diamonds: 0 },
  { id: 'gravel', name: 'White Gravel', slot: 'roads', blurb: 'Raked every morning by someone very patient.', diamonds: 40 },
  { id: 'mosaic', name: 'Sea Mosaic', slot: 'roads', blurb: 'Blue and white tiles in a pattern of waves.', diamonds: 110 },
  { id: 'golden', name: 'Golden Brick', slot: 'roads', blurb: 'Follow it. It leads to the Town Hall.', diamonds: 160 },

  { id: 'linen', name: 'Plain Linen', slot: 'sails', blurb: 'The sails each ship was built with.', diamonds: 0 },
  { id: 'bluesails', name: 'Blue Stripes', slot: 'sails', blurb: 'White and sea blue, easy to spot from the quay.', diamonds: 40 },
  { id: 'blacksails', name: 'Black Sails', slot: 'sails', blurb: 'Honest merchants. Really.', diamonds: 70 },
  { id: 'royalsails', name: 'Purple and Gold', slot: 'sails', blurb: 'The dye alone cost a voyage.', diamonds: 100 },
];

export interface ComfortDef { id: string; name: string; blurb: string; diamonds: number }
/** Bought once and kept for good. They save trips and taps, and leave the length of the ages alone. */
export const COMFORTS: Record<'steward' | 'drill' | 'cellars', ComfortDef> = {
  drill: { id: 'drill', name: 'Longer Muster Roll', blurb: 'Every barracks takes ten recruits in a row instead of five.', diamonds: 90 },
  steward: { id: 'steward', name: 'Town Steward', blurb: '“Collect all” costs nothing any more, as often as you like.', diamonds: 180 },
  cellars: { id: 'cellars', name: 'Deep Cellars', blurb: 'Homes and workshops put four more rounds aside while you are away.', diamonds: 240 },
};
/** What the longer roll and the cellars add. */
export const LONG_QUEUE = 10, CELLAR_ROUNDS = 4;
