import type { TimedAction } from './actions';
import type { BattleResult } from './battle';
import type { Cost, Era, PlacedBuilding, Reward } from './types';

export interface GameEvents {
  resources: void;
  tick: number;
  toast: { text: string; tone: 'good' | 'bad' | 'info' };
  'building:added': PlacedBuilding;
  'building:moved': PlacedBuilding;
  'building:removed': PlacedBuilding;
  'building:completed': PlacedBuilding;
  'building:changed': PlacedBuilding;
  /** Work has begun on a wonder's next level, or on turning a building into a better one. */
  'building:raising': PlacedBuilding;
  'building:collected': { building: PlacedBuilding; coins: number; supplies: number };
  /** Ships or building work in the harbour have changed. */
  harbour: void;
  'harbour:built': void;
  /** What was brought ashore, and at which berths. */
  cargo: { berth: number; cargo: Cost }[];
  network: void;
  plots: string;
  tech: string;
  era: Era;
  theme: void;
  quest: void;
  questReady: void;
  army: void;
  conquered: string;
  reward: Reward;
  /** One of the orders of the day has been carried out. */
  orderReady: void;
  /** What was found, or null when the collection was already complete. */
  treasure: string | null;
  battle: BattleResult;
  /** An accepted player action, ready to be sent to the server. */
  action: TimedAction;
}

type Handler<T> = (payload: T) => void;

export class EventBus {
  private handlers = new Map<keyof GameEvents, Set<Handler<never>>>();

  on<K extends keyof GameEvents>(event: K, fn: Handler<GameEvents[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) this.handlers.set(event, (set = new Set()));
    set.add(fn as Handler<never>);
    return () => set.delete(fn as Handler<never>);
  }

  emit<K extends keyof GameEvents>(event: K, ...args: GameEvents[K] extends void ? [] : [GameEvents[K]]): void {
    this.handlers.get(event)?.forEach((fn) => (fn as (p?: unknown) => void)(args[0]));
  }
}
