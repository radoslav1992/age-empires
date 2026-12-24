export interface User { id: string; name: string; email: string | null; guest: boolean }

/** Implement this with Supabase Auth (or any backend) and pass it in from main.ts. */
export interface AuthService {
  current(): Promise<User>;
  register(name: string, email: string, password: string): Promise<User>;
  signIn(email: string, password: string): Promise<User>;
  signOut(): Promise<User>;
}

/** Message is safe to show to the player. */
export class AuthError extends Error {}

export const GUEST: User = { id: 'guest', name: 'Guest', email: null, guest: true };

interface Account { id: string; name: string; email: string; salt: string; hash: string }

const ACCOUNTS = 'aoe.accounts';
const SESSION = 'aoe.session';

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function derive(password: string, salt: string): Promise<string> {
  // crypto.subtle only exists on https and localhost.
  if (!crypto.subtle) throw new AuthError('Accounts need a secure (https) connection. You can keep playing as a guest.');
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 150_000 }, key, 256));
}

/** Device-only accounts, so the full flow works before a backend exists. */
export class LocalAuthService implements AuthService {
  async current(): Promise<User> {
    const id = localStorage.getItem(SESSION);
    const a = this.accounts().find((x) => x.id === id);
    return a ? this.toUser(a) : GUEST;
  }

  async register(name: string, email: string, password: string): Promise<User> {
    name = name.trim();
    email = email.trim().toLowerCase();
    if (name.length < 2) throw new AuthError('Enter a ruler name with at least 2 characters.');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new AuthError('Enter a valid email address.');
    if (password.length < 8) throw new AuthError('Use a password with at least 8 characters.');
    const all = this.accounts();
    if (all.some((a) => a.email === email)) throw new AuthError('That email already has an account. Sign in instead.');
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const account: Account = { id: `u_${hex(crypto.getRandomValues(new Uint8Array(8)))}`, name, email, salt, hash: await derive(password, salt) };
    localStorage.setItem(ACCOUNTS, JSON.stringify([...all, account]));
    localStorage.setItem(SESSION, account.id);
    return this.toUser(account);
  }

  async signIn(email: string, password: string): Promise<User> {
    const a = this.accounts().find((x) => x.email === email.trim().toLowerCase());
    if (!a || (await derive(password, a.salt)) !== a.hash) throw new AuthError('Email and password do not match an account on this device.');
    localStorage.setItem(SESSION, a.id);
    return this.toUser(a);
  }

  async signOut(): Promise<User> {
    localStorage.removeItem(SESSION);
    return GUEST;
  }

  private accounts(): Account[] {
    try { return JSON.parse(localStorage.getItem(ACCOUNTS) ?? '[]') as Account[]; } catch { return []; }
  }

  private toUser(a: Account): User { return { id: a.id, name: a.name, email: a.email, guest: false }; }
}
