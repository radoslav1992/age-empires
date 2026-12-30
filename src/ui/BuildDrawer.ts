import { buildingThumb } from '../assets/thumbnails';
import { BUILDING_LIST, ERAS, PROVINCES, SUPPLY_RECIPES, TECHS, wonderEffect } from '../game/data';
import type { Game } from '../game/Game';
import type { BuildingDef, Category } from '../game/types';
import { later, t } from '../i18n';
import { costHtml, el, fmt, fmtTime, onAct } from './dom';
import { icons } from './icons';

/** The tabs follow the categories, and ornaments have one to themselves. */
type Tab = Category | 'ornament';
const TABS: { id: Tab; label: string }[] = [
  { id: 'residential', label: later('Homes') },
  { id: 'production', label: later('Production') },
  { id: 'culture', label: later('Culture') },
  { id: 'military', label: later('Military') },
  { id: 'road', label: later('Roads') },
  { id: 'wonder', label: later('Wonders') },
  { id: 'ornament', label: later('Ornaments') },
];

export class BuildDrawer {
  readonly root: HTMLElement;
  private tab: Tab = 'residential';
  private list: HTMLElement;

  constructor(parent: HTMLElement, private game: Game, private onPick: (id: string) => void, private onErase: () => void, private onClose: () => void) {
    this.root = el(`
      <section class="absolute inset-x-0 bottom-0 z-20 hidden pointer-events-auto" aria-label="${t('Build menu')}">
        <div class="panel mx-auto max-w-5xl rounded-b-none pt-3">
          <div class="flex items-center pl-2 pr-1 safe-x">
            <div class="scroll flex grow overflow-x-auto" role="tablist" style="scrollbar-width:none">${TABS.map((tab) => `<button class="tab" role="tab" data-act="tab" data-arg="${tab.id}">${t(tab.label)}</button>`).join('')}</div>
            <button class="btn btn-quiet btn-icon" data-act="close" aria-label="${t('Close build menu')}">${icons.close}</button>
          </div>
          <div class="scroll flex gap-2.5 overflow-x-auto px-3 pt-3 safe-x safe-bottom" data-list></div>
        </div>
      </section>`);
    this.list = this.root.querySelector('[data-list]')!;
    this.list.addEventListener('wheel', (e) => { if (!e.deltaX) this.list.scrollLeft += e.deltaY; }, { passive: true });
    onAct(this.root, (act, arg) => {
      if (act === 'close') this.close();
      if (act === 'tab') { this.tab = arg as Tab; this.render(); this.list.scrollLeft = 0; }
      if (act === 'pick') { this.close(); this.onPick(arg); }
      if (act === 'eraser') { this.close(); this.onErase(); }
    });
    parent.append(this.root);
  }

  get isOpen(): boolean { return !this.root.classList.contains('hidden'); }

  /** The tab on show, or null while the menu is closed. */
  get openTab(): Tab | null { return this.isOpen ? this.tab : null; }

  open(): void {
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    if (!this.isOpen) return;
    this.root.classList.add('hidden');
    this.onClose();
  }

