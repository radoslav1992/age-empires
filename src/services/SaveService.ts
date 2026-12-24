import { SAVE_VERSION, createNewState } from '../game/GameState';
import { BUILDINGS } from '../game/data';
import type { GameState } from '../game/types';

/** Storage only. A Supabase version would upsert one JSON row per user id. */
export interface SaveBackend {
  read(userId: string): Promise<string | null>;
  write(userId: string, data: string): Promise<void>;
  remove(userId: string): Promise<void>;
}

export class LocalSaveBackend implements SaveBackend {
  private key = (id: string) => `aoe.save.${id}`;
  // Bodies run synchronously up to the return, so a write during pagehide still lands.
  async read(id: string): Promise<string | null> { return localStorage.getItem(this.key(id)); }
  async write(id: string, data: string): Promise<void> { localStorage.setItem(this.key(id), data); }
  async remove(id: string): Promise<void> { localStorage.removeItem(this.key(id)); }
}

export class SaveService {
  private suspended = false;

  constructor(private backend: SaveBackend = new LocalSaveBackend()) {}

  async load(userId: string): Promise<GameState> {
    const raw = await this.backend.read(userId);
    if (!raw) return createNewState();
    try {
      return this.migrate(JSON.parse(raw) as Partial<GameState>);
    } catch {
      return createNewState();
    }
  }

  async save(userId: string, state: GameState): Promise<void> {
    if (this.suspended) return;
    try {
      await this.backend.write(userId, JSON.stringify(state));
    } catch (err) {
      console.warn('Saving failed', err);
    }
  }

  /** Hands a guest city over to a freshly registered account. */
  async transfer(fromId: string, toId: string, state: GameState): Promise<void> {
    await this.save(toId, state);
    await this.backend.remove(fromId);
  }

  /** Stops writes just before the page reloads into another account. */
  suspend(): void { this.suspended = true; }

  /** Fills in fields added since the save was written and drops unknown buildings. */
  private migrate(data: Partial<GameState>): GameState {
    const base = createNewState();
    if (!Array.isArray(data.buildings) || !data.buildings.some((b) => b.def === 'townhall')) return base;
    return {
      ...base, ...data,
      version: SAVE_VERSION,
      buildings: data.buildings.filter((b) => BUILDINGS[b.def]),
      army: { ...base.army, ...data.army },
      stats: { ...base.stats, ...data.stats },
      themes: { ...base.themes, ...data.themes },
    };
  }
}
