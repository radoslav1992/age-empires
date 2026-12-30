import { t } from '../i18n';
import { clock, DAY_MS, dayOf, weekOf } from './clock';
import type { EventBus } from './EventBus';
import { festivalNow, festivalOf, forAge, type ByAge, type FestivalDef } from './festivals';
import type { ResourceManager } from './ResourceManager';
import { seededRng } from './battle';
import type { Era, GameState, Order, OrderKind, Reward, StatKey } from './types';

interface OrderDef {
  kind: OrderKind;
  stat: StatKey;
  title: (n: string) => string;
  hint: string;
  help?: 'build' | 'research' | 'map' | 'harbour';
  target: ByAge<number>;
  /** Left out of the draw while the city cannot do it. */
  open?: (s: GameState) => boolean;
}

export const ORDERS: OrderDef[] = [
  { kind: 'harvest', stat: 'collected', title: (n) => t('Collect from {0} buildings', n), hint: 'Drag across the floating icons.', target: [12, 15, 18] },
  { kind: 'gold', stat: 'gold', title: (n) => t('Bring in {0} gold', n), hint: 'Homes and ships bring it.', target: [5000, 60000, 400000] },
  { kind: 'goods', stat: 'goods', title: (n) => t('Bring in {0} supplies', n), hint: 'Pick a long timer before you leave.', target: [2500, 35000, 200000] },
  { kind: 'train', stat: 'trained', title: (n) => t('Train {0} units', n), hint: 'Any kind will do.', target: [4, 4, 5] },
  { kind: 'sail', stat: 'voyages', title: (n) => t('Send {0} ships to sea', n), hint: 'Open the harbour and pick a route.', help: 'harbour', target: [2, 2, 3], open: (s) => s.harbour.level > 0 },
  { kind: 'study', stat: 'points', title: (n) => t('Spend {0} research points', n), hint: 'Invest them in any technology, or in a wonder.', help: 'research', target: [8, 10, 12] },
  { kind: 'works', stat: 'works', title: (n) => t('Build or upgrade {0} times', n), hint: 'Everything but roads counts.', help: 'build', target: [3, 2, 2] },
  { kind: 'raid', stat: 'raids', title: () => t('Drive off the raiders'), hint: 'Find them on the Map, across the sea.', help: 'map', target: [1, 1, 1], open: (s) => s.conquered.includes('crown') },
];
export const orderDef = (kind: OrderKind): OrderDef => ORDERS.find((o) => o.kind === kind)!;

export const ORDERS_A_DAY = 3;
/** Festival points for an order, and for every stage of the week's deed. */
export const ORDER_POINTS = 10;
export const STAGE_POINTS = 20;
/** What the later ages multiply the gold and supplies of orders and prizes by. */
const PAY: ByAge<number> = [1, 12, 60];

export interface Prize { at: number; reward: (era: Era) => Reward; treasure?: boolean }
const pay = (coins: number, supplies: number) => (era: Era): Reward => ({ coins: coins * forAge(PAY, era), supplies: supplies * forAge(PAY, era) });
/** Three orders on five days of the week and a little of the deed reach the fourth. The last one takes a keen week. */
export const PRIZES: Prize[] = [
  { at: 20, reward: pay(4000, 2500) },
  { at: 60, reward: () => ({ rp: 6 }) },
  { at: 110, reward: () => ({}), treasure: true },
  { at: 170, reward: () => ({ diamonds: 15 }) },
  { at: 230, reward: () => ({ diamonds: 20 }), treasure: true },
];

/** Three different orders for the day, out of those the city can carry out. */
function draw(state: GameState, day: number): Order[] {
  const rng = seededRng(day * 7907), pool = ORDERS.filter((o) => !o.open || o.open(state));
  return Array.from({ length: ORDERS_A_DAY }, () => {
    const [o] = pool.splice(Math.floor(rng() * pool.length), 1);
    return { kind: o.kind, target: forAge(o.target, state.era), from: state.stats[o.stat], done: false };
  });
}

/** Stages of the week's deed that have been reached. */
function stages(state: GameState): number {
  const { week, era, from } = state.orders, f = festivalOf(week);
  return forAge(f.stages, era).filter((n) => state.stats[f.stat] - from >= n).length;
}
const points = (state: GameState): number => state.orders.done * ORDER_POINTS + stages(state) * STAGE_POINTS;

