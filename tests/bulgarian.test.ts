import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mailsAbout, startServer, type Server } from './player';

const SITE = 'https://mudtomarble.com';
const attribute = (html: string, tag: RegExp, name: string) => new RegExp(`${name}="([^"]*)"`).exec(tag.exec(html)?.[0] ?? '')?.[1];
const link = (html: string, which: string) => attribute(html, new RegExp(`<link [^>]*${which}[^>]*>`), 'href');
const og = (html: string, what: string) => attribute(html, new RegExp(`<meta property="og:${what}"[^>]*>`), 'content');

describe('the Bulgarian game without an address of its own', () => {
  let s: Server;
  beforeAll(async () => { s = await startServer({ BG_SITE: '' }); });
  afterAll(async () => { await s?.server.close(); });
  const get = async (path: string) => (await s.server.fetch(`http://game.test${path}`)).text();

  it('lives at /bg, and both languages know of each other', async () => {
    const moved = await s.server.fetch('http://game.test/bg', { redirect: 'manual' });
    expect([moved.status, moved.headers.get('Location')]).toEqual([301, 'http://game.test/bg/']);
    for (const path of ['/', '/privacy', '/terms']) {
      const [en, bg] = [await get(path), await get(`/bg${path}`)];
      expect(en, path).toContain('<html lang="en">');
      expect(bg, path).toContain('<html lang="bg">');
      for (const page of [en, bg]) {
        expect(link(page, 'hreflang="en"'), path).toBe(SITE + path);
        expect(link(page, 'hreflang="x-default"'), path).toBe(SITE + path);
        expect(link(page, 'hreflang="bg"'), path).toBe(`${SITE}/bg${path}`);
      }
      expect(link(en, 'canonical'), path).toBe(SITE + path);
      expect(link(bg, 'canonical'), path).toBe(`${SITE}/bg${path}`);
      expect(bg, path).toMatch(/<title>.*От кал до мрамор \(Mud to Marble\)/);
      expect(bg, path).not.toContain('kopchegrad');
    }
  });

  it('is the same program with Bulgarian words around it', async () => {
    const [en, bg] = [await get('/'), await get('/bg/')];
    const script = /<script type="module"[^>]*src="[^"]+"/;
    expect(script.exec(bg)![0]).toBe(script.exec(en)![0]);
    expect(og(bg, 'title')).toBe('От кал до мрамор');
    expect(og(bg, 'image')).toBe('http://game.test/preview/bg/1.jpg');
    expect(link(bg, 'manifest')).toBe('/bg/manifest.webmanifest');
    expect(JSON.parse(await get('/bg/manifest.webmanifest'))).toMatchObject({ lang: 'bg', name: 'От кал до мрамор', start_url: './', scope: './' });
    expect(JSON.parse(await get('/manifest.webmanifest')).name).toBe('Mud to Marble');
  });

  it('leads from rule page to rule page under either address', async () => {
    for (const path of ['/bg/terms', '/bg/privacy']) {
      const links = [...(await get(path)).matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]).filter((h) => !h.startsWith('mailto:'));
      expect(links.filter((h) => h.startsWith('/')), path).toEqual([path.slice(3)]);
      for (const h of links.filter((l) => !l.startsWith('/'))) expect(await get(new URL(h, `http://game.test${path}`).pathname), h).toContain('<html lang="bg">');
    }
  });

  it('shares cities with a Bulgarian preview', async () => {
    const p = s.newPlayer();
    await p.open();
    await p.register('boyan@example.test', 'Боян');
    const { code } = await p.call('share', { on: true });
    const [en, bg] = [await get(`/c/${code}`), await get(`/bg/c/${code}`)];
    expect(og(en, 'title')).toBe('Боян’s Stone Age city');
    expect(og(bg, 'title')).toBe('Градът на Боян, Каменна епоха');
    expect(og(bg, 'image')).toBe('http://game.test/preview/bg/0.jpg');
    expect(og(bg, 'url')).toBe(`http://game.test/bg/c/${code}`);
    for (const page of [en, bg]) expect(page).not.toMatch(/canonical|hreflang/);
    expect((await s.server.fetch(`http://game.test/bg/c/${code}`)).headers.get('X-Robots-Tag')).toBe('noindex');
    expect(await get('/bg/f/someone')).toContain('<html lang="bg">');
  });

  it('writes emails in the language of the page', async () => {
    const [en, bg] = [s.newPlayer(), s.newPlayer()];
    bg.headers = { 'x-lang': 'bg' };
    for (const p of [en, bg]) await p.open();
    await en.register('anna@example.test');
    await bg.register('ana@example.test');
    expect((await mailsAbout('http://game.test/bg/#verify=', 1))[0]).toMatch(/^Потвърдете този адрес за профила си в „От кал до мрамор“\.\n\nПотвърдете имейла: http/);
    expect((await mailsAbout('http://game.test/#verify=', 1)).some((m) => m.startsWith('Confirm this address for your Mud to Marble account.'))).toBe(true);
    // The wire stays English. The game translates what it shows.
    expect(await bg.call('signin', { email: 'x' })).toMatchObject({ status: 400, error: 'Enter a valid email address.' });
  });
});

