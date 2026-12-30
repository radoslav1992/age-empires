import { ERAS, PROVINCES } from '../game/data';
import type { Game } from '../game/Game';
import { t } from '../i18n';
import { api } from '../services/api';
import type { HelpReply } from '../services/friends';
import { INVITE_DIAMONDS, type VisitReply } from '../services/share';
import { el, esc, fmt, onAct } from './dom';
import { icons } from './icons';
import { BASE } from './pages';
import { applyTheme } from './theme';

/** What a visitor sees around someone else's city: whose it is, what friends can do here, and the way to a city of their own. */
export function showVisit(root: HTMLElement, game: Game, visit: VisitReply, code: string): void {
  const { state, resources } = game;
  applyTheme(state.era);
  const owner = visit.name ?? t('your friend');
  const title = visit.name ? t('{0}’s city', visit.name) : t('A friend’s city');
  document.title = t('{0} in Mud to Marble', title);
  const fact = (icon: string, text: string) => `<span class="amount font-normal"><span class="text-[1.05rem]">${icon}</span>${text}</span>`;
  const panel = el('<section class="panel pointer-events-auto mx-auto max-w-md px-4 pt-5 pb-4 text-center"></section>');
  const foot = el('<div class="absolute inset-x-0 bottom-0 z-10 safe-x safe-bottom"></div>');
  foot.append(panel);
  root.append(
    el(`<header class="absolute inset-x-0 top-0 z-10 pointer-events-auto lintel safe-top">
      <div class="safe-x flex min-h-12 flex-wrap items-center gap-x-5 gap-y-0.5 py-1.5">
        <h1 class="font-display text-xl text-gilt sm:text-2xl">${esc(title)}</h1>
        <p class="flex flex-wrap items-center gap-x-4 text-sm">
          <span>${t(ERAS[state.era].name)}</span>${fact(icons.population, String(resources.population().total))}${fact(icons.happy, `${resources.happiness()}%`)}${state.conquered.length ? fact(icons.flag, t('{0} of {1} sectors', state.conquered.length, PROVINCES.length)) : ''}
        </p>
      </div>
      <div class="h-[9px] bg-abyss" style="background:var(--frieze) repeat-x center / auto 7px var(--color-abyss)"></div></header>`),
    foot,
  );

  let { friend } = visit;
  let text = '';
  let leaving = false;
  const home = (gold: boolean) => `<a class="btn ${gold ? 'btn-gold' : ''} grow" href="${BASE}/">${t('Back to my city')}</a>`;
  const say = (s: string) => `<p class="mb-3" role="status">${s}</p>`;
  const draw = () => {
    if (visit.mine) panel.innerHTML = say(t('This is how friends see your city.')) + `<div class="flex">${home(true)}</div>`;
    else if (!visit.me) {
      panel.innerHTML = `<p class="mb-3">${t('Found your own settlement and lead it from the Stone Age to the Renaissance. This invitation adds {0} diamonds and makes you two friends.', INVITE_DIAMONDS)}</p>
        <a class="btn btn-gold w-full" href="${BASE}/#from=${code}">${t('Start your own city')}</a>`;
    } else if (leaving) {
      panel.innerHTML = say(t('End your friendship with {0}? You can then no longer visit or help each other.', esc(owner)))
        + `<div class="flex gap-2"><button class="btn btn-red grow" data-act="end">${t('End friendship')}</button><button class="btn grow" data-act="stay">${t('Stay friends')}</button></div>`;
    } else if (!friend) {
      panel.innerHTML = say(text || t('You are visiting. As friends, you and {0} can help each other every day, and see each other’s city, age and points.', esc(owner)))
        + `<div class="flex gap-2 max-[24rem]:flex-col"><button class="btn btn-gold grow" data-act="add">${t('Become friends')}</button>${home(false)}</div>`;
    } else {
      panel.innerHTML = say(text || (friend.helped ? t('You have helped here today. Come back tomorrow.') : t('Lend {0} a hand. It brings gold and supplies to both of your cities.', esc(owner))))
        + `<div class="flex gap-2">${friend.helped ? '' : `<button class="btn btn-gold grow" data-act="help">${t('Help this city')}</button>`}${home(friend.helped)}</div>
          <button class="btn btn-quiet -mb-2 mt-1 text-sm text-mist underline" data-act="leave">${t('End friendship')}</button>`;
    }
  };
  const busy = (on: boolean) => panel.querySelectorAll('button').forEach((b) => (b.disabled = on));
  onAct(panel, (act) => void (async () => {
    text = '';
    if (act === 'leave' || act === 'stay') { leaving = act === 'leave'; return draw(); }
    busy(true);
    try {
      if (act === 'add') {
        friend = { id: (await api<{ id: string }>('befriend', { code })).id, helped: false };
        text = t('You and {0} are friends now. Lend a hand while you are here.', esc(owner));
      } else if (act === 'help') {
        const { reward } = await api<HelpReply>('help', { city: visit.me, friend: friend!.id });
        friend!.helped = true;
        text = t('Thank you! You take home {0} gold and {1} supplies.', fmt(reward.coins), fmt(reward.supplies));
        for (const b of state.buildings) if (b.def !== 'road' && b.built) game.bus.emit('building:collected', { building: b, coins: 1, supplies: 0 });
      } else if (act === 'end') {
        await api('unfriend', { friend: friend!.id });
        location.href = `${BASE}/`;
        return;
      }
    } catch (err) {
      text = esc((err as Error).message);
      leaving = false;
    }
    draw();
  })());
  draw();
}
