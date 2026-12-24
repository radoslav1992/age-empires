import type { BuildingDef, Era, ProvinceDef, QuestDef, TechDef, UnitId } from './types';

export const GRID = 20;
export const PLOT = 4;
export const PLOTS = GRID / PLOT;

export const RP_CAP = 10;
export const RP_REGEN_MS = 60_000;
/** Buildings bank at most this many finished cycles before they need a harvest. */
export const MAX_BANKED_CYCLES = 20;
export const COLLECT_ALL_COST = 5;
export const PREMIUM_PLOT_COST = 60;
export const HAPPY_THRESHOLD = 120;
export const HAPPY_BONUS = 0.2;
export const ARMY_LIMIT = 8;
export const QUEUE_LIMIT = 5;

export const ERAS: { name: string; townHall: string; population: number; happiness: number; coins: number }[] = [
  { name: 'Stone Age', townHall: 'Palisade Hall', population: 20, happiness: 35, coins: 40 },
  { name: 'Bronze Age', townHall: 'Forum', population: 45, happiness: 70, coins: 120 },
  { name: 'Iron Age', townHall: 'Fortified Keep', population: 80, happiness: 120, coins: 300 },
];

export const TOWNHALL_CYCLE_MS = 60_000;

export const SUPPLY_RECIPES = [
  { name: 'Quick batch', ms: 30_000, amount: 20 },
  { name: 'Steady work', ms: 120_000, amount: 65 },
  { name: 'Long shift', ms: 300_000, amount: 140 },
];

