import type { Engine } from '../game/Engine';
import type { Game } from '../game/Game';
import { api } from '../services/api';
import { INVITE_DIAMONDS, INVITE_LIMIT, type ShareReply } from '../services/share';
import type { User } from '../services/user';
import { esc, onAct } from './dom';
import { icons } from './icons';
import { Modal } from './Modal';
import { postcard, toJpeg } from './postcard';

/** Takes a picture of the city and manages the link that lets friends look around it. */
export class ShareModal extends Modal {
  private picture: File | null = null;
  private preview = '';
  private share: ShareReply | null = null;
  private failed = false;

  constructor(parent: HTMLElement, private game: Game, private engine: Engine, private user: User) {
    super(parent, 'Share your city', 'max-w-xl');
    onAct(this.body, (act) => {
      if (act === 'on' || act === 'off') void this.load(act === 'on');
      if (act === 'retry') void this.load();
      if (act === 'copy') void this.copy();
      if (act === 'send') void this.send();
      if (act === 'save') this.save();
    });
  }

  private get title(): string { return this.user.guest ? 'My city' : `${this.user.name}’s city`; }
  private get url(): string { return this.share?.code ? `${location.origin}/c/${this.share.code}` : location.origin; }

  override open(): void {
    const card = postcard(this.engine, this.title, this.game.state.era);
    this.preview = card.toDataURL('image/jpeg', 0.85);
    this.picture = null;
    void toJpeg(card).then((b) => { this.picture = new File([b], 'my-city.jpg', { type: 'image/jpeg' }); });
    super.open();
    this.render();
    void this.load();
  }

  /** Reads the link's state, or turns it on or off first. */
  private async load(on?: boolean): Promise<void> {
    this.failed = false;
    try {
      this.share = await api<ShareReply>('share', { on });
      this.render();
      if (on) void this.copy();
    } catch (err) {
      this.failed = !this.share;
      this.render();
      if (this.share) this.game.bus.emit('toast', { text: (err as Error).message, tone: 'bad' });
    }
  }

  private async copy(): Promise<void> {
    const field = this.body.querySelector<HTMLInputElement>('[data-link]');
    try {
      await navigator.clipboard.writeText(this.url);
      this.game.bus.emit('toast', { text: 'Link copied', tone: 'good' });
    } catch {
      // Some browsers only allow this right after a press. The selected text can still be copied by hand.
      field?.select();
    }
  }

  private save(): void {
    if (!this.picture) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(this.picture);
    a.download = this.picture.name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }

  private async send(): Promise<void> {
    const data: ShareData = { title: this.title, text: 'Come and see my city', url: this.url };
    if (this.picture && navigator.canShare?.({ files: [this.picture] })) data.files = [this.picture];
    try {
      await navigator.share(data);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') this.game.bus.emit('toast', { text: 'Sharing did not work. Copy the link instead', tone: 'bad' });
    }
  }

  private render(): void {
    const { share } = this;
    const link = !share ? (this.failed ? '<p class="text-sm">The link could not be loaded.</p><button class="btn mt-2 w-full" data-act="retry">Try again</button>' : '<p class="text-sm text-mist">Loading your link…</p>')
      : share.code ? `
        <label class="block text-sm"><span class="mb-1 block">Link to your city</span><span class="flex gap-2"><input class="field min-w-0 grow" data-link readonly value="${esc(this.url)}" /><button class="btn" data-act="copy">Copy</button></span></label>
        <button class="btn btn-quiet mt-1 px-0 text-sm text-mist underline" data-act="off">Stop sharing this link</button>`
      : `<p class="text-sm">Friends with a link can look around your city${this.user.guest ? '' : ` and see your name, ${esc(this.user.name)}`}. They can also become your friend and help your city once a day. They cannot change anything.</p>
        <button class="btn btn-gold mt-3 w-full" data-act="on">Create a link</button>`;
    const count = share?.friends ? ` ${share.friends} of ${INVITE_LIMIT} so far.` : '';
    this.paint(`
      <img src="${this.preview}" alt="A picture of your city" class="mx-auto max-h-[42vh] rounded-lg short:max-h-[50vh]" />
      <div class="mt-3 flex gap-2">
        ${'share' in navigator ? '<button class="btn grow" data-act="send">Send picture</button>' : ''}
        <button class="btn grow" data-act="save">Save picture</button>
      </div>
      <div class="mt-4 border-t border-seam pt-4">${link}</div>
      <p class="mt-3 flex items-start gap-2 text-sm text-mist"><span class="text-lg leading-none">${icons.diamonds}</span><span>A friend who starts a city from your link gets ${INVITE_DIAMONDS} extra diamonds. You get ${INVITE_DIAMONDS} when they reach the Bronze Age, for up to ${INVITE_LIMIT} friends.${count}</span></p>`);
  }
}
