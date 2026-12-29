import type { Action, TimedAction } from '../src/game/actions';
import { CHAPTERS } from '../src/game/Chronicle';
import { armyOf, BUILDINGS, COMFORTS, ROUTES, THEMES, UNIT_IDS } from '../src/game/data';
import type { Army, UnitId } from '../src/game/types';

const int = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
/** Quarter turns. Left out by games opened before buildings could be turned. */
const quarter = (v: unknown): v is number | undefined => v === undefined || (int(v) && v < 4);
const MOVE = /^(a|e|m\d,\d|t\d{1,2})$/;
/** Two sides of eight units over forty rounds, moving and then attacking, stay under this. */
const MAX_MOVES = 2000;

/** Rebuilds the action from known fields only, or returns null. The game rules decide whether it is allowed. */
function parseAction(raw: unknown): Action | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  switch (a.t) {
    case 'place': return typeof a.def === 'string' && Object.hasOwn(BUILDINGS, a.def) && int(a.x) && int(a.y) && quarter(a.turn) ? { t: 'place', def: a.def, x: a.x, y: a.y, turn: a.turn } : null;
    case 'move': return int(a.id) && int(a.x) && int(a.y) && quarter(a.turn) ? { t: 'move', id: a.id, x: a.x, y: a.y, turn: a.turn } : null;
    case 'sell': case 'collect': case 'finish': case 'upgrade': return int(a.id) ? { t: a.t, id: a.id } : null;
    case 'recipe': return int(a.id) && int(a.recipe) ? { t: 'recipe', id: a.id, recipe: a.recipe } : null;
    case 'train': return int(a.id) && UNIT_IDS.includes(a.unit as UnitId) ? { t: 'train', id: a.id, unit: a.unit as UnitId } : null;
    case 'invest': case 'unlock': return typeof a.tech === 'string' ? { t: a.t, tech: a.tech } : null;
    case 'treaty': return typeof a.province === 'string' ? { t: 'treaty', province: a.province } : null;
    case 'expand': return int(a.x) && int(a.y) && (a.with === 'token' || a.with === 'coins' || a.with === 'diamonds') ? { t: 'expand', x: a.x, y: a.y, with: a.with } : null;
    case 'theme': return THEMES.some((t) => t.id === a.id) ? { t: 'theme', id: a.id as string } : null;
    case 'comfort': return typeof a.id === 'string' && Object.hasOwn(COMFORTS, a.id) ? { t: 'comfort', id: a.id } : null;
    case 'battle':
      if (a.moves === null) return { t: 'battle', moves: null };
      return Array.isArray(a.moves) && a.moves.length <= MAX_MOVES && a.moves.every((m) => typeof m === 'string' && MOVE.test(m)) ? { t: 'battle', moves: a.moves as string[] } : null;
    case 'sail': return ROUTES.some((r) => r.id === a.route) ? { t: 'sail', route: a.route as string } : null;
    case 'order': case 'prize': return int(a.n) ? { t: a.t, n: a.n } : null;
    case 'chapter': return CHAPTERS.some((c) => c.id === a.id) ? { t: 'chapter', id: a.id as string } : null;
    case 'quay': case 'owed': case 'unload': case 'claim': case 'daily': case 'harvest': case 'seen': return { t: a.t };
    default: return null;
  }
}

export function parseTimed(raw: unknown): TimedAction | null {
  const { at, action } = (raw ?? {}) as Record<string, unknown>;
  const parsed = parseAction(action);
  return int(at) && parsed ? { at, action: parsed } : null;
}

export function parseArmy(raw: unknown): Army | null {
  const a = (raw ?? {}) as Record<string, unknown>;
  // A page opened before a unit was added does not mention it.
  return UNIT_IDS.every((u) => a[u] === undefined || int(a[u])) ? armyOf((u) => (a[u] as number | undefined) ?? 0) : null;
}
