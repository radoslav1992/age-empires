import type { User } from '../src/services/user';
import { PACKS } from '../src/services/packs';
import { loadCity } from './city';
import { HttpError, json, type Env } from './http';

/**
 * Buys a diamond pack. In test mode the order is paid at once. A real provider would return its checkout
 * URL here and call `fulfil` from a webhook after verifying the signature.
 */
export async function checkout(env: Env, user: User, body: Record<string, unknown>): Promise<Response> {
  const pack = PACKS.find((p) => p.id === body.pack);
  if (!pack) throw new HttpError(400, 'That pack is not for sale.');
  if (env.CHECKOUT !== 'test') throw new HttpError(403, 'The diamond store is closed right now.');
  if (body.city !== user.id) throw new HttpError(401, 'You are signed in to another city. Reload the page.');
  const id = `test_${crypto.randomUUID()}`;
  await env.DB.prepare('INSERT INTO orders (id, user_id, pack, diamonds, price_cents, provider, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, user.id, pack.id, pack.diamonds, pack.cents, 'test', Date.now()).run();
  await fulfil(env, id);
  return json({ ...(await loadCity(env, user.id)), now: Date.now() });
}

/** Credits a pending order. Both writes happen in one transaction, and calling it again does nothing. */
export async function fulfil(env: Env, orderId: string): Promise<void> {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare(`
      UPDATE cities SET rev = rev + 1, updated_at = ?1,
        state = json_set(state, '$.diamonds', json_extract(state, '$.diamonds') + (SELECT diamonds FROM orders WHERE id = ?2))
      WHERE user_id = (SELECT user_id FROM orders WHERE id = ?2 AND status = 'pending')`).bind(now, orderId),
    env.DB.prepare("UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'pending'").bind(now, orderId),
  ]);
}
