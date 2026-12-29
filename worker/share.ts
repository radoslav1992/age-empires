import { ERAS } from '../src/game/data';
import type { Era } from '../src/game/types';
import { INVITE_DIAMONDS, INVITE_LIMIT, publicCity, SHARE_CODE, type ShareReply, type VisitReply } from '../src/services/share';
import type { User } from '../src/services/user';
import { currentUser } from './auth';
import { loadCity } from './city';
import { random } from './crypto';
import { extra, tieOf } from './friends';
import { HttpError, ipOf, json, limit, type Env } from './http';

/** Turns the public link on or off. Without `on` it only reports how things stand. */
export async function share(env: Env, user: User, body: Record<string, unknown>): Promise<Response> {
  if (body.on === true) await env.DB.prepare('UPDATE cities SET share = coalesce(share, ?) WHERE user_id = ?').bind(random(6), user.id).run();
  if (body.on === false) await env.DB.prepare('UPDATE cities SET share = NULL WHERE user_id = ?').bind(user.id).run();
  const row = await env.DB.prepare('SELECT share AS code, (SELECT count(*) FROM users WHERE invited_by = ?1 AND invite_done = 1) AS friends FROM cities WHERE user_id = ?1')
    .bind(user.id).first<ShareReply>();
  return json({ code: row?.code ?? null, friends: Math.min(INVITE_LIMIT, row?.friends ?? 0) } satisfies ShareReply);
}

interface Owner { id: string; name: string; email: string | null }

export async function ownerOf(env: Env, code: unknown): Promise<Owner | null> {
  if (typeof code !== 'string' || !SHARE_CODE.test(code)) return null;
  return env.DB.prepare('SELECT u.id, u.name, u.email FROM cities c JOIN users u ON u.id = c.user_id WHERE c.share = ?').bind(code).first<Owner>();
}

/** Shows a shared city to anyone with the link, and any city to a friend. Looking around does not create a city for the visitor. */
export async function visit(req: Request, env: Env, body: Record<string, unknown>): Promise<Response> {
  await limit(env.PLAY_LIMIT, ipOf(req));
  const visitor = await currentUser(req, env);
  const tieTo = (id: string) => extra(async () => visitor && tieOf(env, visitor.id, id), null);
  const byFriend = typeof body.friend === 'string' ? await tieTo(body.friend) : null;
  const owner = byFriend
    ? await env.DB.prepare('SELECT id, name, email FROM users WHERE id = ?').bind(byFriend.id).first<Owner>()
    : await ownerOf(env, body.code);
  if (!owner) throw new HttpError(404, body.friend ? 'You two are not friends any more.' : 'This city is not shared any more.');
  const [{ state }, friend] = await Promise.all([loadCity(env, owner.id), byFriend ?? tieTo(owner.id)]);
  return json({ name: owner.email ? owner.name : null, city: publicCity(state), now: Date.now(), mine: visitor?.id === owner.id, me: visitor?.id ?? null, friend } satisfies VisitReply);
}

// --- Invitations ------------------------------------------------------------------

/** Rewards the friend whose link brought this player here. Does nothing the second time. */
export async function rewardInviter(env: Env, userId: string): Promise<void> {
  await env.DB.batch([
    env.DB.prepare(`
      UPDATE cities SET gift = gift + ?1 WHERE user_id = (
        SELECT u.invited_by FROM users u WHERE u.id = ?2 AND u.invite_done = 0
          AND (SELECT count(*) FROM users f WHERE f.invited_by = u.invited_by AND f.invite_done = 1) < ?3)`).bind(INVITE_DIAMONDS, userId, INVITE_LIMIT),
    env.DB.prepare('UPDATE users SET invite_done = 1 WHERE id = ? AND invited_by IS NOT NULL').bind(userId),
  ]);
}

/** Adds diamonds from invited friends to the city, and returns how many there were. */
export async function collectGift(env: Env, userId: string): Promise<number> {
  const [waiting] = await env.DB.batch<{ gift: number }>([
    env.DB.prepare('SELECT gift FROM cities WHERE user_id = ?').bind(userId),
    env.DB.prepare("UPDATE cities SET rev = rev + 1, state = json_set(state, '$.diamonds', json_extract(state, '$.diamonds') + gift), gift = 0 WHERE user_id = ? AND gift > 0").bind(userId),
  ]);
  return waiting.results[0]?.gift ?? 0;
}

// --- Link previews ----------------------------------------------------------------

/**
 * The game's page. Chat apps and social networks only accept previews with full addresses, so those are
 * filled in here, along with whose city a shared link leads to.
 */
export async function page(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const shared = url.pathname.startsWith('/c/');
  const res = await env.ASSETS.fetch(new Request(`${url.origin}/`, shared ? { method: req.method } : req));
  let title: string | null = null;
  let image = '/preview/1.jpg';
  if (shared) {
    const code = url.pathname.slice(3);
    const owner = await ownerOf(env, code).catch(() => null);
    const era = owner && await env.DB.prepare("SELECT json_extract(state, '$.era') AS era FROM cities WHERE user_id = ?").bind(owner.id).first<Era>('era').catch(() => null);
    if (owner && era !== null) {
      title = owner.email ? `${owner.name}’s ${ERAS[era].name} city` : `A ${ERAS[era].name} city`;
      image = `/preview/${era}.jpg`;
    }
  }
  const set = (content: string) => ({ element(e: Element) { e.setAttribute('content', content); } });
  const page = new HTMLRewriter()
    .on('meta[property="og:url"]', set(url.origin + url.pathname))
    .on('meta[property="og:image"]', set(url.origin + image));
  // A shared city is kept out of search engines, and must not say so about the main page too.
  if (shared) page.on('link[rel="canonical"]', { element(e) { e.remove(); } });
  if (title) {
    page.on('meta[property="og:title"]', set(title))
      .on('meta[property="og:description"]', set('Look around the city, then start your own.'))
      .on('title', { element(e) { e.setInnerContent(title); } });
  }
  const out = page.transform(res);
  if (!shared) return out;
  const headers = new Headers(out.headers);
  headers.delete('ETag');
  headers.set('X-Robots-Tag', 'noindex');
  return new Response(out.body, { status: out.status, headers });
}
