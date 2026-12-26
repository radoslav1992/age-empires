import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FRIEND_LIMIT, helpReward } from '../src/services/friends';
import { INVITE_DIAMONDS, INVITE_LIMIT } from '../src/services/share';
import { fakeStripe, startServer, type Server } from './player';

let s: Server;
beforeAll(async () => { s = await startServer(); });
afterAll(() => s?.server.close());

const bronze = { techs: { warfare: { rp: 3, done: true }, bronze: { rp: 6, done: false } }, coins: 5000, supplies: 5000 };

describe('playing', () => {
  it('gives a new visitor a city and keeps it', async () => {
    const p = s.newPlayer();
    const first = await p.open();
    expect(first).toMatchObject({ status: 200, user: { guest: true }, state: { coins: 500, era: 0 }, gift: 0, invited: false });
    expect((await p.open()).user.id).toBe(first.user.id);
  });

  it('only listens to the game itself', async () => {
    const p = s.newPlayer();
    expect((await p.call('session', {}, { Origin: 'https://evil.test' })).status).toBe(403);
    expect((await p.call('actions', { actions: [{}] })).status).toBe(401);
    expect((await s.server.fetch('http://game.test/api/session')).status).toBe(405);
  });

  it('ignores impossible actions', async () => {
    const p = s.newPlayer();
    const { state } = await p.open();
    const r = await p.act({ t: 'place', def: 'hut', x: 0, y: 0 }, { t: 'unlock', tech: 'bronze' }, { t: 'claim' }, { t: 'daily' }, { t: 'sell', id: 1 }, { t: 'grant', diamonds: 999 } as never);
    expect(r.status).toBe(200);
    expect({ ...r.state, lastSeen: 0 }).toEqual({ ...state, lastSeen: 0 });
  });

  it('spends the same gold only once when requests race', async () => {
    const p = s.newPlayer();
    await p.open();
    const { rev } = p;
    const replies = await Promise.all([4, 6, 8, 10].map((x) => p.call('actions', { city: p.id, rev, actions: [{ at: Date.now(), action: { t: 'place', def: 'hut', x, y: 14 } }] })));
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409, 409, 409]);
    expect((await p.open()).state.coins).toBe(440);
  });

  it('upgrades a home, and finishes it for diamonds', async () => {
    const p = s.newPlayer();
    const { state } = await p.open();
    const hut = state.buildings.find((b) => b.def === 'hut')!;
    await p.cheat({ era: 1, coins: 5000, supplies: 5000 });
    const r = await p.act({ t: 'upgrade', id: hut.id }, { t: 'upgrade', id: hut.id }, { t: 'finish', id: hut.id });
    expect(r.state.buildings.find((b) => b.id === hut.id)).toMatchObject({ def: 'villa', raising: null });
    expect(r.state).toMatchObject({ supplies: 4880, diamonds: state.diamonds - 1, stats: { hurried: 1 } });
  });

  it('turns buildings, but only by quarters', async () => {
    const p = s.newPlayer();
    const { state } = await p.open();
    const hut = state.buildings.find((b) => b.def === 'hut')!;
    const r = await p.act({ t: 'move', id: hut.id, x: hut.x, y: hut.y, turn: 3 });
    expect(r.state.buildings.find((b) => b.id === hut.id)!.turn).toBe(3);
    for (const turn of [4, -1, 1.5, '1']) {
      const odd = await p.act({ t: 'move', id: hut.id, x: hut.x, y: hut.y, turn: turn as number });
      expect(odd.state.buildings.find((b) => b.id === hut.id)!.turn, `turn ${turn}`).toBe(3);
    }
  });

  it('sends ships out, but only where there is something', async () => {
    const p = s.newPlayer();
    await p.open();
    await p.cheat({ era: 1, coins: 5000, supplies: 5000, harbour: { level: 1, startedAt: 0, finishAt: null, ships: [null] } });
    const lost = await p.act({ t: 'sail', route: 'nowhere' }, { t: 'sail' } as never);
    expect(lost.state.harbour.ships).toEqual([null]);
    const gone = await p.act({ t: 'sail', route: 'ports' }, { t: 'unload' });
    expect(gone.state.harbour.ships[0]).toMatchObject({ route: 'ports', cargo: { coins: 1800 } });
    expect(gone.state.coins).toBe(5000);
    expect((await p.act({ t: 'quay' })).state.harbour.finishAt, 'the second berth is for the Iron Age').toBeNull();
  });

  it('hands out the daily gift once', async () => {
    const p = s.newPlayer();
    const { state } = await p.open();
    await p.cheat({ daily: { day: state.daily.day - 1, streak: 3 } });
    const r = await p.act({ t: 'daily' }, { t: 'daily' });
    expect(r.state.daily).toEqual({ day: state.daily.day, streak: 4 });
    expect(r.state.coins).toBe(state.coins + 300);
  });

  it('slows down a player who sends far too much', async () => {
    const p = s.newPlayer();
    await p.open();
    const status: number[] = [];
    for (let i = 0; i < 8; i++) status.push(...(await Promise.all(Array.from({ length: 50 }, () => p.call('share')))).map((r) => r.status));
    expect(status.filter((x) => x === 200).length).toBeGreaterThan(250);
    expect(status).toContain(429);
    expect((await s.newPlayer().open()).status).toBe(200);
  });
});

