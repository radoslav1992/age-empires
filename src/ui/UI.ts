import { buildingThumb, unitThumb } from '../assets/thumbnails';
import { eraFrieze } from '../assets/textures';
import type { AudioEngine } from '../audio/AudioEngine';
import { BattleView } from '../game/BattleView';
import type { CityController } from '../game/CityController';
import type { CityView } from '../game/CityView';
import { BUILDING_LIST, ERAS, PLOT, UNITS } from '../game/data';
import type { Engine } from '../game/Engine';
import type { Game } from '../game/Game';
import { HexBattleEngine } from '../game/HexBattleEngine';
import type { InputController } from '../game/InputController';
import type { Placement } from '../game/Placement';
import type { Army, Era, PlacedBuilding, ProvinceDef } from '../game/types';
import type { User } from '../services/AuthService';
import type { StoreService } from '../services/StoreService';
import { AccountModal, type AccountHooks } from './AccountModal';
import { BattleUI } from './BattleUI';
import { BuildDrawer } from './BuildDrawer';
import { CampaignModal } from './CampaignModal';
import { costHtml, el, fmtTime, rewardHtml } from './dom';
import { Hud, type HudAction } from './Hud';
import { InfoSheet } from './InfoSheet';
import { Modal } from './Modal';
import { QuestAdvisor } from './QuestAdvisor';
import { ShopModal } from './ShopModal';
import { TechTreeModal } from './TechTreeModal';
import { WorldOverlay } from './WorldOverlay';

export interface UIDeps {
  root: HTMLElement; game: Game; engine: Engine; view: CityView; input: InputController; controller: CityController;
  placement: Placement; audio: AudioEngine; store: StoreService; user: User; account: AccountHooks;
}

/** Composes all panels and routes events between them, the 3D views and the rules. */
export class UI {
  private hud: Hud;
  private quests: QuestAdvisor;
  private drawer: BuildDrawer;
  private sheet: InfoSheet;
  private overlay: WorldOverlay;
  private tech: TechTreeModal;
  private campaign: CampaignModal;
  private shop: ShopModal;
  private account: AccountModal;
  private notice: Modal;
  private toasts = el('<div class="pointer-events-none absolute inset-x-0 top-28 z-50 flex flex-col items-center gap-2 px-4 short:top-16" role="status" aria-live="polite"></div>');
  private battle: { view: BattleView; ui: BattleUI } | null = null;
  private collecting = false;
  private dirty = true;

  constructor(private d: UIDeps) {
    const { root, game, view, placement, audio, store } = d;
    this.overlay = new WorldOverlay(root, game, view);
    this.hud = new Hud(root, game, (a) => this.action(a));
    this.quests = new QuestAdvisor(root, game, () => audio.play('coin'));
    this.drawer = new BuildDrawer(root, game, (id) => this.beginPlacement(id), () => this.layout());
    this.sheet = new InfoSheet(root, game, store, placement, {
      close: () => this.select(null),
      move: (b) => { this.select(null); placement.beginMove(b); },
      sound: (ok) => audio.play(ok ? 'click' : 'error'),
    });
    this.tech = new TechTreeModal(root, game, audio);
    this.campaign = new CampaignModal(root, game, audio, (p, army) => this.startBattle(p, army));
    this.shop = new ShopModal(root, game, store, audio, { build: (id) => this.beginPlacement(id), land: () => this.showLand() });
    this.account = new AccountModal(root, game, d.user, d.account);
    this.notice = new Modal(root, 'Notice', 'max-w-md');
    root.append(this.toasts);

    d.controller.iconAt = this.overlay.hit;
    d.controller.onSelect = (b) => this.select(b);
    d.controller.onPlot = (px, py) => this.selectPlot(px, py);
    placement.onChange = (s) => {
      if (s) this.sheet.showPlacement(); else this.sheet.hide();
      this.layout();
    };
    this.listen();
    this.setFrieze(game.state.era);
    this.hud.setMuted(audio.muted);
    window.addEventListener('keydown', (e) => this.key(e));
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    d.engine.onFrame(() => {
      this.hud.frame();
      if (this.battle) this.battle.ui.frame(); else this.overlay.frame();
    });
    this.refresh(Date.now());
    this.layout();
    if (game.offline) this.welcomeBack();
  }

  // --- Event wiring ---------------------------------------------------------------------

