import { SUPPORT_EMAIL } from '../src/services/contact';
import { confirmTo, euros, MAX_NAME, packName, shareOf, unspent, WITHDRAW_DAYS, type Purchase } from '../src/services/packs';
import type { User } from '../src/services/user';
import { loadCity } from './city';
import { random } from './crypto';
import { HttpError, json, type Env } from './http';
import { textsIn } from './language';
import { mailEnabled, sendNotice } from './mail';
import { cityReply, stripe } from './store';

/**
 * Withdrawing from a purchase: a legal right in the EU, given to everyone here. The player states it in the game,
 * the unspent diamonds leave the city, their share of the price goes back, and an email confirms it all.
 */

const DAY = 86_400_000;
/** The law counts whole days and moves a last day that falls on a weekend or holiday, so the button works a little longer. */
const PERIOD = (WITHDRAW_DAYS + 6) * DAY;
/** Leaves alone what a request may still be working on. */
const RETRY_AFTER = 5 * 60_000;
/** After this long the address is not going to work any more. */
const MAIL_TRIES = 7 * DAY;
const BG_MARK = '_bg';

interface Row {
  id: string; pack: string; diamonds: number; price_cents: number; provider: string; ref: string | null; paid_at: number;
  withdrawn_at: number | null; name: string; email: string | null; withdrawal: string; returned: number; refunded_cents: number | null; mailed_at: number | null;
}
const SELECT = `
  SELECT o.id, o.pack, o.diamonds, o.price_cents, o.provider, o.ref, o.paid_at,
    w.id AS withdrawal, w.created_at AS withdrawn_at, w.name, w.email, w.diamonds AS returned, w.refunded_cents, w.mailed_at
  FROM orders o LEFT JOIN withdrawals w ON w.order_id = o.id`;
/** Paid for, and not refunded by Stripe in any other way than through a withdrawal. */
const COUNTS = "o.status = 'paid' AND (o.refunded_at IS NULL OR w.id IS NOT NULL)";

const toPurchase = (r: Row): Purchase => ({
  id: r.id, pack: r.pack, diamonds: r.diamonds, cents: r.price_cents, at: r.paid_at, test: r.provider === 'test',
  withdrawn: r.withdrawn_at === null ? null : { at: r.withdrawn_at, diamonds: r.returned, cents: r.refunded_cents },
});

export async function purchases(env: Env, user: User): Promise<Response> {
  const { results } = await env.DB.prepare(`${SELECT} WHERE o.user_id = ? AND ${COUNTS} AND o.paid_at > ? ORDER BY w.id IS NOT NULL, o.paid_at DESC LIMIT 50`)
    .bind(user.id, Date.now() - PERIOD).all<Row>();
  return json({ purchases: results.map(toPurchase) });
}

/** Sending the same statement again, because the first reply was lost, only shows what became of it. */
export async function withdraw(env: Env, user: User, body: Record<string, unknown>, bg: boolean): Promise<Response> {
  if (body.city !== user.id) throw new HttpError(401, 'You are signed in to another city. Reload the page.');
  const find = () => env.DB.prepare(`${SELECT} WHERE o.id = ? AND o.user_id = ? AND ${COUNTS}`).bind(String(body.order), user.id).first<Row>();
  let row = await find();
  if (!row) throw new HttpError(404, 'That purchase could not be found.');
  if (row.withdrawn_at === null) {
    await record(env, user, row, body, bg);
    row = (await find())!;
    await finish(env, row);
    if (row.refunded_cents === null) await alertOwner(env, row);
  }
  return cityReply(env, user, { purchase: toPurchase(row) });
}

/** Writes down the statement and takes the diamonds back, both or neither. */
async function record(env: Env, user: User, order: Row, body: Record<string, unknown>, bg: boolean): Promise<void> {
  const name = typeof body.name === 'string' ? body.name.replace(/\s+/g, ' ').trim() : '';
  if (!name || name.length > MAX_NAME) throw new HttpError(400, `Enter your name, with at most ${MAX_NAME} letters.`);
  const now = Date.now();
  if (order.paid_at <= now - PERIOD) throw new HttpError(403, `The ${WITHDRAW_DAYS} days for this purchase are over. Write to ${SUPPORT_EMAIL} if something is wrong with it.`);
  const { state, rev } = await loadCity(env, user.id);
  const back = unspent(order.diamonds, state.diamonds);
  if (!back) throw new HttpError(409, 'Every diamond from this purchase has been spent, so there is nothing to refund.');
  if (back !== body.diamonds) throw new HttpError(409, 'Your diamonds have changed in the meantime. Check the amount and confirm again.');

  const test = order.provider === 'test';
  // The id also keeps the language, because the email about it may only go out hours later.
  const id = random(16) + (bg ? BG_MARK : '');
  const [made] = await env.DB.batch([
    // `rev` makes sure that the diamonds counted above are still there.
    env.DB.prepare(`
      INSERT INTO withdrawals (id, order_id, name, email, diamonds, created_at, refunded_cents)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 FROM cities WHERE user_id = ?8 AND rev = ?9
      ON CONFLICT (order_id) DO NOTHING`).bind(id, order.id, name, confirmTo(user, test, mailEnabled(env)), back, now, test ? 0 : null, user.id, rev),
    env.DB.prepare(`
      UPDATE cities SET rev = rev + 1, updated_at = ?1, state = json_set(state, '$.diamonds', json_extract(state, '$.diamonds') - ?2)
      WHERE user_id = ?3 AND EXISTS (SELECT 1 FROM withdrawals WHERE id = ?4)`).bind(now, back, user.id, id),
  ]);
  if (!made.meta.changes) throw new HttpError(409, 'Your city has changed in the meantime. Check the amount and confirm again.');
}

