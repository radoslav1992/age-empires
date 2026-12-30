import type { Game } from '../game/Game';
import { t } from '../i18n';
import { costHtml, el, onAct } from './dom';

/** Shown while a look from the shop is being tried on in the city. */
export class TrialBar {
  private root = el(`<div class="absolute inset-x-0 bottom-0 z-20 hidden safe-x safe-bottom" role="region" aria-label="${t('Trying on')}"></div>`);

  constructor(parent: HTMLElement, private game: Game, hooks: { buy(): void; back(): void; more(): void }) {
    onAct(this.root, (act) => { if (act === 'buy') hooks.buy(); else if (act === 'more') hooks.more(); else hooks.back(); });
    parent.append(this.root);
  }

  render(): void {
    const { trial, state } = this.game;
    this.root.classList.toggle('hidden', !trial);
    if (!trial) return;
    const poor = state.diamonds < trial.diamonds;
    this.root.innerHTML = `
      <section class="panel pointer-events-auto mx-auto flex max-w-2xl flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3">
        <div class="min-w-0 grow basis-52"><h2 class="font-display text-lg leading-tight">${t(trial.name)}</h2><p class="text-sm text-mist">${poor ? t('You need {0} more diamonds for this one.', trial.diamonds - state.diamonds) : t('Only you can see it so far. Have a look around.')}</p></div>
        <div class="flex grow gap-2"><button class="btn grow" data-act="back">${t('Back to shop')}</button>${poor ? `<button class="btn btn-gem grow" data-act="more">${t('Get diamonds')}</button>` : `<button class="btn btn-gem grow" data-act="buy">${t('Unlock')} ${costHtml({ diamonds: trial.diamonds }, state)}</button>`}</div>
      </section>`;
  }
}
