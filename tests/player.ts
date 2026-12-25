import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createTestHarness } from 'wrangler';
import type { Action } from '../src/game/actions';
import type { GameState } from '../src/game/types';
import type { FriendNews } from '../src/services/friends';

export interface Reply {
  status: number; error?: string; user: { id: string; name: string; email: string | null; guest: boolean }; state: GameState; rev: number;
  code: string | null; friends: number; gift: number; invited: boolean; name: string | null; city: object; mine: boolean; me: string | null; friend: { id: string; helped: boolean } | null;
  news: FriendNews; id: string; reward: { coins: number; supplies: number }; on: boolean; rank: number | null; top: { name: string; score: number; me: boolean }[];
  url?: string; paid: boolean; diamonds: number; checkout: string;
}

/** The real Worker with an empty local database. `vars` replaces settings from wrangler.jsonc. */
export async function startServer(vars: Record<string, string> = {}, secrets: Record<string, string> = {}) {
  const server = createTestHarness({ workers: [{ configPath: './wrangler.jsonc', vars, secrets }] });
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

    async call(path: string, body: object = {}, headers: Record<string, string> = {}): Promise<Reply> {
      const res = await server.fetch(`http://game.test/api/${path}`, {
        method: 'POST', body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', Origin: 'http://game.test', 'CF-Connecting-IP': this.ip, Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '), ...headers },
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

export type Server = Awaited<ReturnType<typeof startServer>>;

/** Stands in for Stripe: remembers what was asked for and says whether it was paid. */
export async function fakeStripe() {
  const requests: URLSearchParams[] = [];
  const sessions = new Map<string, { id: string; url: string; payment_status: string }>();
  const http = createServer((req, res) => {
    let body = '';
    req.on('data', (d: Buffer) => { body += d; });
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (req.headers.authorization !== 'Bearer rk_test_key') { res.statusCode = 401; res.end('{}'); return; }
      if (req.method === 'POST') {
        requests.push(new URLSearchParams(body));
        const id = `cs_${requests.length}`;
        sessions.set(id, { id, url: `https://pay.test/${id}`, payment_status: 'unpaid' });
        res.end(JSON.stringify(sessions.get(id)));
      } else res.end(JSON.stringify(sessions.get(req.url!.split('/').at(-1)!)));
    });
  });
  await new Promise<void>((done) => { http.listen(0, '127.0.0.1', done); });
  return { requests, sessions, url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`, close: () => http.close() };
}
