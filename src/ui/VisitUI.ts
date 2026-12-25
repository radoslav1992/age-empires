import { ERAS, PROVINCES } from '../game/data';
import type { Game } from '../game/Game';
import { INVITE_DIAMONDS, type VisitReply } from '../services/share';
import { el, esc } from './dom';
import { icons } from './icons';
import { applyTheme } from './theme';

/** What a visitor sees around someone else's city: whose it is, and the way to a city of their own. */
export function showVisit(root: HTMLElement, game: Game, visit: VisitReply, code: string): void {
  const { state, resources } = game;
  applyTheme(state.era);
  const title = visit.name ? `${esc(visit.name)}’s city` : 'A friend’s city';
  document.title = `${visit.name ? `${visit.name}’s city` : 'A friend’s city'} in Age Empires`;
  const fact = (icon: string, text: string) => `<span class="amount font-normal"><span class="text-[1.05rem]">${icon}</span>${text}</span>`;
  root.append(
    el(`<header class="absolute inset-x-0 top-0 z-10 pointer-events-auto lintel safe-top">
      <div class="safe-x flex min-h-12 flex-wrap items-center gap-x-5 gap-y-0.5 py-1.5">
        <h1 class="font-display text-xl text-gilt sm:text-2xl">${title}</h1>
        <p class="flex flex-wrap items-center gap-x-4 text-sm">
          <span>${ERAS[state.era].name}</span>${fact(icons.population, String(resources.population().total))}${fact(icons.happy, `${resources.happiness()}%`)}${state.conquered.length ? fact(icons.flag, `${state.conquered.length} of ${PROVINCES.length} sectors`) : ''}
        </p>
      </div>
      <div class="h-[9px] bg-abyss" style="background:var(--frieze) repeat-x center / auto 7px var(--color-abyss)"></div></header>`),
    el(`<div class="absolute inset-x-0 bottom-0 z-10 safe-x safe-bottom"><section class="panel pointer-events-auto mx-auto max-w-md px-4 pt-5 pb-4 text-center">
      ${visit.mine ? '<p class="mb-3">This is how friends see your city.</p>'
    : visit.hasCity ? '<p class="mb-3">You are visiting. Drag to look around.</p>'
      : `<p class="mb-3">Found your own settlement and lead it from the Stone Age to the Renaissance. This invitation adds ${INVITE_DIAMONDS} diamonds.</p>`}
      <a class="btn btn-gold w-full" href="/${visit.hasCity ? '' : `#from=${code}`}">${visit.hasCity ? 'Back to my city' : 'Start your own city'}</a></section></div>`),
  );
}
