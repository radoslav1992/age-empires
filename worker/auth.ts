import { createNewState } from '../src/game/GameState';
import { INVITE_DIAMONDS } from '../src/services/share';
import type { User } from '../src/services/user';
import { enc, hex, random, sha256 } from './crypto';
import { extra, join } from './friends';
import { HttpError, ipOf, json, limit, type Env } from './http';
import { isBulgarian, textsIn } from './language';
import { mailEnabled, redeemLink, sendLink, sendNotice } from './mail';
import { ownerOf } from './share';

/** Two cookies, so signing out of an account returns to the guest city on this browser. */
const ACCOUNT = '__Host-aoe_account';
const GUEST = '__Host-aoe_guest';
const DAY = 86_400_000;
const LIFETIME = { [ACCOUNT]: 90 * DAY, [GUEST]: 365 * DAY };
type CookieName = keyof typeof LIFETIME;

/** 100,000 is the most PBKDF2 iterations Workers allow. Stored with each hash so it can be raised later. */
const ITERATIONS = 100_000;

async function derive(password: string, salt: string, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations }, key, 256));
}

async function hashPassword(password: string): Promise<string> {
  const salt = random(16);
  return `pbkdf2-sha256$${ITERATIONS}$${salt}$${await derive(password, salt, ITERATIONS)}`;
}

/** Does the same work when there is no account, so response times do not reveal which emails exist. */
async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [, iterations, salt, hash] = (stored ?? `x$${ITERATIONS}$none$${'0'.repeat(64)}`).split('$');
  const got = enc.encode(await derive(password, salt, Number(iterations)));
  return crypto.subtle.timingSafeEqual(got, enc.encode(hash)) && stored !== null;
}

// --- Sessions -------------------------------------------------------------------

function readCookie(req: Request, name: CookieName): string | null {
  for (const part of (req.headers.get('Cookie') ?? '').split(';')) {
    const [k, v] = part.trim().split('=');
    if (k === name && v) return v;
  }
  return null;
}

const cookie = (name: CookieName, token: string, maxAge: number) =>
  `${name}=${token}; Path=/; Max-Age=${Math.floor(maxAge / 1000)}; HttpOnly; Secure; SameSite=Lax`;

async function newSession(env: Env, userId: string, name: CookieName): Promise<{ insert: D1PreparedStatement; cookie: string }> {
  const token = random(32);
  const now = Date.now();
  const insert = env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), userId, now, now + LIFETIME[name]);
  return { insert, cookie: cookie(name, token, LIFETIME[name]) };
}

interface UserRow { id: string; name: string; email: string | null; email_verified_at: number | null; expires_at: number }
const toUser = (r: UserRow): User => ({ id: r.id, name: r.name, email: r.email, guest: r.email === null, verified: r.email_verified_at !== null });

/** The signed-in player, or this browser's guest, or null for a first visit. */
export async function currentUser(req: Request, env: Env, renewed?: string[]): Promise<User | null> {
  for (const name of [ACCOUNT, GUEST] as const) {
    const token = readCookie(req, name);
    if (!token) continue;
    const hash = await sha256(token);
    const now = Date.now();
    const row = await env.DB.prepare('SELECT u.id, u.name, u.email, u.email_verified_at, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
      .bind(hash, now).first<UserRow>();
    if (!row) { renewed?.push(cookie(name, '', 0)); continue; }
    // People who keep playing stay signed in.
    if (renewed && row.expires_at - now < LIFETIME[name] / 2) {
      await env.DB.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').bind(now + LIFETIME[name], hash).run();
      renewed.push(cookie(name, token, LIFETIME[name]));
    }
    return toUser(row);
  }
  return null;
}

/** `invite` is the code of the shared city this player came from, if any. */
export async function createGuest(req: Request, env: Env, cookies: string[], invite: unknown): Promise<{ user: User; invited: boolean }> {
  await limit(env.GUEST_LIMIT, ipOf(req));
  const id = `u_${random(12)}`;
  const now = Date.now();
  const friend = await ownerOf(env, invite);
  const state = createNewState(now);
  if (friend) state.diamonds += INVITE_DIAMONDS;
  const session = await newSession(env, id, GUEST);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users (id, name, created_at, invited_by) VALUES (?, ?, ?, ?)').bind(id, 'Guest', now, friend?.id ?? null),
    env.DB.prepare('INSERT INTO cities (user_id, state, updated_at) VALUES (?, ?, ?)').bind(id, JSON.stringify(state), now),
    session.insert,
  ]);
  cookies.push(session.cookie);
  if (friend) await extra(() => join(env, id, friend.id), undefined);
  return { user: { id, name: 'Guest', email: null, guest: true, verified: false }, invited: friend !== null };
}

