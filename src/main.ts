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
import { api, ApiError } from './services/api';
import { AuthService } from './services/AuthService';
import { CityLink } from './services/CityLink';
import { StoreService, type CheckoutMode } from './services/StoreService';
import type { User } from './services/user';
import { UI } from './ui/UI';

interface Session { user: User; state: GameState; rev: number; now: number; checkout: CheckoutMode; mail: boolean }

/** Links in emails end in #verify=token or #reset=token. Taken out of the address bar so they are not shared by accident. */
const EMAIL_LINK = /^#(verify|reset)=([0-9a-f]{64})$/;
function takeEmailLink(): { purpose: string; token: string } | null {
  const m = EMAIL_LINK.exec(location.hash);
  if (!m) return null;
  history.replaceState(null, '', location.pathname);
  return { purpose: m[1], token: m[2] };
}

async function boot(): Promise<void> {
  if (!navigator.cookieEnabled) throw new ApiError(0, 'Turn on cookies for this site. Your city cannot be saved without them.');
  const link = takeEmailLink();
  let notice: GameEvents['toast'] | null = null;
  if (link?.purpose === 'verify') {
    notice = await api('verify', { token: link.token }).then(
      () => ({ text: 'Your email is confirmed', tone: 'good' as const }),
      (err: Error) => ({ text: err.message, tone: 'bad' as const }));
  }
  const { user, state, rev, now, checkout, mail } = await api<Session>('session');
  clock.sync(now);
  const game = new Game(state);
  const city = new CityLink(game, user.id, rev);
  const auth = new AuthService(city);
  const store = new StoreService(city, checkout);

  const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
  const engine = new Engine(canvas);
  const audio = new AudioEngine();
  const view = new CityView(game, engine);
  const placement = new Placement(game, view, audio);
  const controller = new CityController(game, view, placement);
  const input = new InputController(canvas, controller);

  const ui = new UI({ root: document.querySelector<HTMLElement>('#ui')!, game, engine, view, input, controller, placement, audio, link: city, store, user, mail, account: auth });
  if (link?.purpose === 'reset') ui.chooseNewPassword(link.token);
  // A link opened in a tab that already runs the game only changes the hash.
  window.addEventListener('hashchange', () => { if (EMAIL_LINK.test(location.hash)) location.reload(); });

  engine.setStage(view);
  engine.start();
  window.setInterval(() => game.tick(), 250);
  // Marks time spent watching, so it is not reported as time away.
  const seen = () => { game.dispatch({ t: 'seen' }); city.flush(); };
  window.setInterval(() => { if (!document.hidden) seen(); }, 60_000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) seen(); });

  if (import.meta.env.DEV) Object.assign(window, { __game: game, __engine: engine, __view: view, __link: city });

  const splash = document.querySelector<HTMLElement>('#boot')!;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    splash.classList.add('opacity-0', 'pointer-events-none');
    if (notice) game.bus.emit('toast', notice);
    window.setTimeout(() => splash.remove(), 600);
  }));
}

boot().catch((err: unknown) => {
  console.error(err);
  document.querySelector('#boot')!.textContent = err instanceof ApiError ? err.message : 'The 3D view could not start. Turn on WebGL or try another browser.';
});
