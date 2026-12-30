import './ui/style.css';
import { AudioEngine } from './audio/AudioEngine';
import { clock } from './game/clock';
import { CityController } from './game/CityController';
import { CityView } from './game/CityView';
import { Engine } from './game/Engine';
import { Game } from './game/Game';
import type { GameEvents } from './game/EventBus';
import type { GameState } from './game/types';
import { InputController } from './game/InputController';
import { Placement } from './game/Placement';
import { loadTexts, t } from './i18n';
import { api, ApiError } from './services/api';
import { AuthService } from './services/AuthService';
import { CityLink } from './services/CityLink';
import { watchInstall } from './services/install';
import type { FriendNews } from './services/friends';
import type { CheckoutMode } from './services/packs';
import { INVITE_DIAMONDS, visitorState, type VisitReply } from './services/share';
import { StoreService } from './services/StoreService';
import type { User } from './services/user';
import { el } from './ui/dom';
import { BASE } from './ui/pages';
import { UI } from './ui/UI';
import { showVisit } from './ui/VisitUI';

interface Session { user: User; state: GameState; rev: number; now: number; checkout: CheckoutMode; mail: boolean; gift: number; invited: boolean; news: FriendNews }

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const uiRoot = document.querySelector<HTMLElement>('#ui')!;
const splash = document.querySelector<HTMLElement>('#boot')!;

/**
 * Links that ask for something end in #word=code: those in emails, an invitation, and the way back from a payment.
 * Taken out of the address bar so they are not shared by accident.
 */
const LINK = /^#(verify|reset|from|paid)=(\w+)$/;
function takeLink(): { purpose: string; code: string } | null {
  const m = LINK.exec(location.hash);
  if (!m) return null;
  history.replaceState(null, '', location.pathname);
  return { purpose: m[1], code: m[2] };
}

function reveal(then?: () => void): void {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    splash.classList.add('opacity-0', 'pointer-events-none');
    then?.();
    window.setTimeout(() => splash.remove(), 600);
  }));
}

/** Someone else's city, opened from its link (/c/code) or by a friend (/f/id). */
async function visit(by: string, code: string): Promise<void> {
  const reply = await api<VisitReply>('visit', by === 'f' ? { friend: code } : { code });
  clock.sync(reply.now);
  const game = new Game(visitorState(reply.city, reply.now));
  const engine = new Engine(canvas);
  const view = new CityView(game, engine);
  new InputController(canvas, {
    begin: () => 'pan', drag() {}, tap() {}, hover() {}, cancel() {},
    pan: (dx, dy) => view.iso.pan(dx, dy),
    fling: (vx, vy) => { if (vx || vy) view.iso.fling(vx, vy); else view.iso.halt(); },
    zoom: (f, x, y, instant) => view.iso.zoomBy(f, x, y, instant),
  });
  view.pose(true);
  showVisit(uiRoot, game, reply, code);
  engine.setStage(view);
  engine.start();
  window.setInterval(() => game.tick(), 250);
  if (import.meta.env.DEV) Object.assign(window, { __game: game, __engine: engine, __view: view });
  reveal();
}

async function play(): Promise<void> {
  if (!navigator.cookieEnabled) throw new ApiError(0, t('Turn on cookies for this site. Your city cannot be saved without them.'));
  watchInstall();
  const link = takeLink();
  let notice: GameEvents['toast'] | null = null;
  if (link?.purpose === 'verify') {
    notice = await api('verify', { token: link.code }).then(
      () => ({ text: t('Your email is confirmed'), tone: 'good' as const }),
      (err: Error) => ({ text: err.message, tone: 'bad' as const }));
  }
  const { user, state, rev, now, checkout, mail, gift, invited, news } = await api<Session>('session', link?.purpose === 'from' ? { from: link.code } : {});
  if (invited) notice = { text: t('Welcome! Your invitation added {0} diamonds and your first friend', INVITE_DIAMONDS), tone: 'good' };
  clock.sync(now);
  const game = new Game(state);
  const city = new CityLink(game, user.id, rev);
  const auth = new AuthService(city);
  const store = new StoreService(city, checkout);

  const engine = new Engine(canvas);
  const audio = new AudioEngine();
  const view = new CityView(game, engine);
  const placement = new Placement(game, view, audio);
  const controller = new CityController(game, view, placement);
  const input = new InputController(canvas, controller);

  const ui = new UI({ root: uiRoot, game, engine, view, input, controller, placement, audio, link: city, store, user, mail, account: auth, gift, news });
  if (link?.purpose === 'reset') ui.chooseNewPassword(link.code);
  if (link?.purpose === 'paid') void ui.awaitPayment(link.code);
  // A link opened in a tab that already runs the game only changes the hash.
  window.addEventListener('hashchange', () => { if (LINK.test(location.hash)) location.reload(); });

  engine.setStage(view);
  engine.start();
  window.setInterval(() => game.tick(), 250);
  // Marks time spent watching, so it is not reported as time away.
  const seen = () => { game.dispatch({ t: 'seen' }); city.flush(); };
  window.setInterval(() => { if (!document.hidden) seen(); }, 60_000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) seen(); });

  if (import.meta.env.DEV) Object.assign(window, { __game: game, __engine: engine, __view: view, __link: city });
  reveal(() => {
    ui.greet();
    if (notice) game.bus.emit('toast', notice);
  });
}

const shared = /^\/([cf])\/([^/]*)/.exec(location.pathname.slice(BASE.length));
loadTexts().then(() => (shared ? visit(shared[1], shared[2]) : play())).catch((err: unknown) => {
  console.error(err);
  splash.textContent = err instanceof ApiError ? err.message : t('The 3D view could not start. Turn on WebGL or try another browser.');
  if (shared) splash.append(el(`<a class="btn btn-gold font-sans text-base" href="${BASE}/">${t('Play Mud to Marble')}</a>`));
  // Search engines get no further than this screen, because robots.txt keeps them from founding cities. It has to say what the game is.
  else splash.prepend(
    el(`<h1 class="text-4xl text-gilt">${t('Mud to Marble')}</h1>`),
    el(`<p class="max-w-prose font-sans text-base">${document.querySelector<HTMLMetaElement>('meta[name="description"]')!.content}</p>`));
});