describe('accounts', () => {
  it('keep the city, and let the player change address', async () => {
    const p = s.newPlayer();
    await p.open();
    await p.act({ t: 'place', def: 'hut', x: 4, y: 14 });
    const r = await p.register('tpyo@example.test');
    expect(r).toMatchObject({ user: { guest: false, email: 'tpyo@example.test' }, state: { coins: 440 } });

    expect((await p.call('email', { email: 'typo@example.test', password: 'wrong one' })).status).toBe(403);
    expect((await p.call('email', { email: 'not an email', password: 'longenough1' })).status).toBe(400);
    expect((await p.call('email', { email: 'Typo@Example.test', password: 'longenough1' })).status).toBe(200);
    expect((await p.open()).user.email).toBe('typo@example.test');

    const elsewhere = s.newPlayer();
    expect((await elsewhere.call('signin', { email: 'tpyo@example.test', password: 'longenough1' })).status).toBe(401);
    expect((await elsewhere.call('signin', { email: 'typo@example.test', password: 'longenough1' })).status).toBe(200);
    expect((await elsewhere.open()).user.id).toBe(p.id);
  });

  it('cannot take an address that is in use', async () => {
    const [a, b] = [s.newPlayer(), s.newPlayer()];
    await a.open(); await b.open();
    await a.register('first@example.test'); await b.register('second@example.test');
    expect((await b.call('email', { email: 'first@example.test', password: 'longenough1' })).status).toBe(409);
  });

  it('disappear completely when deleted', async () => {
    const p = s.newPlayer(), other = s.newPlayer();
    await p.open(); await other.open();
    await p.register('gone@example.test');
    await p.call('checkout', { city: p.id, pack: 'starter' });
    await p.call('share', { on: true });
    expect((await p.call('delete', { password: 'wrong one' })).status).toBe(403);
    expect((await p.call('delete', { password: 'longenough1' })).status).toBe(200);
    for (const [table, column] of [['users', 'id'], ['cities', 'user_id'], ['sessions', 'user_id'], ['orders', 'user_id'], ['email_tokens', 'user_id']]) {
      expect(await s.DB.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${column} = ?`).bind(p.id).first('n'), table).toBe(0);
    }
    expect((await p.open()).user).toMatchObject({ guest: true });
    expect((await other.open()).status).toBe(200);
  });

  it('need a password that is hard to guess in bulk', async () => {
    const p = s.newPlayer();
    const status = [];
    for (let i = 0; i < 12; i++) status.push((await p.call('signin', { email: 'first@example.test', password: `guess${i}` })).status);
    expect(status).toContain(429);
  });

  it('are never deleted by a guest', async () => {
    const p = s.newPlayer();
    await p.open();
    expect((await p.call('delete', { password: '' })).status).toBe(401);
  });
});

describe('sharing', () => {
  it('shows the city to anyone with the link, until it is switched off', async () => {
    const host = s.newPlayer(), guest = s.newPlayer();
    await host.open();
    await host.register('host@example.test', 'Nia <b>"');
    expect((await host.call('share')).code).toBeNull();
    const { code } = await host.call('share', { on: true });
    expect((await host.call('share', { on: true })).code).toBe(code);

    const seen = await guest.call('visit', { code });
    expect(seen).toMatchObject({ status: 200, name: 'Nia <b>"', mine: false, me: null, friend: null });
    expect(JSON.stringify(seen)).not.toMatch(/host@example|coins|diamonds|techs/);
    expect(guest.cookies.size, 'visiting does not create a city').toBe(0);
    expect((await host.call('visit', { code })).mine).toBe(true);

    const html = await (await s.server.fetch(`http://game.test/c/${code}`)).text();
    expect(html).toContain('content="Nia <b>&quot;’s Stone Age city"');
    expect(html).toContain('<title>Nia &lt;b&gt;"’s Stone Age city</title>');
    expect(html).toContain('content="http://game.test/preview/0.jpg"');

    await host.call('share', { on: false });
    expect((await guest.call('visit', { code })).status).toBe(404);
    expect((await host.call('share', { on: true })).code).not.toBe(code);
  });

  it('rewards both sides of an invitation, once', async () => {
    const host = s.newPlayer(), friend = s.newPlayer();
    const before = (await host.open()).state.diamonds;
    const { code } = await host.call('share', { on: true });
    const joined = await friend.open({ from: code });
    expect(joined).toMatchObject({ invited: true, state: { diamonds: 60 + INVITE_DIAMONDS } });
    expect((await friend.open({ from: code })).state.diamonds).toBe(60 + INVITE_DIAMONDS);
    expect((await host.open()).gift).toBe(0);

    await friend.cheat({ ...bronze, techs: { ...bronze.techs, bronze: { rp: 6, done: false } } });
    expect((await friend.act({ t: 'unlock', tech: 'bronze' })).state.era).toBe(1);
    expect(await host.open()).toMatchObject({ gift: INVITE_DIAMONDS, state: { diamonds: before + INVITE_DIAMONDS } });
    expect(await host.open()).toMatchObject({ gift: 0, state: { diamonds: before + INVITE_DIAMONDS } });
    expect((await host.call('share')).friends).toBe(1);
  });

  it('stops paying after the limit', async () => {
    const host = s.newPlayer();
    await host.open();
    const { code } = await host.call('share', { on: true });
    for (let i = 0; i < INVITE_LIMIT + 2; i++) {
      const friend = s.newPlayer();
      await friend.open({ from: code });
      await friend.cheat(bronze);
      expect((await friend.act({ t: 'unlock', tech: 'bronze' })).state.era).toBe(1);
    }
    expect((await host.open()).gift).toBe(INVITE_LIMIT * INVITE_DIAMONDS);
    expect((await host.call('share')).friends).toBe(INVITE_LIMIT);
  });

  it('survives nonsense codes', async () => {
    for (const code of ['', 'zzz', "' OR 1=1 --", 42, null, 'ffffffffffff']) expect((await s.newPlayer().call('visit', { code })).status).toBe(404);
    expect((await s.server.fetch('http://game.test/c/nothing')).status).toBe(200);
  });
});

describe('friends', () => {
  type List = { friends: { id: string; name: string | null; score: number; helped: boolean; fresh: boolean }[] };
  const listOf = async (p: ReturnType<Server['newPlayer']>) => ((await p.call('friends')) as unknown as List).friends;
  async function pair() {
    const ada = s.newPlayer(), ben = s.newPlayer();
    await ada.open();
    await ada.register(`${ada.id}@example.test`, 'Ada');
    await ben.open();
    const { code } = await ada.call('share', { on: true });
    expect((await ben.call('befriend', { code })).id).toBe(ada.id);
    return { ada, ben, code };
  }

  it('are made from a link, and see each other', async () => {
    const { ada, ben, code } = await pair();
    expect(await listOf(ben)).toMatchObject([{ id: ada.id, name: 'Ada', helped: false, fresh: false }]);
    const first = await listOf(ada);
    expect(first).toMatchObject([{ id: ben.id, name: null, fresh: true }]);
    expect(first[0].score).toBe(34);
    expect((await listOf(ada))[0].fresh).toBe(false);
    expect((await ada.call('befriend', { code })).status, 'not with yourself').toBe(400);
    await ben.call('befriend', { code });
    expect(await listOf(ben)).toHaveLength(1);
  });

  it('come with an invitation', async () => {
    const host = s.newPlayer(), guest = s.newPlayer();
    await host.open();
    const { code } = await host.call('share', { on: true });
    await guest.open({ from: code });
    expect((await listOf(guest))[0].id).toBe(host.id);
    expect((await host.open()).news.waiting).toBe(1);
  });

  it('can visit without a link until one of them ends it', async () => {
    const { ada, ben } = await pair(), stranger = s.newPlayer();
    await stranger.open();
    await ada.call('share', { on: false });
    const seen = await ben.call('visit', { friend: ada.id });
    expect(seen).toMatchObject({ status: 200, name: 'Ada', me: ben.id, friend: { id: ada.id, helped: false } });
    expect(JSON.stringify(seen)).not.toMatch(/example.test|coins|techs/);
    expect((await ada.call('visit', { friend: ben.id })).status).toBe(200);
    expect((await stranger.call('visit', { friend: ada.id })).status).toBe(404);
    expect((await stranger.call('help', { city: stranger.id, friend: ada.id })).status).toBe(404);
    await ada.call('unfriend', { friend: ben.id });
    expect(await listOf(ben)).toEqual([]);
    expect((await ben.call('visit', { friend: ada.id })).status).toBe(404);
  });

  it('help each other once a day, for both sides’ gain', async () => {
    const { ada, ben } = await pair(), reward = helpReward(0);
    const before = (await ben.open()).state, hers = (await ada.open()).state;
    const tries = await Promise.all([1, 2, 3].map(() => ben.call('help', { city: ben.id, friend: ada.id })));
    expect(tries.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    const done = tries.find((r) => r.status === 200)!;
    expect(done).toMatchObject({ reward, state: { coins: before.coins + reward.coins, supplies: before.supplies + reward.supplies } });
    expect((await listOf(ben))[0].helped).toBe(true);
    // The city goes on from the reply without a conflict.
    ben.rev = (await ben.open()).rev;
    expect((await ben.act({ t: 'collect', id: 2 })).status).toBe(200);
    const [once, twice] = [await ada.open(), await ada.open()];
    expect(once).toMatchObject({ news: { helped: { names: [null], ...reward } }, state: { coins: hers.coins + reward.coins } });
    expect(twice).toMatchObject({ news: { helped: null }, state: { coins: hers.coins + reward.coins } });
  });

  it('are limited in number', async () => {
    const { ada, ben, code } = await pair();
    const many = Array.from({ length: FRIEND_LIMIT }, (_, i) => `u_fill${ada.id}${i}`);
    await s.DB.batch(many.flatMap((id) => [s.DB.prepare('INSERT INTO users (id, name, created_at) VALUES (?, ?, 0)').bind(id, 'Guest'), s.DB.prepare('INSERT INTO friends (user_id, friend_id, created_at) VALUES (?, ?, 0)').bind(ada.id, id)]));
    const late = s.newPlayer();
    await late.open();
    expect((await late.call('befriend', { code })).status).toBe(409);
    expect(await listOf(late)).toEqual([]);
    expect((await listOf(ben))[0].id).toBe(ada.id);
  });

  it('disappear with a deleted account', async () => {
    const { ada, ben } = await pair();
    await ben.call('help', { city: ben.id, friend: ada.id });
    expect((await ada.call('delete', { password: 'longenough1' })).status).toBe(200);
    expect(await listOf(ben)).toEqual([]);
    for (const [table, column] of [['friends', 'friend_id'], ['helps', 'city'], ['scores', 'user_id']]) expect(await s.DB.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${column} = ?`).bind(ada.id).first('n'), table).toBe(0);
  });
});

describe('the world ranking', () => {
  it('shows only those who joined, with an account', async () => {
    const guest = s.newPlayer(), eve = s.newPlayer(), max = s.newPlayer();
    for (const p of [guest, eve, max]) await p.open();
    await eve.register('eve@example.test', 'Eve');
    await max.register('max@example.test', 'Max');
    expect((await guest.call('ranking', { on: true })).status).toBe(403);
    expect(await eve.call('ranking')).toMatchObject({ on: false, rank: null });
    await max.cheat({ conquered: ['reed', 'flint'] });
    await eve.call('ranking', { on: true });
    const seen = await max.call('ranking', { on: true });
    expect(seen).toMatchObject({ on: true, rank: 1, top: [{ name: 'Max', score: 234, me: true }, { name: 'Eve', score: 34, me: false }] });
    expect(JSON.stringify(await guest.call('ranking'))).not.toMatch(/example.test|u_/);
    expect((await max.call('ranking', { on: false })).top.map((r) => r.name)).toEqual(['Eve']);
  });
});

describe('without the tables for friends', () => {
  it('the city still opens, saves and can be shared', async () => {
    const old = await startServer();
    await old.DB.batch(['friends', 'helps', 'scores'].map((t) => old.DB.prepare(`DROP TABLE ${t}`)));
    const host = old.newPlayer(), guest = old.newPlayer();
    expect((await host.open()).status).toBe(200);
    expect((await host.act({ t: 'place', def: 'hut', x: 4, y: 4 })).status).toBe(200);
    const { code } = await host.call('share', { on: true });
    expect((await guest.open({ from: code })).invited).toBe(true);
    expect((await guest.call('visit', { code })).status).toBe(200);
    expect((await guest.call('friends')).status).toBe(500);
    await old.server.close();
  }, 30_000);
});

describe('pages', () => {
  it('cannot be framed by other sites, and name themselves in full for previews', async () => {
    for (const path of ['/', '/c/ffffffffffff', '/privacy', '/terms']) {
      const res = await s.server.fetch(`http://game.test${path}`);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('Content-Security-Policy'), path).toContain("frame-ancestors 'none'");
      expect(res.headers.get('X-Frame-Options'), path).toBe('DENY');
    }
    expect(await (await s.server.fetch('http://game.test/')).text()).toContain('content="http://game.test/preview/1.jpg"');
    expect((await s.server.fetch('http://game.test/c/ffffffffffff')).headers.get('X-Robots-Tag')).toBe('noindex');
  });
});

describe('real payments', () => {
  const SECRET = 'whsec_test';
  let stripe: Awaited<ReturnType<typeof fakeStripe>>;
  let shop: Server;
  beforeAll(async () => {
    stripe = await fakeStripe();
    shop = await startServer({ CHECKOUT: 'stripe-managed', STRIPE_API: stripe.url }, { STRIPE_SECRET_KEY: 'rk_test_key', STRIPE_WEBHOOK_SECRET: SECRET });
  });
  afterAll(async () => { stripe?.close(); await shop?.server.close(); });

  const webhook = (type: string, object: object, { secret = SECRET, age = 0 } = {}) => {
    const body = JSON.stringify({ type, data: { object } });
    const t = Math.floor(Date.now() / 1000) - age;
    const signature = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
    return shop.server.fetch('http://game.test/api/stripe', { method: 'POST', body, headers: { 'Stripe-Signature': `t=${t},v1=${'0'.repeat(64)},v1=${signature}` } });
  };
  const buyer = async (email: string) => {
    const p = shop.newPlayer();
    await p.open();
    await p.register(email);
    const r = await p.call('checkout', { city: p.id, pack: 'builder' });
    const order = stripe.requests.at(-1)!.get('client_reference_id')!;
    return { p, order, session: stripe.sessions.get(r.url!.split('/').at(-1)!)!, reply: r };
  };

  it('ask guests to create an account first', async () => {
    const p = shop.newPlayer();
    expect((await p.open()).checkout).toBe('stripe');
    expect((await p.call('checkout', { city: p.id, pack: 'builder' })).status).toBe(403);
  });

  it('credit the pack once Stripe says it was paid', async () => {
    const { p, order, session, reply } = await buyer('buyer@example.test');
    expect(reply.url).toBe(session.url);
    expect(Object.fromEntries(stripe.requests.at(-1)!)).toMatchObject({
      mode: 'payment', 'line_items[0][price_data][unit_amount]': '999', customer_email: 'buyer@example.test',
      success_url: `http://game.test/#paid=${order}`, 'managed_payments[enabled]': 'true',
    });
    expect((await p.open()).state.diamonds).toBe(60);

    expect((await webhook('checkout.session.completed', { ...session, payment_status: 'unpaid' })).status).toBe(200);
    expect(await p.call('order', { order })).toMatchObject({ paid: false, state: { diamonds: 60 } });

    const paid = { ...session, payment_status: 'paid' };
    expect((await webhook('checkout.session.async_payment_succeeded', paid)).status).toBe(200);
    expect((await webhook('checkout.session.async_payment_succeeded', paid)).status).toBe(200);
    expect(await p.call('order', { order })).toMatchObject({ paid: true, diamonds: 600, state: { diamonds: 660 } });
  });

  it('arrive even if the webhook is late', async () => {
    const { p, order, session } = await buyer('late@example.test');
    session.payment_status = 'paid';
    expect(await p.call('order', { order })).toMatchObject({ paid: true, state: { diamonds: 660 } });
    await webhook('checkout.session.completed', session);
    expect((await p.open()).state.diamonds).toBe(660);
  });

  it('cannot be faked', async () => {
    const { p, order, session } = await buyer('faker@example.test');
    const paid = { ...session, payment_status: 'paid' };
    expect((await webhook('checkout.session.completed', paid, { secret: 'whsec_guess' })).status).toBe(400);
    expect((await webhook('checkout.session.completed', paid, { age: 900 })).status).toBe(400);
    expect((await shop.server.fetch('http://game.test/api/stripe', { method: 'POST', body: '{}' })).status).toBe(400);
    expect((await p.open()).state.diamonds).toBe(60);
    expect((await shop.newPlayer().call('order', { order })).status).toBe(401);
  });
});
