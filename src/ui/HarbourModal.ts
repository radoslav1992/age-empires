import { shipThumb } from '../assets/thumbnails';
import type { AudioEngine } from '../audio/AudioEngine';
import { clock } from '../game/clock';
import { ERAS, HARBOUR, ROUTES } from '../game/data';
import type { Game } from '../game/Game';
import type { Voyage } from '../game/types';
import { later, t, tn } from '../i18n';
import { costHtml, fmtTime, onAct, setLive } from './dom';
import { Modal } from './Modal';

export const SHIP_NAMES = [later('Sea Swallow'), later('Grey Gull'), later('Morning Star')];

/** Where ships are sent out, unloaded and added to. */
export class HarbourModal extends Modal {
  /** `onSail` is called when the last ship in port has been sent out. */
  constructor(parent: HTMLElement, private game: Game, audio: AudioEngine, private onSail: () => void) {
    super(parent, t('Harbour'), 'max-w-2xl');
    onAct(this.body, (act, arg) => {
      if (act === 'quay') audio.play(game.dispatch({ t: 'quay' }) ? 'build' : 'error');
      else if (act === 'unload') game.dispatch({ t: 'unload' });
      else if (act === 'sail') {
        const ok = game.dispatch({ t: 'sail', route: arg });
        audio.play(ok ? 'sail' : 'error');
        if (ok && !game.harbour.idle()) { this.close(); this.onSail(); return; }
      }
      this.render();
    });
  }

  override open(): void { super.open(); this.render(); }

  render(): void {
    if (!this.isOpen) return;
    const { state } = this.game, { level, finishAt, startedAt, ships } = state.harbour, now = clock.now();
    const live: Record<string, string | number> = {};
    if (finishAt !== null) { live.work = fmtTime(finishAt - now); live.done = Math.min(1, (now - startedAt) / Math.max(1, finishAt - startedAt)); }
    ships.forEach((v, i) => { if (v) { live[`t${i}`] = fmtTime(v.finishAt - now); live[`p${i}`] = Math.min(1, (now - v.startedAt) / (v.finishAt - v.startedAt)); } });
    this.paint(state.era < HARBOUR[0].era ? this.early() : level ? this.fleet(now) + this.routes() + this.works() : `
      <p class="mb-4">${t('The bay below your city is deep and sheltered. With a quay there, a ship can carry goods to far shores and bring others back while you see to your city, or sleep.')}</p>${this.works()}`);
    setLive(this.body, live);
  }

  private early(): string {
    return `<p>${t('So far your people only fish from a small boat in this bay. In {0} they will learn to build ships that cross the sea.', t(`the ${ERAS[HARBOUR[0].era].name}`))}</p>`;
  }

  private fleet(now: number): string {
    const { state, harbour } = this.game, home = harbour.home(now);
    const status = (v: Voyage | null, i: number) => {
      if (!v) return `<p class="text-sm text-mist">${t('In port, ready to sail')}</p>`;
      const to = t(ROUTES.find((r) => r.id === v.route)!.name);
      if (harbour.isHome(v, now)) return `<p class="flex flex-wrap items-center gap-x-3 text-sm"><span>${t('Back from the {0}', to)}</span>${costHtml(v.cargo)}</p>`;
      return `<p class="flex justify-between gap-3 text-sm text-mist"><span>${t('Sailing to the {0} and back', to)}</span><span data-live="t${i}" class="tabular-nums whitespace-nowrap"></span></p><div class="bar mt-1.5 h-1.5"><i data-bar="p${i}"></i></div>`;
    };
    return `<ul class="grid gap-2">${state.harbour.ships.map((v, i) => `
      <li class="flex items-center gap-3 rounded-lg bg-tile px-3 py-2">
        <img src="${shipThumb(state.era, !!v && !harbour.isHome(v, now), state.themes.sails)}" alt="" class="h-14 w-14 -my-1 short:h-10 short:w-10" />
        <div class="min-w-0 grow"><h3 class="font-display text-lg leading-tight">${t(SHIP_NAMES[i])}</h3>${status(v, i)}</div>
      </li>`).join('')}</ul>
      ${home.length ? `<button class="btn btn-gold mt-3 w-full" data-act="unload">${tn(home.length, 'Unload the ship', 'Unload {0} ships', home.length)}</button>` : ''}`;
  }

  private routes(): string {
    const { state, harbour } = this.game, idle = harbour.idle();
    return `<h3 class="mt-5 font-display text-xl">${t('Where to?')}</h3>
      <p class="text-sm text-mist">${idle ? t('You pay when the ship leaves, and it returns with the cargo shown.') : harbour.home().length ? t('Unload a ship to send it out again.') : t('Every ship is at sea. You can send one out again when it is back.')}</p>
      <ul class="mt-2.5 grid gap-2">${ROUTES.map((r) => {
        const { cost, cargo } = harbour.terms(r), open = state.era >= r.era;
        return `<li class="flex items-center gap-3 rounded-lg bg-tile px-3 py-2.5 ${open ? '' : 'opacity-60'}">
          <div class="min-w-0 grow">
            <h4 class="flex flex-wrap items-baseline gap-x-2.5"><span class="font-display text-lg leading-tight">${t(r.name)}</span><span class="text-sm text-mist">${fmtTime(harbour.sailMs(r))}</span></h4>
            ${open ? `<p class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5"><span class="flex gap-2">${costHtml(cost, state)}</span><span class="text-sm text-mist">${t('for')}</span><span class="flex gap-3 font-semibold">${costHtml(cargo)}</span></p>` : `<p class="text-sm">${t(r.blurb)}</p>`}
          </div>
          ${open ? `<button class="btn ${idle ? 'btn-gold' : ''} shrink-0" data-act="sail" data-arg="${r.id}" aria-label="${t('Set sail for the {0}', t(r.name))}" ${idle && this.game.resources.canAfford(cost) ? '' : 'disabled'}>${t('Set sail')}</button>` : `<span class="shrink-0 text-sm text-mist">${t(ERAS[r.era].name)}</span>`}
        </li>`;
      }).join('')}</ul>`;
  }

  /** The next level: under construction, for sale or still to come. */
  private works(): string {
    const { state, harbour } = this.game, { level, finishAt } = state.harbour, step = harbour.next();
    const head = level ? `<h3 class="mt-5 font-display text-xl">${t('Enlarge the harbour')}</h3>` : '';
    if (finishAt !== null) return `${level ? `<h3 class="mt-5 font-display text-xl">${t('Under construction')}</h3>` : ''}<div class="${level ? 'mt-1' : ''} flex justify-between text-sm"><span>${level ? t('A new berth, with a ship of its own') : t('The quay is being built')}</span><span data-live="work" class="tabular-nums"></span></div><div class="bar mt-1.5"><i data-bar="done"></i></div>`;
    if (!step) return '';
    if (state.era < step.era) return `${head}<p class="text-sm text-mist">${t('Room for another ship comes with {0}.', t(`the ${ERAS[step.era].name}`))}</p>`;
    return `${head}${level ? `<p class="text-sm text-mist">${t('One more berth, with a ship of its own.')}</p>` : ''}
      <button class="btn btn-gold ${level ? 'mt-2.5' : ''} w-full flex-wrap gap-x-3 gap-y-0.5" data-act="quay"><span>${level ? t('Add a berth') : t('Build the harbour')}</span><span class="flex gap-3">${costHtml(step.cost)}</span></button>
      <p class="mt-1.5 text-sm text-mist">${t('Takes {0}.', fmtTime(step.ms))}${level ? ` ${t('Your other ships can sail meanwhile.')}` : ''}</p>`;
  }
}
