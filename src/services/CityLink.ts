import { digest, type TimedAction } from '../game/actions';
import { clock } from '../game/clock';
import { Game } from '../game/Game';
import type { Army, GameState } from '../game/types';
import { t } from '../i18n';
import { api, ApiError, type CityReply } from './api';

interface Pending extends TimedAction { digest: string }

const BATCH = 100;
const SEND_DELAY = 300;
const RETRY_DELAYS = [1000, 2000, 5000, 10_000];
/** Server errors in a row before giving up on a batch and loading the stored city instead. */
const MAX_SERVER_ERRORS = 3;

/**
 * Keeps the city on screen and the city on the server the same. Actions show at once and are sent in small
 * batches. When the server disagrees, its city wins and anything not yet sent is played again on top.
 */
export class CityLink {
  private queue: Pending[] = [];
  private chain: Promise<unknown> = Promise.resolve();
  private timer = 0;
  private failures = 0;
  private serverErrors = 0;
  private stopped = false;

  constructor(private game: Game, private userId: string, private rev: number) {
    game.bus.on('action', (a) => {
      this.queue.push({ ...a, digest: digest(game.state) });
      this.schedule(SEND_DELAY);
    });
  }

  /** Sends everything that is waiting, then makes a request of its own that changes the city. */
  async call<T extends CityReply>(path: 'battle' | 'checkout' | 'order' | 'purchases' | 'withdraw' | 'help', body: object): Promise<T> {
    return this.exclusive(async () => {
      await this.sendAll();
      try {
        const reply = await api<T>(path, { city: this.userId, rev: this.rev, ...body });
        // Opening a payment page or listing purchases changes nothing in the city.
        if (reply.rev) this.accept(reply);
        return reply;
      } catch (err) {
        if (err instanceof ApiError && err.city) this.accept(err.city);
        throw err;
      }
    });
  }

  async startBattle(province: string, army: Army): Promise<void> { await this.call('battle', { province, army }); }

  /** Finishes sending and then ignores further actions, before the page reloads into another city. */
  async close(): Promise<void> {
    await this.exclusive(() => this.sendAll());
    this.stopped = true;
  }
  reopen(): void { this.stopped = false; this.flush(); }

  flush(): void {
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.exclusive(() => this.sendAll()).catch(() => { /* sendAll has scheduled a retry */ });
  }

  // --- Sending ----------------------------------------------------------------------

  private schedule(ms: number): void {
    if (!this.timer) this.timer = window.setTimeout(() => this.flush(), ms);
  }

  /** One request at a time, because each one builds on the revision the last one produced. */
  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn);
    this.chain = run.catch(() => {});
    return run;
  }

  private async sendAll(): Promise<void> {
    while (this.queue.length && !this.stopped) {
      const batch = this.queue.slice(0, BATCH);
      try {
        const reply = await api<CityReply>('actions', { city: this.userId, rev: this.rev, digest: batch.at(-1)!.digest, actions: batch.map(({ at, action }) => ({ at, action })) });
        this.queue.splice(0, batch.length);
        this.accept(reply);
        this.online();
      } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        if (err.city) this.resolveConflict(err.city);
        else this.handleFailure(err);
      }
    }
  }

  private resolveConflict(server: CityReply): void {
    // An earlier attempt may have arrived with only its reply lost. Then the server is part-way through the queue.
    const theirs = digest(server.state!);
    const done = this.queue.findIndex((p) => p.digest === theirs);
    if (done >= 0) {
      this.queue.splice(0, done + 1);
      this.rev = server.rev;
      clock.sync(server.now);
      this.online();
      return;
    }
    const lost = this.queue.some((p) => p.action.t !== 'seen');
    this.queue = [];
    this.accept(server);
    if (lost) this.game.bus.emit('toast', { text: t('Your city changed on another device. This is the latest version'), tone: 'info' });
  }

  private handleFailure(err: ApiError): never {
    if (err.status === 401) { this.stopped = true; location.reload(); throw err; }
    this.serverErrors = err.status >= 500 || err.status === 400 ? this.serverErrors + 1 : 0;
    if (this.serverErrors >= MAX_SERVER_ERRORS) { this.stopped = true; location.reload(); throw err; }
    if (!this.failures) this.game.bus.emit('toast', { text: t('Connection lost. Trying to reconnect'), tone: 'bad' });
    this.schedule(RETRY_DELAYS[Math.min(this.failures++, RETRY_DELAYS.length - 1)]);
    throw err;
  }

  private online(): void {
    if (this.failures) this.game.bus.emit('toast', { text: t('Back online. Your city is saved'), tone: 'good' });
    this.failures = this.serverErrors = 0;
  }

  // --- Receiving --------------------------------------------------------------------

  private accept(reply: CityReply): void {
    this.rev = reply.rev;
    clock.sync(reply.now);
    if (reply.state) this.game.adopt(this.replay(reply.state));
  }

  /** Plays actions made while the request was under way on top of the server's city. */
  private replay(state: GameState): GameState {
    if (!this.queue.length) return state;
    const game = clock.at(state.lastSeen, () => new Game(state));
    this.queue = this.queue.flatMap((p) => {
      const at = Math.max(p.at, state.lastSeen);
      return game.dispatch(p.action, at) ? [{ at, action: p.action, digest: digest(state) }] : [];
    });
    return state;
  }
}
