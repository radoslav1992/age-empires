import { random, sha256 } from './crypto';
import { later } from '../src/i18n';
import type { Env } from './http';
import { homeOf, isBulgarian, textsIn } from './language';

type Purpose = 'verify' | 'reset';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Per account and kind of email, so nobody can flood a player's inbox. */
const COOLDOWN = 120_000;
const MAX_PER_DAY = 5;

const MAILS: Record<Purpose, { life: number; subject: string; intro: string; button: string; outro: string }> = {
  verify: {
    life: DAY, subject: later('Confirm your email'), button: later('Confirm email'),
    intro: later('Confirm this address for your Mud to Marble account.'),
    outro: later('The link works for 24 hours. If you did not create an account, ignore this email.'),
  },
  reset: {
    life: HOUR, subject: later('Choose a new password'), button: later('Choose a new password'),
    intro: later('Someone asked to reset the password of your Mud to Marble account.'),
    outro: later('The link works once, for 1 hour. If this was not you, ignore this email and your password stays the same.'),
  },
};

/** Email stays off until EMAIL_FROM names an address on a domain set up in Cloudflare Email Sending. */
export const mailEnabled = (env: Env) => env.EMAIL_FROM.includes('@');

/**
 * Emails a one-time link. Returns false if this account had one too recently. Player names are left out on
 * purpose: anyone can type any address when registering, so the text must not carry their words.
 */
export async function sendLink(req: Request, env: Env, user: { id: string; email: string }, purpose: Purpose): Promise<boolean> {
  const m = MAILS[purpose], t = textsIn(isBulgarian(req));
  const token = random(32);
  const hash = await sha256(token);
  const now = Date.now();
  const made = await env.DB.prepare(`
    INSERT INTO email_tokens (token_hash, user_id, purpose, created_at, expires_at)
    SELECT ?1, ?2, ?3, ?4, ?5
    WHERE NOT EXISTS (SELECT 1 FROM email_tokens WHERE user_id = ?2 AND purpose = ?3 AND created_at > ?6)
      AND (SELECT count(*) FROM email_tokens WHERE user_id = ?2 AND purpose = ?3 AND created_at > ?7) < ?8`)
    .bind(hash, user.id, purpose, now, now + m.life, now - COOLDOWN, now - DAY, MAX_PER_DAY).run();
  if (!made.meta.changes) return false;

  // After the # the token never reaches server logs or other sites.
  const link = `${homeOf(req, env)}/#${purpose}=${token}`;
  try {
    await env.EMAIL.send({
      from: { email: env.EMAIL_FROM, name: t('Mud to Marble') },
      to: user.email,
      subject: t(m.subject),
      text: `${t(m.intro)}\n\n${t(m.button)}: ${link}\n\n${t(m.outro)}\n`,
      html: `<div style="font-family:sans-serif;font-size:16px;line-height:1.5;color:#17363f;max-width:480px">
        <p>${t(m.intro)}</p>
        <p><a href="${link}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#f4b73b;color:#0e262d;font-weight:bold;text-decoration:none">${t(m.button)}</a></p>
        <p style="font-size:14px;color:#4a6469">${t(m.outro)}</p></div>`,
    });
  } catch (err) {
    // A failed attempt should not use up the allowance.
    await env.DB.prepare('DELETE FROM email_tokens WHERE token_hash = ?').bind(hash).run();
    throw err;
  }
  return true;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Sends plain text. An empty line starts a new paragraph. */
export async function sendNotice(env: Env, to: string, subject: string, text: string, bg = false): Promise<void> {
  const html = text.split('\n\n').map((p) => `<p>${esc(p).replaceAll('\n', '<br>')}</p>`).join('');
  await env.EMAIL.send({
    from: { email: env.EMAIL_FROM, name: textsIn(bg)('Mud to Marble') }, to, subject, text: `${text}\n`,
    html: `<div style="font-family:sans-serif;font-size:16px;line-height:1.5;color:#17363f;max-width:480px">${html}</div>`,
  });
}

/** Uses up a link. Returns the account and address it was sent to, or null if it is unknown, used or expired. */
export async function redeemLink(env: Env, token: unknown, purpose: Purpose): Promise<{ userId: string; email: string } | null> {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return null;
  const hash = await sha256(token);
  // The address is read first: changing it cancels the link, so a link that still works was sent to this one.
  const owner = await env.DB.prepare('SELECT u.id AS userId, u.email FROM email_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?')
    .bind(hash).first<{ userId: string; email: string }>();
  const used = await env.DB.prepare('UPDATE email_tokens SET expires_at = 0 WHERE token_hash = ? AND purpose = ? AND expires_at > ?').bind(hash, purpose, Date.now()).run();
  return used.meta.changes ? owner : null;
}
