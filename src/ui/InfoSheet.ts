import { buildingThumb, unitThumb } from '../assets/thumbnails';
import { clock } from '../game/clock';
import { BUILDINGS, ERAS, PREMIUM_PLOT_COST, SUPPLY_RECIPES, TECHS, UNITS, WONDER, wonderEffect } from '../game/data';
import type { Game } from '../game/Game';
import type { Placement } from '../game/Placement';
import type { PlacedBuilding, UnitId } from '../game/types';
import { decimals, low, t } from '../i18n';
import { costHtml, el, fmt, fmtTime, LiveView, onAct, say, TAP } from './dom';
import { icons } from './icons';

export interface SheetHooks { close(): void; move(b: PlacedBuilding): void; sound(ok: boolean): void }

/** Bottom sheet for the selected building, a claimable plot, or an active placement. */
export class InfoSheet {
  readonly root: HTMLElement;
  private view: LiveView;
  building: PlacedBuilding | null = null;
  private plot: [number, number] | null = null;
  private confirmSell = false;

  constructor(parent: HTMLElement, private game: Game, private placement: Placement, private hooks: SheetHooks) {
    this.root = el('<div class="absolute inset-x-0 bottom-0 z-20 hidden safe-x safe-bottom"><section class="panel pointer-events-auto mx-auto max-w-xl px-4 pt-4 pb-3.5"></section></div>');
    this.view = new LiveView(this.root.firstElementChild as HTMLElement);
    onAct(this.root, (act, arg) => this.act(act, arg));
    parent.append(this.root);
  }

  get isOpen(): boolean { return !this.root.classList.contains('hidden'); }

  /** The panel for unclaimed land is showing. */
  get showsLand(): boolean { return !!this.plot; }

  showBuilding(b: PlacedBuilding): void { this.reset(); this.building = b; this.render(); }
  showPlot(px: number, py: number): void { this.reset(); this.plot = [px, py]; this.render(); }
  showPlacement(): void { this.reset(); this.render(); }
  hide(): void { this.reset(); this.root.classList.add('hidden'); }

  private reset(): void { this.building = null; this.plot = null; this.confirmSell = false; }

  private act(act: string, arg: string): void {
    const b = this.building;
    const g = this.game;
    if (act === 'close') return this.hooks.close();
    if (act === 'place') { this.placement.confirm(); return; }
    if (act === 'cancel') { this.placement.cancel(); return; }
    if (act === 'turn') { this.placement.turn(); return; }
    if (act === 'lay' || act === 'erase') { this.placement.setRemoving(act === 'erase'); this.hooks.sound(true); return; }
    if (this.plot && act === 'expand') {
      const [px, py] = this.plot;
      const ok = g.dispatch({ t: 'expand', x: px, y: py, with: arg as 'token' | 'coins' | 'diamonds' });
      this.hooks.sound(ok);
      if (ok) this.hooks.close();
      return;
    }
    if (!b) return;
    if (act === 'move') return this.hooks.move(b);
    if (act === 'sell') {
      if (!this.confirmSell) { this.confirmSell = true; this.render(); return; }
      const ok = g.dispatch({ t: 'sell', id: b.id });
      this.hooks.sound(ok);
      if (ok) this.hooks.close(); else { this.confirmSell = false; this.render(); }
      return;
    }
    const ok =
      act === 'finish' || act === 'collect' || act === 'upgrade' ? g.dispatch({ t: act, id: b.id })
      : act === 'recipe' ? g.dispatch({ t: 'recipe', id: b.id, recipe: Number(arg) })
      : act === 'train' ? g.dispatch({ t: 'train', id: b.id, unit: arg as UnitId })
      : false;
    this.hooks.sound(ok);
    this.render();
  }

  render(): void {
    const html = this.placement.state ? this.placementHtml() : this.plot ? this.plotHtml() : this.building ? this.buildingHtml(this.building) : null;
    this.root.classList.toggle('hidden', !html);
    if (html) this.view.render(html[0], html[1]);
  }

