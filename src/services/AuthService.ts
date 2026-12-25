import { api } from './api';
import type { CityLink } from './CityLink';

/** Accounts live on the server. Each call sends waiting moves first, then reloads into the right city. */
export class AuthService {
  constructor(private link: CityLink) {}

  register(name: string, email: string, password: string): Promise<void> { return this.switchCity('register', { name, email, password }); }
  signIn(email: string, password: string): Promise<void> { return this.switchCity('signin', { email, password }); }
  /** Uses the link from a password email. */
  reset(token: string, password: string): Promise<void> { return this.switchCity('reset', { token, password }); }
  signOut(): Promise<void> { return this.switchCity('signout', {}); }

  /** Reloads too, so the page never shows the old address. */
  changeEmail(email: string, password: string): Promise<void> { return this.switchCity('email', { email, password }); }
  deleteAccount(password: string): Promise<void> { return this.switchCity('delete', { password }); }

  async forgot(email: string): Promise<void> { await api('forgot', { email }); }
  async resend(): Promise<void> { await api('resend'); }

  private async switchCity(path: string, body: object): Promise<void> {
    await this.link.close();
    try {
      await api(path, body);
    } catch (err) {
      this.link.reopen();
      throw err;
    }
    location.reload();
  }
}
