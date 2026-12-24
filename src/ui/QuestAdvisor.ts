import { QUESTS } from '../game/data';
import type { Game } from '../game/Game';
import { el, LiveView, onAct, rewardHtml } from './dom';
import type { HudAction } from './Hud';

/** Which action-bar button helps with each quest. */
const HELP: (HudAction | null)[] = ['build', 'build', null, 'build', null, 'build', 'research', 'build', 'map', 'research'];

export class QuestAdvisor {
  readonly root: HTMLElement;
  private view: LiveView;
  private open = window.innerWidth >= 640;

  constructor(parent: HTMLElement, private game: Game, private onClaim: () => void) {
    this.root = el('<aside class="quest panel pointer-events-auto absolute left-2 z-10 w-[min(17.5rem,calc(100vw-1rem))] px-3.5 pt-4 pb-3 sm:left-4" aria-label="Quest advisor"></aside>');
    this.view = new LiveView(this.root);
    onAct(this.root, (act) => {
      if (act === 'toggle') { this.open = !this.open; this.render(); }
      if (act === 'claim' && this.game.dispatch({ t: 'claim' })) this.onClaim();
    });
    parent.append(this.root);
  }

  hint(): HudAction | null {
    return this.game.quests.isReady() || this.open === undefined ? null : HELP[this.game.state.quest] ?? null;
  }

  setVisible(v: boolean): void { this.root.classList.toggle('invisible', !v); }

  render(): void {
    const q = this.game.quests.current();
    if (!q) { this.root.classList.add('hidden'); return; }
    const ready = this.game.quests.isReady();
    const show = this.open || ready;
    this.view.render(`
      <button class="flex w-full items-baseline gap-2 text-left" data-act="toggle" aria-expanded="${show}">
        <span class="grow font-display text-[1.08rem] leading-snug">${q.title}</span>
        <span class="text-sm text-mist tabular-nums whitespace-nowrap">${ready ? 'Done' : '<span data-live="n"></span>'}</span>
      </button>
      ${show ? `
        ${ready ? '' : `<p class="mt-1 text-sm leading-snug text-mist short:hidden">${q.hint}</p>`}
        <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">${rewardHtml(q.reward)}</div>
        ${ready ? '<button class="btn btn-gold mt-2.5 w-full" data-act="claim">Claim reward</button>' : ''}` : ''}
      <div class="bar mt-2.5 h-1.5" title="Quest ${this.game.state.quest + 1} of ${QUESTS.length}"><i data-bar="p"></i></div>`,
      { n: `${this.game.quests.progress()}/${q.target}`, p: this.game.quests.progress() / q.target });
  }
}