  private listen(): void {
    const { game, audio } = this.d;
    const { bus } = game;
    bus.on('tick', (now) => this.refresh(now));
    bus.on('resources', () => { this.dirty = true; });
    bus.on('tech', () => { this.dirty = true; });
    bus.on('toast', (t) => this.toast(t.text, t.tone));
    bus.on('building:completed', () => audio.play('done'));
    bus.on('building:collected', ({ coins }) => { if (!this.collecting) audio.play(coins ? 'coin' : 'supplies'); });
    bus.on('building:removed', () => audio.play('build'));
    bus.on('plots', () => audio.play('build'));
    bus.on('army', () => audio.play('clash'));
    bus.on('questReady', () => audio.play('quest'));
    bus.on('conquered', (id) => this.campaign.isOpen && this.toast(`${id === 'citadel' ? 'The continent is yours' : 'The treaty is signed'}. Reward delivered`, 'good'));
    bus.on('era', (era) => {
      this.setFrieze(era);
      this.tech.close();
      this.select(null);
      audio.play('era');
      window.setTimeout(() => this.eraNotice(era), 2300);
    });
  }

  /** Runs four times a second, and rebuilds heavier panels only after a change. */
  private refresh(now: number): void {
    this.hud.tick(now);
    if (this.battle) return;
    this.overlay.sync(now);
    this.quests.render();
    if (this.sheet.isOpen) this.sheet.render();
    if (!this.dirty) return;
    this.dirty = false;
    this.drawer.render();
    this.tech.render();
    this.shop.render();
    this.campaign.render();
    const { game } = this.d;
    this.hud.badge('research', game.tech.hasActionable());
    this.hud.badge('map', game.campaign.hasOpenSector() && Object.values(game.state.army).some((n) => n > 0));
    this.hud.hint(this.quests.hint());
  }

  private action(a: HudAction): void {
    const { game, audio, store } = this.d;
    if (a !== 'harvest') audio.play('click');
    if (a === 'build') { this.select(null); this.drawer.open(); this.layout(); }
    else if (a === 'research') this.tech.open();
    else if (a === 'map') this.campaign.open();
    else if (a === 'shop') this.shop.open();
    else if (a === 'diamonds') this.shop.open('diamonds');
    else if (a === 'account') this.account.open();
    else if (a === 'sound') this.hud.setMuted(audio.toggleMute());
    else if (a === 'hall') this.select(game.state.buildings.find((b) => b.def === 'townhall')!);
    else if (a === 'harvest') {
      this.collecting = true;
      const n = store.collectAll();
      this.collecting = false;
      audio.play(n ? 'shower' : 'error');
    }
  }

  private key(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    const open = [this.notice, this.account, this.shop, this.campaign, this.tech].find((m) => m.isOpen);
    if (open) { if (open.canDismiss) open.close(); } else if (this.d.placement.state) this.d.placement.cancel();
    else if (this.drawer.isOpen) this.drawer.close();
    else this.select(null);
  }

  // --- City selection ---------------------------------------------------------------------

  private beginPlacement(id: string): void {
    const { engine, view, placement } = this.d;
    const c = view.cellAt(engine.width / 2, engine.height * 0.45);
    placement.begin(id, c);
    const s = placement.state;
    if (s) view.iso.focusOn(s.x - 9, s.y - 9);
  }

  private select(b: PlacedBuilding | null): void {
    this.drawer.close();
    if (b && b.def !== 'road') this.d.audio.play('click');
    if (b) this.sheet.showBuilding(b); else this.sheet.hide();
    this.d.view.highlight(b);
    this.layout();
  }

  private selectPlot(px: number, py: number): void {
    this.drawer.close();
    this.d.audio.play('click');
    this.sheet.showPlot(px, py);
    this.d.view.highlightPlot(px, py);
    this.layout();
  }

  private showLand(): void {
    const [px, py] = this.d.game.grid.expandable()[0];
    this.d.view.iso.focusOn((px + 0.5) * PLOT - 10, (py + 0.5) * PLOT - 10);
    this.selectPlot(px, py);
  }

  /** The bottom of the screen shows one thing at a time. */
  private layout(): void {
    const busy = this.sheet.isOpen || this.drawer.isOpen;
    this.hud.setBottomVisible(!busy && !this.battle);
    this.quests.setVisible(!this.battle && !(busy && window.innerHeight < 640));
  }

  // --- Battle -------------------------------------------------------------------------------

