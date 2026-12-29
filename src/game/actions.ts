import { settleBattle } from './battle';
import { PROVINCES, TECHS } from './data';
import type { Game } from './Game';
import type { GameState, UnitId } from './types';

/** Every change a player can make to a city. The server accepts nothing else. */
export type Action =
  | { t: 'place'; def: string; x: number; y: number; turn?: number }
  | { t: 'move'; id: number; x: number; y: number; turn?: number }
  | { t: 'sell' | 'collect' | 'finish' | 'upgrade'; id: number }
  | { t: 'recipe'; id: number; recipe: number }
  | { t: 'train'; id: number; unit: UnitId }
  | { t: 'invest' | 'unlock'; tech: string }
  | { t: 'treaty'; province: string }
  | { t: 'expand'; x: number; y: number; with: 'token' | 'coins' | 'diamonds' }
  | { t: 'theme'; id: string }
  | { t: 'comfort'; id: string }
  /** Ends the open battle. `moves` is the full log, or null to let the captains fight it out. */
  | { t: 'battle'; moves: string[] | null }
  /** Starts work on the harbour's next level. */
  | { t: 'quay' }
  | { t: 'sail'; route: string }
  | { t: 'unload' }
  | { t: 'claim' }
  /** Hands in one of the orders of the day, or takes one of the festival's prizes. */
  | { t: 'order' | 'prize'; n: number }
  /** Takes the prizes left over from earlier weeks. */
  | { t: 'owed' }
  | { t: 'chapter'; id: string }
  | { t: 'daily' }
  | { t: 'harvest' }
  /** Only records that the player was here, so idle time is not reported as time away. */
  | { t: 'seen' };

export interface TimedAction { at: number; action: Action }

/** Returns false, leaving the city unchanged, when the rules refuse the action. */
export function applyAction(game: Game, a: Action): boolean {
  switch (a.t) {
    case 'place': return game.place(a.def, a.x, a.y, a.turn);
    case 'treaty': {
      const p = PROVINCES.find((x) => x.id === a.province);
      return !!p && game.campaign.negotiate(p);
    }
    case 'invest': case 'unlock': {
      const t = TECHS.find((x) => x.id === a.tech);
      return !!t && (a.t === 'invest' ? game.tech.invest(t) : game.tech.unlock(t));
    }
    case 'expand': return game.expand(a.x, a.y, a.with);
    case 'theme': return game.applyTheme(a.id);
    case 'comfort': return game.buyComfort(a.id);
    case 'battle': return settleBattle(game, a.moves);
    case 'quay': return game.harbour.build();
    case 'sail': return game.harbour.sail(a.route);
    case 'unload': return game.harbour.unload();
    case 'claim': return game.quests.claim();
    case 'order': return game.orders.claim(a.n);
    case 'prize': return game.orders.takePrize(a.n);
    case 'owed': return game.orders.takeOwed();
    case 'chapter': return game.chronicle.claim(a.id);
    case 'daily': return game.daily.claim();
    case 'harvest': return game.collectAll();
    case 'seen': return true;
  }
  const b = game.state.buildings.find((x) => x.id === a.id);
  if (!b) return false;
  switch (a.t) {
    case 'move': return game.buildings.move(b, a.x, a.y, a.turn);
    case 'sell': return game.buildings.sell(b);
    case 'collect': return game.buildings.collect(b) !== null;
    case 'finish': return game.buildings.finishNow(b);
    case 'upgrade': return game.buildings.upgrade(b);
    case 'recipe': return game.buildings.setRecipe(b, a.recipe);
    case 'train': return game.buildings.train(b, a.unit);
  }
}

/** FNV-1a of the state. Client and server compare it to notice when their cities differ. */
export function digest(state: GameState): string {
  const s = JSON.stringify(state);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}
