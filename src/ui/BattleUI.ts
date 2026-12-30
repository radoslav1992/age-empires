import { unitThumb } from '../assets/thumbnails';
import type { BattleView } from '../game/BattleView';
import { COUNTER_BONUS, FOREST_COVER, HILL_BONUS } from '../game/HexBattleEngine';
import { UNITS } from '../game/data';
import { low, t } from '../i18n';
import { el, LiveView, onAct, say } from './dom';
import { icons } from './icons';

/** HUD drawn over an active hex battle. */
export class BattleUI {
  private root: HTMLElement;
  private bars = el('<div class="absolute inset-0" aria-hidden="true"></div>');
  private nodes = new Map<number, HTMLElement>();
  private top: LiveView;
  private bottom: LiveView;

  constructor(parent: HTMLElement, private title: string, private view: BattleView, onRetreat: () => void) {
    this.root = el(`
      <div class="absolute inset-0 z-20">
        <div class="absolute inset-x-0 top-0 safe-top safe-x"><section class="panel pointer-events-auto mx-auto mt-2 max-w-xl px-4 pt-4 pb-2" data-top></section></div>
        <div class="absolute inset-x-0 bottom-0 safe-x safe-bottom"><div class="pointer-events-auto mx-auto flex max-w-xl gap-2" data-bottom></div></div>
      </div>`);
    this.root.prepend(this.bars);
    this.top = new LiveView(this.root.querySelector('[data-top]')!);
    this.bottom = new LiveView(this.root.querySelector('[data-bottom]')!);
    onAct(this.root, (act) => {
      if (act === 'auto') this.view.setAuto(!this.view.auto);
      if (act === 'skip') this.view.skip();
      if (act === 'retreat') return onRetreat();
      this.render();
    });
    view.onTurn = () => this.render();
    view.onDamage = (x, y, amount, strong) => {
      const n = el(`<div class="floater ${strong ? 'text-2xl text-gilt' : 'text-xl text-[#ffd2ca]'}" style="transform:translate(${x - 14}px,${y - 26}px)">−${amount}</div>`);
      this.bars.append(n);
      n.addEventListener('animationend', () => n.remove());
    };
    parent.append(this.root);
    this.render();
  }

  render(): void {
    const b = this.view.battle;
    const u = b.active;
    const def = UNITS[u.type];
    const mine = u.side === 'player';
    const status = this.view.auto ? t('Your captains are in command')
      : !mine ? t('The enemy is moving')
      : b.hasMoved ? say(t('Tap a red enemy to strike, or end the turn'))
      : say(t('Tap a blue hex to move or a red enemy to attack'));
    this.top.render(`
      <div class="flex items-center gap-3">
        <img src="${unitThumb(u.type, u.side)}" alt="" class="h-12 w-12 -my-1" />
        <div class="min-w-0 grow leading-snug">
          <div class="flex justify-between gap-3"><span class="font-display text-lg">${t(def.name)}</span><span class="text-sm text-mist whitespace-nowrap">${t('{0}, round {1}', this.title, b.round)}</span></div>
          <div class="text-sm ${mine ? '' : 'text-[#ffb3a6]'}">${status}</div>
        </div>
      </div>
      <p class="mt-1 text-xs text-mist short:hidden">${t('+{0}% against {1}. Hills add {2}% attack, forest blocks {3}% damage.', COUNTER_BONUS * 100, low(UNITS[def.strongAgainst].name), HILL_BONUS * 100, FOREST_COVER * 100)}</p>`);
    this.bottom.render(`
      <button class="btn grow ${this.view.auto ? '' : 'btn-gold'}" data-act="auto" aria-pressed="${this.view.auto}">${icons.sword} ${this.view.auto ? t('Take command') : t('Auto-Battle')}</button>
      <button class="btn" data-act="skip" ${mine && !this.view.auto ? '' : 'disabled'}>${t('End turn')}</button>
      <button class="btn" data-act="retreat">${t('Retreat')}</button>`);
  }

  frame(): void {
    const list = this.view.overlays();
    const seen = new Set<number>();
    for (const o of list) {
      seen.add(o.id);
      let n = this.nodes.get(o.id);
      if (!n) {
        n = el(`<div class="marker"><div class="w-11 rounded-sm bg-abyss p-[2px]"><i class="block h-1.5 origin-left" style="background:${o.side === 'player' ? '#5cb8f0' : '#f0604d'}"></i></div></div>`);
        this.nodes.set(o.id, n);
        this.bars.append(n);
      }
      n.style.transform = `translate3d(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px,0)`;
      (n.firstElementChild as HTMLElement).style.boxShadow = o.active ? '0 0 0 2px #f4b73b' : '';
      n.querySelector<HTMLElement>('i')!.style.transform = `scaleX(${o.ratio})`;
    }
    for (const [id, n] of this.nodes) if (!seen.has(id)) { n.remove(); this.nodes.delete(id); }
  }

  destroy(): void { this.root.remove(); }
}