const defs: BuildingDef[] = [
  { id: 'townhall', name: 'Town Hall', blurb: 'The heart of your city. Every road must lead here.', category: 'townhall', era: 0, w: 3, h: 3, cost: {}, buildMs: 0, needsRoad: false, unique: true },
  { id: 'road', name: 'Road', blurb: 'Links buildings to the Town Hall. Upgrades with each age.', category: 'road', era: 0, w: 1, h: 1, cost: { coins: 5 }, buildMs: 0, needsRoad: false },

  { id: 'hut', name: 'Thatch Hut', blurb: 'Shelters a few families who pay in shells and coin.', category: 'residential', era: 0, w: 2, h: 2, cost: { coins: 60 }, buildMs: 4_000, population: 14, coins: { amount: 18, ms: 30_000 }, needsRoad: true },
  { id: 'workshop', name: 'Flint Workshop', blurb: 'Knaps flint and cures hides into supplies.', category: 'production', era: 0, w: 2, h: 2, cost: { coins: 120 }, buildMs: 6_000, population: -10, supplyMult: 1, needsRoad: true },
  { id: 'totem', name: 'Totem', blurb: 'A carved guardian. Needs no road.', category: 'culture', era: 0, w: 1, h: 1, cost: { coins: 40, supplies: 10 }, buildMs: 3_000, happiness: 14, needsRoad: false },
  { id: 'circle', name: 'Stone Circle', blurb: 'Standing stones for solstice feasts.', category: 'culture', era: 0, w: 2, h: 2, cost: { coins: 150, supplies: 80 }, buildMs: 8_000, happiness: 42, needsRoad: true, tech: 'circles' },
  { id: 'warcamp', name: 'War Camp', blurb: 'Trains Clubmen.', category: 'military', era: 0, w: 2, h: 2, cost: { coins: 150, supplies: 20 }, buildMs: 6_000, population: -10, trains: ['club'], needsRoad: true, tech: 'warfare' },

  { id: 'villa', name: 'Terracotta Villa', blurb: 'Limestone walls around a sunny courtyard.', category: 'residential', era: 1, w: 2, h: 2, cost: { coins: 300, supplies: 120 }, buildMs: 12_000, population: 30, coins: { amount: 90, ms: 60_000 }, needsRoad: true },
  { id: 'smithy', name: 'Bronze Smithy', blurb: 'Pours bronze day and night.', category: 'production', era: 1, w: 3, h: 2, cost: { coins: 450, supplies: 200 }, buildMs: 15_000, population: -22, supplyMult: 3.2, needsRoad: true },
  { id: 'yard', name: 'Training Yard', blurb: 'Trains Spearmen, and Archers once researched.', category: 'military', era: 1, w: 3, h: 2, cost: { coins: 400, supplies: 250 }, buildMs: 15_000, population: -18, trains: ['spear', 'archer'], needsRoad: true },
  { id: 'olive', name: 'Olive Tree', blurb: 'Shade and gossip. Needs no road.', category: 'culture', era: 1, w: 1, h: 1, cost: { coins: 140, supplies: 60 }, buildMs: 5_000, happiness: 28, needsRoad: false, tech: 'olives' },
  { id: 'fountain', name: 'Forum Fountain', blurb: 'Running water, the envy of the coast.', category: 'culture', era: 1, w: 2, h: 2, cost: { coins: 500, supplies: 250 }, buildMs: 15_000, happiness: 95, needsRoad: true, tech: 'aqueducts' },
  { id: 'obelisk', name: 'Sun Obelisk', blurb: 'Great Wonder. Each level lifts gold, supplies and happiness city-wide.', category: 'wonder', era: 1, w: 3, h: 3, cost: { coins: 1500, supplies: 1200 }, buildMs: 30_000, needsRoad: true, tech: 'monuments', unique: true },

  { id: 'townhouse', name: 'Timber House', blurb: 'Three storeys of oak beams and warm windows.', category: 'residential', era: 2, w: 2, h: 2, cost: { coins: 1000, supplies: 450 }, buildMs: 20_000, population: 55, coins: { amount: 320, ms: 120_000 }, needsRoad: true },
  { id: 'foundry', name: 'Iron Foundry', blurb: 'Water-driven hammers and a tall brick stack.', category: 'production', era: 2, w: 3, h: 2, cost: { coins: 1400, supplies: 700 }, buildMs: 25_000, population: -40, supplyMult: 9, needsRoad: true },
  { id: 'barracks', name: 'Stone Barracks', blurb: 'Trains Heavy Infantry behind thick walls.', category: 'military', era: 2, w: 3, h: 3, cost: { coins: 1300, supplies: 900 }, buildMs: 25_000, population: -32, trains: ['heavy', 'archer', 'spear'], needsRoad: true },
  { id: 'banner', name: 'Heraldic Banner', blurb: 'Your colours in the wind. Needs no road.', category: 'culture', era: 2, w: 1, h: 1, cost: { coins: 350, supplies: 180 }, buildMs: 8_000, happiness: 48, needsRoad: false, tech: 'heraldry' },
  { id: 'chapel', name: 'Hill Chapel', blurb: 'Bells that carry across the valley.', category: 'culture', era: 2, w: 2, h: 2, cost: { coins: 1600, supplies: 900 }, buildMs: 30_000, happiness: 180, needsRoad: true, tech: 'orders' },

  { id: 'goldvilla', name: 'Golden Villa', blurb: 'Houses more, pays more, and earns extra in every age.', category: 'residential', era: 0, w: 2, h: 2, cost: { diamonds: 150 }, buildMs: 5_000, population: 60, coins: { amount: 130, ms: 60_000 }, needsRoad: true, premium: true },
  { id: 'goldgarden', name: 'Golden Garden', blurb: 'Gilded hedges and a mirror pool. Needs no road.', category: 'culture', era: 0, w: 2, h: 2, cost: { diamonds: 120 }, buildMs: 5_000, happiness: 220, needsRoad: false, premium: true },
];

export const BUILDINGS: Record<string, BuildingDef> = Object.fromEntries(defs.map((d) => [d.id, d]));
export const BUILDING_LIST = defs;

export const WONDER = {
  maxLevel: 5,
  bonusPerLevel: 0.06,
  happinessPerLevel: 40,
  upgradeCost: (level: number) => ({ coins: 1200 * (level + 1), supplies: 900 * (level + 1) }),
};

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

/** Counter cycle: Clubmen > Archers > Spearmen > Heavy Infantry > Clubmen. */
export const UNITS: Record<UnitId, UnitDef> = {
  club: { id: 'club', name: 'Clubmen', era: 0, hp: 46, attack: 17, range: 1, move: 4, initiative: 8, strongAgainst: 'archer', cost: { coins: 30, supplies: 10 }, trainMs: 6_000 },
  spear: { id: 'spear', name: 'Spearmen', era: 1, hp: 66, attack: 23, range: 1, move: 3, initiative: 6, strongAgainst: 'heavy', cost: { coins: 90, supplies: 60 }, trainMs: 12_000 },
  archer: { id: 'archer', name: 'Archers', era: 1, hp: 46, attack: 21, range: 3, move: 2, initiative: 5, strongAgainst: 'spear', cost: { coins: 110, supplies: 70 }, trainMs: 14_000, tech: 'archery' },
  heavy: { id: 'heavy', name: 'Heavy Infantry', era: 2, hp: 108, attack: 32, range: 1, move: 2, initiative: 3, strongAgainst: 'club', cost: { coins: 260, supplies: 200 }, trainMs: 20_000 },
};
export const UNIT_IDS: UnitId[] = ['club', 'spear', 'archer', 'heavy'];

