import { BUILDINGS, GRID, PLOT, PLOTS } from './data';
import { plotKey } from './GameState';
import type { BuildingDef, GameState, PlacedBuilding } from './types';

/** The ground a building covers once it has been turned. */
export const footprint = (def: BuildingDef, turn = 0): { w: number; h: number } => (turn % 2 ? { w: def.h, h: def.w } : { w: def.w, h: def.h });

/** Tracks which cells are unlocked and which building occupies each one. */
export class CityGrid {
  private cells: (PlacedBuilding | null)[] = new Array(GRID * GRID).fill(null);

  constructor(private state: GameState) {
    this.rebuild();
  }

  rebuild(): void {
    this.cells.fill(null);
    for (const b of this.state.buildings) this.occupy(b);
  }

  at(x: number, y: number): PlacedBuilding | null {
    return this.inBounds(x, y) ? this.cells[y * GRID + x] : null;
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < GRID && y < GRID;
  }

  isUnlocked(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.state.plots.includes(plotKey(Math.floor(x / PLOT), Math.floor(y / PLOT)));
  }

  /** `ignoreId` lets a building overlap its own old footprint while being moved. */
  isFree(x: number, y: number, ignoreId?: number): boolean {
    if (!this.isUnlocked(x, y)) return false;
    const b = this.at(x, y);
    return !b || b.id === ignoreId;
  }

  canPlace(def: BuildingDef, x: number, y: number, turn = 0, ignoreId?: number): boolean {
    const { w, h } = footprint(def, turn);
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) if (!this.isFree(x + dx, y + dy, ignoreId)) return false;
    return true;
  }

  /** Nearest valid origin to (x, y), so a new preview starts somewhere green. */
  findSpot(def: BuildingDef, x: number, y: number, prefer?: (x: number, y: number) => boolean): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestScore = Infinity;
    for (let cy = 0; cy <= GRID - def.h; cy++) {
      for (let cx = 0; cx <= GRID - def.w; cx++) {
        if (!this.canPlace(def, cx, cy)) continue;
        const score = Math.hypot(cx - x, cy - y) + (prefer && !prefer(cx, cy) ? 100 : 0);
        if (score < bestScore) { bestScore = score; best = { x: cx, y: cy }; }
      }
    }
    return best;
  }

  occupy(b: PlacedBuilding): void { this.fill(b, b); }
  vacate(b: PlacedBuilding): void { this.fill(b, null); }

  /** Cells sharing an edge with the footprint. */
  static perimeter(x: number, y: number, w: number, h: number): [number, number][] {
    const out: [number, number][] = [];
    for (let i = 0; i < w; i++) out.push([x + i, y - 1], [x + i, y + h]);
    for (let i = 0; i < h; i++) out.push([x - 1, y + i], [x + w, y + i]);
    return out;
  }

  canExpand(px: number, py: number): boolean {
    if (px < 0 || py < 0 || px >= PLOTS || py >= PLOTS) return false;
    const has = (x: number, y: number) => this.state.plots.includes(plotKey(x, y));
    return !has(px, py) && (has(px - 1, py) || has(px + 1, py) || has(px, py - 1) || has(px, py + 1));
  }

  expandable(): [number, number][] {
    const out: [number, number][] = [];
    for (let y = 0; y < PLOTS; y++) for (let x = 0; x < PLOTS; x++) if (this.canExpand(x, y)) out.push([x, y]);
    return out;
  }

  private fill(b: PlacedBuilding, value: PlacedBuilding | null): void {
    const { w, h } = footprint(BUILDINGS[b.def], b.turn);
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) this.cells[(b.y + dy) * GRID + b.x + dx] = value;
  }
}
