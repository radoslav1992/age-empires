import { BUILDINGS, GRID } from './data';
import { CityGrid, footprint } from './CityGrid';
import type { BuildingDef, GameState, PlacedBuilding } from './types';

/** Breadth-first search from the Town Hall across road tiles. */
export class RoadGraph {
  private linked = new Set<number>();

  constructor(private state: GameState, private grid: CityGrid) {
    this.recompute();
  }

  recompute(): void {
    this.linked.clear();
    const hall = this.state.buildings.find((b) => b.def === 'townhall');
    if (!hall) return;
    const def = BUILDINGS.townhall;
    const queue: [number, number][] = [];
    const visit = (x: number, y: number) => {
      if (this.grid.at(x, y)?.def !== 'road') return;
      const key = y * GRID + x;
      if (this.linked.has(key)) return;
      this.linked.add(key);
      queue.push([x, y]);
    };
    for (const [x, y] of CityGrid.perimeter(hall.x, hall.y, def.w, def.h)) visit(x, y);
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i];
      visit(x + 1, y); visit(x - 1, y); visit(x, y + 1); visit(x, y - 1);
    }
  }

  isLinkedRoad(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < GRID && y < GRID && this.linked.has(y * GRID + x);
  }

  wouldConnect(def: BuildingDef, x: number, y: number, turn = 0): boolean {
    const { w, h } = footprint(def, turn);
    return CityGrid.perimeter(x, y, w, h).some(([cx, cy]) => this.isLinkedRoad(cx, cy));
  }

  isConnected(b: PlacedBuilding): boolean {
    const def = BUILDINGS[b.def];
    if (b.def === 'road') return this.isLinkedRoad(b.x, b.y);
    return !def.needsRoad || this.wouldConnect(def, b.x, b.y, b.turn);
  }
}
