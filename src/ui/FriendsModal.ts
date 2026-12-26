import { buildingThumb } from '../assets/thumbnails';
import type { AudioEngine } from '../audio/AudioEngine';
import { ERAS } from '../game/data';
import type { Game } from '../game/Game';
import { cityScore, POINTS } from '../game/score';
import type { Era } from '../game/types';
import { api } from '../services/api';
import type { CityLink } from '../services/CityLink';
import { helpReward, type Friend, type FriendsReply, type HelpReply, type RankingReply } from '../services/friends';
import type { User } from '../services/user';
import { esc, fmt, onAct } from './dom';
import { icons } from './icons';
import { Modal } from './Modal';

type Tab = 'friends' | 'world';

/** Friends to visit and help, how the cities compare, and the world ranking for those who join it. */
export class FriendsModal extends Modal {
  private tab: Tab = 'friends';
  private list: Friend[] | null = null;
  private world: RankingReply | null = null;
  private error = '';
  private busy = false;

  constructor(parent: HTMLElement, private game: Game, private link: CityLink, private user: User, private audio: AudioEngine,
    private hooks: { share(): void; account(): void; waiting(n: number): void }) {
    super(parent, 'Friends', 'max-w-xl');
    onAct(this.body, (act, arg) => {
      if (act === 'tab') { this.tab = arg as Tab; audio.play('click'); void this.load(); }
      if (act === 'retry') void this.load();
      if (act === 'help') void this.help(arg);
      if (act === 'join') void this.load(!this.world?.on);
      if (act === 'share') { this.close(); hooks.share(); }
      if (act === 'account') { this.close(); hooks.account(); }
    });
  }

  override open(): void {
    super.open();
    void this.load();
  }

  /** Shows what is known, then asks the server. `on` joins or leaves the world ranking first. */
  private async load(on?: boolean): Promise<void> {
    const { tab } = this;
    this.error = '';
    this.render();
    try {
      if (tab === 'friends') this.list = (await api<FriendsReply>('friends')).friends;
      else {
        // The ranking counts what the server knows, so anything just built goes first.
        this.link.flush();
        this.world = await api<RankingReply>('ranking', { on });
      }
    } catch (err) {
      this.error = (err as Error).message;
    }
    if (tab === 'friends') this.count();
    this.render();
  }

  private count(): void { if (this.list) this.hooks.waiting(this.list.filter((f) => !f.helped).length); }

  private async help(id: string): Promise<void> {
    const friend = this.list?.find((f) => f.id === id);
    if (!friend || this.busy) return;
    this.busy = true;
    this.render();
    try {
      const { reward } = await this.link.call<HelpReply>('help', { friend: id });
      friend.helped = true;
      this.audio.play('shower');
      this.game.bus.emit('toast', { text: `You helped ${friend.name ?? 'your friend'} and earned ${fmt(reward.coins)} gold and ${fmt(reward.supplies)} supplies`, tone: 'good' });
    } catch (err) {
      this.audio.play('error');
      this.game.bus.emit('toast', { text: (err as Error).message, tone: 'bad' });
      void this.load();
    }
    this.busy = false;
    this.count();
    this.render();
  }

  // --- Drawing ------------------------------------------------------------------------

  private row(place: number, name: string, era: Era, score: number, me: boolean, extra = '', actions = ''): string {
    return `<li class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-3 py-2 ${me ? 'bg-tile' : 'bg-abyss/35'}" ${me ? 'aria-current="true"' : ''}>
      <span class="w-6 shrink-0 text-right font-semibold tabular-nums ${place < 4 ? 'text-gilt' : 'text-mist'}">${place}</span>
      <img src="${buildingThumb('townhall', era)}" alt="" class="niche h-11 w-11" />
      <span class="min-w-0 grow basis-24 leading-tight"><b class="block truncate">${esc(name)}${extra}</b><span class="text-sm text-mist">${ERAS[era].name}, ${fmt(score)} points</span></span>${actions}</li>`;
  }

