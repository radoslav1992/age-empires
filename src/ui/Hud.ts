import { ERAS, HAPPY_THRESHOLD } from '../game/data';
import type { Game } from '../game/Game';
import { t } from '../i18n';
import { el, fmt, fmtTime, onAct } from './dom';
import { icons, type IconName } from './icons';

/** Bars that show how full the store of research points is. */
const PIPS = 10;

export type HudAction = 'build' | 'research' | 'map' | 'harvest' | 'shop' | 'account' | 'sound' | 'effects' | 'music' | 'diamonds' | 'hall' | 'share' | 'friends' | 'gift' | 'harbour' | 'square';

/** Resource lintel along the top and the action bar along the bottom. */
export class Hud {
  readonly top: HTMLElement;
  readonly bottom: HTMLElement;
  private side: HTMLElement;
  private sounds: HTMLElement;
  private shown: Record<string, number> = {};
  private nodes = new Map<string, HTMLElement>();
  private price = el('<span class="absolute -top-2 right-0 flex items-center gap-0.5 rounded bg-abyss px-1.5 py-0.5 text-xs font-bold"></span>');

  constructor(parent: HTMLElement, private game: Game, act: (a: HudAction) => void) {
    const stat = (key: string, icon: IconName, title: string) =>
      `<div class="flex items-center gap-1.5 lg:well" title="${title}"><span class="text-[1.05rem]">${icons[icon]}</span><span class="font-semibold tabular-nums" data-n="${key}" aria-label="${title}"></span></div>`;
    this.top = el(`
      <div class="absolute inset-x-0 top-0 z-10 pointer-events-auto lintel safe-top">
        <div class="safe-x flex flex-wrap items-center gap-x-3 max-[22.4rem]:gap-x-2 gap-y-0 text-[0.95rem] sm:gap-x-6 lg:gap-x-3 sm:flex-nowrap short:flex-nowrap">
          <button class="hidden min-h-11 font-display text-lg md:block text-gilt whitespace-nowrap" data-act="hall" data-n="era"></button>
          ${stat('coins', 'coins', t('Gold'))}
          ${stat('supplies', 'supplies', t('Supplies'))}
          <button class="flex min-h-11 items-center" data-act="diamonds" title="${t('Diamonds')}" aria-label="${t('Get diamonds')}">
            <span class="flex items-center gap-1.5 lg:well"><span class="text-[1.05rem]">${icons.diamonds}</span><span class="font-semibold tabular-nums" data-n="diamonds"></span>
            <span class="btn-gold grid h-5 w-5 max-[22.4rem]:hidden place-items-center rounded text-sm font-bold leading-none">+</span></span>
          </button>
          <div class="order-last flex basis-full items-center gap-x-5 max-[22.4rem]:gap-x-3 pb-1.5 sm:order-none sm:basis-auto sm:pb-0 sm:gap-x-6 lg:gap-x-3">
            ${stat('pop', 'population', t('Free workers of all workers'))}
            ${stat('happy', 'happy', t('Happiness. 120% or more earns 20% extra gold and supplies'))}
            <div class="flex items-center gap-1.5 lg:well" title="${t('Research points')}">
              <span class="text-[1.05rem]">${icons.rp}</span>
              <span class="hidden gap-[3px] lg:flex" data-pips>${'<i class="h-3.5 w-1.5 rounded-sm"></i>'.repeat(PIPS)}</span>
              <span class="font-semibold tabular-nums" data-n="rp"></span>
              <span class="text-xs text-mist tabular-nums" data-n="rpnext"></span>
            </div>
          </div>
          <div class="ml-auto flex">
            <button class="btn btn-quiet btn-icon max-sm:w-9" data-act="sound" aria-label="${t('Sound')}" title="${t('Sound')}" aria-expanded="false"></button>
            <button class="btn btn-quiet btn-icon max-sm:w-9" data-act="account" aria-label="${t('Account')}">${icons.user}</button>
          </div>
        </div>
        <div class="h-[9px] bg-abyss" style="background:var(--frieze) repeat-x center / auto 7px var(--color-abyss)"></div>
      </div>`);

    const tool = (act: HudAction, icon: IconName, label: string, extra = '') => `
      <button class="btn relative h-[3.9rem] grow basis-0 flex-col gap-0.5 px-1 text-xs short:h-12 short:flex-row short:gap-2 short:text-sm sm:grow-0 sm:basis-24 sm:text-sm short:sm:basis-auto short:px-3 ${extra}" data-act="${act}">
        <span class="text-2xl leading-none short:text-xl">${icons[icon]}</span><span class="flex items-center gap-1 whitespace-nowrap">${label}</span>
      </button>`;
    this.bottom = el(`
      <div class="absolute inset-x-0 bottom-0 z-10 safe-x safe-bottom">
        <nav class="pointer-events-auto mx-auto flex max-w-xl justify-center gap-2 sm:gap-3">
          ${tool('build', 'build', t('Build'), 'btn-gold')}
          ${tool('research', 'research', t('Research'))}
          ${tool('map', 'map', t('Map'))}
          ${tool('harvest', 'harvest', t('Collect all'))}
          ${tool('shop', 'shop', t('Shop'))}
        </nav>
      </div>`);
    const harvest = this.bottom.querySelector('[data-act=harvest]')!;
    harvest.append(this.price);

    this.side = el(`
      <div class="side absolute z-10 flex flex-col gap-3 pointer-events-auto">
        <button class="btn btn-icon relative hidden text-2xl" data-act="harbour" title="${t('Harbour')}" aria-label="${t('Harbour')}">${icons.ship}</button>
        <button class="btn btn-icon relative hidden text-2xl" data-act="square" title="${t('Town square')}" aria-label="${t('Town square')}">${icons.square}</button>
        <button class="btn btn-icon text-2xl" data-act="share" title="${t('Share your city')}" aria-label="${t('Share your city')}">${icons.share}</button>
        <button class="btn btn-icon relative text-2xl" data-act="friends" title="${t('Friends and rankings')}" aria-label="${t('Friends and rankings')}">${icons.friends}</button>
        <button class="btn btn-gold btn-icon pulse-hint hidden text-2xl" data-act="gift" title="${t('Daily gift')}" aria-label="${t('Collect the daily gift')}">${icons.gift}</button>
      </div>`);

    const row = (act: HudAction, label: string) => `<button class="flex min-h-11 w-full items-center justify-between gap-6 font-semibold" role="switch" data-act="${act}">${label}<i class="switch"></i></button>`;
    this.sounds = el(`<div class="sounds panel hidden px-4 pt-4 pb-2 pointer-events-auto" role="group" aria-label="${t('Sound')}">${row('effects', t('Sounds'))}${row('music', t('Music'))}</div>`);
    window.addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest?.('.sounds, [data-act=sound]')) this.showSounds(false); }, true);

    for (const root of [this.top, this.bottom, this.side, this.sounds]) onAct(root, (a) => act(a as HudAction));
    this.top.querySelectorAll<HTMLElement>('[data-n]').forEach((n) => this.nodes.set(n.dataset.n!, n));
    parent.append(this.top, this.bottom, this.side, this.sounds);
  }

  setSound(effects: boolean, music: boolean): void {
    this.top.querySelector('[data-act=sound]')!.innerHTML = effects || music ? icons.sound : icons.muted;
    this.sounds.querySelector('[data-act=effects]')!.setAttribute('aria-checked', String(effects));
    this.sounds.querySelector('[data-act=music]')!.setAttribute('aria-checked', String(music));
  }

  get soundsOpen(): boolean { return !this.sounds.classList.contains('hidden'); }

  showSounds(v: boolean): void {
    this.sounds.classList.toggle('hidden', !v);
    this.top.querySelector('[data-act=sound]')!.setAttribute('aria-expanded', String(v));
  }

  setVisible(v: boolean): void {
    this.top.classList.toggle('hidden', !v);
    this.bottom.classList.toggle('hidden', !v);
    this.side.classList.toggle('hidden', !v);
    if (!v) this.showSounds(false);
  }

  setBottomVisible(v: boolean): void {
    this.bottom.classList.toggle('hidden', !v);
    this.side.classList.toggle('hidden', !v);
  }

  giftReady(v: boolean): void { this.side.querySelector('[data-act=gift]')!.classList.toggle('hidden', !v); }

  /** Ships, orders and festivals come with the Bronze Age. */
  bronzeOpen(v: boolean): void { this.side.querySelectorAll('[data-act=harbour], [data-act=square]').forEach((b) => b.classList.toggle('hidden', !v)); }

  badge(act: HudAction, on: boolean): void {
    const b = (this.bottom.querySelector(`[data-act=${act}]`) ?? this.side.querySelector(`[data-act=${act}]`))!;
    const dot = b.querySelector('.badge');
    if (on && !dot) b.append(el('<span class="badge"></span>'));
    if (!on) dot?.remove();
  }

  hint(act: HudAction | null): void {
    this.bottom.querySelectorAll('[data-act]').forEach((b) => b.classList.toggle('pulse-hint', (b as HTMLElement).dataset.act === act));
    for (const a of ['harbour', 'square']) this.side.querySelector(`[data-act=${a}]`)!.classList.toggle('pulse-hint', act === a);
  }

  /** What collecting everything at once costs. */
  harvestCost(diamonds: number): void {
    this.price.classList.toggle('hidden', !diamonds);
    this.price.innerHTML = `${diamonds}${icons.diamonds}`;
    this.bottom.querySelector('[data-act=harvest]')!.setAttribute('aria-label', diamonds ? t('Collect all for {0} diamonds', diamonds) : t('Collect all'));
  }

  /** Called every frame: balances roll towards their new value. */
  frame(): void {
    for (const k of ['coins', 'supplies', 'diamonds'] as const) {
      const goal = this.game.state[k];
      const cur = this.shown[k] ?? goal;
      const next = Math.abs(goal - cur) < 1 ? goal : cur + (goal - cur) * 0.18;
      this.shown[k] = next;
      this.set(k, fmt(next, window.innerWidth < 640));
    }
  }

  tick(now: number): void {
    const { state, resources } = this.game;
    const pop = resources.population();
    const happy = resources.happiness();
    this.set('era', t(ERAS[state.era].name));
    this.set('pop', `${pop.free}/${pop.workers}`);
    this.set('happy', `${happy}%`);
    this.nodes.get('happy')!.style.color = happy >= HAPPY_THRESHOLD ? '#b7e07a' : '';
    const cap = resources.rpCap();
    this.set('rp', `${state.rp}/${cap}`);
    const next = resources.nextRpMs(now);
    this.set('rpnext', next === null ? '' : fmtTime(next));
    this.top.querySelectorAll<HTMLElement>('[data-pips] i').forEach((p, i) => (p.style.background = i < (state.rp / cap) * PIPS ? '#b48be6' : 'var(--color-abyss)'));
  }

  private set(key: string, v: string): void {
    const n = this.nodes.get(key)!;
    if (n.textContent !== v) n.textContent = v;
  }
}
