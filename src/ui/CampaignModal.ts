import { paintAtlas, VIEW, type Page } from '../assets/atlas';
import { unitThumb } from '../assets/thumbnails';
import type { AudioEngine } from '../audio/AudioEngine';
import { ARMY_LIMIT, armyOf, BUILDING_LIST, ERAS, PROVINCES, RAIDERS, UNITS, UNIT_IDS } from '../game/data';
import type { Game } from '../game/Game';
import type { Army, ProvinceDef, UnitId } from '../game/types';
import { later, low, t } from '../i18n';
import { costHtml, onAct, rewardHtml } from './dom';
import { icons } from './icons';
import { Modal } from './Modal';

type P = [number, number];
const V: Record<string, P> = {
  A: [105, 330], B: [90, 225], C: [165, 140], D: [290, 100], E: [420, 65], F: [560, 90], G: [690, 140], H: [735, 260], I: [690, 385], J: [560, 440], K: [420, 452], L: [280, 440], M: [170, 415],
  N: [260, 105], O: [365, 72], P: [485, 82], Q: [575, 130], R: [600, 235], S: [565, 345], T: [470, 408], U: [345, 422], W: [235, 385], X: [182, 295], Y: [185, 195],
  a: [215, 262], b: [330, 245], c: [355, 345], d: [468, 205], e: [500, 318], f: [610, 225], h: [245, 350],
  α: [96, 236], β: [122, 196], γ: [166, 202], δ: [172, 238], ε: [134, 262], ζ: [86, 300], η: [118, 286], θ: [142, 318], ι: [102, 346], κ: [172, 292], λ: [210, 276], μ: [222, 318], ν: [186, 334],
  ξ: [268, 168], ο: [332, 92], π: [432, 76], ρ: [528, 98], σ: [622, 72], τ: [708, 118], υ: [738, 210], φ: [728, 308], χ: [694, 398], ψ: [604, 444], ω: [510, 424], Γ: [418, 456], Δ: [328, 436], Θ: [262, 362], Λ: [292, 262],
  Ξ: [400, 196], Π: [424, 304], Σ: [540, 218], Φ: [566, 326],
  i: [320, 230], j: [450, 240], m: [665, 205], n: [728, 185], o: [752, 262], p: [712, 330], q: [655, 292], r: [86, 98], s: [138, 74], t: [188, 104], u: [150, 142], v: [98, 136],
};
/** `pts` lists the corners. A space starts another island. */
const REGIONS: Record<string, { pts: string; label: P; page?: Page }> = {
  home: { pts: 'BahLMA', label: [170, 342] },
  reed: { pts: 'BCDba', label: [215, 188] },
  flint: { pts: 'abcKLh', label: [300, 372] },
  copper: { pts: 'DEFdb', label: [432, 136] },
  cedar: { pts: 'bdec', label: [418, 282] },
  march: { pts: 'FGHfd', label: [620, 166] },
  citadel: { pts: 'dfHIJKce', label: [590, 345] },
  gull: { pts: 'YiWX', label: [252, 292], page: 'sea' },
  salt: { pts: 'NOPjiY', label: [365, 160], page: 'sea' },
  amber: { pts: 'ijTUW', label: [365, 345], page: 'sea' },
  storm: { pts: 'PQRj', label: [528, 185], page: 'sea' },
  ember: { pts: 'jRST', label: [518, 322], page: 'sea' },
  crown: { pts: 'mnopq', label: [700, 268], page: 'sea' },
  raiders: { pts: 'rstuv', label: [137, 118], page: 'sea' },
  compass: { pts: 'αβγδε ζηθι κλμν', label: [150, 262], page: 'new' },
  mist: { pts: 'ξοπΞΛ', label: [352, 158], page: 'new' },
  thunder: { pts: 'πρΣΦΠΞ', label: [484, 220], page: 'new' },
  glass: { pts: 'ΛΞΠΓΔΘ', label: [352, 342], page: 'new' },
  painted: { pts: 'ΠΦψωΓ', label: [508, 384], page: 'new' },
  cloud: { pts: 'ρστυΣ', label: [634, 150], page: 'new' },
  horizon: { pts: 'ΣυφχψΦ', label: [650, 300], page: 'new' },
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
const shape = (pts: string) => pts.split(' ').map((ring) => `M${[...ring].flatMap((p, i) => edge(p, ring[(i + 1) % ring.length])).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`).join('');

const SHIP = `<g stroke="#2a1b10" stroke-width="1" stroke-linejoin="round"><path d="M110 262h38l-7 13h-24z" fill="#7c5233"/><path d="M129 260v-32c10 5 16 14 17 25z" fill="#f3e8cf"/><path d="M127 258v-22c-7 5-11 12-12 19z" fill="#dccdac"/></g><path d="M104 278q8-6 16 0t16 0 16 0" fill="none" stroke="#e9f6f2" stroke-width="2" opacity=".7"/>`;
const sheets: Partial<Record<Page, string>> = {};
const PAGES: [Page, string][] = [['land', later('Continent')], ['sea', later('Across the sea')], ['new', later('New World')]];
const pageOf = (id: string): Page => REGIONS[id].page ?? 'land';

/** Breaks a name in two if it is long, or would run off the map. */
function lines(name: string, x: number): string {
  const half = name.length * 6.2, space = name.lastIndexOf(' ');
  if (space < 0 || (name.length < 16 && x - half > VIEW.x && x + half < VIEW.x + VIEW.w)) return name;
  const room = Math.max(space, name.length - space) * 6.7, at = Math.min(Math.max(x, VIEW.x + room), VIEW.x + VIEW.w - room);
  return `<tspan x="${at}">${name.slice(0, space)}</tspan><tspan x="${at}" dy="23">${name.slice(space + 1)}</tspan>`;
}

export class CampaignModal extends Modal {
  private page: Page = 'land';
  private selected = 'reed';
  private picking = false;
  private pick: Army = armyOf(() => 0);
  private paths = Object.fromEntries(Object.entries(REGIONS).map(([k, r]) => [k, shape(r.pts)]));

  constructor(parent: HTMLElement, private game: Game, audio: AudioEngine, private onFight: (p: ProvinceDef, army: Army) => void) {
    super(parent, t('Map'), 'max-w-5xl');
    this.body.addEventListener('keydown', (e) => {
      const t = (e.target as Element).closest<HTMLElement>('.province');
      if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.choose(t.dataset.arg!); }
    });
    onAct(this.body, (act, arg) => {
      const p = game.campaign.province(this.selected)!;
      if (act === 'province') this.choose(arg);
      else if (act === 'page') this.show(this.next(arg as Page));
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
    this.show(PROVINCES.find((p) => this.game.campaign.status(p) !== 'conquered')?.id ?? RAIDERS);
    this.render();
  }

  get sector(): { id: string; picking: boolean } { return { id: this.selected, picking: this.picking }; }

  private choose(id: string): void { this.show(id); this.render(); }

  private show(id: string): void {
    this.selected = id;
    this.page = pageOf(id);
    this.picking = false;
  }

  /** The sector to look at first on one of the maps. */
  private next(page: Page): string {
    return PROVINCES.find((p) => pageOf(p.id) === page && this.game.campaign.status(p) !== 'conquered')?.id ?? { land: 'citadel', sea: RAIDERS, new: 'horizon' }[page];
  }

  private size(): number { return UNIT_IDS.reduce((n, u) => n + this.pick[u], 0); }

  /** Fills the army with the strongest units, weighing whom they beat, who beats them and how far they reach. */
  private autoPick(p: ProvinceDef): void {
    const foes = UNIT_IDS.reduce((n, u) => n + (p.army[u] ?? 0), 0);
    const share = (match: (u: UnitId) => boolean) => UNIT_IDS.reduce((n, u) => n + (match(u) ? p.army[u] ?? 0 : 0), 0) / foes;
    const value = (u: UnitId) => {
      const { hp, attack, range, strongAgainst } = UNITS[u];
      return hp * attack * (1 + 0.25 * (range - 1)) * (1 + 0.5 * share((e) => e === strongAgainst)) * (1 - 0.4 * share((e) => UNITS[e].strongAgainst === u));
    };
    let room = ARMY_LIMIT;
    this.pick = armyOf(() => 0);
    for (const u of [...UNIT_IDS].sort((a, b) => value(b) - value(a))) {
      this.pick[u] = Math.min(room, this.game.state.army[u]);
      room -= this.pick[u];
    }
  }

  render(): void {
    if (!this.isOpen) return;
    const { page } = this;
    const shown = Object.entries(REGIONS).filter(([id]) => pageOf(id) === page);
    // The relief takes a moment to paint, so the page opens first and the picture follows.
    if (sheets[page]) this.body.style.setProperty('--atlas', `url(${sheets[page]})`);
    else {
      this.body.style.removeProperty('--atlas');
      setTimeout(() => { sheets[page] ??= paintAtlas(page, shown.map(([id, r]) => ({ id, path: this.paths[id], label: r.label }))); this.render(); }, 40);
    }
    const status = (id: string) => { const p = this.game.campaign.province(id); return p ? this.game.campaign.status(p) : 'conquered'; };
    const regions = shown.map(([id]) => {
      const p = this.game.campaign.province(id);
      const st = status(id);
      const wash = st === 'conquered' ? 'fill="#ffc64a" fill-opacity=".2"' : st === 'open' ? 'fill="#fff" fill-opacity="0"' : 'fill="#1d2830" fill-opacity=".52"';
      const attrs = p ? `class="province" tabindex="0" role="button" data-act="province" data-arg="${id}" aria-label="${t(p.name)}, ${t(st === 'conquered' ? 'yours' : st === 'open' ? 'open' : 'locked')}"` : '';
      return `<path ${attrs} d="${this.paths[id]}" ${wash} stroke="${st === 'conquered' ? '#ffd674' : '#f5ecd6'}" stroke-opacity="${st === 'conquered' ? 0.95 : 0.6}" stroke-width="2.5" stroke-dasharray="${st === 'conquered' ? 'none' : '7 5'}" stroke-linejoin="round"/>`;
    }).join('');
    const labels = shown.map(([id, r]) => {
      const p = this.game.campaign.province(id);
      const st = status(id);
      const [x, y] = r.label;
      const flag = st === 'conquered' ? `<path d="M${x} ${y - 17}v-30" stroke="#2a1b10" stroke-width="3.500" stroke-linecap="round"/><path d="M${x + 1} ${y - 47}q6 3 11 0t11 0l-4 8 4 7q-6 3-11 0t-11 0z" fill="#c8402f" stroke="#2a1b10"/>` : st === 'open' ? `<circle cx="${x}" cy="${y - 30}" r="12.500" fill="#c8402f" stroke="#fff3dc" stroke-width="2"/><path d="M${x - 5} ${y - 25}l10-10M${x + 5} ${y - 25}l-10-10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>` : '';
      return `${flag}<text x="${x}" y="${y}" text-anchor="middle" font-size="23" font-weight="700" fill="${st === 'conquered' || st === 'open' ? '#fff8e6' : '#d9dfdf'}" stroke="#1b2119" stroke-width="4.500" stroke-linejoin="round" paint-order="stroke" class="font-display">${lines(t(p?.name ?? 'Your valley'), x)}</text>`;
    }).join('');
    const tabs = PAGES.map(([id, label]) => `<button class="tab" role="tab" data-act="page" data-arg="${id}" aria-selected="${id === page}">${t(label)}</button>`).join('');
    this.paint(`
      <div class="mb-3 flex max-sm:justify-between max-sm:gap-3 max-sm:text-sm max-sm:[&>.tab]:px-0" role="tablist">${tabs}</div>
      <div class="grid items-start gap-4 md:grid-cols-[1.75fr_1fr] short:grid-cols-[1.3fr_1fr]">
        <svg viewBox="${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}" class="atlas w-full rounded-lg">
          ${regions}
          <path d="${this.paths[this.selected]}" fill="none" stroke="#1b2119" stroke-opacity=".5" stroke-width="9" stroke-linejoin="round" pointer-events="none"/>
          <path d="${this.paths[this.selected]}" fill="none" stroke="#fff" stroke-width="4.500" stroke-linejoin="round" pointer-events="none"/>
          <g pointer-events="none">${page === 'sea' ? SHIP : page === 'new' ? `<g transform="translate(-28 158)">${SHIP}</g>` : ''}${labels}</g>
        </svg>
        <div>${this.details(this.game.campaign.province(this.selected)!)}</div>
      </div>`);
  }

  private details(p: ProvinceDef): string {
    const g = this.game;
    const st = g.campaign.status(p);
    const foes = UNIT_IDS.filter((u) => p.army[u]).map((u) => `<span class="flex items-center gap-1"><img src="${unitThumb(u, 'enemy')}" alt="" class="niche h-11 w-11" />${p.army[u]} ${low(UNITS[u].name)}</span>`).join('');
    const have = UNIT_IDS.reduce((n, u) => n + g.state.army[u], 0);
    const plans = BUILDING_LIST.find((b) => b.province === p.id);
    let action = '';
    if (st === 'conquered') action = `<p class="flex items-center gap-2 font-semibold text-gilt">${icons.flag} ${t('This sector flies your banner.')}</p>`;
    else if (st === 'locked') action = `<p class="text-mist">${t('Take {0} first.', p.requires.filter((r) => !g.state.conquered.includes(r)).map((r) => t(PROVINCES.find((x) => x.id === r)!.name)).join(t(' and ')))}</p>`;
    else if (st === 'era-locked') action = `<p class="text-mist">${t('Reach {0} before your envoys or armies can go here.', t(`the ${ERAS[p.era].name}`))}</p>`;
    else if (this.picking) {
      action = `
        <p class="mb-2 text-sm">${t('Choose up to {0} units ({1} selected)', ARMY_LIMIT, this.size())}</p>
        ${UNIT_IDS.filter((u) => g.state.army[u]).map((u) => `
          <div class="army mb-1.5 flex items-center gap-2 rounded-lg bg-abyss/45 pl-1 pr-1.5">
            <img src="${unitThumb(u)}" alt="" class="niche h-12 w-12" />
            <span class="grow text-sm leading-tight"><b>${t(UNITS[u].name)}</b><span class="block text-mist">${t('Beats {0}', low(UNITS[UNITS[u].strongAgainst].name))}</span></span>
            <button class="btn btn-icon" data-act="less" data-arg="${u}" aria-label="${t('Fewer {0}', low(UNITS[u].name))}">−</button>
            <span class="w-11 text-center tabular-nums">${this.pick[u]}/${g.state.army[u]}</span>
            <button class="btn btn-icon" data-act="more" data-arg="${u}" aria-label="${t('More {0}', low(UNITS[u].name))}">+</button>
          </div>`).join('')}
        <div class="mt-3 flex gap-2"><button class="btn" data-act="back">${t('Back')}</button><button class="btn btn-red grow" data-act="fight" ${this.size() ? '' : 'disabled'}>${icons.sword} ${t('Begin battle')}</button></div>`;
    } else {
      action = `
        ${p.id === RAIDERS ? '' : `<button class="btn btn-gold mb-2.5 w-full justify-between" data-act="treaty"><span>${icons.treaty} ${t('Negotiate')}</span><span class="flex gap-3">${costHtml(p.negotiate)}</span></button>`}
        <button class="btn btn-red w-full" data-act="army" ${have ? '' : 'disabled'}>${icons.sword} ${t('Fight')}</button>
        ${have ? '' : `<p class="mt-2 text-sm text-mist">${t('Train units in a War Camp to fight for it.')}</p>`}`;
    }
    return `
      <h3 class="font-display text-2xl leading-tight">${t(p.name)}</h3>
      <p class="mt-1 text-sm text-mist short:hidden">${t(p.lore)}</p>
      ${st === 'conquered' ? '' : `<div class="mt-2 flex flex-wrap gap-x-4 text-sm">${foes}</div>`}
      <div class="mt-2 mb-4 flex flex-wrap items-center gap-x-3 gap-y-1"><span class="text-sm text-mist">${t('Reward')}</span>${rewardHtml(p.reward)}${plans ? `<span class="amount">${icons.build}${t('Plans for the {0}', t(plans.name))}</span>` : ''}</div>
      ${action}`;
  }
}
