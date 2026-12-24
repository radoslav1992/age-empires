import { createNewState } from '../src/game/GameState';
import type { User } from '../src/services/user';
import { HttpError, ipOf, json, limit, type Env } from './http';

/** Two cookies, so signing out of an account returns to the guest city on this browser. */
const ACCOUNT = '__Host-aoe_account';
const GUEST = '__Host-aoe_guest';
const DAY = 86_400_000;
const LIFETIME = { [ACCOUNT]: 90 * DAY, [GUEST]: 365 * DAY };
type CookieName = keyof typeof LIFETIME;

/** 100,000 is the most PBKDF2 iterations Workers allow. Stored with each hash so it can be raised later. */
const ITERATIONS = 100_000;

const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const random = (bytes: number) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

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

interface UserRow { id: string; name: string; email: string | null; expires_at: number }
const toUser = (r: { id: string; name: string; email: string | null }): User => ({ id: r.id, name: r.name, email: r.email, guest: r.email === null });

/** The signed-in player, or this browser's guest, or null for a first visit. */
export async function currentUser(req: Request, env: Env, renewed?: string[]): Promise<User | null> {
  for (const name of [ACCOUNT, GUEST] as const) {
    const token = readCookie(req, name);
    if (!token) continue;
    const hash = await sha256(token);
    const now = Date.now();
    const row = await env.DB.prepare('SELECT u.id, u.name, u.email, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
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

export async function createGuest(req: Request, env: Env, cookies: string[]): Promise<User> {
  await limit(env.GUEST_LIMIT, ipOf(req));
  const id = `u_${random(12)}`;
  const now = Date.now();
  const session = await newSession(env, id, GUEST);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users (id, name, created_at) VALUES (?, ?, ?)').bind(id, 'Guest', now),
    env.DB.prepare('INSERT INTO cities (user_id, state, updated_at) VALUES (?, ?, ?)').bind(id, JSON.stringify(createNewState(now)), now),
    session.insert,
  ]);
  cookies.push(session.cookie);
  return { id, name: 'Guest', email: null, guest: true };
}

// --- Accounts -------------------------------------------------------------------

function credentials(body: Record<string, unknown>): { email: string; password: string } {
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.');
  if (password.length > 200) throw new HttpError(400, 'Use a password with at most 200 characters.');
  return { email, password };
}

/** Turns the current guest into an account, so the city comes along. */
export async function register(req: Request, env: Env, body: Record<string, unknown>): Promise<Response> {
  await limit(env.AUTH_LIMIT, ipOf(req));
  const name = String(body.name ?? '').trim();
  if (name.length < 2 || name.length > 30) throw new HttpError(400, 'Enter a ruler name with 2 to 30 characters.');
  const { email, password } = credentials(body);
  if (password.length < 8) throw new HttpError(400, 'Use a password with at least 8 characters.');
  const user = await currentUser(req, env);
  if (!user) throw new HttpError(401, 'Your session has ended. Reload the page.');
  if (!user.guest) throw new HttpError(409, 'You are already signed in.');
  const hash = await hashPassword(password);
  const session = await newSession(env, user.id, ACCOUNT);
  try {
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET name = ?, email = ?, password_hash = ? WHERE id = ? AND email IS NULL').bind(name, email, hash, user.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
      session.insert,
    ]);
  } catch (err) {
    if (String(err).includes('UNIQUE')) throw new HttpError(409, 'That email already has an account. Sign in instead.');
    throw err;
  }
  return json({ ok: true }, 200, [session.cookie, cookie(GUEST, '', 0)]);
}

export async function signIn(req: Request, env: Env, body: Record<string, unknown>): Promise<Response> {
  const { email, password } = credentials(body);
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