export const TECHS: TechDef[] = [
  { id: 'warfare', name: 'Tribal Warfare', era: 0, col: 0, row: 0, rp: 3, cost: { coins: 50 }, requires: [], effect: 'War Camp and Clubmen', building: 'warcamp', unit: 'club' },
  { id: 'circles', name: 'Stone Circles', era: 0, col: 0, row: 1, rp: 3, cost: { coins: 80, supplies: 20 }, requires: [], effect: 'Stone Circle', building: 'circle' },
  { id: 'settling', name: 'Land Clearing', era: 0, col: 1, row: 1, rp: 4, cost: { coins: 150, supplies: 40 }, requires: ['circles'], effect: '1 Land Expansion', expansion: 1 },
  { id: 'bronze', name: 'Bronze Working', era: 0, col: 2, row: 0, rp: 6, cost: { coins: 350, supplies: 120 }, requires: ['warfare'], effect: 'Advance to the Bronze Age', advanceTo: 1 },

  { id: 'archery', name: 'Archery', era: 1, col: 3, row: 0, rp: 5, cost: { coins: 400, supplies: 200 }, requires: ['bronze'], effect: 'Archers', unit: 'archer' },
  { id: 'olives', name: 'Olive Groves', era: 1, col: 3, row: 1, rp: 4, cost: { coins: 300, supplies: 150 }, requires: ['bronze'], effect: 'Olive Tree', building: 'olive' },
  { id: 'monuments', name: 'Monument Building', era: 1, col: 4, row: 0, rp: 6, cost: { coins: 900, supplies: 600 }, requires: ['archery'], effect: 'Sun Obelisk (Great Wonder)', building: 'obelisk' },
  { id: 'aqueducts', name: 'Aqueducts', era: 1, col: 4, row: 1, rp: 6, cost: { coins: 700, supplies: 400 }, requires: ['olives'], effect: 'Forum Fountain', building: 'fountain' },
  { id: 'surveying', name: 'Surveying', era: 1, col: 5, row: 1, rp: 7, cost: { coins: 900, supplies: 500 }, requires: ['aqueducts'], effect: '1 Land Expansion', expansion: 1 },
  { id: 'iron', name: 'Iron Smelting', era: 1, col: 5, row: 0, rp: 10, cost: { coins: 2500, supplies: 1600 }, requires: ['monuments'], effect: 'Advance to the Iron Age', advanceTo: 2 },

  { id: 'heraldry', name: 'Heraldry', era: 2, col: 6, row: 1, rp: 8, cost: { coins: 2000, supplies: 1200 }, requires: ['iron'], effect: 'Heraldic Banner', building: 'banner' },
  { id: 'plate', name: 'Plate Armour', era: 2, col: 6, row: 0, rp: 10, cost: { coins: 3000, supplies: 2400 }, requires: ['iron'], effect: '+20% attack for all units', bonus: { attack: 0.2 } },
  { id: 'orders', name: 'Monastic Orders', era: 2, col: 7, row: 1, rp: 10, cost: { coins: 3500, supplies: 2200 }, requires: ['heraldry'], effect: 'Hill Chapel', building: 'chapel' },
  { id: 'guilds', name: 'Guild Charters', era: 2, col: 7, row: 0, rp: 12, cost: { coins: 4500, supplies: 3000 }, requires: ['plate'], effect: '+15% supplies', bonus: { supplies: 0.15 } },
  { id: 'reclaim', name: 'Marsh Drainage', era: 2, col: 8, row: 1, rp: 12, cost: { coins: 5000, supplies: 3500 }, requires: ['orders'], effect: '2 Land Expansions', expansion: 2 },
  { id: 'banking', name: 'Merchant Banking', era: 2, col: 8, row: 0, rp: 15, cost: { coins: 7000, supplies: 5000 }, requires: ['guilds'], effect: '+15% gold', bonus: { coins: 0.15 } },
];

