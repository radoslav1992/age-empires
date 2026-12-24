import type { Game } from '../game/Game';
import type { PlacedBuilding } from '../game/types';

export interface DiamondPack { id: string; name: string; diamonds: number; price: string; note: string }

export const PACKS: DiamondPack[] = [
  { id: 'starter', name: 'Starter Pouch', diamonds: 100, price: '$1.99', note: 'Enough for the Autumn Valley theme' },
  { id: 'builder', name: "Builder's Chest", diamonds: 600, price: '$9.99', note: '20% more diamonds per dollar' },
  { id: 'emperor', name: "Emperor's Vault", diamonds: 1500, price: '$19.99', note: '50% more diamonds per dollar' },
];

export type PaymentResult = { status: 'paid'; orderId: string } | { status: 'cancelled' };

/**
 * Real integrations replace this. `pay` would open Stripe or Lemon Squeezy checkout, and the webhook
 * would credit diamonds on the server. See NOTES.md.
 */
export interface PaymentProvider {
  readonly simulated: boolean;
  pay(pack: DiamondPack, userId: string): Promise<PaymentResult>;
}

export class SimulatedPayments implements PaymentProvider {
  readonly simulated = true;
  async pay(pack: DiamondPack): Promise<PaymentResult> {
    await new Promise((r) => setTimeout(r, 1100));
    return { status: 'paid', orderId: `sim_${pack.id}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}` };
  }
}

/** Every way diamonds enter or leave the game goes through here. */
export class StoreService {
  private fulfilled = new Set<string>();

  constructor(private game: Game, private userId: string, private payments: PaymentProvider = new SimulatedPayments()) {}

  get simulated(): boolean { return this.payments.simulated; }

  async purchase(pack: DiamondPack): Promise<boolean> {
    const result = await this.payments.pay(pack, this.userId);
    if (result.status !== 'paid') return false;
    this.fulfil(result.orderId, pack);
    return true;
  }

  /** Safe to call twice for one order, as webhooks may be delivered more than once. */
  fulfil(orderId: string, pack: DiamondPack): void {
    if (this.fulfilled.has(orderId)) return;
    this.fulfilled.add(orderId);
    this.game.resources.grant({ diamonds: pack.diamonds });
  }

  instantFinish(b: PlacedBuilding): boolean { return this.game.buildings.finishNow(b); }
  collectAll(): number { return this.game.collectAll(); }
  buyPlot(px: number, py: number): boolean { return this.game.expand(px, py, 'diamonds'); }
  applyTheme(id: string): boolean { return this.game.applyTheme(id); }
}
