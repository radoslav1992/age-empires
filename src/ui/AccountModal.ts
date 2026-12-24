import { ERAS, PROVINCES, TECHS } from '../game/data';
import type { Game } from '../game/Game';
import { ApiError } from '../services/api';
import type { User } from '../services/user';
import { esc, onAct } from './dom';
import { Modal } from './Modal';

export interface AccountHooks {
  register(name: string, email: string, password: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  forgot(email: string): Promise<void>;
  resend(): Promise<void>;
  reset(token: string, password: string): Promise<void>;
}

type Mode = 'register' | 'signin' | 'forgot' | 'sent' | 'reset';

export class AccountModal extends Modal {
  private mode: Mode = 'register';
  private email = '';
  private resetToken = '';

  /** `mail` is false until the server can send email, which hides everything that needs it. */
  constructor(parent: HTMLElement, private game: Game, private user: User, private mail: boolean, private hooks: AccountHooks) {
    super(parent, 'Account', 'max-w-md');
    onAct(this.body, (act, arg) => {
      if (act === 'mode') {
        this.email = this.body.querySelector<HTMLInputElement>('[name=email]')?.value ?? this.email;
        this.mode = arg as Mode;
        this.render();
      }
      if (act === 'signout') this.hooks.signOut().catch(() => game.bus.emit('toast', { text: 'You are still signed in. Check your connection and try again', tone: 'bad' }));
      if (act === 'resend') void this.resend();
    });
    this.body.addEventListener('submit', (e) => { e.preventDefault(); void this.submit(e.target as HTMLFormElement); });
  }

  override open(): void {
    super.open();
    if (this.mode === 'sent' || this.mode === 'forgot') this.mode = 'signin';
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
    const button = form.querySelector<HTMLButtonElement>('.btn-gold')!;
    const error = form.querySelector<HTMLElement>('[data-error]')!;
    error.textContent = '';
    button.disabled = true;
    try {
      if (this.mode === 'register') await this.hooks.register(get('name'), get('email'), get('password'));
      else if (this.mode === 'signin') await this.hooks.signIn(get('email'), get('password'));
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
    const send = (label: string) => `<p class="mt-2 min-h-5 text-sm text-[#ffb3a6]" data-error role="alert"></p><button class="btn btn-gold mt-1 w-full">${label}</button>`;
    const back = '<button type="button" class="btn btn-quiet mt-2 w-full" data-act="mode" data-arg="signin">Back to sign in</button>';
    if (this.mode === 'reset') {
      this.body.innerHTML = `<h3 class="font-display text-xl">Choose a new password</h3><p class="mt-1 text-sm text-mist">This signs out your other devices and opens your city here.</p>
        <form novalidate>${field('password', 'New password', 'password', 'new-password')}${send('Save password')}${this.user.guest ? back : '<button type="button" class="btn btn-quiet mt-2 w-full" data-act="mode" data-arg="signin">Keep my password</button>'}</form>`;
      return;
    }
    if (!this.user.guest) {
      this.body.innerHTML = `<p class="font-display text-xl">${esc(this.user.name)}</p><p class="text-sm text-mist">${esc(this.user.email ?? '')}</p>
        ${this.mail && !this.user.verified ? '<div class="mt-3 rounded-lg bg-abyss px-3 py-2.5 text-sm"><p>This email is not confirmed yet. Open the link in the confirmation email, or send a new one.</p><button class="btn mt-2 w-full" data-act="resend">Send confirmation email</button></div>' : ''}${city}
        <p class="mt-4 text-sm text-mist">Your city saves automatically. Sign in on any device to continue.</p><button class="btn mt-4 w-full" data-act="signout">Sign out</button>`;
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
        <p class="mt-3 text-sm text-mist">${reg ? 'This city moves to your new account.' : 'Signing in opens that account’s city. Your guest city stays in this browser for when you sign out.'} Guest cities are removed after 90 days without a visit.</p>
      </form>`;
  }
}
