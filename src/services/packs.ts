import { BG, t } from '../i18n';
import type { User } from './user';

/** The server's CHECKOUT setting. `test` credits packs without charging. */
export type CheckoutMode = 'test' | 'stripe' | 'off';

export interface DiamondPack { id: string; name: string; diamonds: number; cents: number; note: string }

/** Shared by the shop and the server, which decides what an order is worth. Prices are in euro cents and include tax. */
export const PACKS: DiamondPack[] = [
  { id: 'starter', name: 'Starter Pouch', diamonds: 100, cents: 199, note: 'Enough for a new look, or a few ornaments' },
  { id: 'builder', name: "Builder's Chest", diamonds: 600, cents: 999, note: '20% more diamonds per euro' },
  { id: 'emperor', name: "Emperor's Vault", diamonds: 1500, cents: 1999, note: '50% more diamonds per euro' },
];

/** The way every price and refund is written. The Worker has to say which language it writes in. */
export const euros = (cents: number, bg = BG) => (bg ? `${(cents / 100).toFixed(2).replace('.', ',')}\u00a0€` : `€${(cents / 100).toFixed(2)}`);

/** How long a player may change their mind about a purchase. Also on the terms page. */
export const WITHDRAW_DAYS = 14;
/** Longest name in a withdrawal. */
export const MAX_NAME = 80;

/** A purchase of the last weeks. `at` is when it was paid. */
export interface Purchase {
  id: string; pack: string; diamonds: number; cents: number; at: number; test: boolean;
  /** Set once the player has withdrawn. `cents` is null while the refund still has to go out. */
  withdrawn: { at: number; diamonds: number; cents: number | null } | null;
}

export const packName = (p: { pack: string; diamonds: number }, translate = t) => translate(PACKS.find((k) => k.id === p.pack)?.name ?? '{0} diamonds', p.diamonds);

/** Diamonds from play count as spent before bought ones, which is what suits the player. */
export const unspent = (diamonds: number, balance: number) => Math.max(0, Math.min(diamonds, balance));

/** The part of a payment that belongs to some of its diamonds, rounded up. */
export const shareOf = (cents: number, some: number, all: number) => Math.ceil((cents * some) / all);

/** Where the confirmation goes. Test purchases are free, so they may only write to an address its owner has confirmed. */
export const confirmTo = (user: User, test: boolean, mail: boolean): string | null => (mail && (!test || user.verified) ? user.email : null);
