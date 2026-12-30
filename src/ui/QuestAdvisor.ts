import { QUESTS } from '../game/data';
import type { Game } from '../game/Game';
import { t } from '../i18n';
import { el, LiveView, onAct, rewardHtml, say } from './dom';
import type { HudAction } from './Hud';

export class QuestAdvisor {
  readonly root: HTMLElement;
  private view: LiveView;
  private open = window.innerWidth >= 640;

  constructor(parent: HTMLElement, private game: Game, private onClaim: () => void, private tips: { on: boolean; toggle(): void }) {
    this.root = el(`<aside class="quest panel pointer-events-auto absolute left-2 z-10 w-[min(17.5rem,calc(100vw-4.75rem))] px-3.5 pt-4 pb-3 sm:left-4" aria-label="${t('Quest advisor')}"></aside>`);
    this.view = new LiveView(this.root);
    onAct(this.root, (act) => {
      if (act === 'toggle') { this.open = !this.open; this.render(); }
      if (act === 'tips') { this.tips.toggle(); this.render(); }
      if (act === 'claim' && this.game.dispatch({ t: 'claim' })) this.onClaim();
    });
    parent.append(this.root);
  }

  hint(): HudAction | null {
    return this.game.quests.isReady() ? null : this.game.quests.current().help ?? null;
  }

  setVisible(v: boolean): void { this.root.classList.toggle('invisible', !v); }

  render(): void {
    const q = this.game.quests.current();
    const n = this.game.state.quest;
    const ready = this.game.quests.isReady();
    const show = this.open || ready;
    this.view.render(`
      <button class="flex w-full items-baseline gap-2 text-left" data-act="toggle" aria-expanded="${show}">
        <span class="grow font-display text-[1.08rem] leading-snug">${t(q.title)}</span>
        <span class="text-sm text-mist tabular-nums whitespace-nowrap">${ready ? t('Done') : '<span data-live="n"></span>'}</span>
      </button>
      ${show ? `
        <p class="mt-1 text-sm leading-snug text-mist short:hidden">${ready ? t(q.lesson ?? '') : say(t(q.hint))}</p>
        <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">${rewardHtml(q.reward)}
          ${this.game.quests.isIntro() && !ready ? `<button class="-my-2 ml-auto py-2 text-mist underline underline-offset-2" data-act="tips">${this.tips.on ? t('Hide tips') : t('Show tips')}</button>` : ''}</div>
        ${ready ? `<button class="btn btn-gold mt-2.5 w-full" data-act="claim">${t('Claim reward')}</button>` : ''}` : ''}
      <div class="bar mt-2.5 h-1.5" title="${n < QUESTS.length ? t('Quest {0} of {1}', n + 1, QUESTS.length) : t('Decree {0}', n - QUESTS.length + 1)}"><i data-bar="p"></i></div>`,
      { n: `${this.game.quests.progress()}/${q.target}`, p: this.game.quests.progress() / q.target });
  }
}