// --- Accounts -------------------------------------------------------------------

function readEmail(body: Record<string, unknown>): string {
  const email = String(body.email ?? '').trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.');
  return email;
}

function readNewPassword(body: Record<string, unknown>): string {
  const password = String(body.password ?? '');
  if (password.length < 8) throw new HttpError(400, 'Use a password with at least 8 characters.');
  if (password.length > 200) throw new HttpError(400, 'Use a password with at most 200 characters.');
  return password;
}

/** Turns the current guest into an account, so the city comes along. */
export async function register(req: Request, env: Env, ctx: ExecutionContext, body: Record<string, unknown>): Promise<Response> {
  await limit(env.AUTH_LIMIT, ipOf(req));
  const name = String(body.name ?? '').trim();
  if (name.length < 2 || name.length > 30) throw new HttpError(400, 'Enter a ruler name with 2 to 30 characters.');
  const email = readEmail(body);
  const password = readNewPassword(body);
  const user = await currentUser(req, env);
  if (!user) throw new HttpError(401, 'Your session has ended. Reload the page.');
  if (!user.guest) throw new HttpError(409, 'You are already signed in.');
  const hash = await hashPassword(password);
  let claimed: D1Result;
  try {
    claimed = await env.DB.prepare('UPDATE users SET name = ?, email = ?, password_hash = ? WHERE id = ? AND email IS NULL').bind(name, email, hash, user.id).run();
  } catch (err) {
    if (String(err).includes('UNIQUE')) throw new HttpError(409, 'That email already has an account. Sign in instead.');
    throw err;
  }
  // Another request may have registered this guest a moment ago.
  if (!claimed.meta.changes) throw new HttpError(409, 'You are already signed in. Reload the page.');
  const session = await newSession(env, user.id, ACCOUNT);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
    session.insert,
  ]);
  if (mailEnabled(env)) ctx.waitUntil(sendLink(req, env, { id: user.id, email }, 'verify').catch((err) => console.error('Confirmation email failed', err)));
  return json({ ok: true }, 200, [session.cookie, cookie(GUEST, '', 0)]);
}

export async function signIn(req: Request, env: Env, body: Record<string, unknown>): Promise<Response> {
  const email = readEmail(body);
  const password = String(body.password ?? '').slice(0, 201);
  await limit(env.AUTH_LIMIT, ipOf(req));
  await limit(env.AUTH_LIMIT, email);
  const row = await env.DB.prepare('SELECT id, password_hash FROM users WHERE email = ?').bind(email).first<{ id: string; password_hash: string }>();
  if (!(await verifyPassword(password, row?.password_hash ?? null)) || !row) throw new HttpError(401, 'Email and password do not match an account.');
  const session = await newSession(env, row.id, ACCOUNT);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?').bind(row.id, Date.now()),
    session.insert,
  ]);
  return json({ ok: true }, 200, [session.cookie]);
}

export async function signOut(req: Request, env: Env): Promise<Response> {
  const token = readCookie(req, ACCOUNT);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  return json({ ok: true }, 200, [cookie(ACCOUNT, '', 0)]);
}

/** Asks for the password again before a change that could lock the owner out. */
async function confirmPassword(req: Request, env: Env, body: Record<string, unknown>): Promise<User & { email: string }> {
  await limit(env.AUTH_LIMIT, ipOf(req));
  const user = await currentUser(req, env);
  if (!user?.email) throw new HttpError(401, 'Sign in first.');
  await limit(env.AUTH_LIMIT, user.id);
  const hash = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first<string>('password_hash');
  if (!(await verifyPassword(String(body.password ?? '').slice(0, 201), hash))) throw new HttpError(403, 'That is not your current password.');
  return { ...user, email: user.email };
}

