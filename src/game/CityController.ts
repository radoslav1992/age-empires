import type { CityView } from './CityView';
import { PLOT } from './data';
import type { Game } from './Game';
import type { Gesture, InputTarget } from './InputController';
import type { Placement } from './Placement';
import type { PlacedBuilding } from './types';

/** Maps gestures on the city to harvesting, selecting, placing and camera moves. */
export class CityController implements InputTarget {
  onSelect: (b: PlacedBuilding | null) => void = () => {};
  onPlot: (px: number, py: number) => void = () => {};
  onHarbour: () => void = () => {};
  /** The berth whose floating icon is under a screen point. */
  berthAt: (x: number, y: number) => number | null = () => null;
  /** The building whose floating icon is under a screen point. */
  iconAt: (x: number, y: number) => PlacedBuilding | null = () => null;
  private lastCell: { x: number; y: number } | null = null;
  private harvested = false;

  constructor(private game: Game, private view: CityView, private placement: Placement) {}

  begin(x: number, y: number, touch: boolean): Gesture {
    this.harvested = false;
    this.lastCell = null;
    const cell = this.view.cellAt(x, y);
    if (this.placement.state) {
      // A quick stroke has left the first cell before it counts as a drag, so remember where it began.
      if (this.placement.paintsRoad) { this.lastCell = cell; return 'paint'; }
      return touch && this.placement.covers(cell.x, cell.y) ? 'drag' : 'pan';
    }
    if (this.harvest(x, y)) { this.harvested = true; return 'sweep'; }
    return 'pan';
  }

  drag(gesture: Gesture, x: number, y: number): void {
    const cell = this.view.cellAt(x, y);
    if (gesture === 'sweep') this.harvest(x, y);
    else if (gesture === 'drag') this.placement.hover(cell.x, cell.y);
    else if (gesture === 'paint') {
      const from = this.lastCell ?? cell;
      // Fill skipped cells so fast strokes leave no gaps, moving along one axis at a time.
      let { x: cx, y: cy } = from;
      this.placement.paint(cx, cy);
      while (cx !== cell.x || cy !== cell.y) {
        if (cx !== cell.x) cx += Math.sign(cell.x - cx);
        else cy += Math.sign(cell.y - cy);
        this.placement.paint(cx, cy);
      }
      this.lastCell = cell;
    }
  }

  tap(x: number, y: number, touch: boolean): void {
    const cell = this.view.cellAt(x, y);
    if (this.placement.state) {
      if (this.placement.paintsRoad || !touch) {
        this.placement.hover(cell.x, cell.y);
        this.placement.confirm();
      } else if (this.placement.covers(cell.x, cell.y)) this.placement.confirm();
      else this.placement.hover(cell.x, cell.y);
      return;
    }
    if (this.harvested) return;
    const icon = this.iconAt(x, y);
    if (!icon && this.berthAt(x, y) !== null) return this.onHarbour();
    const b = icon ?? this.view.pick(x, y);
    if (b) return this.onSelect(b);
    const px = Math.floor(cell.x / PLOT), py = Math.floor(cell.y / PLOT);
    if (this.game.grid.canExpand(px, py)) this.onPlot(px, py);
    else if (this.view.pickHarbour(x, y)) this.onHarbour();
    else this.onSelect(null);
  }

  hover(x: number, y: number): void {
    if (!this.placement.state) return;
    const cell = this.view.cellAt(x, y);
    this.placement.hover(cell.x, cell.y);
  }

  pan(dx: number, dy: number): void { this.view.iso.pan(dx, dy); }
  fling(vx: number, vy: number): void { if (vx || vy) this.view.iso.fling(vx, vy); else this.view.iso.halt(); }
  zoom(f: number, x: number, y: number, instant: boolean): void { this.view.iso.zoomBy(f, x, y, instant); }
  cancel(): void { this.placement.cancel(); }

  private harvest(x: number, y: number): boolean {
    let b = this.iconAt(x, y);
    if (!b) {
      const cell = this.view.cellAt(x, y);
      b = this.game.grid.at(cell.x, cell.y);
    }
    if (b) return this.game.buildings.readyCycles(b) > 0 && this.game.dispatch({ t: 'collect', id: b.id });
    const berth = this.berthAt(x, y);
    return berth !== null && this.game.harbour.isHome(this.game.state.harbour.ships[berth] ?? null) && this.game.dispatch({ t: 'unload' });
  }
}
