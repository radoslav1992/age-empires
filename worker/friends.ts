import { cityScore } from '../src/game/score';
import type { Era, GameState } from '../src/game/types';
import { FRIEND_LIMIT, helpReward, TOP, type FriendNews, type FriendsReply, type Helped, type RankingReply } from '../src/services/friends';
import type { User } from '../src/services/user';
import { loadCity } from './city';
import { HttpError, json, type Env } from './http';
import { ownerOf } from './share';

const DAY = 86_400_000;
/** Help is kept this many days for an owner who is away. */
export const HELP_DAYS = 7;
const today = () => Math.floor(Date.now() / DAY);

/** Friends and rankings are extras: if their tables are missing or busy, the city itself must still open and save. */
export async function extra<T>(work: () => Promise<T>, otherwise: T): Promise<T> {
  try {
    return await work();
  } catch (err) {
    console.error('Friends are not available', err);
    return otherwise;
  }
}

/** Notes how far a city has come. */
export async function saveScore(env: Env, userId: string, state: GameState): Promise<void> {
  await env.DB.prepare(`
    INSERT INTO scores (user_id, era, score) VALUES (?1, ?2, ?3)
    ON CONFLICT (user_id) DO UPDATE SET era = ?2, score = ?3 WHERE era <> ?2 OR score <> ?3`).bind(userId, state.era, cityScore(state)).run();
}

// --- Friendships --------------------------------------------------------------------

/** Makes two players friends. The one who did not ask for it gets a mark in their list. */
export async function join(env: Env, adder: string, owner: string): Promise<void> {
  const { results } = await env.DB.prepare('SELECT user_id AS id, count(*) AS n FROM friends WHERE user_id IN (?, ?) GROUP BY user_id').bind(adder, owner).all<{ id: string; n: number }>();
  const full = results.find((r) => r.n >= FRIEND_LIMIT);
  if (full) throw new HttpError(409, full.id === adder ? `You already have ${FRIEND_LIMIT} friends, which is the limit.` : 'This player has no room for more friends.');
  const add = env.DB.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id, created_at, seen) VALUES (?, ?, ?, ?)');
  await env.DB.batch([add.bind(adder, owner, Date.now(), 1), add.bind(owner, adder, Date.now(), 0)]);
}

/** Whoever holds the link to a city may become its owner's friend. */
export async function befriend(env: Env, user: User, body: Record<string, unknown>): Promise<Response> {
  const owner = await ownerOf(env, body.code);
  if (!owner) throw new HttpError(404, 'This city is not shared any more.');
  if (owner.id === user.id) throw new HttpError(400, 'This is your own city.');
  await join(env, user.id, owner.id);
  await extra(async () => { for (const id of [user.id, owner.id]) await saveScore(env, id, (await loadCity(env, id)).state); }, undefined);
  return json({ id: owner.id });
}

export async function unfriend(env: Env, user: User, body: Record<string, unknown>): Promise<Response> {
  const id = String(body.friend);
  await env.DB.prepare('DELETE FROM friends WHERE (user_id = ?1 AND friend_id = ?2) OR (user_id = ?2 AND friend_id = ?1)').bind(user.id, id).run();
  return json({ ok: true });
}

/** Whether two players are friends, and whether the first has helped the second today. */
export async function tieOf(env: Env, userId: string, friendId: string): Promise<{ id: string; helped: boolean } | null> {
  const row = await env.DB.prepare(`
    SELECT EXISTS (SELECT 1 FROM helps WHERE city = ?2 AND helper = ?1 AND day = ?3) AS helped FROM friends WHERE user_id = ?1 AND friend_id = ?2`)
    .bind(userId, friendId, today()).first<{ helped: number }>();
  return row && { id: friendId, helped: row.helped === 1 };
}

export async function friends(env: Env, user: User): Promise<Response> {
  const [list] = await env.DB.batch<{ id: string; name: string; guest: number; era: Era; score: number; helped: number; seen: number }>([
    env.DB.prepare(`
      SELECT f.friend_id AS id, u.name, u.email IS NULL AS guest, coalesce(s.era, 0) AS era, coalesce(s.score, 0) AS score, f.seen,
        EXISTS (SELECT 1 FROM helps h WHERE h.city = f.friend_id AND h.helper = f.user_id AND h.day = ?2) AS helped
      FROM friends f JOIN users u ON u.id = f.friend_id LEFT JOIN scores s ON s.user_id = f.friend_id
      WHERE f.user_id = ?1 ORDER BY score DESC, f.created_at`).bind(user.id, today()),
    env.DB.prepare('UPDATE friends SET seen = 1 WHERE user_id = ? AND seen = 0').bind(user.id),
  ]);
  return json({
    friends: list.results.map(({ id, name, guest, era, score, helped, seen }) => ({ id, name: guest ? null : name, era, score, helped: helped === 1, fresh: seen === 0 })),
  } satisfies FriendsReply);
}

// --- Help ---------------------------------------------------------------------------

