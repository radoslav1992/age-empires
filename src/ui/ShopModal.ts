import { buildingThumb, lookThumb, packThumb } from '../assets/thumbnails';
import type { AudioEngine } from '../audio/AudioEngine';
import { BUILDING_LIST, COMFORTS, PREMIUM_PLOT_COST, THEMES, type ThemeDef } from '../game/data';
import type { Game } from '../game/Game';
import type { BuildingDef, Era, LookSlot } from '../game/types';
import { later, t } from '../i18n';
import { ApiError } from '../services/api';
import { euros, PACKS, WITHDRAW_DAYS, type DiamondPack } from '../services/packs';
import type { StoreService } from '../services/StoreService';
import type { User } from '../services/user';
import { costHtml, el, fmt, fmtTime, onAct } from './dom';
import { icons } from './icons';
import { Modal } from './Modal';
import { BASE } from './pages';
import { withdrawLabel, WithdrawView } from './WithdrawView';

const TABS = [['diamonds', later('Diamonds')], ['looks', later('Looks')], ['buildings', later('Buildings')], ['comforts', later('Comforts')], ['land', later('Land')]];
const SLOTS: [LookSlot, string][] = [['townhall', later('Town Hall')], ['biome', later('Valley')], ['sky', later('Sky')], ['roofs', later('Roofs')], ['roads', later('Roads')], ['sails', later('Sails')]];
const COMFORT_ICONS: Record<string, keyof typeof icons> = { drill: 'sword', steward: 'harvest', cellars: 'supplies' };
/** Pictures that have been drawn, by what they show. */
const pictures = new Map<string, string>();

export class ShopModal extends Modal {
  private tab = 'looks';
  private slot: LookSlot = 'townhall';
  /** What has been pressed once and waits for a second press. */
  private sure = '';
  private drawing = 0;
  private purse = el(`<button class="btn btn-quiet gap-2" data-act="purse" title="${t('Get diamonds')}"></button>`);
  private checkout: { pack: DiamondPack; step: 'review' | 'paying' | 'done' } | null = null;
  private withdrawal: WithdrawView | null = null;

