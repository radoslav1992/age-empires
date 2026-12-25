import { UNITS, UNIT_IDS } from './data';
import type { Army, UnitId } from './types';

export type Terrain = 'plain' | 'forest' | 'hill' | 'rock';
export type Side = 'player' | 'enemy';

export interface Hex { c: number; r: number }

export interface BattleUnit extends Hex {
  id: number;
  side: Side;
  type: UnitId;
  hp: number;
  maxHp: number;
}

export type BattleEvent =
  | { kind: 'move'; unit: number; path: Hex[] }
  | { kind: 'attack'; from: number; to: number; damage: number; strong: boolean; ranged: boolean; dead: boolean }
  | { kind: 'end'; winner: Side };

export const COLS = 9;
export const ROWS = 7;
export const COUNTER_BONUS = 0.5;
export const FOREST_COVER = 0.3;
export const HILL_BONUS = 0.25;
const RETALIATION = 0.5;
const MAX_ROUNDS = 40;

const key = (c: number, r: number) => r * COLS + c;

/** Rules of the hex battle (odd-r offset coordinates). Emits events for a view to animate. */
export class HexBattleEngine {
  readonly terrain: Terrain[] = [];
  readonly units: BattleUnit[] = [];
  round = 1;
  winner: Side | null = null;
  private order: number[] = [];
  private turn = -1;
  private moved = false;
  /** Every turn taken by either side, in the form `play` accepts. */
  readonly log: string[] = [];

  constructor(player: Partial<Army>, enemy: Partial<Army>, private attackBonus: number, private rng: () => number) {
    this.generateTerrain();
    this.deploy(player, 'player');
    this.deploy(enemy, 'enemy');
    this.startRound();
  }

  // --- Queries ---------------------------------------------------------------

  get active(): BattleUnit {
    return this.unit(this.order[this.turn])!;
  }

  get hasMoved(): boolean { return this.moved; }

  unit(id: number): BattleUnit | undefined {
    return this.units.find((u) => u.id === id && u.hp > 0);
  }

  unitAt(c: number, r: number): BattleUnit | undefined {
    return this.units.find((u) => u.hp > 0 && u.c === c && u.r === r);
  }

  terrainAt(h: Hex): Terrain { return this.terrain[key(h.c, h.r)]; }

  alive(side: Side): BattleUnit[] {
    return this.units.filter((u) => u.side === side && u.hp > 0);
  }

  survivors(side: Side): Army {
    const army: Army = { club: 0, spear: 0, archer: 0, heavy: 0 };
    for (const u of this.alive(side)) army[u.type]++;
    return army;
  }

  static neighbors(h: Hex): Hex[] {
    const o = h.r & 1;
    return [
      { c: h.c + 1, r: h.r }, { c: h.c - 1, r: h.r },
      { c: h.c + o, r: h.r - 1 }, { c: h.c + o - 1, r: h.r - 1 },
      { c: h.c + o, r: h.r + 1 }, { c: h.c + o - 1, r: h.r + 1 },
    ].filter((n) => n.c >= 0 && n.r >= 0 && n.c < COLS && n.r < ROWS);
  }

  static distance(a: Hex, b: Hex): number {
    const qa = a.c - ((a.r - (a.r & 1)) >> 1);
    const qb = b.c - ((b.r - (b.r & 1)) >> 1);
    return (Math.abs(qa - qb) + Math.abs(a.r - b.r) + Math.abs(qa + a.r - qb - b.r)) / 2;
  }

  /** Hexes the unit can stop on, mapped to the path leading there (includes its own hex). */
  reachable(u: BattleUnit): Map<number, Hex[]> {
    const paths = new Map<number, Hex[]>([[key(u.c, u.r), []]]);
    if (this.moved) return paths;
    let frontier: Hex[] = [{ c: u.c, r: u.r }];
    for (let step = 0; step < UNITS[u.type].move; step++) {
      const next: Hex[] = [];
      for (const h of frontier) {
        for (const n of HexBattleEngine.neighbors(h)) {
          const k = key(n.c, n.r);
          if (paths.has(k) || this.terrain[k] === 'rock' || this.unitAt(n.c, n.r)) continue;
          paths.set(k, [...paths.get(key(h.c, h.r))!, n]);
          next.push(n);
        }
      }
      frontier = next;
    }
    return paths;
  }

