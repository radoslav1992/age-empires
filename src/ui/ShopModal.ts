import { buildingThumb, packThumb } from '../assets/thumbnails';
import type { AudioEngine } from '../audio/AudioEngine';
import { BUILDING_LIST, PREMIUM_PLOT_COST, THEMES } from '../game/data';
import type { Game } from '../game/Game';
import { ApiError } from '../services/api';
import { euros, PACKS, WITHDRAW_DAYS, type DiamondPack } from '../services/packs';
import type { StoreService } from '../services/StoreService';
import type { User } from '../services/user';
import { costHtml, fmt, onAct } from './dom';
import { icons } from './icons';
import { Modal } from './Modal';
import { WITHDRAW_LABEL, WithdrawView } from './WithdrawView';

const TABS = [['diamonds', 'Diamonds'], ['buildings', 'Golden buildings'], ['themes', 'Themes'], ['land', 'Land']];

export class ShopModal extends Modal {
  private tab = 'diamonds';
  private checkout: { pack: DiamondPack; step: 'review' | 'paying' | 'done' } | null = null;
  private withdrawal: WithdrawView | null = null;

  constructor(parent: HTMLElement, private game: Game, private store: StoreService, private audio: AudioEngine, private user: User, private mail: boolean, hooks: { build(id: string): void; land(): void; account(): void }) {
    super(parent, 'Shop', 'max-w-3xl');
    onAct(this.body, (act, arg) => {
      if (act === 'tab') { this.tab = arg; audio.play('click'); }
      else if (act === 'pack') { this.checkout = { pack: PACKS.find((p) => p.id === arg)!, step: 'review' }; audio.play('click'); }
      else if (act === 'pay') return void this.pay();
      else if (act === 'cancel') this.checkout = this.withdrawal = null;
      else if (act === 'withdraw') return this.withdraw();
      else if (act === 'reload') return void this.withdrawal?.load();
      else if (act === 'purchase') this.withdrawal?.pick(arg);
      else if (act === 'confirm') return void this.withdrawal?.confirm().then((ok) => audio.play(ok ? 'done' : 'error'));
      else if (act === 'build') { this.close(); hooks.build(arg); return; }
      else if (act === 'land') { this.close(); hooks.land(); return; }
      else if (act === 'account') { this.close(); hooks.account(); return; }
      else if (act === 'theme') audio.play(game.dispatch({ t: 'theme', id: arg }) ? 'done' : 'error');
      this.render();
    });
    this.body.addEventListener('input', (e) => { if (this.withdrawal) this.withdrawal.name = (e.target as HTMLInputElement).value; });
  }

  override open(tab?: string): void {
    super.open();
    if (tab) this.tab = tab;
    if (this.checkout?.step !== 'paying') this.checkout = null;
    if (!this.withdrawal?.busy) this.withdrawal = null;
    this.render();
  }

  /** Opens the shop where a purchase can be withdrawn from. */
  openWithdrawal(): void { this.open('diamonds'); this.withdraw(); }

  private withdraw(): void {
    this.withdrawal ??= new WithdrawView(this.store, this.user, this.mail, () => this.game.state.diamonds, () => this.render());
    this.body.scrollTop = 0;
    this.render();
  }

  private async pay(): Promise<void> {
    if (this.checkout?.step !== 'review') return;
    const c = this.checkout;
    c.step = 'paying';
    this.render();
    try {
      if (!(await this.store.purchase(c.pack))) return;
      this.audio.play('shower');
      c.step = 'done';
    } catch (err) {
      this.audio.play('error');
      this.game.bus.emit('toast', { text: err instanceof ApiError ? err.message : 'The payment did not go through', tone: 'bad' });
      c.step = 'review';
    }
    this.render();
  }

