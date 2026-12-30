import { PACKS, type CheckoutMode, type DiamondPack } from '../src/services/packs';
import type { User } from '../src/services/user';
import { loadCity } from './city';
import { random, verifyHmac } from './crypto';
import { HttpError, json, type Env } from './http';
import { homeOf, isBulgarian, textsIn } from './language';
import { mailEnabled } from './mail';

/**
 * Without both Stripe secrets a payment could not be credited, and without email a withdrawal could not be
 * confirmed as the law asks, so the store stays closed.
 */
export function checkoutMode(env: Env): CheckoutMode {
  if (env.CHECKOUT === 'test') return 'test';
  if (!env.CHECKOUT.startsWith('stripe')) return 'off';
  if (env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && mailEnabled(env)) return 'stripe';
  console.error('CHECKOUT is set to Stripe, but STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET or EMAIL_FROM is missing');
  return 'off';
}

/**
 * The store as this player finds it. With a Stripe test key it is open to the testers only, because everyone else
 * could pay with test cards. A list of testers also keeps a store with a live key to them.
 */
export function storeFor(env: Env, user: User): CheckoutMode {
  const mode = checkoutMode(env);
  if (mode !== 'stripe') return mode;
  const testers = (env.SHOP_TESTERS ?? '').toLowerCase().split(/[\s,]+/).filter(Boolean);
  const open = testers.length ? !!user.email && testers.includes(user.email.toLowerCase()) : /^[rs]k_live_/.test(env.STRIPE_SECRET_KEY!);
  return open ? mode : 'off';
}

export const cityReply = async (env: Env, user: User, extra: object = {}) => json({ ...(await loadCity(env, user.id)), now: Date.now(), ...extra });

/** Buys a diamond pack. Test orders are paid at once. Stripe orders reply with the address of the payment page. */
export async function checkout(req: Request, env: Env, user: User, body: Record<string, unknown>): Promise<Response> {
  const pack = PACKS.find((p) => p.id === body.pack);
  if (!pack) throw new HttpError(400, 'That pack is not for sale.');
  const mode = storeFor(env, user);
  if (mode === 'off') throw new HttpError(403, 'The diamond store is closed right now.');
  if (body.city !== user.id) throw new HttpError(401, 'You are signed in to another city. Reload the page.');
  // A guest city is lost with the browser's cookies, and what was paid for would go with it.
  if (mode === 'stripe' && !user.email) throw new HttpError(403, 'Create an account first, so your diamonds cannot get lost.');

  const id = `${mode === 'test' ? 'test' : 'order'}_${random(16)}`;
  await env.DB.prepare('INSERT INTO orders (id, user_id, pack, diamonds, price_cents, provider, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, user.id, pack.id, pack.diamonds, pack.cents, mode, Date.now()).run();
  if (mode === 'test') {
    await fulfil(env, id);
    return cityReply(env, user);
  }
  const session = await openCheckout(req, env, id, pack, user.email!);
  await env.DB.prepare('UPDATE orders SET ref = ? WHERE id = ?').bind(session.id, id).run();
  return json({ url: session.url });
}

/** Credits a pending order. Both writes happen in one transaction, and calling it again does nothing. */
async function fulfil(env: Env, orderId: string): Promise<void> {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare(`
      UPDATE cities SET rev = rev + 1, updated_at = ?1,
        state = json_set(state, '$.diamonds', json_extract(state, '$.diamonds') + (SELECT diamonds FROM orders WHERE id = ?2))
      WHERE user_id = (SELECT user_id FROM orders WHERE id = ?2 AND status = 'pending' AND refunded_at IS NULL)`).bind(now, orderId),
    env.DB.prepare("UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'pending' AND refunded_at IS NULL").bind(now, orderId),
  ]);
}

/**
 * Takes the diamonds of a refunded order back, as far as they are still there. What the player already gave back
 * by withdrawing stays out of it. Both writes happen in one transaction, and calling it again does nothing.
 */
async function takeBack(env: Env, orderId: string): Promise<void> {
  const now = Date.now();
  const kept = 'FROM orders o LEFT JOIN withdrawals w ON w.order_id = o.id WHERE o.id = ?2';
  await env.DB.batch([
    env.DB.prepare(`
      UPDATE cities SET rev = rev + 1, updated_at = ?1,
        state = json_set(state, '$.diamonds', max(0, json_extract(state, '$.diamonds') - (SELECT o.diamonds - coalesce(w.diamonds, 0) ${kept})))
      WHERE user_id = (SELECT o.user_id ${kept} AND o.status = 'paid' AND o.refunded_at IS NULL AND o.diamonds > coalesce(w.diamonds, 0))`).bind(now, orderId),
    env.DB.prepare('UPDATE orders SET refunded_at = ? WHERE id = ? AND refunded_at IS NULL').bind(now, orderId),
  ]);
}

// --- Stripe -------------------------------------------------------------------------

/** Several games share the Stripe account, and each one hears about all payments. */
const GAME = 'mud-to-marble';