/** Puts up the orders of the day, and starts a new festival when the week has turned. Prizes nobody picked up are kept. */
export function rollOrders(state: GameState, now: number): void {
  const day = dayOf(now), week = weekOf(day), o = state.orders;
  if (o.week !== week) {
    if (o.week) for (const [i, p] of PRIZES.entries()) if (points(state) >= p.at && !o.taken.includes(i)) o.owed.push(i);
    Object.assign(o, { week, era: state.era, done: 0, from: state.stats[festivalOf(week).stat], taken: [] });
  }
  Object.assign(o, { day, list: draw(state, day) });
}

/** The town square: three orders a day, and a festival a week that they add up to. */
export class Orders {
  private announced = '';

  constructor(private state: GameState, private bus: EventBus, private resources: ResourceManager) {
    bus.on('era', () => { if (state.era && !state.orders.week) rollOrders(state, clock.now()); });
  }

  /** The last midnight, if new orders have been due since then. */
  due(now: number): number | null {
    return this.state.era && this.state.orders.day < dayOf(now) ? dayOf(now) * DAY_MS : null;
  }

  festival(now = clock.now()): FestivalDef | null { return festivalNow(this.state, now); }

  /** When the orders change, and when the festival ends. */
  ends(now = clock.now()): { day: number; week: number } {
    const day = dayOf(now);
    return { day: (day + 1) * DAY_MS - now, week: (day + 1) * DAY_MS - now + (6 - ((day + 3) % 7)) * DAY_MS };
  }

  progress(o: Order): number { return Math.min(o.target, this.state.stats[orderDef(o.kind).stat] - o.from); }
  isReady(o: Order): boolean { return !o.done && this.progress(o) >= o.target; }

  reward(): Reward {
    const extra = this.festival()?.points ?? 0;
    return { ...pay(1500, 900)(this.state.era), rp: 1 + extra };
  }

  /** The week's deed so far, with its three stages. */
  deed(): { got: number; stages: [number, number, number]; reached: number } {
    const { era, from, week } = this.state.orders, f = festivalOf(week);
    return { got: this.state.stats[f.stat] - from, stages: forAge(f.stages, era), reached: stages(this.state) };
  }

  points(): number { return points(this.state); }
  canTake(i: number): boolean { return !!PRIZES[i] && !this.state.orders.taken.includes(i) && this.points() >= PRIZES[i].at; }

  claim(slot: number): boolean {
    const o = this.state.orders.list[slot];
    if (!o || !this.isReady(o)) return false;
    o.done = true;
    this.state.orders.done++;
    this.state.stats.orders++;
    const reward = this.reward();
    this.resources.grant(reward);
    this.bus.emit('reward', reward);
    return true;
  }

  takePrize(i: number): boolean {
    if (!this.canTake(i)) return false;
    this.state.orders.taken.push(i);
    if (i === PRIZES.length - 1) this.state.stats.festivals++;
    this.hand(PRIZES[i]);
    return true;
  }

  /** Everything left over from the weeks before. */
  takeOwed(): boolean {
    const { owed } = this.state.orders;
    if (!owed.length) return false;
    this.state.orders.owed = [];
    for (const i of owed) { if (i === PRIZES.length - 1) this.state.stats.festivals++; this.hand(PRIZES[i]); }
    return true;
  }

  private hand(p: Prize): void {
    const reward = p.reward(this.state.era);
    this.resources.grant(reward);
    if (Object.keys(reward).length) this.bus.emit('reward', reward);
    if (p.treasure) this.resources.treasure();
  }

  /** Something is waiting to be picked up. */
  waiting(): boolean {
    const { list, owed } = this.state.orders;
    return owed.length > 0 || list.some((o) => this.isReady(o)) || PRIZES.some((_, i) => this.canTake(i));
  }

  /** Emits once for every order that has just been carried out. */
  check(): void {
    const { day, list } = this.state.orders;
    const ready = list.flatMap((o, i) => (this.isReady(o) ? [`${day}:${i}`] : [])).join();
    if (ready && ready !== this.announced && ready.length > this.announced.length) this.bus.emit('orderReady');
    this.announced = ready;
  }
}