  constructor(parent: HTMLElement, private game: Game, private store: StoreService, private audio: AudioEngine, private user: User, private mail: boolean, hooks: { build(id: string): void; land(): void; account(): void; tryOn(id: string): void }) {
    super(parent, t('Shop'), 'max-w-3xl');
    this.root.querySelector('header [data-close]')!.before(this.purse);
    onAct(this.purse.parentElement!, (act) => { if (act === 'purse') this.open('diamonds'); });
    onAct(this.body, (act, arg) => {
      const sure = this.sure === arg;
      this.sure = '';
      if (act === 'tab') { this.tab = arg; this.body.scrollTop = 0; audio.play('click'); }
      else if (act === 'slot') { this.slot = arg as LookSlot; audio.play('click'); }
      else if (act === 'buy' && !sure) { this.sure = arg; audio.play('click'); }
      else if (act === 'buy') audio.play(game.dispatch({ t: arg in COMFORTS ? 'comfort' : 'theme', id: arg }) ? 'shower' : 'error');
      else if (act === 'try') { this.close(); hooks.tryOn(arg); return; }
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
    this.sure = '';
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
      this.game.bus.emit('toast', { text: err instanceof ApiError ? err.message : t('The payment did not go through'), tone: 'bad' });
      c.step = 'review';
    }
    this.render();
  }

  render(): void {
    if (!this.isOpen) return;
    this.setTitle(t(this.withdrawal ? 'Withdraw from a purchase' : 'Shop'));
    this.purse.classList.toggle('hidden', !!(this.withdrawal ?? this.checkout));
    this.purse.innerHTML = `${icons.diamonds}${fmt(this.game.state.diamonds)}`;
    if (this.withdrawal) {
      this.paint(this.withdrawal.html());
      // Kept out of the markup, which would otherwise be painted again with every letter.
      const name = this.body.querySelector<HTMLInputElement>('[name=statement]');
      if (name && name.value !== this.withdrawal.name) name.value = this.withdrawal.name;
      return;
    }
    if (this.checkout) { this.paint(this.checkoutHtml()); return; }
    const s = this.game.state;
    const tabs = TABS.map(([id, label]) => `<button class="tab max-sm:px-1.5 max-sm:text-[0.92rem]" role="tab" data-act="tab" data-arg="${id}" aria-selected="${id === this.tab}">${t(label)}</button>`).join('');
    let body = '';
    if (this.tab === 'diamonds') {
      body = `<div class="grid gap-3 sm:grid-cols-3 short:grid-cols-3">${PACKS.map((p, i) => `
        <button class="btn flex-row gap-4 p-3 text-left sm:flex-col sm:gap-1 sm:text-center" data-act="pack" data-arg="${p.id}" ${this.store.mode === 'off' ? 'disabled' : ''}>
          <img src="${packThumb(i)}" alt="" class="h-20 w-20 sm:h-28 sm:w-28 short:h-16 short:w-16" />
          <span class="grow"><span class="block font-display text-lg">${t(p.name)}</span><span class="amount text-xl">${icons.diamonds}${fmt(p.diamonds)}</span><span class="block text-sm font-normal text-mist">${t(p.note)}</span></span>
          <span class="rounded-md bg-gilt px-4 py-1.5 text-abyss">${euros(p.cents)}</span>
        </button>`).join('')}</div>
        <p class="mt-3 text-sm text-mist">${this.store.mode === 'off' ? `${t('Diamond packs are not on sale right now.')} ` : ''}${t('Diamonds buy the looks, ornaments, comforts and land in this shop. They also finish work at once and collect everything in one go.')}</p>
        <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-seam pt-4"><p class="grow text-sm">${t('Changed your mind about a purchase? You have {0} days.', WITHDRAW_DAYS)}</p><button class="btn w-full sm:w-auto" data-act="withdraw">${withdrawLabel()}</button></div>`;
    } else if (this.tab === 'buildings') {
      const golden = BUILDING_LIST.filter((d) => d.premium && !d.ornament), ornaments = BUILDING_LIST.filter((d) => d.ornament);
      body = `<div class="grid gap-3 sm:grid-cols-2">${golden.map((d) => `
        <div class="flex gap-3 rounded-lg bg-tile p-3"><img data-pic="building:${d.id}:${s.era}" alt="" class="h-24 w-24 shrink-0" />
          <div class="flex grow flex-col"><h3 class="font-display text-lg">${t(d.name)}</h3><p class="text-sm text-mist">${t(d.blurb)}</p>
          <p class="my-1.5 flex gap-3 text-sm">${d.population ? `<span class="amount">${icons.population}+${d.population}</span>` : ''}${d.coins ? `<span class="amount">${icons.coins}${fmt(d.coins.amount * (1 + s.era))} / ${fmtTime(d.coins.ms)}</span>` : ''}${d.happiness ? `<span class="amount">${icons.happy}+${d.happiness}</span>` : ''}</p>
          ${this.placeButton(d)}</div></div>`).join('')}</div>
        <h3 class="mt-5 font-display text-lg">${t('Ornaments')}</h3><p class="mb-3 text-sm text-mist">${t('For squares, corners and anywhere that looks empty. They need no road, and you can move them whenever you like.')}</p>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 short:grid-cols-4">${ornaments.map((d) => `
          <div class="flex flex-col rounded-lg bg-tile p-2.5"><img data-pic="building:${d.id}:${s.era}" alt="" class="niche mx-auto aspect-square w-full max-w-36 short:max-w-28" />
            <h4 class="mt-2 flex flex-wrap justify-between gap-x-2 font-semibold leading-tight">${t(d.name)}<span class="amount text-sm font-normal">${icons.happy}+${d.happiness}</span></h4><p class="mt-1 mb-2 text-sm leading-snug text-mist">${t(d.blurb)}</p>
            ${this.placeButton(d)}</div>`).join('')}</div>`;
    } else if (this.tab === 'looks') {
      const slots = SLOTS.map(([id, label]) => `<button class="chip" role="tab" data-act="slot" data-arg="${id}" aria-selected="${id === this.slot}">${t(label)}</button>`).join('');
      body = `<div class="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-6 short:grid-cols-6" role="tablist" aria-label="${t('What to change')}">${slots}</div>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 short:grid-cols-4">${THEMES.filter((look) => look.slot === this.slot).map((look) => this.lookCard(look)).join('')}</div>
        ${this.slot === 'sails' && !s.harbour.level ? `<p class="mt-3 text-sm">${t('Ships come with the harbour, which you can build in the Bronze Age.')}</p>` : ''}
        <p class="mt-3 text-sm text-mist">${t('Looks change nothing but the view, and what you unlock is yours for good. Your friends see them too.')}</p>`;
    } else if (this.tab === 'comforts') {
      body = `<div class="grid gap-3">${Object.values(COMFORTS).map((c) => {
        const owned = s.comforts.includes(c.id);
        return `<div class="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-lg bg-tile p-4"><span class="text-4xl text-gilt">${icons[COMFORT_ICONS[c.id]]}</span><div class="min-w-0 grow basis-40"><h3 class="font-display text-lg leading-tight">${t(c.name)}</h3><p class="text-sm text-mist">${t(c.blurb)}</p></div>
          <div class="w-full sm:w-52">${owned ? `<p class="amount justify-center text-gilt">${t('Yours for good')}</p>` : this.buyButton(c.id, c.diamonds)}</div></div>`;
      }).join('')}</div>`;
    } else {
      const left = this.game.grid.expandable().length;
      body = `<div class="flex items-center gap-4 rounded-lg bg-tile p-4"><span class="text-6xl">${icons.land}</span><div class="grow"><h3 class="font-display text-lg">${t('Premium land expansion')}</h3>
        <p class="mb-3 text-sm text-mist">${t('Clears a 4×4 plot at once, with no gold or supplies. Pick any signposted plot next to your city.')}</p>
        <button class="btn btn-gem" data-act="land" ${left ? '' : 'disabled'}>${left ? `${t('Choose a plot')} ${costHtml({ diamonds: PREMIUM_PLOT_COST })}` : t('You own the whole valley')}</button></div></div>`;
    }
    const fresh = this.paint(`<div class="scroll relative mb-4 flex overflow-x-auto max-sm:justify-between" role="tablist" data-tabs style="scrollbar-width:none">${tabs}</div>${body}`);
    if (!fresh) return;
    const row = this.body.querySelector<HTMLElement>('[data-tabs]')!, on = row.querySelector<HTMLElement>('[aria-selected=true]')!;
    row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    this.draw();
  }

  private placeButton(d: BuildingDef): string {
    const { state } = this.game, own = d.unique && state.buildings.some((b) => b.def === d.id);
    return `<button class="btn btn-gem mt-auto w-full" data-act="build" data-arg="${d.id}" ${!own && state.diamonds >= d.cost.diamonds! ? '' : 'disabled'}>${own ? t('In your city') : `${t('Place')} ${costHtml(d.cost, state)}`}</button>`;
  }

  /** Asks again before diamonds are gone. */
  private buyButton(id: string, diamonds: number): string {
    const { state } = this.game, sure = this.sure === id, price = costHtml({ diamonds }, state);
    return `<button class="btn w-full ${sure ? 'btn-gold' : 'btn-gem'}" data-act="buy" data-arg="${id}" ${state.diamonds >= diamonds ? '' : 'disabled'}>${sure ? `${t('Buy for')} ${price}` : `${t('Unlock')} ${price}`}</button>`;
  }

  private lookCard(look: ThemeDef): string {
    const s = this.game.state, owned = !look.diamonds || s.themes.owned.includes(look.id), on = s.themes[look.slot] === look.id;
    return `<div class="flex flex-col rounded-lg bg-tile p-2.5 ${on ? 'outline-2 outline-gilt' : ''}"><img data-pic="look:${look.id}:${s.era}" alt="" class="niche mx-auto aspect-square w-full max-w-40 short:max-w-28" />
      <h3 class="mt-2 font-semibold leading-tight">${t(look.name)}</h3><p class="mt-1 mb-2 text-sm leading-snug text-mist">${t(look.blurb)}</p>
      <div class="mt-auto grid gap-1.5">${on ? `<button class="btn w-full" disabled>${t('In use')}</button>` : owned ? `<button class="btn w-full" data-act="theme" data-arg="${look.id}">${t('Use')}</button>`
    : `<button class="btn w-full" data-act="try" data-arg="${look.id}">${t('Try it on')}</button>${this.buyButton(look.id, look.diamonds)}`}</div></div>`;
  }

  /** Fills in the pictures one at a time, so that a slow phone can still scroll and press buttons. */
  private draw(): void {
    window.clearTimeout(this.drawing);
    const empty: HTMLImageElement[] = [];
    this.body.querySelectorAll<HTMLImageElement>('img[data-pic]:not([src])').forEach((img) => {
      const done = pictures.get(img.dataset.pic!);
      if (done) img.src = done; else empty.push(img);
    });
    const next = () => {
      const img = empty.shift();
      if (!img || !this.isOpen) return;
      const key = img.dataset.pic!, [kind, id, era] = key.split(':');
      const url = kind === 'look' ? lookThumb(THEMES.find((look) => look.id === id)!, Number(era) as Era) : buildingThumb(id, Number(era) as Era);
      pictures.set(key, url);
      img.src = url;
      this.drawing = window.setTimeout(next, 16);
    };
    this.drawing = window.setTimeout(next, 16);
  }

  private checkoutHtml(): string {
    const { pack, step } = this.checkout!;
    const i = PACKS.indexOf(pack);
    const needsAccount = this.store.mode === 'stripe' && this.user.guest;
    if (step === 'done') return `
      <div class="mx-auto max-w-sm py-4 text-center"><img src="${packThumb(i)}" alt="" class="mx-auto h-32 w-32" /><h3 class="font-display text-2xl">${t('{0} diamonds added', fmt(pack.diamonds))}</h3>
      <button class="btn btn-gold mt-5 w-full" data-act="cancel">${t('Back to shop')}</button></div>`;
    return `
      <div class="mx-auto max-w-sm">
        <div class="flex items-center gap-3 border-b border-seam pb-3"><img src="${packThumb(i)}" alt="" class="h-20 w-20" /><div class="grow"><h3 class="font-display text-lg">${t(pack.name)}</h3><span class="amount">${icons.diamonds}${fmt(pack.diamonds)}</span></div><b class="text-lg">${euros(pack.cents)}</b></div>
        ${this.store.mode === 'test' ? `<p class="my-3 rounded-lg bg-abyss px-3 py-2.5 text-sm">${t('Test checkout. No card is needed and nothing is charged.')}</p>`
    : needsAccount ? `<p class="my-3 text-sm">${t('Create an account first. A guest city lives only in this browser, and what you pay for could get lost with it.')}</p>`
      : `<p class="my-3 text-sm text-mist">${t('The price includes tax. You pay on Stripe’s secure page, and the diamonds are added at once. If you change your mind within {0} days, you can withdraw here in the shop, and we refund the ones you have not spent. See the {1}.', WITHDRAW_DAYS, `<a class="underline" href="${BASE}/terms" target="_blank">${t('terms')}</a>`)}</p>`}
        ${needsAccount ? `<button class="btn btn-gold w-full" data-act="account">${t('Create an account')}</button>`
    : `<button class="btn btn-gold w-full" data-act="pay" ${step === 'paying' ? 'disabled' : ''}>${step === 'paying' ? t('Opening payment…') : t('Pay {0}', euros(pack.cents))}</button>`}
        <button class="btn btn-quiet mt-1 w-full" data-act="cancel" ${step === 'paying' ? 'disabled' : ''}>${t('Cancel')}</button>
      </div>`;
  }
}
