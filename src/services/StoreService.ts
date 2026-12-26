import type { CityReply } from './api';
import type { CityLink } from './CityLink';
import type { CheckoutMode, DiamondPack, Purchase } from './packs';

const CHECKS = 8;
const CHECK_DELAY = 2500;

/** Buys diamonds. The server creates the order and credits it, then sends back the new balance. */
export class StoreService {
  constructor(private link: CityLink, readonly mode: CheckoutMode) {}

  /** Returns false when the browser is on its way to the payment page. */
  async purchase(pack: DiamondPack): Promise<boolean> {
    const reply = await this.link.call<CityReply & { url?: string }>('checkout', { pack: pack.id });
    if (!reply.url) return true;
    // Coming back with the browser's back button would otherwise show this page as it was left.
    window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }, { once: true });
    location.assign(reply.url);
    return false;
  }

  /** After the payment page: waits for the order to be credited. Returns the diamonds, or 0 if the bank needs longer. */
  async arrived(order: string): Promise<number> {
    for (let i = 0; i < CHECKS; i++) {
      if (i) await new Promise((r) => setTimeout(r, CHECK_DELAY));
      const reply = await this.link.call<CityReply & { paid: boolean; diamonds: number }>('order', { order });
      if (reply.paid) return reply.diamonds;
    }
    return 0;
  }

  /** Purchases that can still be withdrawn from, and those that were. */
  async purchases(): Promise<Purchase[]> {
    return (await this.link.call<CityReply & { purchases: Purchase[] }>('purchases', {})).purchases;
  }

  /** `diamonds` is the number the player agreed to give back. The server refuses if it is no longer right. */
  async withdraw(order: string, diamonds: number, name: string): Promise<Purchase> {
    return (await this.link.call<CityReply & { purchase: Purchase }>('withdraw', { order, diamonds, name })).purchase;
  }
}