  private startBattle(p: ProvinceDef, army: Army): void {
    const { game, engine, audio, input, root } = this.d;
    this.select(null);
    const rules = new HexBattleEngine(army, p.army, game.resources.techBonus('attack'));
    const view = new BattleView(rules, engine, audio, game.state.themes.biome);
    const end = (won: boolean, retreat = false) => {
      if (this.battle?.view !== view) return;
      const left = rules.survivors('player');
      const lost = (Object.keys(army) as (keyof Army)[]).filter((u) => army[u] > left[u]);
      const losses = lost.map((u) => `${army[u] - left[u]} ${UNITS[u].name}`).join(', ');
      for (const u of lost) game.state.army[u] -= army[u] - left[u];
      this.battle.ui.destroy();
      view.dispose();
      this.battle = null;
      engine.setStage(this.d.view);
      input.target = this.d.controller;
      this.hud.setVisible(true);
      this.overlay.setVisible(true);
      this.layout();
      if (won) game.campaign.conquer(p);
      audio.play(won ? 'victory' : 'defeat');
      this.showNotice(won ? `${p.name} is yours` : retreat ? 'You withdrew' : 'The battle is lost', `
        <p class="text-mist">${losses ? `Lost: ${losses}.` : 'Every unit came home.'}</p>
        ${won ? `<div class="mt-3 flex flex-wrap gap-4 text-lg">${rewardHtml(p.reward)}</div>` : `<p class="mt-2">${retreat ? '' : `Try units that counter the defenders: ${(Object.keys(p.army) as (keyof Army)[]).map((foe) => `${Object.values(UNITS).find((u) => u.strongAgainst === foe)!.name} beat ${UNITS[foe].name}`).join(', ')}.`}</p>`}`, 'Return to city');
    };
    this.battle = { view, ui: new BattleUI(root, p.name, view, () => end(false, true)) };
    view.onFinish = (winner) => window.setTimeout(() => end(winner === 'player'), 650);
    this.hud.setVisible(false);
    this.overlay.setVisible(false);
    this.layout();
    engine.setStage(view);
    input.target = view;
    audio.play('clash');
    view.start();
  }

  // --- Notices --------------------------------------------------------------------------------

  private toast(text: string, tone: 'good' | 'bad' | 'info'): void {
    const color = tone === 'bad' ? '#842a1d' : tone === 'good' ? '#3f6b22' : '#0e262d';
    const n = el(`<div class="rounded-lg px-4 py-2.5 text-center font-semibold" style="background:${color};box-shadow:0 4px 14px rgb(8 26 32 / .4);animation:rise .18s ease-out">${text}</div>`);
    while (this.toasts.children.length > 1) this.toasts.firstElementChild!.remove();
    this.toasts.append(n);
    window.setTimeout(() => n.remove(), 2600);
  }

  private showNotice(title: string, html: string, button: string): void {
    this.notice.setTitle(title);
    this.notice.body.innerHTML = `${html}<button class="btn btn-gold mt-5 w-full" data-close>${button}</button>`;
    this.notice.open();
  }

  private eraNotice(era: Era): void {
    const { game } = this.d;
    const art = BUILDING_LIST.filter((b) => b.era === era && !b.tech && !b.premium).map((b) => [buildingThumb(b.id, era), b.name]);
    for (const u of Object.values(UNITS)) if (u.era === era && !u.tech) art.push([unitThumb(u.id), u.name]);
    this.showNotice(`Welcome to the ${ERAS[era].name}`, `
      <img src="${buildingThumb('townhall', era, game.state.themes.townhall)}" alt="" class="mx-auto h-40 w-40 short:h-20 short:w-20" />
      <p class="text-center">Your Town Hall is now a ${ERAS[era].townHall}. New this age:</p>
      <div class="mt-2 grid grid-cols-4 gap-2 text-center text-xs">${art.map(([src, name]) => `<div><img src="${src}" alt="" class="mx-auto h-16 w-16" />${name}</div>`).join('')}</div>`, 'Continue building');
  }

  private welcomeBack(): void {
    const o = this.d.game.offline!;
    this.showNotice('Welcome back', `
      <p>You were away for ${fmtTime(o.awayMs)}. Your people kept working and set this aside:</p>
      <div class="mt-3 flex gap-5 text-xl">${costHtml({ coins: o.coins, supplies: o.supplies })}</div>
      <p class="mt-3 text-sm text-mist">Drag across the floating icons to harvest it.</p>`, 'Enter the city');
  }

  private setFrieze(era: Era): void {
    document.documentElement.style.setProperty('--frieze', `url(${eraFrieze(era)})`);
  }
}
