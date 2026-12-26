import { packThumb } from '../assets/thumbnails';
import { ApiError } from '../services/api';
import { SUPPORT_EMAIL } from '../services/contact';
import { confirmTo, packName, PACKS, shareOf, unspent, WITHDRAW_DAYS, type Purchase } from '../services/packs';
import type { StoreService } from '../services/StoreService';
import type { User } from '../services/user';
import { esc, fmt } from './dom';
import { icons } from './icons';

/** The law names the wording of both buttons: this one opens the statement, and "Confirm withdrawal" sends it. */
export const WITHDRAW_LABEL = 'Withdraw from contract here';

const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { dateStyle: 'long' });
const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const thumb = (p: Purchase) => `<img src="${packThumb(Math.max(0, PACKS.findIndex((k) => k.id === p.pack)))}" alt="" class="h-14 w-14 shrink-0" />`;

/** The part of the shop where a player withdraws from a purchase. The shop shows its markup and passes on the clicks. */
export class WithdrawView {
  private step: 'loading' | 'failed' | 'form' | 'sending' | 'done' = 'loading';
  private purchases: Purchase[] = [];
  private picked: Purchase | undefined;
  private error = '';
  name: string;

  constructor(private store: StoreService, private user: User, private mail: boolean, private balance: () => number, private changed: () => void) {
    this.name = user.name;
    void this.load();
  }

  get busy(): boolean { return this.step === 'sending'; }

  private open(): Purchase[] { return this.purchases.filter((p) => !p.withdrawn && unspent(p.diamonds, this.balance())); }

  async load(): Promise<void> {
    this.step = 'loading';
    this.changed();
    try {
      this.purchases = await this.store.purchases();
      this.picked = this.open()[0];
      this.step = 'form';
    } catch (err) {
      this.error = (err as Error).message;
      this.step = 'failed';
    }
    this.changed();
  }

  pick(id: string): void { this.picked = this.purchases.find((p) => p.id === id); this.error = ''; }

  /** Returns whether it worked. */
  async confirm(): Promise<boolean> {
    const p = this.picked;
    if (!p || this.step !== 'form') return false;
    this.step = 'sending';
    this.error = '';
    this.changed();
    try {
      this.picked = await this.store.withdraw(p.id, unspent(p.diamonds, this.balance()), this.name);
      this.step = 'done';
    } catch (err) {
      this.error = err instanceof ApiError ? err.message : 'That did not work. Check your connection and try again.';
      this.step = 'form';
    }
    this.changed();
    return this.step === 'done';
  }

