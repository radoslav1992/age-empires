import { buildingThumb } from '../assets/thumbnails';
import { BUILDING_LIST, ERAS, SUPPLY_RECIPES, TECHS, WONDER } from '../game/data';
import type { Game } from '../game/Game';
import type { BuildingDef, Category } from '../game/types';
import { costHtml, el, fmt, fmtTime, onAct } from './dom';
import { icons } from './icons';

const TABS: { id: string; label: string; has: (d: BuildingDef) => boolean }[] = [
  { id: 'homes', label: 'Homes', has: (d) => d.category === 'residential' },
  { id: 'production', label: 'Production', has: (d) => d.category === 'production' },
  { id: 'culture', label: 'Culture', has: (d) => d.category === 'culture' },
  { id: 'military', label: 'Military', has: (d) => d.category === 'military' },
  { id: 'roads', label: 'Roads', has: (d) => d.category === 'road' },
  { id: 'wonder', label: 'Wonder', has: (d) => d.category === 'wonder' },
];

export class BuildDrawer {
  readonly root: HTMLElement;
  private tab = 'homes';
  private list: HTMLElement;

  constructor(parent: HTMLElement, private game: Game, private onPick: (id: string) => void, private onClose: () => void) {
    this.root = el(`
      <section class="absolute inset-x-0 bottom-0 z-20 hidden pointer-events-auto" aria-label="Build menu">
        <div class="panel mx-auto max-w-5xl rounded-b-none pt-3">
          <div class="flex items-center pl-2 pr-1 safe-x">
            <div class="scroll flex grow overflow-x-auto" role="tablist" style="scrollbar-width:none">${TABS.map((t) => `<button class="tab" role="tab" data-act="tab" data-arg="${t.id}">${t.label}</button>`).join('')}</div>
            <button class="btn btn-quiet btn-icon" data-act="close" aria-label="Close build menu">${icons.close}</button>
          </div>
          <div class="scroll flex gap-2.5 overflow-x-auto px-3 pt-3 safe-x safe-bottom" data-list></div>
        </div>
      </section>`);
    this.list = this.root.querySelector('[data-list]')!;
    this.list.addEventListener('wheel', (e) => { if (!e.deltaX) this.list.scrollLeft += e.deltaY; }, { passive: true });
    onAct(this.root, (act, arg) => {
      if (act === 'close') this.close();
      if (act === 'tab') { this.tab = arg; this.render(); this.list.scrollLeft = 0; }
      if (act === 'pick') { this.close(); this.onPick(arg); }
    });
    parent.append(this.root);
  }

  get isOpen(): boolean { return !this.root.classList.contains('hidden'); }

  open(category?: Category): void {
    if (category) this.tab = { residential: 'homes', production: 'production', culture: 'culture', military: 'military', road: 'roads', wonder: 'wonder', townhall: 'homes' }[category];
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
    const has = TABS.find((t) => t.id === this.tab)!.has;
    const era = this.game.state.era;
    // Current era first, then premium, older eras, and finally what is still locked.
    const rank = (d: BuildingDef) => (!this.game.buildings.isUnlocked(d) ? 10 + d.era : d.premium ? 3 : era - d.era);
    const defs = BUILDING_LIST.filter(has).sort((a, b) => rank(a) - rank(b));
    this.list.innerHTML = defs.map((d) => this.card(d)).join('');
  }

  private card(d: BuildingDef): string {
    const g = this.game;
    const unlocked = g.buildings.isUnlocked(d);
    const why = g.buildings.blocker(d);
    const facts: string[] = [];
    if (d.population) facts.push(`<span class="amount">${icons.population}${d.population > 0 ? '+' : ''}${d.population}</span>`);
    if (d.coins) facts.push(`<span class="amount">${icons.coins}${fmt(d.coins.amount * (d.premium ? 1 + g.state.era : 1))} / ${fmtTime(d.coins.ms)}</span>`);
    if (d.supplyMult) facts.push(`<span class="amount">${icons.supplies}${fmt(SUPPLY_RECIPES[0].amount * d.supplyMult)} / 30s</span>`);
    if (d.happiness) facts.push(`<span class="amount">${icons.happy}+${d.happiness}</span>`);
    if (d.category === 'wonder') facts.push(`<span class="amount">${icons.happy}+${WONDER.happinessPerLevel}</span><span>+${WONDER.bonusPerLevel * 100}% income</span>`);
    const need = d.tech && g.state.era >= d.era ? `Research ${TECHS.find((t) => t.id === d.tech)!.name}` : `Reach the ${ERAS[d.era].name}`;
    return `
      <button class="btn w-44 shrink-0 disabled:opacity-75 flex-col items-stretch justify-start gap-1 p-2.5 text-left short:w-60 ${d.premium ? 'btn-gem' : ''}" data-act="pick" data-arg="${d.id}" ${why ? 'disabled' : ''}>
        <span class="flex flex-col short:flex-row short:gap-2">
          <img src="${buildingThumb(d.id, g.state.era)}" alt="" class="niche mx-auto h-24 w-24 short:mx-0 short:h-16 short:w-16 ${unlocked ? '' : 'opacity-40 grayscale'}" />
          <span class="grow">
            <span class="flex justify-between gap-2"><span>${d.name}</span><span class="text-mist font-normal">${d.w}×${d.h}</span></span>
            <span class="mt-1 flex flex-wrap gap-x-2.5 text-sm font-normal">${facts.join('')}</span>
          </span>
        </span>
        <span class="mt-auto border-t border-white/15 pt-1.5 text-sm ${unlocked ? 'flex flex-wrap gap-x-3' : 'font-normal text-mist'}">${unlocked ? costHtml(d.cost, g.state) : `${icons.lock} ${need}`}</span>
        ${unlocked && why && g.resources.canAfford(d.cost) ? `<span class="text-xs font-normal text-[#ffb3a6]">${why}</span>` : ''}
      </button>`;
  }
}