interface CheckoutSession { id: string; url: string; payment_status: 'paid' | 'unpaid' | 'no_payment_required'; metadata: Record<string, string> | null }
/** `refunded` is true once all of the money went back. */
interface Charge { refunded: boolean; metadata: Record<string, string> | null }

export async function stripe<T>(env: Env, path: string, form?: Record<string, string>, idempotencyKey?: string): Promise<T> {
  const res = await fetch(`${env.STRIPE_API || 'https://api.stripe.com'}/v1/${path}`, {
    method: form ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'Stripe-Version': '2026-12-16.endive',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: form && new URLSearchParams(form),
  });
  if (res.ok) return res.json();
  console.error('Stripe refused', path, res.status, (await res.text()).slice(0, 500));
  throw new HttpError(502, 'The payment page could not be opened. Nothing was charged. Try again later.');
}

function openCheckout(req: Request, env: Env, orderId: string, pack: DiamondPack, email: string): Promise<CheckoutSession> {
  const home = homeOf(req, env), bg = isBulgarian(req), t = textsIn(bg);
  const name = t('{0}, {1} diamonds', t(pack.name), pack.diamonds);
  return stripe(env, 'checkout/sessions', {
    mode: 'payment',
    client_reference_id: orderId,
    integration_identifier: 'age_empires_kqzvwtrm',
    customer_email: email,
    success_url: `${home}/#paid=${orderId}`,
    cancel_url: `${home}/`,
    ...(bg ? { locale: 'bg' } : {}),
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': String(pack.cents),
    // Players pay the price they were shown, wherever they live.
    'line_items[0][price_data][tax_behavior]': 'inclusive',
    'line_items[0][price_data][product_data][name]': name,
    // Managed Payments refuses a text of our own next to the pay button, so what the buyer has to know stands here.
    'line_items[0][price_data][product_data][description]': t('Diamonds are added to your city at once and can only be used in Mud to Marble.'),
    // Electronically supplied services, the general code for digital goods.
    'line_items[0][price_data][product_data][tax_code]': 'txcd_10000000',
    'metadata[game]': GAME,
    'payment_intent_data[description]': t('Mud to Marble: {0}', name),
    'payment_intent_data[metadata][game]': GAME,
    'payment_intent_data[metadata][order]': orderId,
    // Stripe then sells in its own name and takes care of VAT and sales tax.
    ...(env.CHECKOUT === 'stripe-managed' ? { 'managed_payments[enabled]': 'true' } : {}),
  }, orderId);
}

const MAX_AGE_S = 300;

/** Stripe calls this when a payment succeeds, even if the player closed the page, and when money goes back. */
export async function stripeWebhook(req: Request, env: Env): Promise<Response> {
  if (checkoutMode(env) !== 'stripe') throw new HttpError(404, 'Not found.');
  const text = await req.text();
  const parts = (req.headers.get('Stripe-Signature') ?? '').split(',').map((p) => p.trim().split('='));
  const at = parts.find(([k]) => k === 't')?.[1] ?? '';
  const fresh = Math.abs(Date.now() / 1000 - Number(at)) < MAX_AGE_S;
  const signed = await Promise.all(parts.filter(([k]) => k === 'v1').map(([, v]) => verifyHmac(env.STRIPE_WEBHOOK_SECRET!, `${at}.${text}`, v ?? '')));
  if (!at || !fresh || !signed.includes(true)) throw new HttpError(400, 'The signature is not valid.');

  const event = JSON.parse(text) as { type: string; data: { object: CheckoutSession | Charge } };
  const { object } = event.data;
  if (object.metadata?.game !== GAME) return json({ received: true });
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') await settle(env, object as CheckoutSession);
  // A part of the money can go back for many reasons, so only a full refund counts.
  if (event.type === 'charge.refunded' && (object as Charge).refunded) await takeBack(env, String(object.metadata.order));
  return json({ received: true });
}

/** With bank payments the checkout completes days before the money arrives, so only the payment status counts. */
async function settle(env: Env, session: CheckoutSession): Promise<boolean> {
  if (session.payment_status !== 'paid') return false;
  const id = await env.DB.prepare('SELECT id FROM orders WHERE ref = ?').bind(session.id).first<string>('id');
  if (!id) { console.error('Paid, but there is no such order', session.id); return false; }
  await fulfil(env, id);
  return true;
}

/** Asked by the browser when it returns from the payment page. Covers a webhook that is late. */
export async function orderStatus(env: Env, user: User, body: Record<string, unknown>): Promise<Response> {
  const order = await env.DB.prepare('SELECT status, ref, diamonds, refunded_at FROM orders WHERE id = ? AND user_id = ?')
    .bind(String(body.order), user.id).first<{ status: string; ref: string | null; diamonds: number; refunded_at: number | null }>();
  if (!order) throw new HttpError(404, 'That order could not be found.');
  let paid = order.status === 'paid';
  if (!paid && order.ref && order.refunded_at === null && checkoutMode(env) === 'stripe') paid = await settle(env, await stripe<CheckoutSession>(env, `checkout/sessions/${order.ref}`));
  return cityReply(env, user, { paid, diamonds: order.diamonds });
}
