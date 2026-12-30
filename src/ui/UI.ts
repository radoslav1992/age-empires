import { buildingThumb, treasureThumb, unitThumb } from '../assets/thumbnails';
import type { AudioEngine } from '../audio/AudioEngine';
import { BattleView } from '../game/BattleView';
import type { CityController } from '../game/CityController';
import type { CityView } from '../game/CityView';
import { createBattle, type BattleResult } from '../game/battle';
import { clock } from '../game/clock';
import { BUILDING_LIST, BUILDINGS, ERAS, PLOT, RAIDERS, UNITS, UNIT_IDS } from '../game/data';
import type { Engine } from '../game/Engine';
import type { Game } from '../game/Game';
import { Guide, type Screen } from '../game/Guide';
import type { InputController } from '../game/InputController';
import { SHELVES, shelfFull, SPARE } from '../game/treasures';
import type { Placement } from '../game/Placement';
import type { Army, Era, PlacedBuilding, ProvinceDef } from '../game/types';
import { BG, low, t, tn } from '../i18n';
import { ApiError } from '../services/api';
import type { User } from '../services/user';
import type { CityLink } from '../services/CityLink';
import type { StoreService } from '../services/StoreService';
import type { FriendNews, Helped } from '../services/friends';
import { INVITE_DIAMONDS } from '../services/share';
import { AccountModal, type AccountHooks } from './AccountModal';
import { BattleUI } from './BattleUI';
import { BuildDrawer } from './BuildDrawer';
import { CampaignModal } from './CampaignModal';
import { costHtml, el, esc, fmtTime, onAct, onScreen, rewardHtml } from './dom';
import { FriendsModal } from './FriendsModal';
import { HarbourModal } from './HarbourModal';
import { Hud, type HudAction } from './Hud';
import { InfoSheet } from './InfoSheet';
import { Modal } from './Modal';
import { Pointer } from './Pointer';
import { QuestAdvisor } from './QuestAdvisor';
import { ShareModal } from './ShareModal';
import { ShopModal } from './ShopModal';
import { SquareModal } from './SquareModal';
import { TechTreeModal } from './TechTreeModal';
import { TrialBar } from './TrialBar';
import { WorldOverlay } from './WorldOverlay';
import { applyTheme } from './theme';

export interface UIDeps {
  root: HTMLElement; game: Game; engine: Engine; view: CityView; input: InputController; controller: CityController;
  placement: Placement; audio: AudioEngine; link: CityLink; store: StoreService; user: User; mail: boolean; account: AccountHooks;
  /** Diamonds from invited friends, already in the city. */
  gift: number;
  news: FriendNews;
}

