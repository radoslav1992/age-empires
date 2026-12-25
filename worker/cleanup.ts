import { extra, HELP_DAYS } from './friends';
import type { Env } from './http';

const DAY = 86_400_000;
/** Matches the note guests see in the account panel. */
const GUEST_IDLE = 90 * DAY;
const BATCH = 1000;
const MAX_BATCHES = 50;

/** Runs once a day. Accounts are never removed, nor are guests who paid for something. */
export async function cleanup(env: Env): Promise<void> {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('DELETE FROM email_tokens WHERE created_at < ?').bind(now - DAY),
    // Checkouts nobody finished. Bank payments can take two weeks to arrive.
    env.DB.prepare("DELETE FROM orders WHERE status = 'pending' AND created_at < ?").bind(now - 30 * DAY),
  ]);
  await extra(() => env.DB.prepare('DELETE FROM helps WHERE day < ?').bind(Math.floor(now / DAY) - HELP_DAYS).run(), null);
  const guests = env.DB.prepare(`
    DELETE FROM users WHERE email IS NULL AND id IN (
      SELECT c.user_id FROM cities c JOIN users u ON u.id = c.user_id
      WHERE c.updated_at < ? AND u.email IS NULL
        AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id AND o.provider <> 'test')
      LIMIT ${BATCH})`).bind(now - GUEST_IDLE);
  for (let i = 0; i < MAX_BATCHES; i++) if (!(await guests.run()).meta.changes) break;
}
