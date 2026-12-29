import { seededRng } from './battle';
import type { GameState, Reward } from './types';

export interface ShelfDef {
  id: string;
  name: string;
  /** What a full shelf does for the city, for good. */
  effect: string;
  bonus: { coins?: number; supplies?: number; attack?: number; store?: number; sailing?: number };
  items: { id: string; name: string; lore: string }[];
}

/** The town's collection. A full shelf helps the city for good. */
export const SHELVES: ShelfDef[] = [
  { id: 'marsh', name: 'Finds from the marsh', effect: '+3% gold', bonus: { coins: 0.03 }, items: [
    { id: 'amber', name: 'Amber drop', lore: 'There is a gnat in it. It looks surprised.' },
    { id: 'flute', name: 'Bone flute', lore: 'Three holes, two tunes, one of them rude.' },
    { id: 'idol', name: 'Clay idol', lore: 'Found under a hearth, facing the door.' },
    { id: 'blade', name: 'Flint knife', lore: 'Still sharp enough to regret touching.' },
  ] },
  { id: 'hoard', name: 'The bronze hoard', effect: '+3% supplies', bonus: { supplies: 0.03 }, items: [
    { id: 'mirror', name: 'Bronze mirror', lore: 'Polished until it flattered its owner.' },
    { id: 'amphora', name: 'Painted amphora', lore: 'A chariot race goes round it, and nobody ever wins.' },
    { id: 'lyre', name: 'Lyre', lore: 'Seven strings and a very patient tortoise.' },
    { id: 'sundisc', name: 'Sun disc', lore: 'It was carried ahead of the harvest.' },
  ] },
  { id: 'chest', name: 'The sailors’ chest', effect: '10% shorter voyages', bonus: { sailing: 0.9 }, items: [
    { id: 'pearl', name: 'Black pearl', lore: 'The diver asked for a goat, and got two.' },
    { id: 'compass', name: 'Ship’s compass', lore: 'It points north, and now and then at the cook.' },
    { id: 'bell', name: 'Ship’s bell', lore: 'It was still ringing when they found it.' },
    { id: 'bottle', name: 'Ship in a bottle', lore: 'Nobody will say how it got in there.' },
  ] },
  { id: 'keep', name: 'Spoils of the keep', effect: '+5% attack for all units', bonus: { attack: 0.05 }, items: [
    { id: 'crown', name: 'Lost crown', lore: 'Too small for any of the kings who claimed it.' },
    { id: 'rook', name: 'Ivory rook', lore: 'The rest of the set is with the other side.' },
    { id: 'goblet', name: 'Silver goblet', lore: 'The dent is from the last peace talks.' },
    { id: 'seal', name: 'Royal seal', lore: 'It has ended more wars than any sword.' },
  ] },
  { id: 'cabinet', name: 'The scholars’ cabinet', effect: '+2 research points in store', bonus: { store: 2 }, items: [
    { id: 'hourglass', name: 'Hourglass', lore: 'It runs a little fast on Fridays.' },
    { id: 'astrolabe', name: 'Astrolabe', lore: 'It knows where you are, if you know what time it is.' },
    { id: 'quill', name: 'Quill and ink', lore: 'It signed the guild charters, blots and all.' },
    { id: 'globe', name: 'First globe', lore: 'One coast is missing. It had not been found yet.' },
  ] },
  { id: 'gallery', name: 'The masters’ gallery', effect: '+5% gold and supplies', bonus: { coins: 0.05, supplies: 0.05 }, items: [
    { id: 'mask', name: 'Carnival mask', lore: 'Everyone knew who wore it. Nobody said so.' },
    { id: 'violin', name: 'Master’s violin', lore: 'The varnish took a year, the first note a lifetime.' },
    { id: 'bust', name: 'Marble bust', lore: 'The nose is the third one.' },
    { id: 'watch', name: 'Pocket watch', lore: 'It strikes noon at noon, which was news at the time.' },
  ] },
];
export const TREASURES = SHELVES.flatMap((s) => s.items);

/** Minutes at sea that bring up a treasure, and wins over the raiders that do. */
export const SEA_MINUTES = 100 * 60;
export const RAIDS_FOR_TREASURE = 10;
/** What a find is worth once the collection is complete. */
export const SPARE: Reward = { diamonds: 10 };

export const shelfFull = (state: GameState, s: ShelfDef): boolean => s.items.every((i) => state.treasures.includes(i.id));

/** The sum of what the full shelves add. */
export const shelfBonus = (state: GameState, kind: 'coins' | 'supplies' | 'attack' | 'store'): number => SHELVES.reduce((sum, s) => sum + (s.bonus[kind] && shelfFull(state, s) ? s.bonus[kind] : 0), 0);
export const shelfSailing = (state: GameState): number => SHELVES.reduce((k, s) => k * (s.bonus.sailing && shelfFull(state, s) ? s.bonus.sailing : 1), 1);

/**
 * Adds a treasure the town does not have yet, or returns null when it has them all. Every city finds them in an order
 * of its own, a shelf or two at a time, and the browser and the server agree on it.
 */
export function findTreasure(state: GameState): string | null {
  const missing = TREASURES.filter((t) => !state.treasures.includes(t.id)).slice(0, 6);
  if (!missing.length) return null;
  const hall = state.buildings.find((b) => b.def === 'townhall')!;
  const { id } = missing[Math.floor(seededRng((hall.startedAt % 1e9) + state.treasures.length * 7919)() * missing.length)];
  state.treasures.push(id);
  return id;
}
