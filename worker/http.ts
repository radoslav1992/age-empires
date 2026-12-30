export interface Env {
  DB: D1Database;
  AUTH_LIMIT: RateLimit;
  GUEST_LIMIT: RateLimit;
  PLAY_LIMIT: RateLimit;
  ASSETS: Fetcher;
  EMAIL: SendEmail;
  CHECKOUT: string;
  EMAIL_FROM: string;
  /** An address of its own for the Bulgarian game, or empty. */
  BG_SITE?: string;
  /** Secrets, set only when Stripe takes the payments. */
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** Email addresses of the accounts that may buy while the store is being tried out, separated by commas. */
  SHOP_TESTERS?: string;
  /** Replaces Stripe's address in the tests. */
  STRIPE_API?: string;
}

/** The message is shown to the player. */
export class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function json(data: unknown, status = 200, cookies: string[] = []): Response {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(JSON.stringify(data), { status, headers });
}

const MAX_BODY = 256 * 1024;

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  if (Number(req.headers.get('Content-Length') ?? 0) > MAX_BODY) throw new HttpError(413, 'That request is too large.');
  const text = await req.text();
  if (text.length > MAX_BODY) throw new HttpError(413, 'That request is too large.');
  try {
    const data: unknown = JSON.parse(text);
    if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>;
  } catch { /* handled below */ }
  throw new HttpError(400, 'That request could not be read.');
}

export async function limit(limiter: RateLimit, key: string): Promise<void> {
  if (!(await limiter.limit({ key })).success) throw new HttpError(429, 'Too many attempts. Wait a minute and try again.');
}

export const ipOf = (req: Request) => req.headers.get('CF-Connecting-IP') ?? 'local';
