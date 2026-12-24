import type { CityLink } from './CityLink';
import type { DiamondPack } from './packs';

/** The server's CHECKOUT setting. `test` credits packs without charging. */
export type CheckoutMode = 'test' | 'off';

/** Buys diamonds. The server creates the order and credits it, then sends back the new balance. */
export class StoreService {
  constructor(private link: CityLink, readonly mode: CheckoutMode) {}

  purchase(pack: DiamondPack): Promise<void> { return this.link.call('checkout', { pack: pack.id }); }
}
