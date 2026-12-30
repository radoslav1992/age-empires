import { treasureThumb } from '../assets/thumbnails';
import type { AudioEngine } from '../audio/AudioEngine';
import { CHAPTERS, CHAPTER_DIAMONDS, RANKS } from '../game/Chronicle';
import type { Action } from '../game/actions';
import type { Game } from '../game/Game';
import { orderDef, ORDER_POINTS, PRIZES, STAGE_POINTS } from '../game/Orders';
import { shelfFull, SHELVES, TREASURES } from '../game/treasures';
import type { Order } from '../game/types';
import { t, tn } from '../i18n';
import { fmt, fmtTime, onAct, rewardHtml, say, setLive } from './dom';
import type { HudAction } from './Hud';
import { icons } from './icons';
import { Modal } from './Modal';

type Tab = 'orders' | 'treasures' | 'chronicle';
const dot = () => `<span class="h-2.5 w-2.5 rounded-full bg-madder" aria-label="${t('something to collect')}"></span>`;

/** What there is to do today, this week and over the months. */
export class SquareModal extends Modal {
  private tab: Tab = 'orders';
  /** The treasure whose story is told. */
  private picked = '';

  constructor(parent: HTMLElement, private game: Game, audio: AudioEngine, go: (a: HudAction) => void) {
    super(parent, t('Town square'), 'max-w-2xl');
    const send = (a: Action) => audio.play(game.dispatch(a) ? 'shower' : 'error');
    onAct(this.body, (act, arg) => {
      if (act === 'tab') { this.tab = arg as Tab; audio.play('click'); this.body.scrollTop = 0; }
      else if (act === 'order' || act === 'prize') send({ t: act, n: Number(arg) });
      else if (act === 'owed') send({ t: 'owed' });
      else if (act === 'chapter') send({ t: 'chapter', id: arg });
      else if (act === 'pick') { this.picked = this.picked === arg ? '' : arg; audio.play('click'); }
      else if (act === 'go') { this.close(); go(arg as HudAction); return; }
      this.render();
    });
  }

  override open(): void {
    super.open();
    const { orders, chronicle } = this.game;
    this.tab = !orders.waiting() && chronicle.hasWaiting() ? 'chronicle' : 'orders';
    this.render();
    this.body.scrollTop = 0;
  }

  render(): void {
    if (!this.isOpen) return;
    const { orders, chronicle, state } = this.game;
    const tab = (id: Tab, label: string, on: boolean) => `<button class="tab flex items-center gap-2 px-2 sm:px-3.5" role="tab" data-act="tab" data-arg="${id}" aria-selected="${id === this.tab}">${label}${on ? dot() : ''}</button>`;
    this.paint(`<div class="mb-4 flex justify-between sm:justify-start" role="tablist">
      ${tab('orders', t('Orders'), orders.waiting())}${tab('treasures', t('Treasures {0}/{1}', state.treasures.length, TREASURES.length), false)}${tab('chronicle', t('Chronicle'), chronicle.hasWaiting())}</div>
      ${this.tab === 'orders' ? this.orders() : this.tab === 'treasures' ? this.treasures() : this.chronicle()}`);
    const { day, week } = orders.ends();
    setLive(this.body, { day: fmtTime(day), week: fmtTime(week) });
    this.draw();
  }

  /** Pictures are drawn one at a time, because all of them at once would hold up a slow phone. */
  private draw(): void {
    const img = this.body.querySelector<HTMLImageElement>('img[data-treasure]:not([src])');
    if (img) window.setTimeout(() => { img.src = treasureThumb(img.dataset.treasure!); if (this.isOpen && img.isConnected) this.draw(); }, 16);
  }

  // --- Today and this week ----------------------------------------------------------------------

