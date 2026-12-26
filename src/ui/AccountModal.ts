import { ERAS, PROVINCES, TECHS } from '../game/data';
import type { Game } from '../game/Game';
import { ApiError } from '../services/api';
import { SUPPORT_EMAIL } from '../services/contact';
import { canInstall, install } from '../services/install';
import type { User } from '../services/user';
import { esc, onAct } from './dom';
import { Modal } from './Modal';
import { WITHDRAW_LABEL } from './WithdrawView';

export interface AccountHooks {
  register(name: string, email: string, password: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  forgot(email: string): Promise<void>;
  resend(): Promise<void>;
  reset(token: string, password: string): Promise<void>;
  changeEmail(email: string, password: string): Promise<void>;
  deleteAccount(password: string): Promise<void>;
}

type Mode = 'register' | 'signin' | 'forgot' | 'sent' | 'reset' | 'email' | 'delete';

export class AccountModal extends Modal {
  private mode: Mode = 'register';
  private email = '';
  private resetToken = '';

  /** `mail` is false until the server can send email, which hides everything that needs it. */
  constructor(parent: HTMLElement, private game: Game, private user: User, private mail: boolean, private hooks: AccountHooks, withdraw: () => void) {
    super(parent, 'Account', 'max-w-md');
    onAct(this.body, (act, arg) => {
      if (act === 'mode') {
        this.email = this.body.querySelector<HTMLInputElement>('[name=email]')?.value ?? this.email;
        this.mode = arg as Mode;
        this.render();
      }
      if (act === 'signout') this.hooks.signOut().catch(() => game.bus.emit('toast', { text: 'You are still signed in. Check your connection and try again', tone: 'bad' }));
      if (act === 'resend') void this.resend();
      if (act === 'withdraw') withdraw();
      if (act === 'install') void install().then(() => this.render());
    });
    this.body.addEventListener('submit', (e) => { e.preventDefault(); void this.submit(e.target as HTMLFormElement); });
  }

  override open(): void {
    super.open();
    if (this.mode !== 'register' && this.mode !== 'reset') this.mode = 'signin';
    this.render();
  }

  openReset(token: string): void {
    this.resetToken = token;
    this.mode = 'reset';
    this.open();
  }

  private async resend(): Promise<void> {
    const button = this.body.querySelector<HTMLButtonElement>('[data-act=resend]')!;
    button.disabled = true;
    try {
      await this.hooks.resend();
      button.textContent = 'Email sent. Check your inbox';
    } catch (err) {
      this.game.bus.emit('toast', { text: (err as Error).message, tone: 'bad' });
      button.disabled = false;
    }
  }

  private async submit(form: HTMLFormElement): Promise<void> {
    const f = new FormData(form);
    const get = (k: string) => String(f.get(k) ?? '');
    const button = form.querySelector<HTMLButtonElement>('[data-submit]')!;
    const error = form.querySelector<HTMLElement>('[data-error]')!;
    error.textContent = '';
    button.disabled = true;
    try {
      if (this.mode === 'register') await this.hooks.register(get('name'), get('email'), get('password'));
      else if (this.mode === 'signin') await this.hooks.signIn(get('email'), get('password'));
      else if (this.mode === 'email') await this.hooks.changeEmail(get('email'), get('password'));
      else if (this.mode === 'delete') await this.hooks.deleteAccount(get('password'));
      else if (this.mode === 'reset') await this.hooks.reset(this.resetToken, get('password'));
      else {
        this.email = get('email');
        await this.hooks.forgot(this.email);
        this.mode = 'sent';
        this.render();
      }
    } catch (err) {
      error.textContent = err instanceof ApiError ? err.message : 'That did not work. Check your connection and try again.';
      button.disabled = false;
    }
  }

