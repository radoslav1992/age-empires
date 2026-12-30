import { changeEmail, createGuest, currentUser, deleteAccount, forgotPassword, register, resendVerification, resetPassword, signIn, signOut, verifyEmail } from './auth';
import { cleanup } from './cleanup';
import { loadCity, runActions, startBattle } from './city';
import { befriend, extra, friends, help, news, ranking, saveScore, unfriend } from './friends';
import { HttpError, json, limit, readBody, type Env } from './http';
import { isBulgarian } from './language';
import { mailEnabled } from './mail';
import { collectGift, page, share, visit } from './share';
import { checkout, orderStatus, storeFor, stripeWebhook } from './store';
import { finishWithdrawals, purchases, withdraw } from './withdraw';

async function route(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/api/')) return page(req, env);
  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed.');
  // Comes from Stripe's servers and proves itself with a signature instead.
  if (url.pathname === '/api/stripe') return stripeWebhook(req, env);
  // Browsers always send Origin with a POST, so other sites cannot act for a signed-in player.
  if (req.headers.get('Origin') !== url.origin) throw new HttpError(403, 'Requests must come from the game itself.');
  const body = await readBody(req);

  switch (url.pathname) {
    case '/api/session': return session(req, env, body);
    case '/api/visit': return visit(req, env, body);
    case '/api/register': return register(req, env, ctx, body);
    case '/api/signin': return signIn(req, env, body);
    case '/api/signout': return signOut(req, env);
    case '/api/email': return changeEmail(req, env, ctx, body);
    case '/api/delete': return deleteAccount(req, env, body);
    case '/api/resend': return resendVerification(req, env);
    case '/api/verify': return verifyEmail(req, env, body);
    case '/api/forgot': return forgotPassword(req, env, ctx, body);
    case '/api/reset': return resetPassword(req, env, body);
  }

  const user = await currentUser(req, env);
  if (!user) throw new HttpError(401, 'Your session has ended. Reload the page.');
  await limit(env.PLAY_LIMIT, user.id);
  switch (url.pathname) {
    case '/api/actions': return runActions(env, user, body);
    case '/api/battle': return startBattle(env, user, body);
    case '/api/share': return share(env, user, body);
    case '/api/friends': return friends(env, user);
    case '/api/befriend': return befriend(env, user, body);
    case '/api/unfriend': return unfriend(env, user, body);
    case '/api/help': return help(env, user, body);
    case '/api/ranking': return ranking(env, user, body);
    case '/api/checkout': return checkout(req, env, user, body);
    case '/api/order': return orderStatus(env, user, body);
    case '/api/purchases': return purchases(env, user);
    case '/api/withdraw': return withdraw(env, user, body, isBulgarian(req));
    default: throw new HttpError(404, 'Not found.');
  }
}

/** Opens the game: finds the player's city, or founds one on a first visit. */
async function session(req: Request, env: Env, body: Record<string, unknown>): Promise<Response> {
  const cookies: string[] = [];
  const known = await currentUser(req, env, cookies);
  if (known) await limit(env.PLAY_LIMIT, known.id);
  const { user, invited } = known ? { user: known, invited: false } : await createGuest(req, env, cookies, body.from);
  const gift = await collectGift(env, user.id);
  const friendNews = await extra(() => news(env, user.id), { helped: null, waiting: 0 });
  const city = await loadCity(env, user.id);
  await extra(() => saveScore(env, user.id, city.state), undefined);
  return json({ user, ...city, now: Date.now(), checkout: storeFor(env, user), mail: mailEnabled(env), gift, invited, news: friendNews }, 200, cookies);
}

export default {
  async fetch(req, env, ctx) {
    try {
      return await route(req, env, ctx);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: 'Something went wrong on the server. Try again.' }, 500);
    }
  },
  /** Runs every hour. */
  async scheduled(event, env) {
    await extra(() => finishWithdrawals(env), undefined);
    if (new Date(event.scheduledTime).getUTCHours() === 3) await cleanup(env);
  },
} satisfies ExportedHandler<Env>;