const TIPS = 'aoe.tips';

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
  private share: ShareModal;
  private friends: FriendsModal;
  private harbour: HarbourModal;
  private square: SquareModal;
  private trial: TrialBar;
  /** Ships that were waiting to be unloaded a moment ago. */
  private home: number;
  private notice: Modal;
  /** Notices waiting for the one on screen to be closed. */
  private waiting: (() => void)[] = [];
  private toasts = el('<div class="pointer-events-none absolute inset-x-0 top-28 z-50 flex flex-col items-center gap-2 px-4 short:top-16" role="status" aria-live="polite"></div>');
  private battle: { view: BattleView; ui: BattleUI } | null = null;
  private collecting = false;
  private dirty = true;
  private guide: Guide;
  private pointer: Pointer;
  private guidedAt = 0;
  private tips = { on: localStorage.getItem(TIPS) !== 'off', toggle: () => this.setTips(!this.tips.on) };

  constructor(private d: UIDeps) {
    const { root, game, view, placement, audio, store } = d;
    this.overlay = new WorldOverlay(root, game, view);
    this.hud = new Hud(root, game, (a) => this.action(a));
    this.quests = new QuestAdvisor(root, game, () => audio.play('coin'), this.tips);
    this.drawer = new BuildDrawer(root, game, (id) => this.beginPlacement(id), () => placement.beginErase(this.middle()), () => this.layout());
    this.sheet = new InfoSheet(root, game, placement, {
      close: () => this.select(null),
      move: (b) => { this.select(null); placement.beginMove(b); },
      sound: (ok) => audio.play(ok ? 'click' : 'error'),
    });
    this.tech = new TechTreeModal(root, game, audio);
    this.campaign = new CampaignModal(root, game, audio, (p, army) => void this.startBattle(p, army));
    this.shop = new ShopModal(root, game, store, audio, d.user, d.mail, {
      build: (id) => this.beginPlacement(id), land: () => this.showLand(), account: () => this.account.open(), tryOn: (id) => this.tryOn(id),
    });
    this.trial = new TrialBar(root, game, {
      buy: () => this.buyTrial(), back: () => { this.endTrial(); this.shop.open(); }, more: () => { this.endTrial(); this.shop.open('diamonds'); },
    });
    this.account = new AccountModal(root, game, d.user, d.mail, d.account, () => { this.account.close(); this.shop.openWithdrawal(); });
    this.share = new ShareModal(root, game, d.engine, d.user);
    this.friends = new FriendsModal(root, game, d.link, d.user, audio, {
      share: () => this.share.open(), account: () => this.account.open(), waiting: (n) => this.hud.badge('friends', n > 0),
    });
    this.hud.badge('friends', d.news.waiting > 0);
    this.harbour = new HarbourModal(root, game, audio, () => view.showHarbour());
    this.home = game.harbour.home().length;
    this.square = new SquareModal(root, game, audio, (a) => this.action(a));
    this.notice = new Modal(root, t('Notice'), 'max-w-md');
    this.notice.onClose = () => this.waiting.shift()?.();
    onAct(this.notice.body, (act) => {
      if (act === 'daily' && game.dispatch({ t: 'daily' })) audio.play('shower');
      if (act === 'alone') this.setTips(false);
      if (act === 'account') { this.notice.close(); this.account.open(); }
    });
    this.guide = new Guide(game);
    this.pointer = new Pointer(root, view, () => (onScreen(this.quests.root) ? this.quests.root : this.hud.top).getBoundingClientRect(), (b) => this.overlay.has(b));
    root.append(this.toasts);

    d.controller.iconAt = this.overlay.hit;
    d.controller.onSelect = (b) => this.select(b);
    d.controller.berthAt = this.overlay.hitBerth;
    d.controller.onHarbour = () => this.action('harbour');
    d.controller.onPlot = (px, py) => this.selectPlot(px, py);
    placement.onChange = (s) => {
      if (s) this.sheet.showPlacement(); else this.sheet.hide();
      this.layout();
    };
    this.listen();
    applyTheme(game.state.era);
    this.hud.setSound(!audio.muted, audio.musicOn);
    audio.scene(game.state.era, false);
    window.addEventListener('keydown', (e) => this.key(e));
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    d.engine.onFrame(() => {
      this.hud.frame();
      if (this.battle) this.battle.ui.frame(); else this.overlay.frame();
      this.lead();
    });
    this.refresh(clock.now());
    this.layout();
    if (game.state.quest === 0 && !game.state.stats.collected && this.tips.on) this.waiting.push(() => this.welcome());
    // The page was closed during a battle.
    if (game.state.battle) game.dispatch({ t: 'battle', moves: null });
    else if (game.offline) this.waiting.push(() => this.welcomeBack());
    else if (d.news.helped) this.waiting.push(() => this.showNotice(t('Your friends were here'), this.helpedHtml(d.news.helped), t('Enter the city')));
    if (d.gift) this.waiting.push(() => this.friendNotice(d.gift));
    if (game.daily.isReady()) this.waiting.push(() => this.dailyNotice());
  }

  /** Called once the city is on screen, so that dialogs do not hold it up. */
  greet(): void {
    if (!this.notice.isOpen && !this.account.isOpen) this.waiting.shift()?.();
  }

  /** Opens the form behind a password reset link. */
  chooseNewPassword(token: string): void {
    this.waiting = [];
    this.notice.close();
    this.account.openReset(token);
  }

  /** The player is back from the payment page. */
  async awaitPayment(order: string): Promise<void> {
    const { game, store, audio } = this.d;
    game.bus.emit('toast', { text: t('Payment received. Fetching your diamonds'), tone: 'info' });
    try {
      const diamonds = await store.arrived(order);
      if (!diamonds) { game.bus.emit('toast', { text: t('Your bank is still working on the payment. The diamonds will arrive on their own'), tone: 'info' }); return; }
      audio.play('shower');
      const show = () => this.showNotice(t('Thank you'), `<p>${t('Your diamonds have arrived:')}</p><div class="mt-3 text-xl">${costHtml({ diamonds })}</div>`, t('Return to city'));
      if (this.notice.isOpen) this.waiting.push(show); else show();
    } catch (err) {
      game.bus.emit('toast', { text: (err as Error).message, tone: 'bad' });
    }
  }

  // --- Event wiring ---------------------------------------------------------------------

  private listen(): void {
    const { game, audio } = this.d;
    const { bus } = game;
    bus.on('tick', (now) => this.refresh(now));
    bus.on('resources', () => { this.dirty = true; });
    bus.on('tech', () => { this.dirty = true; });
    bus.on('toast', (t) => this.toast(t.text, t.tone));
    bus.on('building:raising', () => audio.play('build'));
    bus.on('building:completed', () => audio.play('done'));
    bus.on('building:collected', ({ coins }) => { if (!this.collecting) audio.play(coins ? 'coin' : 'supplies'); });
    bus.on('building:removed', (b) => {
      audio.play('build');
      if (this.sheet.building === b) this.select(null);
    });
    bus.on('battle', (r) => this.battleNotice(r));
    bus.on('harbour', () => { this.dirty = true; });
    bus.on('harbour:built', () => audio.play('done'));
    bus.on('cargo', (landed) => { if (!this.collecting) audio.play(landed.some((l) => l.cargo.coins) ? 'coin' : 'supplies'); });
    bus.on('plots', () => audio.play('build'));
    bus.on('army', () => audio.play('clash'));
    bus.on('questReady', () => audio.play('quest'));
    bus.on('orderReady', () => { audio.play('quest'); this.toast(t('An order is done. Your reward waits in the town square'), 'good'); });
    bus.on('treasure', (id) => this.treasureNotice(id));
    bus.on('conquered', (id) => this.campaign.isOpen && this.toast(t('{0}. Reward delivered', t(id === 'citadel' ? 'The continent is yours' : id === 'crown' ? 'The far shore is yours' : 'The treaty is signed')), 'good'));
    bus.on('era', (era) => {
      applyTheme(era);
      this.tech.close();
      this.select(null);
      audio.play('era');
      audio.scene(era, false);
      window.setTimeout(() => this.eraNotice(era), 2300);
    });
  }

  /** Runs four times a second, and rebuilds heavier panels only after a change. */
  private refresh(now: number): void {
    this.hud.tick(now);
    this.hud.giftReady(this.d.game.daily.isReady(now));
    if (this.battle) return;
    this.overlay.sync(now);
    this.quests.render();
    if (this.sheet.isOpen) this.sheet.render();
    this.harbour.render();
    this.square.render();
    const home = this.d.game.harbour.home(now).length;
    if (home > this.home) this.d.audio.play('bell');
    this.home = home;
    this.hud.badge('harbour', home > 0);
    if (!this.dirty) return;
    this.dirty = false;
    this.drawer.render();
    this.tech.render();
    this.shop.render();
    this.campaign.render();
    const { game } = this.d;
    this.hud.bronzeOpen(game.state.era > 0);
    this.hud.harvestCost(game.collectAllCost());
    this.trial.render();
    this.hud.badge('square', game.orders.waiting() || game.chronicle.hasWaiting());
    this.hud.badge('research', game.tech.hasActionable());
    this.hud.badge('map', game.campaign.hasOpenSector() && Object.values(game.state.army).some((n) => n > 0));
    this.hud.hint(this.tips.on && game.quests.isIntro() ? null : this.quests.hint());
  }

  // --- Showing new players around ----------------------------------------------------------

  private setTips(on: boolean): void {
    this.tips.on = on;
    localStorage.setItem(TIPS, on ? 'on' : 'off');
    this.dirty = true;
  }

  private lead(): void {
    const on = this.tips.on && this.d.game.quests.isIntro() && !this.d.game.trial;
    if (this.battle) { this.pointer.at(on ? this.battle.view.tip() : null); return; }
    const t = performance.now();
    if (t - this.guidedAt > 100) {
      this.guidedAt = t;
      this.pointer.show(on ? this.guide.step(this.screen()) : null);
    }
    this.pointer.frame();
  }

  private screen(): Screen {
    const { placement } = this.d;
    const other = [this.notice, this.account, this.share, this.friends, this.shop, this.harbour, this.square].some((m) => m.isOpen);
    return {
      dialog: other ? 'other' : this.campaign.isOpen ? 'map' : this.tech.isOpen ? 'research' : null,
      sector: this.campaign.isOpen ? this.campaign.sector : null,
      menu: this.drawer.openTab, placing: placement.state, building: this.sheet.building, land: this.sheet.showsLand,
      small: window.innerHeight < 640,
    };
  }

  // --- Trying on looks -----------------------------------------------------------------------

  private tryOn(id: string): void {
    const { game, view } = this.d;
    this.select(null);
    game.tryOn(id);
    if (game.trial?.slot === 'sails') view.showHarbour();
    else if (game.trial?.slot === 'townhall') view.showHall();
    this.layout();
  }

  private endTrial(): void {
    this.d.game.tryOn(null);
    this.layout();
  }

  private buyTrial(): void {
    const { game, audio } = this.d, wanted = game.trial!.id;
    // The city takes the look over without showing its old one in between.
    game.trial = null;
    const ok = game.dispatch({ t: 'theme', id: wanted });
    audio.play(ok ? 'shower' : 'error');
    if (!ok) game.tryOn(wanted);
    this.layout();
  }

  private action(a: HudAction): void {
    const { game, audio } = this.d;
    if (game.trial) this.endTrial();
    if (a !== 'harvest') audio.play('click');
    if (a === 'build') { this.select(null); this.drawer.open(); this.layout(); }
    else if (a === 'research') this.tech.open();
    else if (a === 'map') this.campaign.open();
    else if (a === 'shop') this.shop.open();
    else if (a === 'diamonds') this.shop.open('diamonds');
    else if (a === 'account') this.account.open();
    else if (a === 'share') this.share.open();
    else if (a === 'friends') this.friends.open();
    else if (a === 'harbour') { this.select(null); this.harbour.open(); }
    else if (a === 'square') { this.select(null); this.square.open(); }
    else if (a === 'gift') this.dailyNotice();
    else if (a === 'sound') this.hud.showSounds(!this.hud.soundsOpen);
    else if (a === 'effects' || a === 'music') {
      if (a === 'music') audio.toggleMusic(); else audio.toggleMute();
      this.hud.setSound(!audio.muted, audio.musicOn);
    }
    else if (a === 'hall') this.select(game.state.buildings.find((b) => b.def === 'townhall')!);
    else if (a === 'harvest') {
      this.collecting = true;
      const ok = game.dispatch({ t: 'harvest' });
      this.collecting = false;
      audio.play(ok ? 'shower' : 'error');
    }
  }

  private key(e: KeyboardEvent): void {
    if ((e.key.toLowerCase() === 'r' || (BG && e.code === 'KeyR')) && !e.ctrlKey && !e.metaKey && !e.altKey && this.d.placement.state) this.d.placement.turn();
    if (e.key !== 'Escape') return;
    const open = [this.notice, this.account, this.share, this.friends, this.shop, this.harbour, this.square, this.campaign, this.tech].find((m) => m.isOpen);
    if (this.hud.soundsOpen) this.hud.showSounds(false);
    else if (this.d.game.trial && !open) { this.endTrial(); this.shop.open(); }
    else if (open) { if (open.canDismiss) open.close(); } else if (this.d.placement.state) this.d.placement.cancel();
    else if (this.drawer.isOpen) this.drawer.close();
    else this.select(null);
  }

  // --- City selection ---------------------------------------------------------------------

  /** The cell in the middle of the part of the screen that panels leave free. */
  private middle(): { x: number; y: number } {
    const { engine, view } = this.d;
    return view.cellAt(engine.width / 2, engine.height * 0.45);
  }

  private beginPlacement(id: string): void {
    const { view, placement } = this.d;
    placement.begin(id, this.middle());
    const s = placement.state;
    if (s) view.iso.focusOn(s.x - 9, s.y - 9);
  }

  private select(b: PlacedBuilding | null): void {
    if (this.d.game.trial) return;
    this.drawer.close();
    if (b && b.def !== 'road') this.d.audio.play('click');
    if (b) this.sheet.showBuilding(b); else this.sheet.hide();
    this.d.view.highlight(b);
    this.layout();
  }

  private selectPlot(px: number, py: number): void {
    if (this.d.game.trial) return;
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
    const trying = !!this.d.game.trial, busy = this.sheet.isOpen || this.drawer.isOpen || trying;
    this.trial.render();
    this.hud.setBottomVisible(!busy && !this.battle);
    this.overlay.setVisible(!trying && !this.battle);
    this.quests.setVisible(!this.battle && !trying && !(busy && window.innerHeight < 640));
  }

  // --- Battle -------------------------------------------------------------------------------

  /** The server opens the battle and picks its seed, so this waits for a reply before the first turn. */
  private async startBattle(p: ProvinceDef, army: Army): Promise<void> {
    const { game, engine, audio, input, root, link } = this.d;
    this.select(null);
    try {
      // A battle is already open if the reply to an earlier attempt was lost. Asking again would forfeit it.
      if (!game.state.battle) await link.startBattle(p.id, army);
    } catch (err) {
      if (!game.state.battle) {
        audio.play('error');
        this.toast(err instanceof ApiError ? err.message : t('That battle cannot start right now'), 'bad');
        return;
      }
    }
    const open = game.state.battle;
    if (!open || this.battle) return;
    const foe = game.campaign.province(open.province)!;
    const rules = createBattle(open, foe.army);
    const view = new BattleView(rules, engine, audio, game.state.themes.biome);
    const end = () => {
      if (this.battle?.view !== view) return;
      this.battle.ui.destroy();
      view.dispose();
      this.battle = null;
      engine.setStage(this.d.view);
      input.target = this.d.controller;
      audio.scene(game.state.era, false);
      this.hud.setVisible(true);
      this.overlay.setVisible(true);
      this.layout();
      if (!game.dispatch({ t: 'battle', moves: rules.log })) this.toast(t('This battle was already decided on another device'), 'info');
    };
    this.battle = { view, ui: new BattleUI(root, t(foe.name), view, end) };
    view.onFinish = () => window.setTimeout(end, 650);
    this.hud.setVisible(false);
    this.overlay.setVisible(false);
    this.layout();
    engine.setStage(view);
    input.target = view;
    audio.play('clash');
    audio.scene(game.state.era, true);
    view.start();
  }

  private battleNotice(r: BattleResult): void {
    const p = this.d.game.campaign.province(r.province)!;
    const won = r.outcome === 'won';
    const plans = BUILDING_LIST.find((b) => b.province === p.id);
    const losses = UNIT_IDS.filter((u) => r.lost[u]).map((u) => `${r.lost[u]} ${low(UNITS[u].name)}`).join(', ');
    const advice = UNIT_IDS.filter((u) => p.army[u]).map((foe) => {
      const counter = Object.values(UNITS).find((u) => u.strongAgainst === foe);
      return counter ? t('{0} beat {1}.', t(counter.name), low(UNITS[foe].name)) : t('Meet {0} from the forest, where shots do less harm.', low(UNITS[foe].name));
    }).join(' ');
    this.d.audio.play(won ? 'victory' : 'defeat');
    this.showNotice(won ? (p.id === RAIDERS ? t('The raiders are beaten') : t('{0} is yours', t(p.name))) : r.outcome === 'retreat' ? t('You withdrew') : t('The battle is lost'), `
      <p class="text-mist">${r.unattended ? `${t('You left during the battle, so your captains finished it.')} ` : ''}${losses ? t('Lost: {0}.', losses) : t('Every unit came home.')}</p>
      ${won ? (r.reward ? `<div class="mt-3 flex flex-wrap gap-4 text-lg">${rewardHtml(r.reward)}</div>${plans ? `<p class="mt-3">${t('The plans for the {0} are yours. Look under Wonders in the build menu.', t(plans.name))}</p>` : ''}` : '') : r.outcome === 'lost' ? `<p class="mt-2">${advice}</p>` : ''}`, t('Return to city'));
  }

  // --- Notices --------------------------------------------------------------------------------

  private toast(text: string, tone: 'good' | 'bad' | 'info'): void {
    const color = tone === 'bad' ? '#842a1d' : tone === 'good' ? '#3f6b22' : 'var(--color-abyss)';
    const n = el(`<div class="rounded-lg px-4 py-2.5 text-center font-semibold" style="background:${color};box-shadow:0 4px 14px rgb(8 26 32 / .4);animation:rise .18s ease-out"></div>`);
    // Can contain names other players chose.
    n.textContent = text;
    while (this.toasts.children.length > 1) this.toasts.firstElementChild!.remove();
    this.toasts.append(n);
    window.setTimeout(() => n.remove(), 2600);
  }

  private showNotice(title: string, html: string, button: string, act = '', after = ''): void {
    this.notice.setTitle(title);
    this.notice.body.innerHTML = `${html}<button class="btn btn-gold mt-5 w-full" data-close ${act && `data-act="${act}"`}>${button}</button>${after}`;
    this.notice.open();
  }

  private welcome(): void {
    const { themes } = this.d.game.state;
    this.showNotice(t('Welcome to your valley'), `
      <p>${t('A few families have settled here, and they need someone to lead them. Build them a city, learn new crafts and win the lands around it.')}</p>
      <ol class="mt-4 grid grid-cols-4 gap-1 text-center text-xs sm:gap-2 sm:text-sm">${ERAS.map((e, i) => `
        <li><img data-hall="${i}" alt="" class="niche mx-auto aspect-square w-full max-w-24 short:max-w-16" />${t(e.name)}</li>`).join('')}</ol>`,
    t('Show me around'), '', `<button class="btn btn-quiet mt-1 w-full" data-close data-act="alone">${t('I’ll find my own way')}</button>`);
    // These are the first pictures drawn, which takes a slow phone a second. One at a time keeps the page alive.
    this.notice.body.querySelectorAll<HTMLImageElement>('[data-hall]').forEach((img, i) => window.setTimeout(() => (img.src = buildingThumb('townhall', i as Era, themes)), 250 + i * 120));
  }

  private eraNotice(era: Era): void {
    const { game } = this.d;
    const art = BUILDING_LIST.filter((b) => b.era === era && !b.tech && !b.province && !b.premium).map((b) => [buildingThumb(b.id, era), t(b.name)]);
    for (const u of Object.values(UNITS)) if (u.era === era && !u.tech) art.push([unitThumb(u.id), t(u.name)]);
    this.showNotice(t('Welcome to the {0}', t(ERAS[era].name)), `
      <img src="${buildingThumb('townhall', era, game.state.themes)}" alt="" class="mx-auto h-40 w-40 max-sm:h-28 max-sm:w-28 short:hidden" />
      <p class="text-center">${t('Your Town Hall is now a {0}. New this age:', t(ERAS[era].townHall))}</p>
      <div class="mt-2 flex flex-wrap justify-center gap-2 text-center text-xs">${art.map(([src, name]) => `<div class="w-22"><img src="${src}" alt="" class="mx-auto h-16 w-16" />${name}</div>`).join('')}</div>
      ${era === 1 ? `<p class="mt-3 text-center">${t('The town square is open too. Look there every day for new orders, and every week for a festival with prizes.')}</p>` : ''}
      <p class="mt-3 text-center text-sm text-mist">${t('Older buildings can be upgraded where they stand. Select one to see what it can become.')}</p>`, t('Continue building'), '',
    this.d.user.guest ? `<p class="mt-4 text-center text-sm">${t('You are playing as a guest, so this city is only in this browser.')}</p><button class="btn mt-2 w-full" data-act="account">${t('Create an account to keep it')}</button>` : '');
  }

  private treasureNotice(id: string | null): void {
    if (!id) { this.toast(t('Your collection is complete, so this find was sold for {0} diamonds', SPARE.diamonds), 'good'); return; }
    const shelf = SHELVES.find((s) => s.items.some((i) => i.id === id))!, item = shelf.items.find((i) => i.id === id)!;
    const { state } = this.d.game, n = shelf.items.filter((i) => state.treasures.includes(i.id)).length;
    this.waiting.push(() => {
      this.d.audio.play('quest');
      this.showNotice(t('A treasure'), `
        <img src="${treasureThumb(id)}" alt="" class="niche mx-auto h-44 w-44 short:h-28 short:w-28" />
        <h3 class="mt-1 text-center font-display text-2xl">${t(item.name)}</h3><p class="mt-1 text-center">${t(item.lore)}</p>
        <p class="mt-3 text-center text-sm ${n === 4 ? 'font-semibold text-gilt' : 'text-mist'}">${n === 4 && shelfFull(state, shelf) ? t('The shelf is full. From now on: {0}.', t(shelf.effect)) : t('{0}: {1} of 4 found', t(shelf.name), n)}</p>`, t('Put it on the shelf'));
    });
    // Whatever else has just happened is told first.
    window.setTimeout(() => this.greet());
  }

  private welcomeBack(): void {
    const o = this.d.game.offline!;
    this.showNotice(t('Welcome back'), `
      <p>${t('You were away for {0}.', fmtTime(o.awayMs))}${o.raised.map((b) => ` ${t('The {0} now stands at level {1}.', t(BUILDINGS[b.def].name), b.level)}`).join('')}</p>
      ${o.ships ? `<p class="mt-2">${tn(o.ships, 'A ship has come home and can be unloaded in the harbour.', '{0} ships have come home and can be unloaded in the harbour.', o.ships)}</p>` : ''}
      ${o.coins + o.supplies ? `<p class="mt-2">${t('Your people kept working and set this aside:')}</p>
      <div class="mt-3 flex gap-5 text-xl">${costHtml({ coins: o.coins, supplies: o.supplies })}</div>
      <p class="mt-3 text-sm text-mist">${t('Drag across the floating icons to harvest it.')}</p>` : ''}${this.helpedHtml(this.d.news.helped)}`, t('Enter the city'));
  }

  /** Who lent a hand since the last visit. */
  private helpedHtml(h: Helped | null): string {
    if (!h) return '';
    const names = h.names.filter((n) => n !== null).map(esc), n = h.names.length;
    const who = !names.length ? tn(n, 'A friend', '{0} friends', n) : n === 1 ? names[0] : n === 2 && names.length === 2 ? names.join(t(' and ')) : t('{0} and {1} more', names[0], n - 1);
    return `<p class="mt-4 first:mt-0">${t('{0} lent your city a hand and brought:', who)}</p><div class="mt-3 flex gap-5 text-xl">${costHtml({ coins: h.coins, supplies: h.supplies })}</div>`;
  }

  private friendNotice(diamonds: number): void {
    const friends = diamonds / INVITE_DIAMONDS;
    this.d.audio.play('quest');
    this.showNotice(t('Your friends are growing'), `
      <p>${tn(friends, 'A friend you invited has reached the Bronze Age. Their thanks are in your treasury:', '{0} friends you invited have reached the Bronze Age. Their thanks are in your treasury:', friends)}</p>
      <div class="mt-3 text-xl">${costHtml({ diamonds })}</div>`, t('Thank them'));
  }

  private dailyNotice(): void {
    const { daily, orders } = this.d.game;
    const feast = orders.festival();
    const today = daily.step();
    this.showNotice(t('Daily gift'), `
      <p class="text-sm text-mist">${t('Come back every day to fill the week. Missing a day starts it again.')}</p>
      <ol class="mt-3 grid grid-cols-4 gap-2 text-center text-sm">${daily.gifts().map((g, i) => `
        <li class="rounded-lg px-1 py-2.5 ${i === 6 ? 'col-span-2' : ''} ${i === today ? 'bg-gilt text-[#2a1b06] font-bold' : `bg-tile ${i < today ? 'opacity-55' : ''}`}" ${i === today ? 'aria-current="date"' : ''}>
          <span class="block">${t('Day {0}', i + 1)}</span><span class="mt-1 flex justify-center">${rewardHtml(g)}</span></li>`).join('')}</ol>${feast ? `<p class="mt-3 text-sm short:hidden"><span class="font-semibold text-gilt">${t(feast.name)}.</span> ${t('{0} this week, and new orders hang in the town square.', t(feast.perk))}</p>` : ''}`, t('Collect today’s gift'), 'daily');
  }
}
