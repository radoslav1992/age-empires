import type { User } from './user';

/** The server's CHECKOUT setting. `test` credits packs without charging. */
export type CheckoutMode = 'test' | 'stripe' | 'off';

export interface DiamondPack { id: string; name: string; diamonds: number; cents: number; price: string; note: string }

/** Shared by the shop and the server, which decides what an order is worth. */
export const PACKS: DiamondPack[] = [
  { id: 'starter', name: 'Starter Pouch', diamonds: 100, cents: 199, price: '$1.99', note: 'Enough for the Autumn Valley theme' },
  { id: 'builder', name: "Builder's Chest", diamonds: 600, cents: 999, price: '$9.99', note: '20% more diamonds per dollar' },
  { id: 'emperor', name: "Emperor's Vault", diamonds: 1500, cents: 1999, price: '$19.99', note: '50% more diamonds per dollar' },
];

/** How long a player may change their mind about a purchase. Also on the terms page. */
export const WITHDRAW_DAYS = 14;

/** A purchase of the last weeks. `at` is when it was paid. */
export interface Purchase {
  id: string; pack: string; diamonds: number; cents: number; at: number; test: boolean;
  /** Set once the player has withdrawn. `cents` is null while the refund still has to go out. */
  withdrawn: { at: number; diamonds: number; cents: number | null } | null;
}

export const packName = (p: { pack: string; diamonds: number }) => PACKS.find((k) => k.id === p.pack)?.name ?? `${p.diamonds} diamonds`;

/** Diamonds from play count as spent before bought ones, which is what suits the player. */
export const unspent = (diamonds: number, balance: number) => Math.max(0, Math.min(diamonds, balance));

/** The part of a payment that belongs to some of its diamonds, rounded up. */
export const shareOf = (cents: number, some: number, all: number) => Math.ceil((cents * some) / all);

/** Where the confirmation goes. Test purchases are free, so they may only write to an address its owner has confirmed. */
export const confirmTo = (user: User, test: boolean, mail: boolean): string | null => (mail && (!test || user.verified) ? user.email : null);