  private orders(): string {
    const { orders, state } = this.game, f = orders.festival();
    if (!f) return `<p>${t('Nobody has time for orders or feasts yet. Once your city reaches the Bronze Age, three orders will hang here every day, and every week will bring a festival with prizes.')}</p>`;
    const points = orders.points(), last = PRIZES[PRIZES.length - 1].at, deed = orders.deed();
    const next = deed.stages[Math.min(deed.reached, 2)];
    return `
      ${state.orders.owed.length ? `<div class="mb-4 flex items-center gap-3 rounded-lg bg-tile px-3 py-2.5"><p class="grow">${tn(state.orders.owed.length, 'A prize from an earlier festival is still here for you.', '{0} prizes from an earlier festival are still here for you.', state.orders.owed.length)}</p><button class="btn btn-gold shrink-0" data-act="owed">${t('Collect')}</button></div>` : ''}
      <div class="flex items-baseline justify-between gap-3"><h3 class="font-display text-xl">${t('Orders of the day')}</h3><span class="text-sm text-mist whitespace-nowrap">${t('New ones in')} <span class="tabular-nums" data-live="day"></span></span></div>
      <ul class="mt-2 grid gap-2">${state.orders.list.map((o, i) => this.order(o, i)).join('')}</ul>

      <div class="mt-6 flex items-baseline justify-between gap-3"><h3 class="font-display text-xl">${t(f.name)}</h3><span class="text-sm text-mist whitespace-nowrap">${t('Ends in')} <span class="tabular-nums" data-live="week"></span></span></div>
      <p class="text-sm text-mist">${t(f.blurb)}</p>
      <p class="mt-1 font-semibold text-gilt">${t('{0} this week.', t(f.perk))}</p>
      <ol class="mt-3 grid grid-cols-5 gap-1.5">${PRIZES.map((_, i) => this.prize(i, points)).join('')}</ol>
      <div class="bar mt-2 h-2.5" role="progressbar" aria-valuenow="${points}" aria-valuemax="${last}" aria-label="${t('Festival points')}"><i style="transform:scaleX(${this.along(points)})"></i></div>
      <p class="mt-1.5 text-sm text-mist"><span class="font-semibold text-lime">${t('{0} festival points.', points)}</span> ${t('Every order brings {0}, and every step of the week’s deed {1}.', ORDER_POINTS, STAGE_POINTS)}</p>
      <div class="mt-3 rounded-lg bg-tile px-3 py-2.5">
        <div class="flex items-baseline justify-between gap-3"><span class="font-semibold">${t('Deed of the week: {0}', t(f.deed).toLowerCase())}</span><span class="text-sm tabular-nums whitespace-nowrap">${deed.reached === 3 ? t('All done') : `${fmt(deed.got, true)}/${fmt(next, true)}`}</span></div>
        <div class="mt-2 grid grid-cols-3 gap-1.5">${deed.stages.map((n, i) => `<div class="bar h-2" title="${fmt(n)}"><i style="transform:scaleX(${Math.max(0, Math.min(1, (deed.got - (deed.stages[i - 1] ?? 0)) / (n - (deed.stages[i - 1] ?? 0))))})"></i></div>`).join('')}</div>
      </div>`;
  }

  /** Prizes stand at even distances above the bar, so it has to fill in the same steps. */
  private along(points: number): number {
    const i = PRIZES.findIndex((p) => points < p.at);
    if (i < 0) return 1;
    const from = PRIZES[i - 1]?.at ?? 0;
    return (i + (points - from) / (PRIZES[i].at - from) - 0.5 + (i ? 0 : 0.5 * (1 - points / PRIZES[0].at))) / PRIZES.length;
  }

  private order(o: Order, i: number): string {
    const { orders } = this.game, def = orderDef(o.kind), got = orders.progress(o), ready = orders.isReady(o);
    const button = o.done ? `<span class="flex shrink-0 items-center gap-1 text-sm font-semibold text-[#b7e07a]">${icons.check}${t('Done')}</span>`
      : ready ? `<button class="btn btn-gold shrink-0" data-act="order" data-arg="${i}">${t('Collect')}</button>`
      : def.help ? `<button class="btn shrink-0" data-act="go" data-arg="${def.help}">${t('Open')}</button>` : '';
    return `<li class="flex items-center gap-3 rounded-lg bg-tile px-3 py-2.5 ${o.done ? 'opacity-60' : ''}">
      <div class="min-w-0 grow">
        <div class="flex items-baseline justify-between gap-3"><span class="font-semibold leading-tight">${def.title(fmt(o.target))}</span>${o.done ? '' : `<span class="text-sm text-mist tabular-nums whitespace-nowrap">${fmt(got, true)}/${fmt(o.target, true)}</span>`}</div>
        ${o.done || ready ? '' : `<div class="bar mt-1.5 h-1.5"><i style="transform:scaleX(${got / o.target})"></i></div>`}
        <div class="mt-1.5 flex flex-wrap items-center gap-x-3 text-sm">${rewardHtml(orders.reward())}${o.done || ready ? '' : `<span class="text-mist short:hidden max-sm:hidden">${say(t(def.hint))}</span>`}</div>
      </div>${button}</li>`;
  }

  private prize(i: number, points: number): string {
    const { orders, state } = this.game, p = PRIZES[i], taken = state.orders.taken.includes(i), ready = orders.canTake(i);
    const what = `<span class="flex min-h-13 flex-col items-center justify-center gap-0.5 text-xs sm:text-sm">${p.treasure ? `<span class="text-xl">${icons.treasure}</span>` : ''}${rewardHtml(p.reward(state.era))}</span>`;
    const foot = taken ? `<span class="text-[#b7e07a]">${icons.check}</span>` : ready ? t('Collect') : `${p.at}`;
    const cls = `flex w-full flex-col items-center justify-between gap-1 rounded-lg px-0.5 py-2 text-center text-sm`;
    const label = t(p.treasure ? 'A treasure at {0} points' : 'Prize at {0} points', p.at);
    return `<li class="flex">${ready ? `<button class="btn btn-gold ${cls}" data-act="prize" data-arg="${i}" aria-label="${t('Collect: {0}', label)}">${what}<span class="font-bold">${foot}</span></button>`
      : `<div class="${cls} bg-tile ${taken ? 'opacity-55' : ''}" title="${label}">${what}<span class="tabular-nums ${points >= p.at ? '' : 'text-mist'}">${foot}</span></div>`}</li>`;
  }

