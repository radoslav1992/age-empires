import { createGuest, currentUser, register, signIn, signOut } from './auth';
import { loadCity, runActions, startBattle } from './city';
import { HttpError, json, readBody, type Env } from './http';
import { checkout } from './store';

async function route(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed.');
  // Browsers always send Origin with a POST, so other sites cannot act for a signed-in player.
  if (req.headers.get('Origin') !== url.origin) throw new HttpError(403, 'Requests must come from the game itself.');
  const body = await readBody(req);

  switch (url.pathname) {
    case '/api/session': {
      const cookies: string[] = [];
      const user = (await currentUser(req, env, cookies)) ?? (await createGuest(req, env, cookies));
      const city = await loadCity(env, user.id);
      return json({ user, ...city, now: Date.now(), checkout: env.CHECKOUT }, 200, cookies);
    }
    case '/api/register': return register(req, env, body);
    case '/api/signin': return signIn(req, env, body);
    case '/api/signout': return signOut(req, env);
  }

  const user = await currentUser(req, env);
  if (!user) throw new HttpError(401, 'Your session has ended. Reload the page.');
  switch (url.pathname) {
    case '/api/actions': return runActions(env, user, body);
    case '/api/battle': return startBattle(env, user, body);
    case '/api/checkout': return checkout(env, user, body);
    default: throw new HttpError(404, 'Not found.');
  }
}

export default {
  async fetch(req, env) {
    try {
      return await route(req, env);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: 'Something went wrong on the server. Try again.' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
