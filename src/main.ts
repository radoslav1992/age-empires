import './ui/style.css';
import { AudioEngine } from './audio/AudioEngine';
import { clock } from './game/clock';
import { CityController } from './game/CityController';
import { CityView } from './game/CityView';
import { Engine } from './game/Engine';
import { Game } from './game/Game';
import type { GameState } from './game/types';
import { InputController } from './game/InputController';
import { Placement } from './game/Placement';
import { api, ApiError } from './services/api';
import { AuthService } from './services/AuthService';
import { CityLink } from './services/CityLink';
import { StoreService, type CheckoutMode } from './services/StoreService';
import type { User } from './services/user';
import { UI } from './ui/UI';

interface Session { user: User; state: GameState; rev: number; now: number; checkout: CheckoutMode }

async function boot(): Promise<void> {
  const { user, state, rev, now, checkout } = await api<Session>('session');
  clock.sync(now);
  const game = new Game(state);
  const link = new CityLink(game, user.id, rev);
  const auth = new AuthService(link);
  const store = new StoreService(link, checkout);

  const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
  const engine = new Engine(canvas);
  const audio = new AudioEngine();
  const view = new CityView(game, engine);
  const placement = new Placement(game, view, audio);
  const controller = new CityController(game, view, placement);
  const input = new InputController(canvas, controller);

  new UI({ root: document.querySelector<HTMLElement>('#ui')!, game, engine, view, input, controller, placement, audio, link, store, user, account: auth });

  engine.setStage(view);
  engine.start();
  window.setInterval(() => game.tick(), 250);
  // Marks time spent watching, so it is not reported as time away.
  const seen = () => { game.dispatch({ t: 'seen' }); link.flush(); };
  window.setInterval(() => { if (!document.hidden) seen(); }, 60_000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) seen(); });

  if (import.meta.env.DEV) Object.assign(window, { __game: game, __engine: engine, __view: view, __link: link });

  const splash = document.querySelector<HTMLElement>('#boot')!;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    splash.classList.add('opacity-0', 'pointer-events-none');
    window.setTimeout(() => splash.remove(), 600);
  }));
}

boot().catch((err: unknown) => {
  console.error(err);
  document.querySelector('#boot')!.textContent = err instanceof ApiError ? err.message : 'The 3D view could not start. Turn on WebGL or try another browser.';
});
