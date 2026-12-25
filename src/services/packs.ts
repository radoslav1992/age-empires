/** The server's CHECKOUT setting. `test` credits packs without charging. */
export type CheckoutMode = 'test' | 'stripe' | 'off';

export interface DiamondPack { id: string; name: string; diamonds: number; cents: number; price: string; note: string }

/** Shared by the shop and the server, which decides what an order is worth. */
export const PACKS: DiamondPack[] = [
  { id: 'starter', name: 'Starter Pouch', diamonds: 100, cents: 199, price: '$1.99', note: 'Enough for the Autumn Valley theme' },
  { id: 'builder', name: "Builder's Chest", diamonds: 600, cents: 999, price: '$9.99', note: '20% more diamonds per dollar' },
  { id: 'emperor', name: "Emperor's Vault", diamonds: 1500, cents: 1999, price: '$19.99', note: '50% more diamonds per dollar' },
];
