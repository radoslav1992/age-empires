import type { Plugin } from 'vite';

/** What has to change in index.html for the Bulgarian game. The build stops if one of these is not there any more. */
const CHANGES: [string, string][] = [
  ['<html lang="en">', '<html lang="bg">'],
  ['<title>Mud to Marble: build a city from the Stone Age to the Renaissance</title>', '<title>От кал до мрамор (Mud to Marble): построй град от Каменната епоха до Ренесанса</title>'],
  ['A free city builder in your browser. Lay roads, grow a Stone Age settlement into a Renaissance capital, research new technologies and win turn-based battles across three maps.',
    'Безплатна игра за строеж на град, направо в браузъра. Прокарвай пътища, превърни селище от Каменната епоха в столица на Ренесанса, проучвай технологии и печели походови битки на три карти.'],
  ['<link rel="canonical" href="https://mudtomarble.com/" />', '<link rel="canonical" href="https://mudtomarble.com/bg/" />'],
  ['<meta property="og:site_name" content="Mud to Marble" />', '<meta property="og:site_name" content="От кал до мрамор" />\n    <meta property="og:locale" content="bg_BG" />'],
  ['<meta property="og:title" content="Mud to Marble" />', '<meta property="og:title" content="От кал до мрамор" />'],
  ['Grow a Stone Age settlement into a Renaissance capital in a sunlit miniature valley. Free, in your browser.', 'Превърни селище от Каменната епоха в столица на Ренесанса в слънчева миниатюрна долина. Безплатно, направо в браузъра.'],
  ['content="/preview/1.jpg"', 'content="/preview/bg/1.jpg"'],
  ['href="/manifest.webmanifest"', 'href="/bg/manifest.webmanifest"'],
  ['name="apple-mobile-web-app-title" content="Mud to Marble"', 'name="apple-mobile-web-app-title" content="От кал до мрамор"'],
  ['Raising the settlement…', 'Издигаме селището…'],
  ['Mud to Marble is a 3D game and needs JavaScript to run.', '„От кал до мрамор“ е триизмерна игра и ѝ трябва JavaScript, за да тръгне.'],
];

const translate = (html: string) => CHANGES.reduce((page, [en, bg]) => {
  if (page.split(en).length !== 2) throw new Error(`bg/page.ts: index.html should contain this exactly once: ${en}`);
  return page.replace(en, () => bg);
}, html);

/** Makes dist/bg/index.html out of the finished index.html, so both games share one page and one set of scripts. */
export const bulgarianPage = (): Plugin => ({
  name: 'bulgarian-page',
  enforce: 'post',
  transformIndexHtml: { order: 'post', handler: (html, ctx) => (ctx.server && /^\/bg(\/|$)/.test(ctx.originalUrl ?? '') && ctx.path === '/index.html' ? translate(html) : html) },
  generateBundle(_, bundle) {
    const page = bundle['index.html'];
    if (page?.type !== 'asset') throw new Error('bg/page.ts: there is no index.html');
    this.emitFile({ type: 'asset', fileName: 'bg/index.html', source: translate(String(page.source)) });
  },
});
