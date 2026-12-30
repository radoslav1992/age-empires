import { t } from '../i18n';
import type { AudioEngine } from '../audio/AudioEngine';
import { footprint } from './CityGrid';
import type { CityView } from './CityView';
import { BUILDINGS } from './data';
import type { Game } from './Game';
import type { PlacedBuilding } from './types';

export interface PlacementState {
  defId: string; x: number; y: number; turn: number; ok: boolean; linked: boolean; moving: PlacedBuilding | null;
  /** Taking road away instead of laying it. */
  removing: boolean;
}

/** Drives the snap preview for new and relocated buildings. */
export class Placement {
  state: PlacementState | null = null;
  onChange: (s: PlacementState | null) => void = () => {};

  constructor(private game: Game, private view: CityView, private audio: AudioEngine) {}

  get paintsRoad(): boolean { return this.state?.defId === 'road' && !this.state.moving; }

  /** Looks the same from every side, so there is nothing to turn. */
  get canTurn(): boolean { return !!this.state && this.state.defId !== 'road'; }

  begin(defId: string, center: { x: number; y: number }): void {
    this.cancel();
    const def = BUILDINGS[defId];
    const spot = this.game.grid.findSpot(def, center.x, center.y, def.needsRoad ? (x, y) => this.game.roads.wouldConnect(def, x, y) : undefined);
    if (!spot) {
      this.game.bus.emit('toast', { text: t('No free space this size. Expand your land or move something'), tone: 'bad' });
      return;
    }
    this.state = { defId, ...spot, turn: 0, ok: true, linked: true, moving: null, removing: false };
    this.refresh();
  }

  /** Starts on the road nearest to the middle of the screen. */
  beginErase(center: { x: number; y: number }): void {
    this.cancel();
    const far = (b: PlacedBuilding) => Math.hypot(b.x - center.x, b.y - center.y);
    const near = this.game.state.buildings.filter((b) => b.def === 'road').sort((a, b) => far(a) - far(b))[0];
    this.state = { defId: 'road', x: near?.x ?? center.x, y: near?.y ?? center.y, turn: 0, ok: true, linked: true, moving: null, removing: true };
    this.refresh();
  }

  beginMove(b: PlacedBuilding): void {
    this.cancel();
    this.state = { defId: b.def, x: b.x, y: b.y, turn: b.turn, ok: true, linked: true, moving: b, removing: false };
    this.view.setEntityVisible(b.id, false);
    this.refresh();
  }

  /** Switches between laying road and taking it away. */
  setRemoving(on: boolean): void {
    if (!this.paintsRoad || this.state!.removing === on) return;
    this.state!.removing = on;
    this.view.clearGhost();
    this.refresh();
  }

  /** A quarter turn clockwise, around the middle of the footprint. */
  turn(): void {
    const s = this.state;
    if (!s || !this.canTurn) return;
    const was = this.size(), turn = (s.turn + 1) % 4;
    s.turn = turn;
    const now = this.size();
    s.x += Math.floor((was.w - 1) / 2) - Math.floor((now.w - 1) / 2);
    s.y += Math.floor((was.h - 1) / 2) - Math.floor((now.h - 1) / 2);
    this.audio.play('click');
    this.refresh();
  }

  /** Centres the footprint on a cell. */
  hover(cx: number, cy: number): void {
    if (!this.state) return;
    const { w, h } = this.size();
    const x = cx - Math.floor((w - 1) / 2), y = cy - Math.floor((h - 1) / 2);
    if (x === this.state.x && y === this.state.y) return;
    this.state.x = x; this.state.y = y;
    this.refresh();
  }

  covers(cx: number, cy: number): boolean {
    const s = this.state;
    if (!s) return false;
    const { w, h } = this.size();
    return cx >= s.x && cy >= s.y && cx < s.x + w && cy < s.y + h;
  }

  confirm(): boolean {
    const s = this.state;
    if (!s) return false;
    if (s.removing) return this.erase();
    if (!s.ok) {
      this.audio.play('error');
      this.game.bus.emit('toast', { text: t('It does not fit there. Look for a green footprint'), tone: 'bad' });
      return false;
    }
    if (s.moving) {
      const b = s.moving;
      this.end();
      this.game.dispatch({ t: 'move', id: b.id, x: s.x, y: s.y, turn: s.turn });
      this.audio.play('build');
      return true;
    }
    if (!this.game.dispatch({ t: 'place', def: s.defId, x: s.x, y: s.y, turn: s.turn })) {
      this.audio.play('error');
      this.end();
      return false;
    }
    this.audio.play('build');
    // Single tiles stay in hand so rows of them are quick to lay.
    const def = BUILDINGS[s.defId];
    if (def.w * def.h === 1 && !def.premium && !this.game.buildings.blocker(def)) this.refresh();
    else this.end();
    return true;
  }

  /** Lays or takes away one road tile while dragging; ignores other cells. */
  paint(cx: number, cy: number): void {
    if (!this.paintsRoad) return;
    this.hover(cx, cy);
    if (this.state?.ok) this.confirm();
  }

  cancel(): void {
    if (this.state) this.end();
  }

  private size(): { w: number; h: number } { return footprint(BUILDINGS[this.state!.defId], this.state!.turn); }

  private erase(): boolean {
    const s = this.state!;
    if (!s.ok) return false;
    const done = this.game.dispatch({ t: 'sell', id: this.game.grid.at(s.x, s.y)!.id });
    this.refresh();
    return done;
  }

  private end(): void {
    if (this.state?.moving) this.view.setEntityVisible(this.state.moving.id, true);
    this.state = null;
    this.view.clearGhost();
    this.onChange(null);
  }

  private refresh(): void {
    const s = this.state!;
    const def = BUILDINGS[s.defId];
    if (s.removing) {
      s.ok = this.game.grid.at(s.x, s.y)?.def === 'road';
      this.view.showEraser(s.x, s.y, s.ok);
    } else {
      s.ok = this.game.grid.canPlace(def, s.x, s.y, s.turn, s.moving?.id);
      s.linked = !def.needsRoad || this.game.roads.wouldConnect(def, s.x, s.y, s.turn);
      this.view.showGhost(s.defId, s.x, s.y, s.turn, s.ok, s.moving?.level);
    }
    this.onChange(s);
  }
}
