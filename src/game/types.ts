export type Era = 0 | 1 | 2 | 3;
export type Category = 'residential' | 'production' | 'culture' | 'military' | 'road' | 'wonder' | 'townhall';
export type UnitId = 'club' | 'spear' | 'archer' | 'heavy' | 'musket';
export type Army = Record<UnitId, number>;

export interface Cost {
  coins?: number;
  supplies?: number;
  diamonds?: number;
  rp?: number;
}

export interface Reward extends Cost {
  expansion?: number;
}

export interface BuildingDef {
  id: string;
  name: string;
  blurb: string;
  category: Category;
  era: Era;
  w: number;
  h: number;
  cost: Cost;
  buildMs: number;
  /** Positive = provides residents, negative = needs workers. */
  population?: number;
  coins?: { amount: number; ms: number };
  /** Multiplier applied to SUPPLY_RECIPES amounts. */
  supplyMult?: number;
  happiness?: number;
  trains?: UnitId[];
  needsRoad: boolean;
  /** Tech that must be researched in addition to reaching the era. */
  tech?: string;
  /** Sector that must be conquered first. */
  province?: string;
  /** The next age's building for the same ground. */
  next?: string;
  /** Bought with diamonds, in any age. */
  premium?: boolean;
  /** Mostly there to be looked at. */
  ornament?: boolean;
  unique?: boolean;
}

export interface QueuedUnit {
  unit: UnitId;
  finishAt: number;
}

export interface PlacedBuilding {
  id: number;
  def: string;
  x: number;
  y: number;
  startedAt: number;
  finishAt: number;
  built: boolean;
  /** Milliseconds of production banked before `anchor`. */
  progress: number;
  /** Timestamp production has been running since, or null while paused/idle. */
  anchor: number | null;
  recipe: number | null;
  level: number;
  queue: QueuedUnit[];
  /** What it is being turned into until `finishAt`, while it goes on working. A wonder names itself. */
  raising: string | null;
  /** Quarter turns clockwise. An odd number swaps the sides of the footprint. */
  turn: number;
}

export interface TechDef {
  id: string;
  name: string;
  era: Era;
  row: number;
  col: number;
  rp: number;
  cost: Cost;
  requires: string[];
  effect: string;
  building?: string;
  unit?: UnitId;
  expansion?: number;
  advanceTo?: Era;
  bonus?: { coins?: number; supplies?: number; attack?: number };
}

export interface ProvinceDef {
  id: string;
  name: string;
  era: Era;
  lore: string;
  army: Partial<Army>;
  negotiate: Cost;
  reward: Reward;
  requires: string[];
  /** Whoever takes it finds a treasure there. */
  treasure?: boolean;
}

export type StatKey =
  | 'huts' | 'roads' | 'collected' | 'workshops' | 'productions'
  | 'culture' | 'techs' | 'trained' | 'conquered' | 'bronze' | 'raids' | 'hurried' | 'voyages'
  /** Gold and supplies brought in, research points spent, buildings begun or upgraded, battles won. */
  | 'gold' | 'goods' | 'points' | 'works' | 'won'
  | 'orders' | 'festivals' | 'gifts';

/** A running total from `stats`, or something the city has right now. `of` names what is counted. */
export type QuestGoal = StatKey | 'built' | 'army' | 'tech' | 'province' | 'wonder' | 'wonders' | 'population' | 'happiness' | 'land' | 'harbour' | 'treasures';

export interface QuestDef {
  title: string;
  hint: string;
  stat: QuestGoal;
  of?: string;
  target: number;
  reward: Reward;
  /** The button that leads there. */
  help?: 'build' | 'research' | 'map' | 'harbour' | 'square';
  /** Shown with the reward: what the player has just learned. */
  lesson?: string;
  /** Counts from the moment the quest starts. */
  fresh?: boolean;
}

/** A ship on its way, or back at its berth once `finishAt` has passed. */
export interface Voyage { route: string; startedAt: number; finishAt: number; cargo: Cost }

/** `ships` has one entry for every level: null while that ship lies in port. `finishAt` is set while the next level is being built. */
export interface HarbourState { level: number; startedAt: number; finishAt: number | null; ships: (Voyage | null)[] }

export type OrderKind = 'harvest' | 'gold' | 'goods' | 'train' | 'sail' | 'study' | 'works' | 'raid';

/** One of the orders of the day. `from` is the running total it is counted from. */
export interface Order { kind: OrderKind; target: number; from: number; done: boolean }

/** The town square. `week` is 0 until the Bronze Age. `done`, `from`, `era` and `taken` belong to the festival of that week, and `owed` are prizes nobody picked up in time. */
export interface OrdersState { day: number; week: number; era: Era; list: Order[]; done: number; from: number; taken: number[]; owed: number[] }

/** A battle in progress. The server picks the seed, so the result can be replayed there. */
export interface BattleRecord { province: string; army: Army; seed: number; bonus: number }

/** Everything about a city that can be given another look. */
export type LookSlot = 'townhall' | 'biome' | 'sky' | 'roofs' | 'roads' | 'sails';
export type Looks = Record<LookSlot, string>;

export interface GameState {
  version: number;
  coins: number;
  supplies: number;
  diamonds: number;
  rp: number;
  rpAnchor: number;
  era: Era;
  techs: Record<string, { rp: number; done: boolean }>;
  plots: string[];
  expansionTokens: number;
  coinExpansions: number;
  buildings: PlacedBuilding[];
  nextId: number;
  army: Army;
  conquered: string[];
  battle: BattleRecord | null;
  quest: number;
  /** The running total when the current quest started, for quests that count from then. */
  questFrom: number;
  stats: Record<StatKey, number>;
  themes: Looks & { owned: string[] };
  /** Lasting comforts the town has paid for. */
  comforts: string[];
  /** The day the last daily gift was collected, and how many days in a row that makes. */
  daily: { day: number; streak: number };
  harbour: HarbourState;
  orders: OrdersState;
  /** In the order they were found. */
  treasures: string[];
  /** Minutes at sea since the sailors last brought up a treasure. */
  seaMinutes: number;
  /** For every chapter of the chronicle, how many steps have been paid for. */
  chronicle: Record<string, number>;
  lastSeen: number;
}