  html(): string {
    const back = '<button class="btn mt-4 w-full" data-act="cancel">Back to shop</button>';
    if (this.step === 'loading') return '<p class="py-8 text-center text-mist">Looking up your purchases…</p>';
    if (this.step === 'failed') return `<div class="mx-auto max-w-md"><p role="alert">${esc(this.error)}</p>${this.help()}<button class="btn btn-gold mt-4 w-full" data-act="reload">Try again</button>${back}</div>`;
    if (this.step === 'done') return `<div class="mx-auto max-w-md">${this.done(this.picked!)}<button class="btn btn-gold mt-5 w-full" data-act="cancel">Back to shop</button></div>`;

    const open = this.open();
    const p = open.find((o) => o.id === this.picked?.id) ?? open[0];
    this.picked = p;
    const closed = this.purchases.filter((o) => !open.includes(o));
    const past = closed.length ? `<h3 class="mt-6 font-display text-lg">Earlier</h3><ul class="mt-1 divide-y divide-seam text-sm">${closed.map((o) => `<li class="py-2.5"><b>${esc(packName(o))}</b>, bought on ${day(o.at)}. ${this.outcome(o)}</li>`).join('')}</ul>` : '';
    if (!p) return `<div class="mx-auto max-w-md"><p>${this.purchases.length ? 'There is no purchase left to withdraw from.' : `You have not bought any diamonds in the last ${WITHDRAW_DAYS} days, so there is nothing to withdraw from.`}</p>${past}${this.help()}${back}</div>`;

    const n = unspent(p.diamonds, this.balance());
    const to = confirmTo(this.user, p.test, this.mail);
    const sending = this.step === 'sending';
    return `
      <div class="mx-auto max-w-md">
        <p class="text-sm">You can withdraw from a purchase within ${WITHDRAW_DAYS} days, without giving a reason. The diamonds you have not spent leave your city, and you get your money back for them.</p>
        <div class="mt-3 grid gap-2" role="radiogroup" aria-label="Purchase">${open.map((o) => `
          <button class="flex items-center gap-3 rounded-lg border-2 bg-tile p-2 pr-3 text-left ${o === p ? 'border-gilt' : 'border-transparent'}" role="radio" aria-checked="${o === p}" data-act="purchase" data-arg="${o.id}" ${sending ? 'disabled' : ''}>
            ${thumb(o)}<span class="grow"><b class="flex justify-between gap-3"><span>${esc(packName(o))}</span><span>${o.test ? 'Test' : dollars(o.cents)}</span></b><span class="block text-sm text-mist">Bought on ${day(o.at)}</span><span class="block text-sm text-mist">${fmt(unspent(o.diamonds, this.balance()))} of ${fmt(o.diamonds)} diamonds unspent</span></span>
          </button>`).join('')}</div>
        <label class="mt-4 block text-sm"><span class="mb-1 block">Your name</span><input class="field" name="statement" autocomplete="name" maxlength="80" data-act="name" ${sending ? 'disabled' : ''} /></label>
        <dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt class="text-mist">You give back</dt><dd><span class="amount">${icons.diamonds}${fmt(n)}</span></dd>
          <dt class="text-mist">You get back</dt><dd>${p.test ? 'Nothing. This was a test purchase and no money was taken.' : `<b>${dollars(shareOf(p.cents, n, p.diamonds))}</b> and any tax you paid on it, to the card or account you paid with`}</dd>
          ${to ? `<dt class="text-mist">Confirmation</dt><dd>By email to <span class="wrap-anywhere">${esc(to)}</span></dd>` : ''}
        </dl>
        <p class="mt-3 min-h-5 text-sm text-[#ffb3a6]" role="alert">${esc(this.error)}</p>
        <button class="btn btn-gold mt-1 w-full" data-act="confirm" ${sending ? 'disabled' : ''}>${sending ? 'Sending…' : 'Confirm withdrawal'}</button>
        <button class="btn btn-quiet mt-1 w-full" data-act="cancel" ${sending ? 'disabled' : ''}>Keep my diamonds</button>
        ${past}
      </div>`;
  }

  private help(): string {
    return `<p class="mt-3 text-sm text-mist">If something is wrong with a purchase, write to <a class="underline" href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>`;
  }

  private outcome(p: Purchase): string {
    if (!p.withdrawn) return 'All its diamonds have been spent, so there is nothing to refund.';
    const { at, diamonds, cents } = p.withdrawn;
    return `Withdrawn on ${day(at)}: ${fmt(diamonds)} diamonds returned${p.test ? '' : cents === null ? ', refund on its way' : `, ${dollars(cents)} refunded`}.`;
  }

  private done(p: Purchase): string {
    const { diamonds, cents } = p.withdrawn!;
    const to = confirmTo(this.user, p.test, this.mail);
    return `<h3 class="font-display text-2xl">Your withdrawal is confirmed</h3>
      <p class="mt-2">${fmt(diamonds)} diamonds have left your city.</p>
      <p class="mt-2">${p.test ? 'This was a test purchase, so there is no money to return.'
    : `${cents === null ? 'Your refund is on its way' : `${dollars(cents)} is on its way back`} to the card or account you paid with. Banks usually need 5 to 10 business days.`}</p>
      ${to ? `<p class="mt-2">A confirmation goes to <span class="wrap-anywhere">${esc(to)}</span>.</p>` : ''}`;
  }
}