  /** Enemies this unit can hit this turn, with the best hex to strike from. */
  targets(u: BattleUnit): Map<number, Hex> {
    const out = new Map<number, Hex>();
    const spots = [...this.reachable(u).keys()].map((k) => ({ c: k % COLS, r: Math.floor(k / COLS) }));
    const range = UNITS[u.type].range;
    for (const foe of this.units) {
      if (foe.side === u.side || foe.hp <= 0) continue;
      let best: Hex | null = null;
      let bestScore = -Infinity;
      for (const s of spots) {
        const d = HexBattleEngine.distance(s, foe);
        if (d > range) continue;
        const t = this.terrainAt(s);
        const score = d * 2 + (t === 'hill' ? 1.6 : t === 'forest' ? 1.5 : 0) - HexBattleEngine.distance(s, u) * 0.1;
        if (score > bestScore) { bestScore = score; best = s; }
      }
      if (best) out.set(foe.id, best);
    }
    return out;
  }

  expectedDamage(u: BattleUnit, foe: BattleUnit, from: Hex): { damage: number; strong: boolean } {
    const strong = UNITS[u.type].strongAgainst === foe.type;
    // Units fight at no less than half strength when wounded.
    let dmg = UNITS[u.type].attack * (0.5 + 0.5 * (u.hp / u.maxHp));
    if (u.side === 'player') dmg *= 1 + this.attackBonus;
    if (strong) dmg *= 1 + COUNTER_BONUS;
    if (this.terrainAt(from) === 'hill') dmg *= 1 + HILL_BONUS;
    if (this.terrainAt(foe) === 'forest') dmg *= 1 - FOREST_COVER;
    return { damage: Math.max(1, Math.round(dmg)), strong };
  }

  // --- Actions (each returns the events to animate) ---------------------------

  /**
   * The one way to act from outside: `a` built-in tactics, `e` end turn, `m<c>,<r>` move, `t<id>` attack.
   * The enemy always uses its own tactics, whatever is asked for.
   */
  play(move: string): BattleEvent[] {
    if (this.winner) return [];
    if (this.active.side === 'enemy') move = 'a';
    this.log.push(move);
    if (move === 'a') return this.autoTurn();
    if (move === 'e') { this.endTurn(); return []; }
    if (move[0] === 't') return this.attack(Number(move.slice(1)));
    const [c, r] = move.slice(1).split(',').map(Number);
    return this.moveTo({ c, r });
  }

  private moveTo(h: Hex): BattleEvent[] {
    const u = this.active;
    const path = this.reachable(u).get(key(h.c, h.r));
    if (!path || !path.length) return [];
    u.c = h.c; u.r = h.r;
    this.moved = true;
    return [{ kind: 'move', unit: u.id, path }];
  }

  private attack(foeId: number): BattleEvent[] {
    const u = this.active;
    const from = this.targets(u).get(foeId);
    const foe = this.unit(foeId);
    if (!from || !foe) return [];
    const events = this.moveTo(from);
    events.push(this.strike(u, foe, 1));
    const gap = HexBattleEngine.distance(u, foe);
    if (foe.hp > 0 && gap <= 1) events.push(this.strike(foe, u, RETALIATION));
    this.checkWinner(events);
    if (!this.winner) this.endTurn();
    return events;
  }

  private endTurn(): void {
    if (this.winner) return;
    this.moved = false;
    do {
      this.turn++;
      if (this.turn >= this.order.length) { this.round++; this.startRound(); return; }
    } while (!this.unit(this.order[this.turn]));
  }