  render(): void {
    if (!this.isOpen) return;
    this.root.querySelectorAll<HTMLElement>('[role=tab]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.arg === this.tab)));
    const era = this.game.state.era;
    // Current era first, then premium, older eras, and finally what is still locked.
    const rank = (d: BuildingDef) => (!this.game.buildings.isUnlocked(d) ? 10 + d.era : d.premium ? 3 : era - d.era);
    const defs = BUILDING_LIST.filter((d) => (d.ornament ? 'ornament' : d.category) === this.tab).sort((a, b) => rank(a) - rank(b));
    this.list.innerHTML = defs.map((d) => this.card(d)).join('') + (this.tab === 'road' ? this.eraser() : '');
  }

  private eraser(): string {
    const none = !this.game.state.buildings.some((b) => b.def === 'road');
    return `
      <button class="btn w-44 shrink-0 disabled:opacity-75 flex-col items-stretch justify-start gap-1 p-2.5 text-left short:w-60" data-act="eraser" ${none ? 'disabled' : ''}>
        <span class="flex flex-col short:flex-row short:gap-2">
          <span class="relative niche mx-auto h-24 w-24 short:mx-0 short:h-16 short:w-16"><img src="${buildingThumb('road', this.game.state.era)}" alt="" class="opacity-60 grayscale" /><span class="absolute inset-0 grid place-items-center text-4xl text-[#ff5a45] short:text-2xl">${icons.close}</span></span>
          <span class="grow"><span class="block">${t('Remove roads')}</span><span class="mt-1 block text-sm font-normal leading-snug">${t('Drag across the tiles you want gone')}</span></span>
        </span>
        <span class="mt-auto border-t border-white/15 pt-1.5 text-sm font-normal text-mist">${t('Gives back half the gold')}</span>
      </button>`;
  }

  private card(d: BuildingDef): string {
    const g = this.game;
    const unlocked = g.buildings.isUnlocked(d);
    const why = g.buildings.blocker(d);
    const own = d.unique && g.state.buildings.find((b) => b.def === d.id);
    const facts: string[] = [];
    if (d.population) facts.push(`<span class="amount">${icons.population}${d.population > 0 ? '+' : ''}${d.population}</span>`);
    if (d.coins) facts.push(`<span class="amount">${icons.coins}${fmt(d.coins.amount * (d.premium ? 1 + g.state.era : 1))} / ${fmtTime(d.coins.ms)}</span>`);
    if (d.supplyMult) facts.push(`<span class="amount">${icons.supplies}${fmt(SUPPLY_RECIPES[0].amount * d.supplyMult)} / ${fmtTime(30_000)}</span>`);
    if (d.happiness) facts.push(`<span class="amount">${icons.happy}+${d.happiness}</span>`);
    if (d.category === 'wonder') facts.push(`<span class="leading-snug">${wonderEffect(d.id, own ? own.level : 1)}</span>`);
    const need = g.state.era < d.era ? t('Reach {0}', t(`the ${ERAS[d.era].name}`)) : d.tech ? t('Research {0}', t(TECHS.find((x) => x.id === d.tech)!.name)) : t('Win {0}', t(PROVINCES.find((p) => p.id === d.province)?.name ?? ''));
    return `
      <button class="btn w-44 shrink-0 disabled:opacity-75 flex-col items-stretch justify-start gap-1 p-2.5 text-left short:w-60 ${d.premium ? 'btn-gem' : ''}" data-act="pick" data-arg="${d.id}" ${why ? 'disabled' : ''}>
        <span class="flex flex-col short:flex-row short:gap-2">
          <img src="${buildingThumb(d.id, g.state.era, g.state.themes, own ? own.level : undefined)}" alt="" class="niche mx-auto h-24 w-24 short:mx-0 short:h-16 short:w-16 ${unlocked ? '' : 'opacity-40 grayscale'}" />
          <span class="grow">
            <span class="flex justify-between gap-2"><span>${t(d.name)}</span><span class="text-mist font-normal">${d.w}×${d.h}</span></span>
            <span class="mt-1 flex flex-wrap gap-x-2.5 text-sm font-normal">${facts.join('')}</span>
          </span>
        </span>
        <span class="mt-auto border-t border-white/15 pt-1.5 text-sm ${unlocked ? 'flex flex-wrap gap-x-3' : 'font-normal text-mist'}">${own ? d.premium ? t('It already stands in your city') : t('Level {0}. Select it in the city to raise it', own.level) : unlocked ? costHtml(d.cost, g.state) : `${icons.lock} ${need}`}</span>
        ${unlocked && why && !own && g.resources.canAfford(d.cost) ? `<span class="text-xs font-normal text-[#ffb3a6]">${why}</span>` : ''}
      </button>`;
  }
}
