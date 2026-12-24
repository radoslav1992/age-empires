import './ui/style.css';
import { AudioEngine } from './audio/AudioEngine';
import { CityController } from './game/CityController';
import { CityView } from './game/CityView';
import { Engine } from './game/Engine';
import { Game } from './game/Game';
import { InputController } from './game/InputController';
import { Placement } from './game/Placement';
import { LocalAuthService } from './services/AuthService';
import { SaveService } from './services/SaveService';
import { StoreService } from './services/StoreService';
import { UI } from './ui/UI';

async function boot(): Promise<void> {
  const auth = new LocalAuthService();
  const saves = new SaveService();
  const user = await auth.current();
  const game = new Game(await saves.load(user.id));

  const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
  const engine = new Engine(canvas);
  const audio = new AudioEngine();
  const view = new CityView(game, engine);
  const placement = new Placement(game, view, audio);
  const controller = new CityController(game, view, placement);
  const input = new InputController(canvas, controller);
  const store = new StoreService(game, user.id);

  const save = () => saves.save(user.id, game.state);
  // Switching account reloads the page, which rebuilds every system from that account's save.
  const restart = () => { saves.suspend(); location.reload(); };

  new UI({
    root: document.querySelector<HTMLElement>('#ui')!,
    game, engine, view, input, controller, placement, audio, store, user,
    account: {
      register: async (name, email, password) => {
        const created = await auth.register(name, email, password);
        await saves.transfer(user.id, created.id, game.state);
        restart();
      },
      signIn: async (email, password) => {
        await save();
        await auth.signIn(email, password);
        restart();
      },
      signOut: async () => {
        await save();
        await auth.signOut();
        restart();
      },
    },
  });

  engine.setStage(view);
  engine.start();
  window.setInterval(() => game.tick(), 250);
  window.setInterval(save, 5000);
  window.addEventListener('pagehide', () => void save());
  document.addEventListener('visibilitychange', () => { if (document.hidden) void save(); });

  if (import.meta.env.DEV) Object.assign(window, { __game: game, __engine: engine, __view: view });

  const splash = document.querySelector<HTMLElement>('#boot')!;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    splash.classList.add('opacity-0', 'pointer-events-none');
    window.setTimeout(() => splash.remove(), 600);
  }));
}

boot().catch((err: unknown) => {
  console.error(err);
  document.querySelector('#boot')!.textContent = 'The 3D view could not start. Turn on WebGL or try another browser.';
});
