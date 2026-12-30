import type { Cost, GameState, Reward } from '../game/types';
import { BG, decimals, LOCALE, t } from '../i18n';
import { icons } from './icons';

export function el(html: string): HTMLElement {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** `tight` shortens five-digit numbers too, for narrow screens. */
export function fmt(n: number, tight = false): string {
  n = Math.floor(n);
  if (n >= 1e6) return `${decimals(n / 1e6, n >= 1e7 ? 0 : 1)}${BG ? 'М' : 'M'}`;
  if (n >= 1e5) return `${Math.floor(n / 1e3)}${BG ? 'к' : 'k'}`;
  if (tight && n >= 1e4) return `${decimals(Math.floor(n / 100) / 10)}${BG ? 'к' : 'k'}`;
  return n.toLocaleString(LOCALE);
}

const [S, M, H, D] = BG ? ['\u00a0с', '\u00a0мин', '\u00a0ч', '\u00a0д'] : ['s', 'm', 'h', 'd'];
export function fmtTime(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `${s}${S}`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 ? `${m}${M} ${s % 60}${S}` : `${m}${M}`;
  const h = Math.floor(m / 60);
  return h < 24 ? (m % 60 ? `${h}${H} ${m % 60}${M}` : `${h}${H}`) : `${Math.floor(h / 24)}${D} ${h % 24}${H}`;
}

const TOUCH = window.matchMedia('(pointer: coarse)').matches;
export const TAP = TOUCH ? 'Tap' : 'Click';
/** Instructions are written for fingers. */
export const say = (text: string) => (TOUCH ? text : text.replace(/\bTap\b/g, 'Click').replace(/\btap\b/g, 'click')
  .replace(/([Дд])окосни(?! (?:тук|или|\d+)[ ,]|[.,]|$)/g, '$1окосни върху').replace(/Докосни/g, 'Щракни').replace(/докосни/g, 'щракни'));

export const onScreen = (n: Element) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden';

/** Price list; amounts the player cannot cover turn red when state is given. */
export function costHtml(cost: Cost, state?: GameState): string {
  const out = (['coins', 'supplies', 'diamonds', 'rp'] as const)
    .filter((k) => cost[k])
    .map((k) => `<span class="amount ${state && state[k] < cost[k]! ? 'text-[#ffb3a6]' : ''}">${icons[k]}${fmt(cost[k]!)}</span>`);
  return out.join('') || `<span class="amount">${t('Free')}</span>`;
}

export function rewardHtml(r: Reward): string {
  const parts = r.coins || r.supplies || r.diamonds || r.rp ? [costHtml(r)] : [];
  if (r.expansion) parts.push(`<span class="amount">${icons.land}${t('{0} land', r.expansion)}</span>`);
  return parts.join('');
}

/** Delegated clicks for `data-act` / `data-arg` elements. */
export function onAct(root: HTMLElement, fn: (act: string, arg: string, target: HTMLElement) => void): void {
  root.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (t && root.contains(t) && !t.hasAttribute('disabled')) fn(t.dataset.act!, t.dataset.arg ?? '', t);
  });
}

/**
 * Re-renders markup only when its structure changes, and patches `data-live` text and `data-bar`
 * widths in place. Buttons therefore never get swapped out in the middle of a press.
 */
/** Fills in the parts of a panel that change all the time, such as countdowns and bars. */
export function setLive(root: HTMLElement, live: Record<string, string | number>): void {
  for (const n of root.querySelectorAll<HTMLElement>('[data-live]')) {
    const v = String(live[n.dataset.live!] ?? '');
    if (n.textContent !== v) n.textContent = v;
  }
  for (const n of root.querySelectorAll<HTMLElement>('[data-bar]')) n.style.transform = `scaleX(${live[n.dataset.bar!] ?? 0})`;
}

export class LiveView {
  private last = '';
  constructor(readonly root: HTMLElement) {}
  render(html: string, live: Record<string, string | number> = {}): void {
    if (html !== this.last) {
      this.last = html;
      this.root.innerHTML = html;
    }
    setLive(this.root, live);
  }
}
