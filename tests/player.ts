import { existsSync, globSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createTestHarness } from 'wrangler';
import type { Action } from '../src/game/actions';
import type { GameState } from '../src/game/types';
import type { FriendNews } from '../src/services/friends';
import type { Purchase } from '../src/services/packs';

export interface Reply {
  status: number; error?: string; user: { id: string; name: string; email: string | null; guest: boolean }; state: GameState; rev: number;
  code: string | null; friends: number; gift: number; invited: boolean; name: string | null; city: object; mine: boolean; me: string | null; friend: { id: string; helped: boolean } | null;
  news: FriendNews; id: string; reward: { coins: number; supplies: number }; on: boolean; rank: number | null; top: { name: string; score: number; me: boolean }[];
  url?: string; paid: boolean; diamonds: number; checkout: string; purchases: Purchase[]; purchase: Purchase;
}

/** The real Worker with an empty local database. `vars` replaces settings from wrangler.jsonc; packs are free, and the Bulgarian game is at /bg, unless it says otherwise. */
export async function startServer(vars: Record<string, string> = {}, secrets: Record<string, string> = {}) {
  const server = createTestHarness({ workers: [{ configPath: './wrangler.jsonc', vars: { CHECKOUT: 'test', BG_SITE: '', ...vars }, secrets }] });
  await server.listen();
  const { DB } = await server.getWorker<{ DB: D1Database }>().getEnv();
  for (const file of readdirSync('migrations').sort()) {
    const sql = readFileSync(`migrations/${file}`, 'utf8').replace(/^\s*--.*$/gm, '');
    await DB.batch(sql.split(';').map((s) => s.trim()).filter(Boolean).map((s) => DB.prepare(s)));
  }
  let address = 1;

  /** A browser: keeps cookies and has an IP address of its own, so tests do not use up each other's limits. */
  class Player {
    cookies = new Map<string, string>();
    ip = `10.0.0.${address++}`;
    id = '';
    rev = 0;
    /** Sent with everything, such as the language. */
    headers: Record<string, string> = {};

    async call(path: string, body: object = {}, headers: Record<string, string> = {}): Promise<Reply> {
      const res = await server.fetch(`http://game.test/api/${path}`, {
        method: 'POST', body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', Origin: 'http://game.test', 'CF-Connecting-IP': this.ip, Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '), ...this.headers, ...headers },
      });
      for (const c of res.headers.getSetCookie()) {
        const [k, v] = c.split(';')[0].split('=');
        if (v) this.cookies.set(k, v); else this.cookies.delete(k);
      }
      return { ...(await res.json() as Reply), status: res.status };
    }

    async open(body: object = {}): Promise<Reply> {
      const r = await this.call('session', body);
      this.id = r.user?.id;
      this.rev = r.rev;
      return r;
    }

    /** Sends actions without a hash, so the reply always carries the city. */
    async act(...actions: Action[]): Promise<Reply> {
      const r = await this.call('actions', { city: this.id, rev: this.rev, actions: actions.map((action) => ({ at: Date.now(), action })) });
      if (r.status === 200) this.rev = r.rev;
      return r;
    }

    async register(email: string, name = 'Ada', password = 'longenough1'): Promise<Reply> {
      const r = await this.call('register', { name, email, password });
      return r.status === 200 ? this.open() : r;
    }

    /** Edits the stored city directly, to skip the hours it would take to play there. */
    async cheat(change: Partial<GameState>): Promise<void> {
      const row = await DB.prepare('SELECT state FROM cities WHERE user_id = ?').bind(this.id).first<string>('state');
      await DB.prepare('UPDATE cities SET state = ? WHERE user_id = ?').bind(JSON.stringify({ ...JSON.parse(row!), ...change }), this.id).run();
    }
  }
  return { server, DB, newPlayer: () => new Player() };
}