  /** What the built-in tactics would do with the active unit: an enemy to attack, or else a hex to move to. */
  plan(): { foe: number } | { hex: Hex } | null {
    const u = this.active;
    let best: number | null = null;
    let bestScore = -Infinity;
    for (const [id, from] of this.targets(u)) {
      const foe = this.unit(id)!;
      const { damage, strong } = this.expectedDamage(u, foe, from);
      const score = damage + (damage >= foe.hp ? 60 : 0) + (strong ? 10 : 0) - foe.hp * 0.1;
      if (score > bestScore) { bestScore = score; best = id; }
    }
    if (best !== null) return { foe: best };

    const dist = this.distanceField(this.alive(u.side === 'player' ? 'enemy' : 'player'));
    let goal: Hex | null = null;
    let goalDist = dist[key(u.c, u.r)];
    for (const k of this.reachable(u).keys()) {
      if (dist[k] < goalDist) { goalDist = dist[k]; goal = { c: k % COLS, r: Math.floor(k / COLS) }; }
    }
    return goal && { hex: goal };
  }

  /** Plays the active unit with the built-in tactics (used by enemies and Auto-Battle). */
  private autoTurn(): BattleEvent[] {
    const plan = this.plan();
    if (plan && 'foe' in plan) return this.attack(plan.foe);
    const events = plan ? this.moveTo(plan.hex) : [];
    this.endTurn();
    if (this.round > MAX_ROUNDS) this.checkWinner(events);
    return events;
  }

  // --- Internals ---------------------------------------------------------------

  private strike(u: BattleUnit, foe: BattleUnit, scale: number): BattleEvent {
    const { damage, strong } = this.expectedDamage(u, foe, u);
    const dealt = Math.max(1, Math.round(damage * scale * (0.9 + this.rng() * 0.2)));
    foe.hp = Math.max(0, foe.hp - dealt);
    return { kind: 'attack', from: u.id, to: foe.id, damage: dealt, strong, ranged: HexBattleEngine.distance(u, foe) > 1, dead: foe.hp === 0 };
  }

  private checkWinner(events: BattleEvent[]): void {
    if (!this.alive('enemy').length) this.winner = 'player';
    else if (!this.alive('player').length || this.round > MAX_ROUNDS) this.winner = 'enemy';
    if (this.winner) events.push({ kind: 'end', winner: this.winner });
  }

  private startRound(): void {
    this.order = this.units
      .filter((u) => u.hp > 0)
      .sort((a, b) => UNITS[b.type].initiative - UNITS[a.type].initiative || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
      .map((u) => u.id);
    this.turn = 0;
    this.moved = false;
  }

  private distanceField(goals: Hex[]): number[] {
    const dist = new Array<number>(COLS * ROWS).fill(Infinity);
    const queue = goals.map((g) => ({ c: g.c, r: g.r }));
    queue.forEach((g) => (dist[key(g.c, g.r)] = 0));
    for (let i = 0; i < queue.length; i++) {
      for (const n of HexBattleEngine.neighbors(queue[i])) {
        const k = key(n.c, n.r);
        if (this.terrain[k] === 'rock' || dist[k] !== Infinity) continue;
        dist[k] = dist[key(queue[i].c, queue[i].r)] + 1;
        queue.push(n);
      }
    }
    return dist;
  }

  private generateTerrain(): void {
    // Re-roll the rare layout whose rocks would seal off the two sides.
    do {
      this.terrain.length = 0;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const roll = this.rng();
          const edge = c < 2 || c >= COLS - 2;
          this.terrain.push(edge ? 'plain' : roll < 0.2 ? 'forest' : roll < 0.36 ? 'hill' : roll < 0.44 ? 'rock' : 'plain');
        }
      }
    } while (this.distanceField([{ c: 0, r: 0 }]).some((d, k) => d === Infinity && this.terrain[k] !== 'rock'));
  }

  private deploy(army: Partial<Army>, side: Side): void {
    const list = UNIT_IDS.flatMap((t) => new Array<UnitId>(army[t] ?? 0).fill(t));
    // Archers start in the back column.
    list.sort((a, b) => UNITS[a].range - UNITS[b].range);
    const rows = [3, 2, 4, 1, 5, 0, 6];
    list.forEach((type, i) => {
      const back = Math.floor(i / ROWS);
      const c = side === 'player' ? 1 - back : COLS - 2 + back;
      this.units.push({ id: this.units.length + 1, side, type, hp: UNITS[type].hp, maxHp: UNITS[type].hp, c, r: rows[i % ROWS] });
    });
  }
}