describe('the Bulgarian game on an address of its own', () => {
  const BG = 'https://mramor.test', EN = 'http://game.test';
  let s: Server;
  beforeAll(async () => { s = await startServer({ BG_SITE: BG }); });
  afterAll(async () => { await s?.server.close(); });
  const get = async (address: string) => (await s.server.fetch(address)).text();

  it('is served from the root there, and /bg leads to it', async () => {
    for (const [from, to] of [['/bg', '/'], ['/bg/', '/'], ['/bg/terms', '/terms'], ['/bg/c/abc?x=1', '/c/abc?x=1']]) {
      const moved = await s.server.fetch(EN + from, { redirect: 'manual' });
      expect([moved.status, moved.headers.get('Location')], from).toEqual([301, BG + to]);
    }
    for (const path of ['/', '/privacy', '/terms']) {
      const [en, bg] = [await get(EN + path), await get(BG + path)];
      expect(en, path).toContain('<html lang="en">');
      expect(bg, path).toContain('<html lang="bg">');
      expect(link(bg, 'canonical'), path).toBe(BG + path);
      expect(link(en, 'canonical'), path).toBe(SITE + path);
      for (const page of [en, bg]) {
        expect(link(page, 'hreflang="bg"'), path).toBe(BG + path);
        expect(link(page, 'hreflang="en"'), path).toBe(SITE + path);
      }
    }
    expect(await get(`${BG}/terms`)).toContain(`href="${SITE}/terms" hreflang="en" lang="en"`);
    expect(await get(`${BG}/c/ffffffffffff`)).toContain('<html lang="bg">');
    const home = await get(`${BG}/`);
    expect(link(home, 'manifest')).toBe('/manifest.webmanifest');
    expect(JSON.parse(await get(`${BG}/manifest.webmanifest`)).lang).toBe('bg');
  });

  it('is listed for search engines there', async () => {
    const listed = async (address: string) => [...(await get(`${address}/sitemap.xml`)).matchAll(/<loc>(.+?)<\/loc>/g)].map((m) => m[1]);
    expect(await listed(BG)).toEqual([`${BG}/`, `${BG}/terms`, `${BG}/privacy`]);
    expect(await listed(EN)).toEqual([`${SITE}/`, `${SITE}/terms`, `${SITE}/privacy`]);
    expect(await get(`${BG}/robots.txt`)).toContain(`Sitemap: ${BG}/sitemap.xml`);
    expect(await get(`${EN}/robots.txt`)).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });

  it('writes emails that lead back there', async () => {
    const p = s.newPlayer();
    await p.open();
    const res = await s.server.fetch(`${BG}/api/register`, {
      method: 'POST', body: JSON.stringify({ name: 'Боян', email: 'own@example.test', password: 'longenough1' }),
      headers: { 'Content-Type': 'application/json', Origin: BG.replace('https', 'http'), 'x-lang': 'bg', Cookie: [...p.cookies].map(([k, v]) => `${k}=${v}`).join('; ') },
    });
    expect(res.status).toBe(200);
    expect(await mailsAbout(`${BG}/#verify=`, 1)).toHaveLength(1);
  });
});
