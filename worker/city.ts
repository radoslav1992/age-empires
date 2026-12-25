import { digest } from '../src/game/actions';
import { cityScore } from '../src/game/score';
import { clock } from '../src/game/clock';
import { Game } from '../src/game/Game';
import { upgradeState } from '../src/game/GameState';
import type { GameState } from '../src/game/types';
import type { User } from '../src/services/user';
import { extra, saveScore } from './friends';
import { HttpError, json, type Env } from './http';
import { rewardInviter } from './share';
import { parseArmy, parseTimed } from './validate';

/** How far back an action may be dated, which covers slow networks and short dropouts. */
const MAX_DELAY = 120_000;
const MAX_ACTIONS = 200;

export interface City { state: GameState; rev: number }

export async function loadCity(env: Env, userId: string): Promise<City> {
  const row = await env.DB.prepare('SELECT state, rev FROM cities WHERE user_id = ?').bind(userId).first<{ state: string; rev: number }>();
  if (!row) throw new HttpError(404, 'This city could not be found.');
  return { state: upgradeState(JSON.parse(row.state) as GameState), rev: row.rev };
}

/** Writes only if nobody else has since `rev`, so two requests can never spend the same gold. */
async function commit(env: Env, userId: string, city: City): Promise<boolean> {
  const done = await env.DB.prepare('UPDATE cities SET state = ?, rev = rev + 1, updated_at = ? WHERE user_id = ? AND rev = ?')
    .bind(JSON.stringify(city.state), Date.now(), userId, city.rev).run();
  return done.meta.changes === 1;
}

const conflict = async (env: Env, userId: string) => json({ ...(await loadCity(env, userId)), now: Date.now() }, 409);

/** Loads the city, lets `change` run the rules on it, and stores the result. */
async function mutate(env: Env, user: User, body: Record<string, unknown>, change: (city: City) => Record<string, unknown>): Promise<Response> {
  // Another tab may have switched account since this page loaded.
  if (body.city !== user.id) throw new HttpError(401, 'You are signed in to another city. Reload the page.');
  const city = await loadCity(env, user.id);
  if (city.rev !== body.rev) return json({ ...city, now: Date.now() }, 409);
  const before = cityScore(city.state);
  const more = change(city);
  if (!(await commit(env, user.id, city))) return conflict(env, user.id);
  if (cityScore(city.state) !== before) await extra(() => saveScore(env, user.id, city.state), undefined);
  return json({ rev: city.rev + 1, now: Date.now(), ...more });
}

/** Replays the player's actions. The state is sent back only if the browser arrived at a different one. */
export async function runActions(env: Env, user: User, body: Record<string, unknown>): Promise<Response> {
  const list = body.actions;
  if (!Array.isArray(list) || !list.length || list.length > MAX_ACTIONS) throw new HttpError(400, 'That request could not be read.');
  let grewUp = false;
  const reply = await mutate(env, user, body, ({ state }) => {
    const { era } = state;
    const now = Math.max(Date.now(), state.lastSeen);
    // Time only moves forward and never past the server's clock, whatever the browser claims.
    const timeOf = (at: number) => Math.min(now, Math.max(at, now - MAX_DELAY, state.lastSeen));
    let game: Game | null = null;
    for (const raw of list) {
      const timed = parseTimed(raw);
      if (!timed) continue;
      const at = timeOf(timed.at);
      game ??= clock.at(at, () => new Game(state));
      game.dispatch(timed.action, at);
    }
    grewUp = era === 0 && state.era > 0;
    return digest(state) === body.digest ? {} : { state };
  });
  if (grewUp && reply.ok) await rewardInviter(env, user.id);
  return reply;
}

export function startBattle(env: Env, user: User, body: Record<string, unknown>): Promise<Response> {
  const army = parseArmy(body.army);
  if (typeof body.province !== 'string' || !army) throw new HttpError(400, 'That request could not be read.');
  const id = body.province;
  return mutate(env, user, body, ({ state }) => {
    const now = Math.max(Date.now(), state.lastSeen);
    const game = clock.at(now, () => new Game(state));
    // A battle left open elsewhere is decided first, so abandoning one never saves an army.
    if (state.battle) game.dispatch({ t: 'battle', moves: null }, now);
    const province = game.campaign.province(id);
    if (!province || !game.campaign.begin(province, army, crypto.getRandomValues(new Uint32Array(1))[0])) throw new HttpError(409, 'That battle cannot start right now.');
    return { state };
  });
}