  // --- Placement -------------------------------------------------------------------

  private placementHtml(): [string, Record<string, string | number>] {
    const s = this.placement.state!;
    const def = BUILDINGS[s.defId];
    const road = this.placement.paintsRoad;
    const note = s.removing ? say(t('Tap or drag over the tiles to remove'))
      : !s.ok ? t('Move to a free, unlocked spot')
      : road ? say(t('Tap or drag to lay road'))
      : !s.linked ? t('No road here yet. It will wait until you connect one')
      : TAP === 'Tap' ? t('Tap the footprint again to place it') : t('Click where it should stand');
    const mode = (act: string, label: string, on: boolean) => `<button class="btn grow ${on ? 'ring-3 ring-gilt' : ''}" data-act="${act}" aria-pressed="${on}">${label}</button>`;
    return [`
      <div class="flex items-center gap-3 max-[24rem]:gap-2">
        <img src="${buildingThumb(def.id, this.game.state.era, this.game.state.themes)}" alt="" class="h-14 w-14 max-[24rem]:hidden short:h-10 short:w-10" />
        <div class="grow min-w-0">
          <div class="font-display text-lg leading-tight">${road ? t(s.removing ? 'Remove roads' : 'Lay roads') : s.moving ? t('Move {0}', t(def.name)) : t(def.name)}</div>
          <div class="text-sm leading-snug ${s.removing || (s.ok && s.linked) ? 'text-mist' : 'text-[#ffb3a6]'}">${note}</div>
        </div>
        ${road ? `<button class="btn btn-gold" data-act="cancel">${t('Done')}</button>` : `
          <button class="btn btn-icon" data-act="cancel" aria-label="${t('Cancel')}">${icons.close}</button>
          ${this.placement.canTurn ? `<button class="btn btn-icon" data-act="turn" aria-label="${t('Turn')}" title="${t('Turn (R)')}">${icons.turn}</button>` : ''}
          <button class="btn btn-gold btn-icon w-14" data-act="place" aria-label="${t('Place here')}" ${s.ok ? '' : 'disabled'}>${icons.check}</button>`}
      </div>
      ${road ? `<div class="mt-2.5 flex gap-2">${mode('lay', t('Lay'), !s.removing)}${mode('erase', t('Remove'), s.removing)}</div>` : ''}`, {}];
  }

  // --- Land -------------------------------------------------------------------------

  private plotHtml(): [string, Record<string, string | number>] {
    const s = this.game.state;
    const cost = this.game.expansionCost();
    return [`
      ${this.header(`<div class="grid h-14 w-14 place-items-center text-4xl">${icons.land}</div>`, t('Unclaimed land'), t('Clear this 4×4 plot and add it to your city.'))}
      <div class="mt-3 grid gap-2 sm:grid-cols-3">
        <button class="btn ${s.expansionTokens ? 'btn-gold' : ''}" data-act="expand" data-arg="token" ${s.expansionTokens ? '' : 'disabled'}>${t('Use free expansion ({0})', s.expansionTokens)}</button>
        <button class="btn flex-wrap" data-act="expand" data-arg="coins">${costHtml(cost, s)}</button>
        <button class="btn btn-gem" data-act="expand" data-arg="diamonds">${costHtml({ diamonds: PREMIUM_PLOT_COST }, s)}</button>
      </div>`, {}];
  }

  // --- Buildings ----------------------------------------------------------------------

  private header(art: string, title: string, sub: string): string {
    return `
      <div class="flex items-center gap-3">
        ${art}
        <div class="grow min-w-0"><h3 class="font-display text-xl leading-tight">${title}</h3><p class="text-sm leading-snug text-mist">${sub}</p></div>
        <button class="btn btn-quiet btn-icon -mr-2 self-start" data-act="close" aria-label="${t('Close')}">${icons.close}</button>
      </div>`;
  }

