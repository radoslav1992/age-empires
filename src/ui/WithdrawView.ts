import { packThumb } from '../assets/thumbnails';
import { BG, t } from '../i18n';
import { ApiError } from '../services/api';
import { SUPPORT_EMAIL } from '../services/contact';
import { euros, confirmTo, MAX_NAME, packName, PACKS, shareOf, unspent, WITHDRAW_DAYS, type Purchase } from '../services/packs';
import type { StoreService } from '../services/StoreService';
import type { User } from '../services/user';
import { esc, fmt } from './dom';
import { icons } from './icons';

/** The law names the wording of both buttons: this one opens the statement, and "Confirm withdrawal" sends it. */
export const withdrawLabel = () => t('Withdraw from contract here');

const day = (at: number) => new Date(at).toLocaleDateString(BG ? 'bg-BG' : 'en-GB', { dateStyle: 'long' }).replace(/ г\.$/, '');
const thumb = (p: Purchase) => `<img src="${packThumb(Math.max(0, PACKS.findIndex((k) => k.id === p.pack)))}" alt="" class="h-14 w-14 shrink-0" />`;

/** The part of the shop where a player withdraws from a purchase. The shop shows its markup and passes on the clicks. */
export class WithdrawView {
  private step: 'loading' | 'failed' | 'form' | 'sending' | 'done' = 'loading';
  private purchases: Purchase[] = [];
  private picked: Purchase | undefined;
  private error = '';
  name: string;

