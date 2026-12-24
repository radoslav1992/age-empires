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
}

export class AccountModal extends Modal {
  private mode: 'register' | 'signin' = 'register';

  constructor(parent: HTMLElement, private game: Game, private user: User, private hooks: AccountHooks) {
    super(parent, 'Account', 'max-w-md');
    onAct(this.body, (act, arg) => {
      if (act === 'mode') { this.mode = arg as 'register' | 'signin'; this.render(); }
      if (act === 'signout') this.hooks.signOut().catch(() => game.bus.emit('toast', { text: 'You are still signed in. Check your connection and try again', tone: 'bad' }));
    });
    this.body.addEventListener('submit', (e) => { e.preventDefault(); void this.submit(e.target as HTMLFormElement); });
  }

  override open(): void { super.open(); this.render(); }

  private async submit(form: HTMLFormElement): Promise<void> {
    const f = new FormData(form);
    const get = (k: string) => String(f.get(k) ?? '');
    const button = form.querySelector('button')!;
    const error = form.querySelector<HTMLElement>('[data-error]')!;
    error.textContent = '';
    button.disabled = true;
    try {
      if (this.mode === 'register') await this.hooks.register(get('name'), get('email'), get('password'));
      else await this.hooks.signIn(get('email'), get('password'));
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
    if (!this.user.guest) {
      this.body.innerHTML = `<p class="font-display text-xl">${esc(this.user.name)}</p><p class="text-sm text-mist">${esc(this.user.email ?? '')}</p>${city}
        <p class="mt-4 text-sm text-mist">Your city saves automatically. Sign in on any device to continue.</p><button class="btn mt-4 w-full" data-act="signout">Sign out</button>`;
      return;
    }
    const reg = this.mode === 'register';
    const field = (id: string, label: string, type: string, auto: string) => `<label class="mt-3 block text-sm"><span class="mb-1 block">${label}</span><input class="field" name="${id}" type="${type}" autocomplete="${auto}" required /></label>`;
    this.body.innerHTML = `
      <p class="text-sm">You are playing as a guest.</p>${city}
      <div class="mt-4 flex border-b border-seam" role="tablist">
        <button class="tab" role="tab" data-act="mode" data-arg="register" aria-selected="${reg}">Create account</button>
        <button class="tab" role="tab" data-act="mode" data-arg="signin" aria-selected="${!reg}">Sign in</button>
      </div>
      <form novalidate>
        ${reg ? field('name', 'Ruler name', 'text', 'nickname') : ''}${field('email', 'Email', 'email', 'email')}${field('password', 'Password', 'password', reg ? 'new-password' : 'current-password')}
        <p class="mt-2 min-h-5 text-sm text-[#ffb3a6]" data-error role="alert"></p>
        <button class="btn btn-gold mt-1 w-full">${reg ? 'Create account' : 'Sign in'}</button>
        <p class="mt-3 text-sm text-mist">${reg ? 'This city moves to your new account.' : 'Signing in opens that account’s city. Your guest city stays in this browser for when you sign out.'}</p>
      </form>`;
  }
}