  render(): void {
    if (!this.isOpen) return;
    this.setTitle(this.withdrawal ? 'Withdraw from a purchase' : 'Shop');
    if (this.withdrawal) {
      this.paint(this.withdrawal.html());
      // Kept out of the markup, which would otherwise be painted again with every letter.
      const name = this.body.querySelector<HTMLInputElement>('[name=statement]');
      if (name && name.value !== this.withdrawal.name) name.value = this.withdrawal.name;
      return;
    }
    if (this.checkout) { this.paint(this.checkoutHtml()); return; }
    const s = this.game.state;
    const tabs = TABS.map(([id, label]) => `<button class="tab" role="tab" data-act="tab" data-arg="${id}" aria-selected="${id === this.tab}">${label}</button>`).join('');
    let body = '';
    if (this.tab === 'diamonds') {
      body = `<div class="grid gap-3 sm:grid-cols-3 short:grid-cols-3">${PACKS.map((p, i) => `
        <button class="btn flex-row gap-4 p-3 text-left sm:flex-col sm:gap-1 sm:text-center" data-act="pack" data-arg="${p.id}" ${this.store.mode === 'off' ? 'disabled' : ''}>
          <img src="${packThumb(i)}" alt="" class="h-20 w-20 sm:h-28 sm:w-28 short:h-16 short:w-16" />
          <span class="grow"><span class="block font-display text-lg">${p.name}</span><span class="amount text-xl">${icons.diamonds}${fmt(p.diamonds)}</span><span class="block text-sm font-normal text-mist">${p.note}</span></span>
          <span class="rounded-md bg-gilt px-4 py-1.5 text-abyss">${euros(p.cents)}</span>
        </button>`).join('')}</div>
        <p class="mt-3 text-sm text-mist">${this.store.mode === 'off' ? 'Diamond packs are not on sale right now. ' : ''}Diamonds finish work instantly, harvest the whole city, claim land and buy everything else in this shop.</p>
        <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-seam pt-4"><p class="grow text-sm">Changed your mind about a purchase? You have ${WITHDRAW_DAYS} days.</p><button class="btn w-full sm:w-auto" data-act="withdraw">${WITHDRAW_LABEL}</button></div>`;
    } else if (this.tab === 'buildings') {
      body = `<div class="grid gap-3 sm:grid-cols-2">${BUILDING_LIST.filter((d) => d.premium).map((d) => `
        <div class="flex gap-3 rounded-lg bg-tile p-3"><img src="${buildingThumb(d.id, s.era)}" alt="" class="h-24 w-24 shrink-0" />
          <div class="flex grow flex-col"><h3 class="font-display text-lg">${d.name}</h3><p class="text-sm text-mist">${d.blurb}</p>
          <p class="my-1.5 flex gap-3 text-sm">${d.population ? `<span class="amount">${icons.population}+${d.population}</span>` : ''}${d.coins ? `<span class="amount">${icons.coins}${d.coins.amount * (1 + s.era)} / 1m</span>` : ''}${d.happiness ? `<span class="amount">${icons.happy}+${d.happiness}</span>` : ''}</p>
          <button class="btn btn-gem mt-auto" data-act="build" data-arg="${d.id}" ${s.diamonds >= d.cost.diamonds! ? '' : 'disabled'}>Place ${costHtml(d.cost, s)}</button></div></div>`).join('')}</div>`;
    } else if (this.tab === 'themes') {
      body = `<div class="grid gap-3 sm:grid-cols-2">${THEMES.map((t) => {
        const owned = s.themes.owned.includes(t.id);
        const on = s.themes[t.slot] === t.id;
        const art = t.slot === 'townhall' ? `<img src="${buildingThumb('townhall', s.era, t.id)}" alt="" class="h-20 w-20 shrink-0" />`
          : `<svg viewBox="0 0 80 80" class="h-20 w-20 shrink-0" aria-hidden="true"><path d="M4 52l36-18 36 18-36 20z" fill="${t.id === 'autumn' ? '#d3b85a' : '#9ccb58'}"/><g fill="${t.id === 'autumn' ? '#d9772f' : '#5d9a3f'}"><circle cx="28" cy="38" r="12"/><circle cx="52" cy="44" r="10"/></g><circle cx="42" cy="26" r="11" fill="${t.id === 'autumn' ? '#e39a35' : '#7fb246'}"/></svg>`;
        return `<div class="flex items-center gap-3 rounded-lg bg-tile p-3">${art}<div class="grow"><h3 class="font-display text-lg leading-tight">${t.name}</h3><p class="mb-2 text-sm text-mist">${t.blurb}</p>
          <button class="btn w-full ${owned ? '' : 'btn-gem'}" data-act="theme" data-arg="${t.id}" ${on || (!owned && s.diamonds < t.diamonds) ? 'disabled' : ''}>${on ? 'In use' : owned ? 'Use' : `Unlock ${costHtml({ diamonds: t.diamonds }, s)}`}</button></div></div>`;
      }).join('')}</div>`;
    } else {
      const left = this.game.grid.expandable().length;
      body = `<div class="flex items-center gap-4 rounded-lg bg-tile p-4"><span class="text-6xl">${icons.land}</span><div class="grow"><h3 class="font-display text-lg">Premium land expansion</h3>
        <p class="mb-3 text-sm text-mist">Clears a 4×4 plot at once, with no gold or supplies. Pick any signposted plot next to your city.</p>
        <button class="btn btn-gem" data-act="land" ${left ? '' : 'disabled'}>${left ? `Choose a plot ${costHtml({ diamonds: PREMIUM_PLOT_COST })}` : 'You own the whole valley'}</button></div></div>`;
    }
    this.paint(`<div class="scroll mb-4 flex overflow-x-auto" role="tablist" style="scrollbar-width:none">${tabs}</div>${body}`);
  }