/** Refunds and confirms whatever is still open. Runs again every hour until both worked, so neither may happen twice. */
async function finish(env: Env, row: Row): Promise<void> {
  if (row.refunded_cents === null) {
    try {
      const cents = await refund(env, row);
      await env.DB.prepare('UPDATE withdrawals SET refunded_cents = ? WHERE order_id = ?').bind(cents, row.id).run();
      row.refunded_cents = cents;
    } catch (err) { console.error('Refund failed', row.id, err); }
  }
  if (row.email && row.mailed_at === null) {
    try {
      const bg = row.withdrawal.endsWith(BG_MARK);
      await sendNotice(env, row.email, textsIn(bg)('Your withdrawal is confirmed'), statement(row, bg), bg);
      row.mailed_at = Date.now();
      await env.DB.prepare('UPDATE withdrawals SET mailed_at = ? WHERE order_id = ?').bind(row.mailed_at, row.id).run();
    } catch (err) { console.error('Confirmation of a withdrawal failed', row.id, err); }
  }
}

export async function finishWithdrawals(env: Env): Promise<void> {
  const now = Date.now();
  const { results } = await env.DB.prepare(`${SELECT}
    WHERE (w.refunded_cents IS NULL OR (w.email IS NOT NULL AND w.mailed_at IS NULL)) AND w.created_at < ?1 AND (w.refunded_cents IS NULL OR w.created_at > ?2)
    ORDER BY w.created_at LIMIT 100`).bind(now - RETRY_AFTER, now - MAIL_TRIES).all<Row>();
  for (const row of results) await finish(env, row);
}

// --- Money --------------------------------------------------------------------------

interface Refund { amount: number; status: string; created: number }

/** Returns what went back, in cents. What was paid counts, not the price of today. */
async function refund(env: Env, row: Row): Promise<number> {
  const paid = await stripe<{ payment_intent: string | null; amount_total: number }>(env, `checkout/sessions/${row.ref}`);
  if (!paid.payment_intent) return 0;
  const list = await stripe<{ data: Refund[] }>(env, `refunds?payment_intent=${paid.payment_intent}&limit=100`);
  const earlier = list.data.filter((r) => r.status !== 'failed' && r.status !== 'canceled');
  // A refund made since the withdrawal is this one: the reply got lost, or someone made it by hand in Stripe.
  const done = earlier.find((r) => r.created * 1000 > row.withdrawn_at! - 60_000);
  if (done) return done.amount;
  const left = paid.amount_total - earlier.reduce((n, r) => n + r.amount, 0);
  const cents = Math.min(left, shareOf(paid.amount_total, row.returned, row.diamonds));
  if (cents <= 0) return 0;
  const made = await stripe<Refund>(env, 'refunds', {
    payment_intent: paid.payment_intent, amount: String(cents), reason: 'requested_by_customer', 'metadata[withdrawn_order]': row.id,
  }, `withdraw_${row.id}`);
  return made.amount;
}

// --- Email --------------------------------------------------------------------------

const on = (at: number, bg: boolean) => new Date(at).toLocaleDateString(bg ? 'bg-BG' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' });
const time = (at: number) => new Date(at).toLocaleTimeString('en-GB', { timeStyle: 'short', timeZone: 'UTC' });

/** The law asks for the content of the statement, with the date and time it was made. */
function statement(r: Row, bg: boolean): string {
  const t = textsIn(bg), spent = r.diamonds - r.returned;
  const refunded = r.provider === 'test' ? t('none, because this was a test purchase and nothing was charged')
    : r.refunded_cents === null ? t('the price of {0} of {1} diamonds, to the card or account you paid with, within 14 days', r.returned, r.diamonds)
      : t('{0}, to the card or account you paid with. Banks usually need 5 to 10 business days', euros(r.refunded_cents, bg));
  return `${t('You have withdrawn from a purchase in Mud to Marble. This is what we received:')}

${t('Name: {0}', r.name)}
${t('Purchase: {0}, {1} diamonds, bought on {2}', packName(r, t), r.diamonds, on(r.paid_at, bg))}
${t('Order: {0}', r.id)}
${spent ? t('Withdrawn: {0} diamonds. The other {1} had been spent', r.returned, spent) : t('Withdrawn: {0} diamonds', r.returned)}
${t('Received: {0} at {1} UTC', on(r.withdrawn_at!, bg), time(r.withdrawn_at!))}
${t('Refund: {0}', refunded)}

${t('The diamonds have left your city. If anything here is wrong, write to {0}.', SUPPORT_EMAIL)}`;
}

/** The player is owed money that did not go out, so whoever runs the game has to know. */
async function alertOwner(env: Env, r: Row): Promise<void> {
  try {
    await sendNotice(env, SUPPORT_EMAIL, 'A refund did not go through', `A player withdrew from a purchase in Mud to Marble, but Stripe did not accept the refund.

Order: ${r.id}
Stripe checkout: ${r.ref}
Owed: ${r.returned} of ${r.diamonds} diamonds

The game tries again every hour. If the refund is not in Stripe by tomorrow, check that the game’s Stripe key may write refunds, or make the refund by hand in Stripe. The game notices that and stops trying.`);
  } catch (err) { console.error('Alert about a refund failed', r.id, err); }
}
