import { UNIT_IDS } from './data';
import type { Game } from './Game';
import { HexBattleEngine } from './HexBattleEngine';
import type { Army, BattleRecord, Reward } from './types';

export interface BattleResult {
  province: string;
  outcome: 'won' | 'lost' | 'retreat';
  lost: Army;
  reward: Reward | null;
  /** The player was away and the captains fought it out. */
  unattended: boolean;
}

/** Mulberry32: the same seed gives the same terrain and damage in the browser and on the server. */
export function seededRng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createBattle(b: BattleRecord, foes: Partial<Army>): HexBattleEngine {
  return new HexBattleEngine(b.army, foes, b.bonus, seededRng(b.seed));
}

/** Replays the open battle from its seed, then applies losses and any conquest. */
export function settleBattle(game: Game, moves: string[] | null): boolean {
  const { state } = game;
  const b = state.battle;
  if (!b) return false;
  const province = game.campaign.province(b.province)!;
  const fight = createBattle(b, province.army);
  if (moves) for (const m of moves) { if (fight.winner) break; fight.play(m); }
  else while (!fight.winner) fight.play('a');

  const left = fight.survivors('player');
  const lost: Army = { club: 0, spear: 0, archer: 0, heavy: 0 };
  for (const u of UNIT_IDS) {
    lost[u] = b.army[u] - left[u];
    state.army[u] = Math.max(0, state.army[u] - lost[u]);
  }
  state.battle = null;
  const outcome = fight.winner === 'player' ? 'won' : fight.winner ? 'lost' : 'retreat';
  const reward = outcome === 'won' ? game.campaign.conquer(province) : null;
  game.bus.emit('resources');
  game.bus.emit('battle', { province: b.province, outcome, lost, reward, unattended: !moves });
  return true;
}