  private checkoutHtml(): string {
    const { pack, step } = this.checkout!;
    const i = PACKS.indexOf(pack);
    const needsAccount = this.store.mode === 'stripe' && this.user.guest;
    if (step === 'done') return `
      <div class="mx-auto max-w-sm py-4 text-center"><img src="${packThumb(i)}" alt="" class="mx-auto h-32 w-32" /><h3 class="font-display text-2xl">${fmt(pack.diamonds)} diamonds added</h3>
      <button class="btn btn-gold mt-5 w-full" data-act="cancel">Back to shop</button></div>`;
    return `
      <div class="mx-auto max-w-sm">
        <div class="flex items-center gap-3 border-b border-seam pb-3"><img src="${packThumb(i)}" alt="" class="h-20 w-20" /><div class="grow"><h3 class="font-display text-lg">${pack.name}</h3><span class="amount">${icons.diamonds}${fmt(pack.diamonds)}</span></div><b class="text-lg">${euros(pack.cents)}</b></div>
        ${this.store.mode === 'test' ? '<p class="my-3 rounded-lg bg-abyss px-3 py-2.5 text-sm">Test checkout. No card is needed and nothing is charged.</p>'
    : needsAccount ? '<p class="my-3 text-sm">Create an account first. A guest city lives only in this browser, and what you pay for could get lost with it.</p>'
      : `<p class="my-3 text-sm text-mist">The price includes tax. You pay on Stripe’s secure page, and the diamonds are added at once. If you change your mind within ${WITHDRAW_DAYS} days, you can withdraw here in the shop, and we refund the ones you have not spent. See the <a class="underline" href="/terms" target="_blank">terms</a>.</p>`}
        ${needsAccount ? '<button class="btn btn-gold w-full" data-act="account">Create an account</button>'
    : `<button class="btn btn-gold w-full" data-act="pay" ${step === 'paying' ? 'disabled' : ''}>${step === 'paying' ? 'Opening payment…' : `Pay ${euros(pack.cents)}`}</button>`}
        <button class="btn btn-quiet mt-1 w-full" data-act="cancel" ${step === 'paying' ? 'disabled' : ''}>Cancel</button>
      </div>`;
  }
}