  private buildingHtml(b: PlacedBuilding): [string, Record<string, string | number>] {
    const g = this.game;
    const s = g.state;
    const def = BUILDINGS[b.def];
    const now = clock.now();
    const live: Record<string, string | number> = {};
    const linked = g.roads.isConnected(b);
    const cycle = g.buildings.cycle(b);
    const ready = g.buildings.readyCycles(b, now);
    const mult = (k: 'coins' | 'supplies') => g.resources.multiplier(k);
    let body = '';

    let work = '';
    if (!b.built || b.raising) {
      live.time = fmtTime(b.finishAt - now);
      live.p = Math.min(1, (now - b.startedAt) / Math.max(1, b.finishAt - b.startedAt));
      const what = !b.built ? t('Under construction') : b.raising === b.def ? t('Rising to level {0}', b.level + 1) : t('Upgrading to {0}', t(BUILDINGS[b.raising!].name));
      work = `<div class="flex justify-between text-sm"><span>${what}</span><span data-live="time" class="tabular-nums"></span></div><div class="bar mt-1"><i data-bar="p"></i></div>`;
    }
    if (!b.built) body = work;
    else if (def.category === 'production') {
      body = `<div class="grid grid-cols-3 gap-2">${SUPPLY_RECIPES.map((r, i) => `
        <button class="btn flex-col gap-0.5 px-1 ${b.recipe === i ? 'ring-3 ring-gilt' : ''}" data-act="recipe" data-arg="${i}" aria-pressed="${b.recipe === i}">
          <span class="amount">${icons.supplies}${fmt(r.amount * def.supplyMult! * mult('supplies'))}</span><span class="text-sm font-normal text-mist">${fmtTime(r.ms)}</span>
        </button>`).join('')}</div>
        <p class="mt-2 text-sm text-mist">${b.recipe === null ? t('Choose how long each batch takes. Work repeats until you change it.') : '<span data-live="next"></span>'}</p>`;
    } else if (def.trains) {
      body = `<div class="grid gap-2 ${def.trains.length > 2 ? 'min-[28rem]:grid-cols-2' : ''} sm:grid-cols-${def.trains.length === 4 ? 2 : def.trains.length}">${def.trains.map((id) => {
        const u = UNITS[id];
        const open = g.buildings.unitUnlocked(id);
        return `<button class="btn justify-start gap-2 px-2 text-left" data-act="train" data-arg="${id}" ${open && b.queue.length < this.game.buildings.queueLimit() ? '' : 'disabled'}>
          <img src="${unitThumb(id)}" alt="" class="h-12 w-12 -my-1" />
          <span class="text-sm"><span class="block">${t(u.name)} <span class="font-normal text-mist">${t('own {0}', s.army[id])}</span></span>
          <span class="flex gap-2 font-normal">${open ? costHtml(u.cost, s) : t('Research {0}', t(TECHS.find((x) => x.id === u.tech)?.name ?? ERAS[u.era].name))}</span></span></button>`;
      }).join('')}</div>`;
      if (b.queue.length) {
        live.time = fmtTime(b.queue[0].finishAt - now);
        live.p = Math.min(1, 1 - (b.queue[0].finishAt - now) / UNITS[b.queue[0].unit].trainMs);
        body += `<div class="mt-2 flex justify-between text-sm"><span>${b.queue.length > 1 ? t('Training {0}, {1} more waiting', low(UNITS[b.queue[0].unit].name), b.queue.length - 1) : t('Training {0}', low(UNITS[b.queue[0].unit].name))}</span><span data-live="time" class="tabular-nums"></span></div><div class="bar mt-1"><i data-bar="p"></i></div>`;
      } else body += `<p class="mt-2 text-sm text-mist">${say(t('Tap a unit to train it.'))}</p>`;
    } else if (def.category === 'wonder') {
      body = `<p class="text-sm"><b>${t('Level {0} of {1}', b.level, WONDER.maxLevel)}</b><br>${wonderEffect(def.id, b.level)}</p>
        ${b.level >= WONDER.maxLevel ? `<p class="mt-1 text-sm text-mist">${t('Nothing in the known world stands above it.')}</p>` : ''}`;
    } else if (def.happiness) {
      body = `<p class="amount">${icons.happy}${t('+{0} happiness', def.happiness)}</p>`;
    }
    if (b.built && cycle && linked) {
      const pending = g.buildings.pendingYield(b, now);
      live.next = ready ? t('{0} ready to collect', fmt(pending.coins || pending.supplies)) : t('Next batch in {0}', fmtTime(g.buildings.remaining(b, now)));
      if (cycle.coins) {
        const homes = def.category === 'townhall' ? ERAS[s.era].population : def.population;
        body += `<div class="flex flex-wrap gap-x-4 gap-y-1"><span class="amount">${icons.coins}${t('{0} every {1}', fmt(cycle.coins * mult('coins')), fmtTime(cycle.ms))}</span><span class="amount">${icons.population}+${homes}</span></div><p class="mt-1 text-sm text-mist" data-live="next"></p>`;
      }
    }
    if (b.built && !linked) body = `<p class="mb-2 flex items-center gap-2 text-sm text-[#ffb3a6]"><span class="text-xl">${icons.noroad}</span>${t('Not connected. Lay a road from here to the Town Hall.')}</p>${body}`;

    if (b.raising) body = `<div class="mb-2.5">${work}</div>${body}`;
    const up = g.buildings.upgradeOf(b);
    if (up) {
      const wonder = up.def.id === def.id;
      const gain = wonder ? wonderEffect(def.id, up.level)
        : up.def.coins ? t('{0} gold every {1}, and {2} people live there', fmt(up.def.coins.amount * mult('coins')), fmtTime(up.def.coins.ms), up.def.population)
        : up.def.supplyMult ? t('Makes {0} times as much, and needs {1} more workers', decimals(up.def.supplyMult / def.supplyMult!), def.population! - up.def.population!)
        : t('+{0} happiness', up.def.happiness);
      body += `<button class="btn btn-gold mt-2.5 w-full flex-wrap gap-x-3 gap-y-0.5" data-act="upgrade"><span>${wonder ? t('Raise to level {0}', up.level) : t('Upgrade to {0}', t(up.def.name))}</span><span class="flex gap-3">${costHtml(up.cost)}</span></button>
        <p class="mt-1.5 text-sm leading-snug text-mist">${t('{0}. Takes {1}, and nothing stops meanwhile.', gain, fmtTime(up.ms))}</p>`;
    }

    const finish = g.buildings.finishable(b, now);
    if (finish) live.gems = finish.cost;
    const refund = g.buildings.refund(b);
    const sellable = def.category !== 'townhall' && def.category !== 'wonder' && !b.raising;
    const actions = [
      ready ? `<button class="btn btn-gold grow" data-act="collect">${t('Collect')}</button>` : '',
      finish ? `<button class="btn btn-gem grow" data-act="finish">${finish.label} <span class="amount">${icons.diamonds}<span data-live="gems"></span></span></button>` : '',
      `<button class="btn" data-act="move">${icons.move} ${t('Move')}</button>`,
      sellable ? `<button class="btn ${this.confirmSell ? 'btn-red' : ''}" data-act="sell">${this.confirmSell ? `${t('Confirm sale')} ${refund.coins || refund.supplies ? costHtml(refund) : t('(no refund)')}` : t('Sell')}</button>` : '',
    ].join('');
    const title = t(def.category === 'townhall' ? ERAS[s.era].townHall : def.name);
    const sub = def.category === 'townhall' ? `${t(def.blurb)} ${ERAS[s.era + 1] ? t('Research {0} to enter {1}.', t(TECHS.find((x) => x.advanceTo === s.era + 1)!.name), t(`the ${ERAS[s.era + 1].name}`)) : ''}` : t(def.blurb);
    return [`
      ${this.header(`<img src="${buildingThumb(def.id, s.era, s.themes, b.level)}" alt="" class="h-16 w-16 short:h-12 short:w-12" />`, title, sub)}
      <div class="mt-2.5">${body}</div>
      <div class="mt-3 flex flex-wrap gap-2">${actions}</div>`, live];
  }
}