  // --- The collection -----------------------------------------------------------------------------

  private treasures(): string {
    const { state } = this.game;
    return `<p class="text-sm text-mist">${t('Festivals bring treasures, and so do long voyages, raiders and some sectors. A full shelf helps your city for good.')}</p>
      <div class="mt-3 grid gap-3">${SHELVES.map((s) => {
        const n = s.items.filter((i) => state.treasures.includes(i.id)).length, full = shelfFull(state, s), story = s.items.find((i) => i.id === this.picked);
        return `<section class="rounded-lg bg-tile px-3 pt-2.5 pb-3" ${full ? 'style="box-shadow:0 0 0 2px var(--color-gilt)"' : ''}>
          <div class="flex flex-wrap items-baseline justify-between gap-x-3"><h3 class="font-display text-lg leading-tight">${t(s.name)}</h3><span class="text-sm ${full ? 'font-semibold text-[#b7e07a]' : 'text-mist'}">${full ? t(s.effect) : t('{0}/4 for {1}', n, t(s.effect))}</span></div>
          <ul class="mt-1.5 grid grid-cols-4 gap-1.5">${s.items.map((i) => {
            const have = state.treasures.includes(i.id);
            return `<li class="text-center text-xs leading-tight sm:text-sm">${have
              ? `<button class="w-full rounded-lg pb-1 ${this.picked === i.id ? 'bg-abyss/50' : ''}" data-act="pick" data-arg="${i.id}" aria-expanded="${this.picked === i.id}"><img data-treasure="${i.id}" alt="" class="niche mx-auto aspect-square w-full max-w-28" />${t(i.name)}</button>`
              : `<div class="pb-1 text-mist"><img data-treasure="${i.id}" alt="" class="mx-auto aspect-square w-full max-w-28" style="filter:brightness(0);opacity:.28" />${t('Not found yet')}</div>`}</li>`;
          }).join('')}</ul>
          ${story ? `<p class="mt-2 text-center">${t(story.lore)}</p>` : ''}
        </section>`;
      }).join('')}</div>`;
  }

  // --- The long story -------------------------------------------------------------------------------

  private chronicle(): string {
    const { chronicle } = this.game;
    return `<p class="text-sm text-mist">${t('The story of your city, in five steps each. Every step brings diamonds.')}</p>
      <ul class="mt-3 grid gap-2 sm:grid-cols-2">${CHAPTERS.map((c) => {
        const n = chronicle.count(c), taken = chronicle.taken(c), due = chronicle.waiting(c), next = c.steps.findIndex((at) => n < at), reached = next < 0 ? 5 : next;
        const from = c.steps[reached - 1] ?? 0, goal = c.steps[Math.min(reached, 4)];
        return `<li class="flex flex-col rounded-lg bg-tile px-3 py-2.5">
          <div class="flex items-baseline justify-between gap-2"><span class="font-semibold leading-tight">${t(c.title)}</span><span class="text-sm ${reached ? 'text-gilt' : 'text-mist'}">${reached ? t(RANKS[reached - 1]) : ''}</span></div>
          <p class="text-sm text-mist tabular-nums">${reached === 5 ? fmt(n) : t('{0} of {1}', fmt(n, true), fmt(goal, true))} ${t(c.what)}</p>
          <div class="mt-1.5 grid grid-cols-5 gap-1">${c.steps.map((_, i) => `<div class="bar h-1.5"><i style="transform:scaleX(${i < reached ? 1 : i === reached ? (n - from) / (goal - from) : 0})"></i></div>`).join('')}</div>
          <div class="mt-auto pt-2 text-sm">${due ? `<button class="btn btn-gold w-full" data-act="chapter" data-arg="${c.id}">${t('Collect')} <span class="amount">${icons.diamonds}${due}</span></button>`
            : taken >= 5 ? `<span class="flex items-center gap-1 font-semibold text-[#b7e07a]">${icons.check}${t('Complete')}</span>`
            : `<span class="flex items-center gap-1.5 text-mist">${t('Next:')} <span class="amount">${icons.diamonds}${CHAPTER_DIAMONDS[reached]}</span></span>`}</div>
        </li>`;
      }).join('')}</ul>`;
  }
}