export const PROVINCES: ProvinceDef[] = [
  { id: 'reed', name: 'Reed Marsh', era: 0, lore: 'Fisher clans hold the shallows west of your valley.', army: { club: 2 }, negotiate: { coins: 250, supplies: 120 }, reward: { coins: 300, supplies: 100, diamonds: 10, rp: 2 }, requires: [] },
  { id: 'flint', name: 'Flint Hills', era: 0, lore: 'Good stone, stubborn neighbours.', army: { club: 5 }, negotiate: { coins: 600, supplies: 300 }, reward: { coins: 350, expansion: 1, rp: 3 }, requires: ['reed'] },
  { id: 'copper', name: 'Copper Coast', era: 1, lore: 'Harbours rich with ore and hired spears.', army: { spear: 3, archer: 2 }, negotiate: { coins: 1800, supplies: 1000 }, reward: { coins: 1200, supplies: 800, diamonds: 25, rp: 3 }, requires: ['reed'] },
  { id: 'cedar', name: 'Cedar Pass', era: 1, lore: 'Archers watch every bend of the mountain road.', army: { spear: 3, archer: 4 }, negotiate: { coins: 3000, supplies: 1800 }, reward: { supplies: 1500, expansion: 1, rp: 4 }, requires: ['flint', 'copper'] },
  { id: 'march', name: 'Iron March', era: 2, lore: 'A frontier of forts and heavy boots.', army: { heavy: 3, spear: 2, archer: 2 }, negotiate: { coins: 7000, supplies: 4500 }, reward: { coins: 5000, supplies: 3000, diamonds: 40, rp: 5 }, requires: ['cedar'] },
  { id: 'citadel', name: 'High Citadel', era: 2, lore: 'The last banner on the continent that is not yours.', army: { heavy: 5, archer: 3 }, negotiate: { coins: 14000, supplies: 9000 }, reward: { coins: 8000, diamonds: 100, expansion: 1, rp: 6 }, requires: ['march'] },
];

export const QUESTS: QuestDef[] = [
  { title: 'Build 2 Huts', hint: 'Open Build, pick the Thatch Hut and place it beside the path.', stat: 'huts', target: 2, reward: { coins: 100 } },
  { title: 'Connect a road', hint: 'Lay 2 road tiles so your buildings reach the Town Hall.', stat: 'roads', target: 2, reward: { coins: 80, supplies: 20 } },
  { title: 'Harvest 2 buildings', hint: 'Tap a floating coin, or drag across several at once.', stat: 'collected', target: 2, reward: { coins: 80, rp: 1 } },
  { title: 'Build a Flint Workshop', hint: 'You will find it under Production.', stat: 'workshops', target: 1, reward: { supplies: 40 } },
  { title: 'Start a production', hint: 'Tap the finished workshop and choose a timer.', stat: 'productions', target: 1, reward: { supplies: 30, diamonds: 5 } },
  { title: 'Raise a Totem', hint: 'Culture lifts happiness. At 120% the city earns 20% more.', stat: 'culture', target: 1, reward: { coins: 150, rp: 1 } },
  { title: 'Research a technology', hint: 'Open Research and invest points in Tribal Warfare.', stat: 'techs', target: 1, reward: { coins: 200, supplies: 60, rp: 2 } },
  { title: 'Train 3 Clubmen', hint: 'Build a War Camp, then tap it to train.', stat: 'trained', target: 3, reward: { coins: 150, supplies: 60, rp: 2 } },
  { title: 'Conquer your first sector', hint: 'Open the Map and take Reed Marsh by treaty or battle.', stat: 'conquered', target: 1, reward: { coins: 250, supplies: 100, rp: 3 } },
  { title: 'Reach the Bronze Age', hint: 'Research Bronze Working to raise a new Town Hall.', stat: 'bronze', target: 1, reward: { coins: 500, supplies: 300, diamonds: 40 } },
];

export interface ThemeDef {
  id: string;
  name: string;
  slot: 'townhall' | 'biome';
  blurb: string;
  diamonds: number;
}
export const THEMES: ThemeDef[] = [
  { id: 'classic', name: 'Classic Hall', slot: 'townhall', blurb: 'The natural materials of each age.', diamonds: 0 },
  { id: 'marble', name: 'Royal Marble', slot: 'townhall', blurb: 'White marble, lapis roofs and gilded trim in every age.', diamonds: 120 },
  { id: 'valley', name: 'Green Valley', slot: 'biome', blurb: 'The coast in early summer.', diamonds: 0 },
  { id: 'autumn', name: 'Autumn Valley', slot: 'biome', blurb: 'Copper woods and golden meadows.', diamonds: 100 },
];
