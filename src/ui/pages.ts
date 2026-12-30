import { BG } from '../i18n';

/** Where the pages of this language start: "/bg" on the English address, "" on an address of its own. */
export const BASE = BG && /^\/bg(\/|$)/.test(location.pathname) ? '/bg' : '';

/** The page in the other language. While both share an address, so do their cookies, and the same city opens in either. */
export function otherLanguage(): string {
  const [en, bg] = ['en', 'bg'].map((l) => document.querySelector<HTMLLinkElement>(`link[hreflang="${l}"]`)?.href ?? '');
  const apart = en && bg && new URL(en).origin !== new URL(bg).origin;
  return apart ? (BG ? en : bg) : BG ? '/' : '/bg/';
}