  private friends(): string {
    if (!this.list) return this.error ? '' : '<p class="text-sm text-mist">Looking for your friends…</p>';
    const { state } = this.game, reward = helpReward(state.era);
    const all = [...this.list.map((f) => ({ ...f, me: false })), { id: '', name: 'You', era: state.era, score: cityScore(state), helped: true, fresh: false, me: true }].sort((a, b) => b.score - a.score);
    const rows = all.map((f, i) => this.row(i + 1, f.name ?? 'A guest', f.era, f.score, f.me, f.fresh ? ' <span class="ml-1 rounded bg-gilt px-1.5 text-xs text-[#2a1b06]">New</span>' : '', f.me ? '' : `
      <span class="flex gap-2 max-sm:basis-full max-sm:pl-9"><a class="btn px-3.5 max-sm:grow" href="/f/${f.id}">Visit</a>
      ${f.helped ? '<span class="flex min-h-11 items-center justify-center px-2 text-sm text-mist max-sm:grow sm:w-22">Helped today</span>' : `<button class="btn btn-gold px-3.5 max-sm:grow sm:w-22" data-act="help" data-arg="${f.id}" ${this.busy ? 'disabled' : ''}>Help</button>`}</span>`)).join('');
    return `
      ${this.list.length ? `<p class="mb-3 text-sm">Help each friend once a day. You earn ${fmt(reward.coins)} gold and ${fmt(reward.supplies)} supplies, and their city gets a gift too.</p>`
    : '<p class="mb-3">Nobody here yet. Send a friend the link to your city. When they start their own from it, or add you while visiting, you become friends and can help each other every day.</p>'}
      ${this.list.length ? `<ol class="space-y-1.5">${rows}</ol>` : ''}
      <button class="btn ${this.list.length ? 'mt-4' : 'btn-gold'} w-full" data-act="share">Invite a friend</button>`;
  }

  private ranking(): string {
    const { world } = this;
    if (!world) return this.error ? '' : '<p class="text-sm text-mist">Loading the ranking…</p>';
    const join = this.user.guest
      ? '<p class="text-sm">With an account, your city can appear here under your ruler name.</p><button class="btn mt-2 w-full" data-act="account">Create an account</button>'
      : `<button class="flex min-h-11 w-full items-center justify-between gap-4 text-left font-semibold" role="switch" aria-checked="${world.on}" data-act="join">Show my city in the world ranking<i class="switch"></i></button>
        <p class="text-sm text-mist">Every player can then see your name, ${esc(this.user.name)}, with your age and points. ${world.on ? `You are number ${fmt(world.rank!)}.` : 'Nobody can visit you without a link.'}</p>`;
    const rows = world.top.map((r, i) => this.row(i + 1, r.name, r.era, r.score, r.me)).join('');
    return `<div class="mb-4">${join}</div>${rows ? `<ol class="space-y-1.5">${rows}</ol>` : '<p class="text-sm text-mist">Nobody has joined yet.</p>'}`;
  }

  render(): void {
    if (!this.isOpen) return;
    const tab = (id: Tab, label: string) => `<button class="tab" role="tab" data-act="tab" data-arg="${id}" aria-selected="${id === this.tab}">${label}</button>`;
    this.paint(`
      <div class="mb-4 flex" role="tablist">${tab('friends', 'Your friends')}${tab('world', 'World ranking')}</div>
      ${this.error ? `<p class="text-sm text-[#ffb3a6]">${esc(this.error)}</p><button class="btn my-2 w-full" data-act="retry">Try again</button>` : ''}
      ${this.tab === 'friends' ? this.friends() : this.ranking()}
      <p class="mt-4 flex items-start gap-2 text-sm text-mist"><span class="text-lg leading-none">${icons.flag}</span><span>A resident counts 1 point, a technology ${POINTS.tech}, a sector ${POINTS.sector}, each level of a wonder ${POINTS.wonder}, and each berth in the harbour ${POINTS.harbour}.</span></p>`);
  }
}