  constructor(private store: StoreService, private user: User, private mail: boolean, private balance: () => number, private changed: () => void) {
    this.name = user.guest ? t(user.name) : user.name;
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
      this.error = err instanceof ApiError ? err.message : t('That did not work. Check your connection and try again.');
      this.step = 'form';
    }
    this.changed();
    return this.step === 'done';
  }

  html(): string {
    const back = `<button class="btn mt-4 w-full" data-act="cancel">${t('Back to shop')}</button>`;
    if (this.step === 'loading') return `<p class="py-8 text-center text-mist">${t('Looking up your purchases…')}</p>`;
    if (this.step === 'failed') return `<div class="mx-auto max-w-md"><p role="alert">${esc(this.error)}</p>${this.help()}<button class="btn btn-gold mt-4 w-full" data-act="reload">${t('Try again')}</button>${back}</div>`;
    if (this.step === 'done') return `<div class="mx-auto max-w-md">${this.done(this.picked!)}<button class="btn btn-gold mt-5 w-full" data-act="cancel">${t('Back to shop')}</button></div>`;

    const open = this.open();
    const p = open.find((o) => o.id === this.picked?.id) ?? open[0];
    this.picked = p;
    const closed = this.purchases.filter((o) => !open.includes(o));
    const past = closed.length ? `<h3 class="mt-6 font-display text-lg">${t('Earlier')}</h3><ul class="mt-1 divide-y divide-seam text-sm">${closed.map((o) => `<li class="py-2.5"><b>${esc(packName(o))}</b>${t(', bought on {0}.', day(o.at))} ${this.outcome(o)}</li>`).join('')}</ul>` : '';
    if (!p) return `<div class="mx-auto max-w-md"><p>${this.purchases.length ? t('There is no purchase left to withdraw from.') : t('You have not bought any diamonds in the last {0} days, so there is nothing to withdraw from.', WITHDRAW_DAYS)}</p>${past}${this.help()}${back}</div>`;

    const n = unspent(p.diamonds, this.balance());
    const to = confirmTo(this.user, p.test, this.mail);
    const sending = this.step === 'sending';
    return `
      <div class="mx-auto max-w-md">
        <p class="text-sm">${t('You can withdraw from a purchase within {0} days, without giving a reason. The diamonds you have not spent leave your city, and you get your money back for them.', WITHDRAW_DAYS)}</p>
        <div class="mt-3 grid gap-2" role="radiogroup" aria-label="${t('Purchase')}">${open.map((o) => `
          <button class="flex items-center gap-3 rounded-lg border-2 bg-tile p-2 pr-3 text-left ${o === p ? 'border-gilt' : 'border-transparent'}" role="radio" aria-checked="${o === p}" data-act="purchase" data-arg="${o.id}" ${sending ? 'disabled' : ''}>
            ${thumb(o)}<span class="grow"><b class="flex justify-between gap-3"><span>${esc(packName(o))}</span><span>${o.test ? t('Test') : euros(o.cents)}</span></b><span class="block text-sm text-mist">${t('Bought on {0}', day(o.at))}</span><span class="block text-sm text-mist">${t('{0} of {1} diamonds unspent', fmt(unspent(o.diamonds, this.balance())), fmt(o.diamonds))}</span></span>
          </button>`).join('')}</div>
        <label class="mt-4 block text-sm"><span class="mb-1 block">${t('Your name')}</span><input class="field" name="statement" autocomplete="name" maxlength="${MAX_NAME}" data-act="name" ${sending ? 'disabled' : ''} /></label>
        <dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt class="text-mist">${t('You give back')}</dt><dd><span class="amount">${icons.diamonds}${fmt(n)}</span></dd>
          <dt class="text-mist">${t('You get back')}</dt><dd>${p.test ? t('Nothing. This was a test purchase and no money was taken.') : `<b>${euros(shareOf(p.cents, n, p.diamonds))}</b>${t(', to the card or account you paid with')}`}</dd>
          ${to ? `<dt class="text-mist">${t('Confirmation')}</dt><dd>${t('By email to {0}', `<span class="wrap-anywhere">${esc(to)}</span>`)}</dd>` : ''}
        </dl>
        <p class="mt-3 min-h-5 text-sm text-[#ffb3a6]" role="alert">${esc(this.error)}</p>
        <button class="btn btn-gold mt-1 w-full" data-act="confirm" ${sending ? 'disabled' : ''}>${t(sending ? 'Sending…' : 'Confirm withdrawal')}</button>
        <button class="btn btn-quiet mt-1 w-full" data-act="cancel" ${sending ? 'disabled' : ''}>${t('Keep my diamonds')}</button>
        ${past}
      </div>`;
  }

  private help(): string {
    return `<p class="mt-3 text-sm text-mist">${t('If something is wrong with a purchase, write to {0}.', `<a class="underline" href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`)}</p>`;
  }

  private outcome(p: Purchase): string {
    if (!p.withdrawn) return t('All its diamonds have been spent, so there is nothing to refund.');
    const { at, diamonds, cents } = p.withdrawn;
    return p.test ? t('Withdrawn on {0}: {1} diamonds returned.', day(at), fmt(diamonds)) : cents === null ? t('Withdrawn on {0}: {1} diamonds returned, refund on its way.', day(at), fmt(diamonds))
      : t('Withdrawn on {0}: {1} diamonds returned, {2} refunded.', day(at), fmt(diamonds), euros(cents));
  }

  private done(p: Purchase): string {
    const { diamonds, cents } = p.withdrawn!;
    const to = confirmTo(this.user, p.test, this.mail);
    return `<h3 class="font-display text-2xl">${t('Your withdrawal is confirmed')}</h3>
      <p class="mt-2">${t('{0} diamonds have left your city.', fmt(diamonds))}</p>
      <p class="mt-2">${p.test ? t('This was a test purchase, so there is no money to return.')
    : cents === null ? t('Your refund is on its way to the card or account you paid with. Banks usually need 5 to 10 business days.')
      : t('{0} is on its way back to the card or account you paid with. Banks usually need 5 to 10 business days.', euros(cents))}</p>
      ${to ? `<p class="mt-2">${t('A confirmation goes to {0}.', `<span class="wrap-anywhere">${esc(to)}</span>`)}</p>` : ''}`;
  }
}