export async function changeEmail(req: Request, env: Env, ctx: ExecutionContext, body: Record<string, unknown>): Promise<Response> {
  const email = readEmail(body);
  const user = await confirmPassword(req, env, body);
  if (email === user.email) throw new HttpError(400, 'That is already your email.');
  try {
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET email = ?, email_verified_at = NULL WHERE id = ?').bind(email, user.id),
      // Links already sent went to the old address, which must not confirm the new one or reset the password.
      env.DB.prepare('UPDATE email_tokens SET expires_at = 0 WHERE user_id = ?').bind(user.id),
    ]);
  } catch (err) {
    if (String(err).includes('UNIQUE')) throw new HttpError(409, 'That email already has an account.');
    throw err;
  }
  if (mailEnabled(env)) {
    ctx.waitUntil(sendLink(req, env, { id: user.id, email }, 'verify').catch((err) => console.error('Confirmation email failed', err)));
    const bg = isBulgarian(req), t = textsIn(bg);
    // An address that was never confirmed may be a typo that belongs to someone else.
    if (user.verified) ctx.waitUntil(sendNotice(env, user.email, t('Your email was changed'), t('Your Mud to Marble account now uses a different email address, so this one no longer signs in. If this was not you, someone else knows your password.'), bg).catch((err) => console.error('Notice failed', err)));
  }
  return json({ ok: true });
}

/** Removes the player and, through the foreign keys, their city, link, sessions, emails and orders. */
export async function deleteAccount(req: Request, env: Env, body: Record<string, unknown>): Promise<Response> {
  const user = await confirmPassword(req, env, body);
  await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
  return json({ ok: true }, 200, [cookie(ACCOUNT, '', 0)]);
}

// --- Email links ----------------------------------------------------------------

const requireMail = (env: Env) => { if (!mailEnabled(env)) throw new HttpError(503, 'Email is not set up for this game yet.'); };

/** Sends the confirmation link again. */
export async function resendVerification(req: Request, env: Env): Promise<Response> {
  requireMail(env);
  const user = await currentUser(req, env);
  if (!user?.email) throw new HttpError(401, 'Sign in first.');
  if (user.verified) return json({ ok: true });
  let sent: boolean;
  try {
    sent = await sendLink(req, env, { id: user.id, email: user.email }, 'verify');
  } catch (err) {
    console.error('Confirmation email failed', err);
    throw new HttpError(502, 'The email could not be sent. Try again later.');
  }
  if (!sent) throw new HttpError(429, 'An email was sent recently. Check your spam folder, or try again later.');
  return json({ ok: true });
}

export async function verifyEmail(req: Request, env: Env, body: Record<string, unknown>): Promise<Response> {
  await limit(env.AUTH_LIMIT, ipOf(req));
  const link = await redeemLink(env, body.token, 'verify');
  if (!link) throw new HttpError(400, 'That confirmation link has expired or was already used.');
  await env.DB.prepare('UPDATE users SET email_verified_at = ? WHERE id = ? AND email = ? AND email_verified_at IS NULL').bind(Date.now(), link.userId, link.email).run();
  return json({ ok: true });
}

/** Always gives the same answer at the same speed, so it does not reveal which emails have an account. */
export async function forgotPassword(req: Request, env: Env, ctx: ExecutionContext, body: Record<string, unknown>): Promise<Response> {
  requireMail(env);
  const email = readEmail(body);
  await limit(env.AUTH_LIMIT, ipOf(req));
  ctx.waitUntil((async () => {
    const row = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: string }>();
    if (row) await sendLink(req, env, { id: row.id, email }, 'reset');
  })().catch((err) => console.error('Password email failed', err)));
  return json({ ok: true });
}

/** Sets the password, signs out every other device and signs in this one. */
export async function resetPassword(req: Request, env: Env, body: Record<string, unknown>): Promise<Response> {
  await limit(env.AUTH_LIMIT, ipOf(req));
  const password = readNewPassword(body);
  const userId = (await redeemLink(env, body.token, 'reset'))?.userId;
  if (!userId) throw new HttpError(400, 'That link has expired or was already used. Ask for a new one.');
  const now = Date.now();
  const hash = await hashPassword(password);
  const session = await newSession(env, userId, ACCOUNT);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ?, email_verified_at = coalesce(email_verified_at, ?) WHERE id = ?').bind(hash, now, userId),
    env.DB.prepare("UPDATE email_tokens SET expires_at = 0 WHERE user_id = ? AND purpose = 'reset'").bind(userId),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
    session.insert,
  ]);
  return json({ ok: true }, 200, [session.cookie]);
}