/** Emails are written to files instead of being sent, a moment later. Waits for `count` that mention something, and returns their text. */
export async function mailsAbout(what: string, count: number): Promise<string[]> {
  const find = () => globSync('.wrangler/tmp/email/*/email-text/*.txt').filter((f) => existsSync(f)).map((f) => readFileSync(f, 'utf8')).filter((t) => t.includes(what));
  for (let i = 0; i < 50 && find().length < count; i++) await new Promise((r) => { setTimeout(r, 100); });
  // One too many would arrive just as late.
  await new Promise((r) => { setTimeout(r, 300); });
  return find();
}

export type Server = Awaited<ReturnType<typeof startServer>>;

interface FakeSession { id: string; url: string; payment_status: string; payment_intent: string; amount_total: number; metadata: Record<string, string> }
interface FakeRefund { id: string; payment_intent: string; amount: number; status: string; created: number; order?: string }

/** Not a real key. It has to look live, because with a test key the store only opens for testers. */
export const STRIPE_KEY = 'rk_live_key';

/** Stands in for Stripe: remembers what was asked for, says whether it was paid, and gives money back. */
export async function fakeStripe() {
  const requests: URLSearchParams[] = [];
  const sessions = new Map<string, FakeSession>();
  const refunds: FakeRefund[] = [];
  const repeats = new Map<string, FakeRefund>();
  /** `none` refuses refunds, and `silent` makes them but loses the reply. */
  const trouble = { refunds: '' as '' | 'none' | 'silent' };

  function answer(method: string, url: URL, form: URLSearchParams, key: string): object | null {
    const [, , kind, , id] = url.pathname.split('/');
    if (kind === 'checkout' && method === 'GET') return sessions.get(id) ?? null;
    if (kind === 'checkout') {
      requests.push(form);
      if (form.has('managed_payments[enabled]') && [...form.keys()].some((k) => k.startsWith('custom_text'))) return null;
      const n = requests.length;
      sessions.set(`cs_${n}`, { id: `cs_${n}`, url: `https://pay.test/cs_${n}`, payment_status: 'unpaid', payment_intent: `pi_${n}`, amount_total: Number(form.get('line_items[0][price_data][unit_amount]')), metadata: { game: form.get('metadata[game]')! } });
      return sessions.get(`cs_${n}`)!;
    }
    if (method === 'GET') return { data: refunds.filter((r) => r.payment_intent === url.searchParams.get('payment_intent')) };
    if (trouble.refunds === 'none') return null;
    const payment_intent = form.get('payment_intent')!, amount = Number(form.get('amount'));
    const session = [...sessions.values()].find((x) => x.payment_intent === payment_intent);
    const before = refunds.filter((r) => r.payment_intent === payment_intent).reduce((n, r) => n + r.amount, 0);
    let made = repeats.get(key);
    if (!made) {
      if (!session || !(amount > 0) || before + amount > session.amount_total) return null;
      made = { id: `re_${refunds.length + 1}`, payment_intent, amount, status: 'succeeded', created: Math.floor(Date.now() / 1000), order: form.get('metadata[withdrawn_order]')! };
      refunds.push(made);
      repeats.set(key, made);
    }
    return trouble.refunds === 'silent' ? null : made;
  }

  const http = createServer((req, res) => {
    let body = '';
    req.on('data', (d: Buffer) => { body += d; });
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (req.headers.authorization !== `Bearer ${STRIPE_KEY}`) { res.statusCode = 401; res.end('{}'); return; }
      const reply = answer(req.method!, new URL(req.url!, 'http://stripe.test'), new URLSearchParams(body), String(req.headers['idempotency-key'] ?? ''));
      if (!reply) res.statusCode = 400;
      res.end(JSON.stringify(reply ?? { error: {} }));
    });
  });
  await new Promise<void>((done) => { http.listen(0, '127.0.0.1', done); });
  return { requests, sessions, refunds, trouble, url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`, close: () => http.close() };
}
