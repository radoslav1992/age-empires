import { unitThumb } from '../assets/thumbnails';
import type { AudioEngine } from '../audio/AudioEngine';
import { ARMY_LIMIT, ERAS, PROVINCES, UNITS, UNIT_IDS } from '../game/data';
import type { Game } from '../game/Game';
import type { Army, ProvinceDef, UnitId } from '../game/types';
import { costHtml, onAct, rewardHtml } from './dom';
import { icons } from './icons';
import { Modal } from './Modal';

type P = [number, number];
const V: Record<string, P> = {
  A: [105, 330], B: [90, 225], C: [165, 140], D: [290, 100], E: [420, 65], F: [560, 90], G: [690, 140], H: [735, 260], I: [690, 385], J: [560, 440], K: [420, 452], L: [280, 440], M: [170, 415],
  a: [215, 262], b: [330, 245], c: [355, 345], d: [468, 205], e: [500, 318], f: [610, 225], h: [245, 350],
};
const REGIONS: Record<string, { pts: string; label: P; tint: string }> = {
  home: { pts: 'BahLMA', label: [170, 342], tint: '#f4b73b' },
  reed: { pts: 'BCDba', label: [215, 188], tint: '#9cc56a' },
  flint: { pts: 'abcKLh', label: [300, 372], tint: '#c9b48a' },
  copper: { pts: 'DEFdb', label: [432, 136], tint: '#dfae63' },
  cedar: { pts: 'bdec', label: [418, 282], tint: '#6fa66a' },
  march: { pts: 'FGHfd', label: [620, 166], tint: '#b79a86' },
  citadel: { pts: 'dfHIJKce', label: [590, 345], tint: '#a9aec0' },
};

