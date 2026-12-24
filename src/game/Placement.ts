import type { AudioEngine } from '../audio/AudioEngine';
import type { CityView } from './CityView';
import { BUILDINGS } from './data';
import type { Game } from './Game';
import type { PlacedBuilding } from './types';

export interface PlacementState { defId: string; x: number; y: number; ok: boolean; linked: boolean; moving: PlacedBuilding | null }

/** Drives the snap preview for new and relocated buildings. */
export class Placement {
  state: PlacementState | null = null;
  onChange: (s: PlacementState | null) => void = () => {};

  constructor(private game: Game, private view: CityView, private audio: AudioEngine) {}

  get paintsRoad(): boolean { return this.state?.defId === 'road' && !this.state.moving; }

  begin(defId: string, center: { x: number; y: number }): void {
    this.cancel();
    const def = BUILDINGS[defId];
    const spot = this.game.grid.findSpot(def, center.x, center.y, def.needsRoad ? (x, y) => this.game.roads.wouldConnect(def, x, y) : undefined);
    if (!spot) {
      this.game.bus.emit('toast', { text: 'No free space this size. Expand your land or move something', tone: 'bad' });
      return;
    }
    this.state = { defId, ...spot, ok: true, linked: true, moving: null };
    this.refresh();
  }

  beginMove(b: PlacedBuilding): void {
    this.cancel();
    this.state = { defId: b.def, x: b.x, y: b.y, ok: true, linked: true, moving: b };
    this.view.setEntityVisible(b.id, false);
    this.refresh();
  }

  /** Centres the footprint on a cell. */
  hover(cx: number, cy: number): void {
    if (!this.state) return;
    const def = BUILDINGS[this.state.defId];
    const x = cx - Math.floor((def.w - 1) / 2), y = cy - Math.floor((def.h - 1) / 2);
    if (x === this.state.x && y === this.state.y) return;
    this.state.x = x; this.state.y = y;
    this.refresh();
  }

  covers(cx: number, cy: number): boolean {
    const s = this.state;
    if (!s) return false;
    const def = BUILDINGS[s.defId];
    return cx >= s.x && cy >= s.y && cx < s.x + def.w && cy < s.y + def.h;
  }

  confirm(): boolean {
    const s = this.state;
    if (!s) return false;
    if (!s.ok) {
      this.audio.play('error');
      this.game.bus.emit('toast', { text: 'It does not fit there. Look for a green footprint', tone: 'bad' });
      return false;
    }
    if (s.moving) {
      const b = s.moving;
      this.end();
      this.game.buildings.move(b, s.x, s.y);
      this.audio.play('build');
      return true;
    }
    if (!this.game.buildings.place(s.defId, s.x, s.y)) {
      this.audio.play('error');
      this.end();
      return false;
    }
    this.audio.play('build');
    if (s.defId === 'road') this.game.roadPlaced();
    // Single tiles stay in hand so rows of them are quick to lay.
    const def = BUILDINGS[s.defId];
    if (def.w * def.h === 1 && !this.game.buildings.blocker(def)) this.refresh();
    else this.end();
    return true;
  }

  /** Lays one road tile while dragging; ignores cells that are taken. */
  paint(cx: number, cy: number): void {
    if (!this.paintsRoad) return;
    this.hover(cx, cy);
    if (this.state?.ok) this.confirm();
  }

  cancel(): void {
    if (this.state) this.end();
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
    s.ok = this.game.grid.canPlace(def, s.x, s.y, s.moving?.id);
    s.linked = !def.needsRoad || this.game.roads.wouldConnect(def, s.x, s.y);
    this.view.showGhost(s.defId, s.x, s.y, s.ok, s.moving?.level);
    this.onChange(s);
  }
}
