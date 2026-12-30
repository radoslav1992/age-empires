import { buildingThumb, unitThumb } from '../assets/thumbnails';
import { ERAS, TECHS } from '../game/data';
import type { Game } from '../game/Game';
import type { Era, TechDef } from '../game/types';
import type { AudioEngine } from '../audio/AudioEngine';
import { t } from '../i18n';
import { costHtml, onAct } from './dom';
import { icons } from './icons';
import { Modal } from './Modal';

const CW = 236, CH = 164, W = 196, H = 144, TOP = 36;
/** The columns each age covers: the first and one past the last. */
const BANDS = ERAS.map((_, era) => { const cols = TECHS.filter((t) => t.era === era).map((t) => t.col); return [Math.min(...cols), Math.max(...cols) + 1]; });

export class TechTreeModal extends Modal {
  constructor(parent: HTMLElement, private game: Game, audio: AudioEngine) {
    super(parent, t('Research'), 'max-w-6xl');
    onAct(this.body, (act, arg) => {
      const ok = game.dispatch({ t: act as 'invest' | 'unlock', tech: arg });
      audio.play(ok ? (act === 'unlock' ? 'done' : 'click') : 'error');
    });
    this.body.addEventListener('wheel', (e) => {
      const s = this.body.querySelector('[data-scroll]');
      if (s && !e.deltaX) s.scrollLeft += e.deltaY;
    }, { passive: true });
  }

  override open(): void {
    super.open();
    this.render();
    const s = this.body.querySelector('[data-scroll]')!;
    s.scrollLeft = BANDS[this.game.state.era][0] * CW;
  }

  render(): void {
    if (!this.isOpen) return;
    const left = this.body.querySelector('[data-scroll]')?.scrollLeft ?? 0;
    const pos = (t: TechDef) => ({ x: t.col * CW + (CW - W) / 2, y: TOP + t.row * CH + 8 });
    const cols = Math.max(...TECHS.map((t) => t.col)) + 1;
    const lines = TECHS.flatMap((t) => t.requires.map((r) => {
      const a = pos(TECHS.find((x) => x.id === r)!), b = pos(t);
      const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2, mx = (x1 + x2) / 2;
      const on = this.game.state.techs[r]?.done;
      return `<path d="M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}" fill="none" stroke="${on ? '#f4b73b' : 'var(--color-seam)'}" stroke-width="4"/>`;
    })).join('');
    const bands = ERAS.map((e, i) => `<div class="absolute top-0 bottom-0 ${i % 2 ? '' : 'bg-abyss/40'} rounded-lg px-4 pt-1.5 font-display text-lg ${i <= this.game.state.era ? 'text-gilt' : 'text-mist'}" style="left:${BANDS[i][0] * CW}px;width:${(BANDS[i][1] - BANDS[i][0]) * CW}px">${t(e.name)}</div>`).join('');
    this.paint(`
      <p class="mb-3 flex flex-wrap items-center gap-x-4 text-sm text-mist"><span class="amount text-lg text-lime">${icons.rp}${t('{0}/{1} points', this.game.state.rp, this.game.resources.rpCap())}</span>${t('Invest points, then pay gold and supplies to unlock.')}</p>
      <div class="scroll overflow-x-auto pb-2" data-scroll>
        <div class="relative" style="width:${cols * CW}px;height:${TOP + 2 * CH + 4}px">
          ${bands}<svg class="absolute inset-0 h-full w-full" aria-hidden="true">${lines}</svg>
          ${TECHS.map((t) => this.card(t, pos(t))).join('')}
        </div>
      </div>`);
    this.body.querySelector('[data-scroll]')!.scrollLeft = left;
  }

  private card(tech: TechDef, p: { x: number; y: number }): string {
    const g = this.game;
    const st = g.tech.status(tech);
    const got = g.tech.invested(tech);
    const art = tech.advanceTo ? buildingThumb('townhall', tech.advanceTo as Era) : tech.unit && !tech.building ? unitThumb(tech.unit) : tech.building ? buildingThumb(tech.building, 0) : null;
    // Up to a dozen points can be counted. More become one bar.
    const pips = tech.rp > 12 ? `<div class="h-2 grow rounded-sm bg-abyss"><i class="block h-full rounded-sm bg-[#b48be6]" style="width:${(got / tech.rp) * 100}%"></i></div>`
      : Array.from({ length: tech.rp }, (_, i) => `<i class="h-2 grow rounded-sm ${i < got ? 'bg-[#b48be6]' : 'bg-abyss'}"></i>`).join('');
    const foot =
      st === 'done' ? `<div class="flex items-center gap-1 text-sm font-semibold text-[#b7e07a]">${icons.check} ${t('Researched')}</div>`
      : st === 'locked' ? `<div class="flex gap-3 text-sm text-mist">${icons.lock}${costHtml(tech.cost)}</div>`
      : st === 'funded' ? `<button class="btn btn-gold min-h-10 w-full gap-3 px-1 py-1 text-sm" data-act="unlock" data-arg="${tech.id}">${t('Unlock')} ${costHtml(tech.cost)}</button>`
      : `<button class="btn min-h-10 w-full px-1 py-1 text-sm" data-act="invest" data-arg="${tech.id}" ${g.state.rp ? '' : 'disabled'}>${t('Invest')} <span class="amount">${icons.rp}${Math.min(g.state.rp, tech.rp - got) || tech.rp - got}</span></button>`;
    return `
      <div class="card absolute flex flex-col rounded-lg p-2.5 ${st === 'locked' ? 'bg-lagoon opacity-75' : 'bg-tile'}" style="left:${p.x}px;top:${p.y}px;width:${W}px;height:${H}px;box-shadow:0 0 0 2px ${st === 'done' ? '#f4b73b' : st === 'locked' ? 'var(--color-seam)' : 'var(--color-mist)'}">
        <div class="flex gap-2">
          <div class="min-w-0 grow"><div class="font-semibold leading-tight">${t(tech.name)}</div><div class="mt-0.5 text-[0.8rem] leading-tight text-mist">${t(tech.effect)}</div></div>
          ${art ? `<img src="${art}" alt="" class="niche -mr-1 -mt-1 h-14 w-14 shrink-0" />` : `<span class="text-3xl">${tech.expansion ? icons.land : tech.bonus?.attack ? icons.sword : tech.bonus?.coins ? icons.coins : icons.supplies}</span>`}
        </div>
        <div class="mt-auto mb-2 flex gap-[3px]" title="${t('{0} of {1} points', got, tech.rp)}">${pips}</div>
        ${foot}
      </div>`;
  }
}