/** Roughens an edge the same way from both sides, so neighbouring regions share one border. */
function edge(p: string, q: string): P[] {
  const flip = p > q;
  const [a, b] = flip ? [V[q], V[p]] : [V[p], V[q]];
  const seed = a[0] * 13.7 + b[1] * 7.3 + a[1];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
  const n = Math.max(3, Math.round(len / 20));
  const out: P[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const w = Math.sin(t * Math.PI) * (Math.sin(seed + i * 2.1) * 8 + Math.sin(seed * 1.7 + i * 0.9) * 6);
    out.push([a[0] + (b[0] - a[0]) * t + nx * w, a[1] + (b[1] - a[1]) * t + ny * w]);
  }
  return flip ? out.reverse() : out;
}
const shape = (pts: string) => `M${[...pts].flatMap((p, i) => edge(p, pts[(i + 1) % pts.length])).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

const peak = (x: number, y: number, s = 1) => `<path d="M${x - 15 * s} ${y}l${15 * s} ${-24 * s} ${15 * s} ${24 * s}z" fill="#8a8791"/><path d="M${x} ${y - 24 * s}l${15 * s} ${24 * s}h${-10 * s}z" fill="#6f6c78"/><path d="M${x - 5 * s} ${y - 16 * s}l${5 * s} ${-8 * s} ${5 * s} ${8 * s} ${-5 * s} ${3 * s}z" fill="#fff"/>`;
const pine = (x: number, y: number) => `<path d="M${x - 7} ${y}l7-18 7 18z" fill="#3f7d4c"/>`;
const reedTuft = (x: number, y: number) => `<path d="M${x} ${y}v-13M${x - 5} ${y}l-2-10M${x + 5} ${y}l2-10" stroke="#4f7f3a" stroke-width="2.500"/>`;
const GLYPHS = `
  ${reedTuft(150, 215)}${reedTuft(262, 150)}${reedTuft(285, 215)}
  ${peak(265, 320, 0.7)}${peak(350, 425, 0.8)}
  <path d="M360 118q8-8 16 0t16 0M500 118q8-8 16 0t16 0" stroke="#2f8fb5" stroke-width="3" fill="none"/>
  ${pine(365, 268)}${pine(382, 276)}${pine(455, 252)}${pine(470, 262)}${pine(440, 330)}${pine(424, 336)}
  ${peak(660, 215, 0.9)}${peak(690, 224, 0.7)}${peak(545, 185, 0.6)}
  ${peak(500, 408, 1)}${peak(660, 320, 1.1)}${peak(530, 395, 0.7)}`;

export class CampaignModal extends Modal {
  private selected = 'reed';
  private picking = false;
  private pick: Army = { club: 0, spear: 0, archer: 0, heavy: 0 };
  private paths = Object.fromEntries(Object.entries(REGIONS).map(([k, r]) => [k, shape(r.pts)]));

  constructor(parent: HTMLElement, private game: Game, audio: AudioEngine, private onFight: (p: ProvinceDef, army: Army) => void) {
    super(parent, 'Continent', 'max-w-5xl');
    this.body.addEventListener('keydown', (e) => {
      const t = (e.target as Element).closest<HTMLElement>('.province');
      if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.choose(t.dataset.arg!); }
    });
    onAct(this.body, (act, arg) => {
      const p = PROVINCES.find((x) => x.id === this.selected)!;
      if (act === 'province') this.choose(arg);
      else if (act === 'treaty') audio.play(game.dispatch({ t: 'treaty', province: p.id }) ? 'victory' : 'error');
      else if (act === 'army') { this.picking = true; this.autoPick(p); }
      else if (act === 'back') this.picking = false;
      else if (act === 'more' && this.size() < ARMY_LIMIT) this.pick[arg as UnitId] = Math.min(game.state.army[arg as UnitId], this.pick[arg as UnitId] + 1);
      else if (act === 'less') this.pick[arg as UnitId] = Math.max(0, this.pick[arg as UnitId] - 1);
      else if (act === 'fight') { this.close(); this.onFight(p, { ...this.pick }); return; }
      if (act !== 'treaty') audio.play('click');
      this.render();
    });
  }

  override open(): void {
    super.open();
    this.picking = false;
    this.selected = PROVINCES.find((p) => this.game.campaign.status(p) !== 'conquered')?.id ?? 'citadel';
    this.render();
  }

  private choose(id: string): void { this.selected = id; this.picking = false; this.render(); }
  private size(): number { return UNIT_IDS.reduce((n, u) => n + this.pick[u], 0); }

  /** Fills the army with units that counter the defenders first. */
  private autoPick(p: ProvinceDef): void {
    const value = (u: UnitId) => UNITS[u].hp + UNITS[u].attack * 3 + (p.army[UNITS[u].strongAgainst] ?? 0) * 40;
    let room = ARMY_LIMIT;
    this.pick = { club: 0, spear: 0, archer: 0, heavy: 0 };
    for (const u of [...UNIT_IDS].sort((a, b) => value(b) - value(a))) {
      this.pick[u] = Math.min(room, this.game.state.army[u]);
      room -= this.pick[u];
    }
  }

  render(): void {
    if (!this.isOpen) return;
    const regions = Object.entries(REGIONS).map(([id, r]) => {
      const p = PROVINCES.find((x) => x.id === id);
      const st = p ? this.game.campaign.status(p) : 'conquered';
      const fill = st === 'conquered' ? '#f4b73b' : st === 'open' ? r.tint : '#8fa39b';
      const attrs = p ? `class="province" tabindex="0" role="button" data-act="province" data-arg="${id}" aria-label="${p.name}, ${st === 'conquered' ? 'yours' : st === 'open' ? 'open' : 'locked'}"` : '';
      return `<path ${attrs} d="${this.paths[id]}" fill="${fill}" stroke="#f7ead0" stroke-width="3" stroke-linejoin="round"/>`;
    }).join('');
    const labels = Object.entries(REGIONS).map(([id, r]) => {
      const p = PROVINCES.find((x) => x.id === id);
      const st = p ? this.game.campaign.status(p) : 'conquered';
      const [x, y] = r.label;
      const flag = st === 'conquered' ? `<path d="M${x} ${y - 16}v-28" stroke="#5f3d25" stroke-width="3"/><path d="M${x + 1} ${y - 44}h20l-5 7 5 7h-20z" fill="#d2503f"/>` : st === 'open' ? `<circle cx="${x}" cy="${y - 28}" r="12" fill="#d2503f"/><path d="M${x - 5} ${y - 23}l10-10M${x + 5} ${y - 23}l-10-10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>` : '';
      return `${flag}<text x="${x}" y="${y}" text-anchor="middle" font-size="23" font-weight="700" fill="#17363f" stroke="#f7ead0" stroke-width="4" paint-order="stroke" class="font-display">${p?.name ?? 'Your valley'}</text>`;
    }).join('');
    const sel = REGIONS[this.selected];
    this.body.innerHTML = `
      <div class="grid items-start gap-4 md:grid-cols-[1.75fr_1fr] short:grid-cols-[1.3fr_1fr]">
        <svg viewBox="60 35 710 445" class="w-full rounded-lg" style="background:#4aa3bd">
          <path d="${Object.values(this.paths).join('')}" fill="#e9d6a2" stroke="#8fd6d8" stroke-width="22" stroke-linejoin="round"/>
          ${regions}
          <path d="${this.paths[this.selected]}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round" pointer-events="none"/>
          <g pointer-events="none">${GLYPHS}${labels}</g>
        </svg>
        <div>${sel ? this.details(PROVINCES.find((p) => p.id === this.selected)!) : ''}</div>
      </div>`;
  }

  private details(p: ProvinceDef): string {
    const g = this.game;
    const st = g.campaign.status(p);
    const foes = UNIT_IDS.filter((u) => p.army[u]).map((u) => `<span class="flex items-center gap-1"><img src="${unitThumb(u, 'enemy')}" alt="" class="h-11 w-11" />${p.army[u]} ${UNITS[u].name}</span>`).join('');
    const have = UNIT_IDS.reduce((n, u) => n + g.state.army[u], 0);
    let action = '';
    if (st === 'conquered') action = `<p class="flex items-center gap-2 font-semibold text-gilt">${icons.flag} This sector flies your banner.</p>`;
    else if (st === 'locked') action = `<p class="text-mist">Take ${p.requires.filter((r) => !g.state.conquered.includes(r)).map((r) => PROVINCES.find((x) => x.id === r)!.name).join(' and ')} first.</p>`;
    else if (st === 'era-locked') action = `<p class="text-mist">Reach the ${ERAS[p.era].name} before your envoys or armies can go here.</p>`;
    else if (this.picking) {
      action = `
        <p class="mb-2 text-sm">Choose up to ${ARMY_LIMIT} units (${this.size()} selected)</p>
        ${UNIT_IDS.filter((u) => g.state.army[u]).map((u) => `
          <div class="mb-1.5 flex items-center gap-2 rounded-lg bg-abyss/50 pl-1 pr-1.5">
            <img src="${unitThumb(u)}" alt="" class="h-12 w-12" />
            <span class="grow text-sm leading-tight"><b>${UNITS[u].name}</b><span class="block text-mist">Beats ${UNITS[UNITS[u].strongAgainst].name}</span></span>
            <button class="btn btn-icon" data-act="less" data-arg="${u}" aria-label="Fewer ${UNITS[u].name}">−</button>
            <span class="w-11 text-center tabular-nums">${this.pick[u]}/${g.state.army[u]}</span>
            <button class="btn btn-icon" data-act="more" data-arg="${u}" aria-label="More ${UNITS[u].name}">+</button>
          </div>`).join('')}
        <div class="mt-3 flex gap-2"><button class="btn" data-act="back">Back</button><button class="btn btn-red grow" data-act="fight" ${this.size() ? '' : 'disabled'}>${icons.sword} Begin battle</button></div>`;
    } else {
      action = `
        <button class="btn btn-gold mb-2.5 w-full justify-between" data-act="treaty"><span>${icons.treaty} Negotiate</span><span class="flex gap-3">${costHtml(p.negotiate)}</span></button>
        <button class="btn btn-red w-full" data-act="army" ${have ? '' : 'disabled'}>${icons.sword} Fight</button>
        ${have ? '' : '<p class="mt-2 text-sm text-mist">Train units in a War Camp to fight for it.</p>'}`;
    }
    return `
      <h3 class="font-display text-2xl leading-tight">${p.name}</h3>
      <p class="mt-1 text-sm text-mist short:hidden">${p.lore}</p>
      ${st === 'conquered' ? '' : `<div class="mt-2 flex flex-wrap gap-x-4 text-sm">${foes}</div>`}
      <div class="mt-2 mb-4 flex flex-wrap items-center gap-x-3 gap-y-1"><span class="text-sm text-mist">Reward</span>${rewardHtml(p.reward)}</div>
      ${action}`;
  }
}
