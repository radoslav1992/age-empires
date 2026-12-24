import { icons } from './icons';
import { el } from './dom';

/** Dialog shell shared by every full-size panel. */
export class Modal {
  readonly root: HTMLElement;
  readonly body: HTMLElement;
  private opener: Element | null = null;
  onClose: () => void = () => {};

  constructor(parent: HTMLElement, title: string, size = 'max-w-3xl', private closable = true) {
    this.root = el(`
      <div class="modal-scrim hidden" role="dialog" aria-modal="true" aria-label="${title}">
        <section class="panel modal outline-none ${size}" tabindex="-1">
          <header class="flex items-center gap-3 px-4 pt-3 pb-2 sm:px-5">
            <h2 class="font-display text-xl sm:text-2xl grow" data-title>${title}</h2>
            ${closable ? `<button class="btn btn-quiet btn-icon" data-close aria-label="Close">${icons.close}</button>` : ''}
          </header>
          <div class="modal-body scroll" data-body></div>
        </section>
      </div>`);
    this.body = this.root.querySelector('[data-body]')!;
    this.root.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (closable && (t === this.root || t.closest('[data-close]'))) this.close();
    });
    this.root.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const f = [...this.root.querySelectorAll<HTMLElement>('button:not([disabled]),input,[tabindex="0"]')].filter((n) => n.offsetParent);
      const edge = e.shiftKey ? f[0] : f[f.length - 1];
      if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0])?.focus(); }
    });
    parent.append(this.root);
  }

  get isOpen(): boolean { return !this.root.classList.contains('hidden'); }
  get canDismiss(): boolean { return this.closable; }
  setTitle(t: string): void { this.root.querySelector('[data-title]')!.textContent = t; }

  open(): void {
    this.opener = document.activeElement;
    this.root.classList.remove('hidden');
    this.root.querySelector<HTMLElement>('.modal')!.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.isOpen) return;
    this.root.classList.add('hidden');
    (this.opener as HTMLElement | null)?.focus?.({ preventScroll: true });
    this.onClose();
  }
}