const eraOf = async (env: Env, userId: string) => (await env.DB.prepare("SELECT json_extract(state, '$.era') AS era FROM cities WHERE user_id = ?").bind(userId).first<Era>('era')) ?? 0;

/** Adds gold and supplies to a city, `times` over. Comes before the statement that uses up the reason for it, in the same transaction. */
const credit = (env: Env, userId: string, era: Era, times: string, ...rest: (string | number)[]) => env.DB.prepare(`
  UPDATE cities SET rev = rev + 1, state = json_set(state,
    '$.coins', json_extract(state, '$.coins') + ?2 * (${times}), '$.supplies', json_extract(state, '$.supplies') + ?3 * (${times}))
  WHERE user_id = ?1 AND (${times}) > 0`).bind(userId, helpReward(era).coins, helpReward(era).supplies, ...rest);

/** Helps a friend's city, once a day. The helper is rewarded at once, the owner when they next open the game. */
export async function help(env: Env, user: User, body: Record<string, unknown>): Promise<Response> {
  if (body.city !== user.id) throw new HttpError(401, 'You are signed in to another city. Reload the page.');
  const friend = await tieOf(env, user.id, String(body.friend));
  if (!friend) throw new HttpError(404, 'You two are not friends any more.');
  const era = await eraOf(env, user.id), day = today();
  const [, noted] = await env.DB.batch([
    credit(env, user.id, era, 'SELECT count(*) = 0 FROM helps WHERE city = ?4 AND helper = ?1 AND day = ?5', friend.id, day),
    env.DB.prepare('INSERT OR IGNORE INTO helps (city, helper, day) VALUES (?, ?, ?)').bind(friend.id, user.id, day),
  ]);
  if (!noted.meta.changes) throw new HttpError(409, 'You have already helped this city today.');
  return json({ ...(await loadCity(env, user.id)), now: Date.now(), reward: helpReward(era) });
}

/** Hands over what friends did since the last visit. */
async function collectHelp(env: Env, userId: string): Promise<Helped | null> {
  const { results } = await env.DB.prepare(`
    SELECT CASE WHEN u.email IS NULL THEN NULL ELSE u.name END AS name FROM helps h JOIN users u ON u.id = h.helper
    WHERE h.city = ? AND h.seen = 0 GROUP BY h.helper ORDER BY max(h.day) DESC`).bind(userId).all<{ name: string | null }>();
  if (!results.length) return null;
  const era = await eraOf(env, userId), reward = helpReward(era);
  const [, used] = await env.DB.batch([
    credit(env, userId, era, 'SELECT count(*) FROM helps WHERE city = ?1 AND seen = 0'),
    env.DB.prepare('UPDATE helps SET seen = 1 WHERE city = ? AND seen = 0').bind(userId),
  ]);
  const n = used.meta.changes;
  return n ? { names: results.map((r) => r.name), coins: reward.coins * n, supplies: reward.supplies * n } : null;
}

/** Called when the game opens. */
export async function news(env: Env, userId: string): Promise<FriendNews> {
  const helped = await collectHelp(env, userId);
  const waiting = await env.DB.prepare(`
    SELECT count(*) AS n FROM friends f WHERE f.user_id = ?1
      AND (f.seen = 0 OR NOT EXISTS (SELECT 1 FROM helps h WHERE h.city = f.friend_id AND h.helper = ?1 AND h.day = ?2))`).bind(userId, today()).first<number>('n');
  return { helped, waiting: waiting ?? 0 };
}

// --- World ranking --------------------------------------------------------------------

/** The best cities among the players who chose to appear. `on` joins or leaves. */
export async function ranking(env: Env, user: User, body: Record<string, unknown>): Promise<Response> {
  if (typeof body.on === 'boolean') {
    if (!user.email) throw new HttpError(403, 'Create an account first, so your city has a name to show.');
    await saveScore(env, user.id, (await loadCity(env, user.id)).state);
    await env.DB.prepare('UPDATE scores SET ranked = ? WHERE user_id = ?').bind(body.on ? 1 : 0, user.id).run();
  }
  const [top, mine] = await env.DB.batch([
    env.DB.prepare(`SELECT u.name, s.era, s.score, s.user_id = ?1 AS me FROM scores s JOIN users u ON u.id = s.user_id WHERE s.ranked = 1 AND u.email IS NOT NULL ORDER BY s.score DESC, s.user_id LIMIT ${TOP}`).bind(user.id),
    env.DB.prepare('SELECT 1 + (SELECT count(*) FROM scores o WHERE o.ranked = 1 AND o.score > s.score) AS rank FROM scores s WHERE s.user_id = ? AND s.ranked = 1').bind(user.id),
  ]);
  const rank = (mine.results[0] as { rank: number } | undefined)?.rank ?? null;
  return json({ on: rank !== null, rank, top: (top.results as { name: string; era: Era; score: number; me: number }[]).map((r) => ({ ...r, me: r.me === 1 })) } satisfies RankingReply);
}
