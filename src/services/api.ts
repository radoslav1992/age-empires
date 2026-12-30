import { BG, t } from '../i18n';
import type { GameState } from '../game/types';

export interface CityReply { rev: number; now: number; state?: GameState }

/** `message` is safe to show to the player. Status 0 means the server could not be reached. */
export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly city: CityReply | null = null) { super(message); }
}

/** Browsers refuse keepalive requests with a larger body. */
const KEEPALIVE_LIMIT = 60_000;

export async function api<T>(path: string, body: object = {}): Promise<T> {
  const text = JSON.stringify(body);
  let res: Response;
  let data: { error?: string } & Partial<CityReply>;
  try {
    res = await fetch(`/api/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(BG && { 'x-lang': 'bg' }) }, body: text, credentials: 'same-origin',
      // Lets the last moves arrive when the page is closed right after them.
      keepalive: text.length < KEEPALIVE_LIMIT,
    });
    data = await res.json();
  } catch {
    throw new ApiError(0, t('The server could not be reached. Check your connection and try again.'));
  }
  if (!res.ok) throw new ApiError(res.status, t(data.error ?? 'Your city changed on another device.'), data.state ? (data as CityReply) : null);
  return data as T;
}