  private render(): void {
    const s = this.game.state;
    const city = `<dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
      <dt class="text-mist">Era</dt><dd>${ERAS[s.era].name}</dd>
      <dt class="text-mist">Technologies</dt><dd>${Object.values(s.techs).filter((t) => t.done).length} of ${TECHS.length}</dd>
      <dt class="text-mist">Sectors</dt><dd>${s.conquered.length} of ${PROVINCES.length}</dd></dl>`;
    const field = (id: string, label: string, type: string, auto: string, value = '') => `<label class="mt-3 block text-sm"><span class="mb-1 block">${label}</span><input class="field" name="${id}" type="${type}" autocomplete="${auto}" value="${esc(value)}" required /></label>`;
    const send = (label: string, look = 'btn-gold') => `<p class="mt-2 min-h-5 text-sm text-[#ffb3a6]" data-error role="alert"></p><button class="btn ${look} mt-1 w-full" data-submit>${label}</button>`;
    const link = (path: string, text: string) => `<a class="underline" href="/${path}" target="_blank">${text}</a>`;
    const foot = `${canInstall() ? '<button type="button" class="btn mt-4 w-full" data-act="install">Install the game on this device</button>' : ''}<p class="mt-4 text-sm text-mist">Need help? Write to <a class="underline" href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p><p class="mt-1 text-sm text-mist">${link('privacy', 'Privacy')} and ${link('terms', 'terms')}</p><p class="mt-1 text-sm text-mist">Bought diamonds? <button type="button" class="underline" data-act="withdraw">${WITHDRAW_LABEL}</button></p>`;
    const back = '<button type="button" class="btn btn-quiet mt-2 w-full" data-act="mode" data-arg="signin">Back to sign in</button>';
    if (this.mode === 'reset') {
      this.body.innerHTML = `<h3 class="font-display text-xl">Choose a new password</h3><p class="mt-1 text-sm text-mist">This signs out your other devices and opens your city here.</p>
        <form novalidate>${field('password', 'New password', 'password', 'new-password')}${send('Save password')}${this.user.guest ? back : '<button type="button" class="btn btn-quiet mt-2 w-full" data-act="mode" data-arg="signin">Keep my password</button>'}</form>`;
      return;
    }
    const cancel = '<button type="button" class="btn btn-quiet mt-2 w-full" data-act="mode" data-arg="signin">Cancel</button>';
    if (!this.user.guest && this.mode === 'email') {
      this.body.innerHTML = `<h3 class="font-display text-xl">Change your email</h3><p class="mt-1 text-sm text-mist">You sign in with this address. It is now ${esc(this.user.email ?? '')}.</p>
        <form novalidate>${field('email', 'New email', 'email', 'email')}${field('password', 'Current password', 'password', 'current-password')}${send('Change email')}${cancel}</form>`;
      return;
    }
    if (!this.user.guest && this.mode === 'delete') {
      this.body.innerHTML = `<h3 class="font-display text-xl">Delete your account</h3><p class="mt-1 text-sm">This removes your account, your city and any diamonds in it, on every device. It cannot be undone.</p>
        <form novalidate>${field('password', 'Current password', 'password', 'current-password')}${send('Delete account and city', 'btn-red')}${cancel}</form>`;
      return;
    }
    if (!this.user.guest) {
      this.body.innerHTML = `<p class="font-display text-xl">${esc(this.user.name)}</p><p class="text-sm text-mist">${esc(this.user.email ?? '')}</p>
        ${this.mail && !this.user.verified ? '<div class="mt-3 rounded-lg bg-abyss px-3 py-2.5 text-sm"><p>This email is not confirmed yet. Open the link in the confirmation email, or send a new one.</p><button class="btn mt-2 w-full" data-act="resend">Send confirmation email</button></div>' : ''}${city}
        <p class="mt-4 text-sm text-mist">Your city saves automatically. Sign in on any device to continue.</p><button class="btn mt-4 w-full" data-act="signout">Sign out</button>
        <div class="mt-2 flex gap-2"><button class="btn btn-quiet grow px-2 text-sm" data-act="mode" data-arg="email">Change email</button><button class="btn btn-quiet grow px-2 text-sm" data-act="mode" data-arg="delete">Delete account</button></div>${foot}`;
      return;
    }
    if (this.mode === 'forgot') {
      this.body.innerHTML = `<h3 class="font-display text-xl">Forgot your password?</h3><p class="mt-1 text-sm text-mist">Enter your account’s email and we will send a link to choose a new one.</p>
        <form novalidate>${field('email', 'Email', 'email', 'email', this.email)}${send('Send link')}${back}</form>`;
      return;
    }
    if (this.mode === 'sent') {
      this.body.innerHTML = `<h3 class="font-display text-xl">Check your inbox</h3><p class="mt-1 text-sm text-mist">If ${esc(this.email)} has an account, a link is on its way. It works for 1 hour. Look in your spam folder if it does not arrive.</p>${back}`;
      return;
    }
    const reg = this.mode === 'register';
    this.body.innerHTML = `
      <p class="text-sm">You are playing as a guest.</p>${city}
      <div class="mt-4 flex border-b border-seam" role="tablist">
        <button class="tab" role="tab" data-act="mode" data-arg="register" aria-selected="${reg}">Create account</button>
        <button class="tab" role="tab" data-act="mode" data-arg="signin" aria-selected="${!reg}">Sign in</button>
      </div>
      <form novalidate>
        ${reg ? field('name', 'Ruler name', 'text', 'nickname') : ''}${field('email', 'Email', 'email', 'email', this.email)}${field('password', 'Password', 'password', reg ? 'new-password' : 'current-password')}
        ${send(reg ? 'Create account' : 'Sign in')}
        ${!reg && this.mail ? '<button type="button" class="btn btn-quiet mt-1 w-full" data-act="mode" data-arg="forgot">Forgot your password?</button>' : ''}
        <p class="mt-3 text-sm text-mist">${reg ? 'This city moves to your new account.' : 'Signing in opens that account’s city. Your guest city stays in this browser for when you sign out.'} Guest cities are removed after 90 days without a visit.${reg ? ` By creating an account you accept the ${link('terms', 'terms')}.` : ''}</p>
      </form>${foot}`;
  }
}
