import { PLAIN_LOOKS } from '../game/data';
import { createNewState } from '../game/GameState';
import type { GameState, Looks, PlacedBuilding } from '../game/types';

/** What each side of an invitation gets: the newcomer at once, the friend when the newcomer reaches the Bronze Age. */
export const INVITE_DIAMONDS = 25;
/** Friends a player is rewarded for. */
export const INVITE_LIMIT = 10;

export const SHARE_CODE = /^[0-9a-f]{12}$/;

type PublicBuilding = Pick<PlacedBuilding, 'id' | 'def' | 'x' | 'y' | 'startedAt' | 'finishAt' | 'built' | 'level' | 'raising' | 'turn'>;

/** The part of a city that visitors can see. Leaves out gold, armies, research and purchases. */
export interface PublicCity {
  era: GameState['era']; plots: string[]; conquered: string[]; buildings: PublicBuilding[];
  themes: Looks;
  harbour: GameState['harbour'];
}

export interface ShareReply { code: string | null; friends: number }
/** `name` is null for guests, who have not chosen one. `me` is the visitor, if they have a city, and `friend` the owner, if they are friends. */
export interface VisitReply { name: string | null; city: PublicCity; now: number; mine: boolean; me: string | null; friend: { id: string; helped: boolean } | null }

export const publicCity = ({ themes: { owned: _, ...themes }, ...s }: GameState): PublicCity => ({
  era: s.era, plots: s.plots, conquered: s.conquered, themes,
  harbour: { ...s.harbour, ships: s.harbour.ships.map((v) => v && { ...v, cargo: {} }) },
  buildings: s.buildings.map(({ id, def, x, y, startedAt, finishAt, built, level, raising, turn }) => ({ id, def, x, y, startedAt, finishAt, built, level, raising, turn })),
});

/** A whole city around the public part, so the usual 3D view can show it. */
export const visitorState = (c: PublicCity, now: number): GameState => ({
  ...createNewState(now), ...c, themes: { owned: [], ...PLAIN_LOOKS, ...c.themes },
  buildings: c.buildings.map((b) => ({ ...b, progress: 0, anchor: null, recipe: null, queue: [] })),
});
