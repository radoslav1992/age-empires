import * as THREE from 'three';
import { materials } from '../assets/materials';
import { townsperson, TOWNSFOLK_KINDS } from '../assets/people';
import type { Game } from './Game';
import { GRID } from './data';

const EACH = 6;
const HALF = GRID / 2;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

interface Walker { x: number; z: number; cell: [number, number]; dir: number; turn: number; speed: number; rest: number }

/** People strolling along connected roads. Only for show: nothing here touches the rules. */
export class Townsfolk {
  readonly group = new THREE.Group();
  private meshes: THREE.InstancedMesh[] = [];
  private shadows: THREE.InstancedMesh;
  private walkers: Walker[] = [];
  private roads: [number, number][] = [];
  private era = -1;
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private game: Game) {
    const spot = new THREE.CircleGeometry(0.075, 14).rotateX(-Math.PI / 2).scale(1.7, 1, 1).rotateY(0.5).translate(0.07, 0, -0.04);
    this.shadows = new THREE.InstancedMesh(spot, new THREE.MeshBasicMaterial({ color: '#1c1a10', transparent: true, opacity: 0.34, depthWrite: false }), EACH * TOWNSFOLK_KINDS);
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = 2;
    this.shadows.count = 0;
    this.group.add(this.shadows);
  }

  /** Call when roads, population or the age change. */
  refresh(): void {
    const { state, roads, resources } = this.game;
    if (this.era !== state.era) {
      this.era = state.era;
      for (const m of this.meshes) { this.group.remove(m); m.geometry.dispose(); m.dispose(); }
      this.meshes = Array.from({ length: TOWNSFOLK_KINDS }, (_, kind) => {
        const m = new THREE.InstancedMesh(townsperson(state.era, kind).matte!, materials.folk, EACH);
        m.receiveShadow = true;
        m.frustumCulled = false;
        m.count = 0;
        this.group.add(m);
        return m;
      });
    }
    this.roads = state.buildings.filter((b) => b.def === 'road' && roads.isLinkedRoad(b.x, b.y)).map((b) => [b.x, b.y]);
    const want = this.still || this.roads.length < 3 ? 0 : Math.min(EACH * TOWNSFOLK_KINDS, this.roads.length, 2 + Math.floor(resources.population().total / 14));
    this.walkers = this.walkers.filter((w) => this.isRoad(w.cell[0], w.cell[1])).slice(0, want);
    while (this.walkers.length < want) {
      const cell = this.roads[Math.floor(Math.random() * this.roads.length)];
      this.walkers.push({ x: cell[0] - HALF + 0.5, z: cell[1] - HALF + 0.5, cell: [...cell], dir: Math.floor(Math.random() * 4), turn: Math.random() * 6, speed: 0.26 + Math.random() * 0.16, rest: Math.random() * 3 });
    }
  }

  update(dt: number): void {
    const m = new THREE.Matrix4();
    const counts = this.meshes.map(() => 0);
    this.walkers.forEach((w, i) => {
      this.step(w, dt);
      const mesh = this.meshes[i % TOWNSFOLK_KINDS];
      m.makeRotationY(w.turn).setPosition(w.x, 0.015, w.z);
      mesh.setMatrixAt(counts[i % TOWNSFOLK_KINDS]++, m);
      this.shadows.setMatrixAt(i, m.makeTranslation(w.x, 0.02, w.z));
    });
    this.meshes.forEach((mesh, i) => { mesh.count = counts[i]; mesh.instanceMatrix.needsUpdate = true; });
    this.shadows.count = this.walkers.length;
    this.shadows.instanceMatrix.needsUpdate = true;
  }

  private isRoad(x: number, y: number): boolean { return this.roads.some(([a, b]) => a === x && b === y); }

  private step(w: Walker, dt: number): void {
    if (w.rest > 0) { w.rest -= dt; return; }
    // Everyone keeps to the right of the road they are on.
    const [dx, dz] = DIRS[w.dir];
    const tx = w.cell[0] - HALF + 0.5 - dz * 0.2, tz = w.cell[1] - HALF + 0.5 + dx * 0.2;
    const far = Math.hypot(tx - w.x, tz - w.z);
    if (far < 0.04) {
      const ways = [0, 1, 3].map((t) => (w.dir + t) % 4).filter((d) => this.isRoad(w.cell[0] + DIRS[d][0], w.cell[1] + DIRS[d][1]));
      const straight = ways.includes(w.dir) && Math.random() < 0.6;
      w.dir = straight ? w.dir : ways.length ? ways[Math.floor(Math.random() * ways.length)] : (w.dir + 2) % 4;
      const next: [number, number] = [w.cell[0] + DIRS[w.dir][0], w.cell[1] + DIRS[w.dir][1]];
      if (this.isRoad(...next)) w.cell = next;
      if (Math.random() < 0.06) w.rest = 1 + Math.random() * 3;
      return;
    }
    const go = Math.min(far, w.speed * dt);
    w.x += ((tx - w.x) / far) * go;
    w.z += ((tz - w.z) / far) * go;
    const goal = Math.atan2(-(tz - w.z), tx - w.x);
    w.turn += Math.atan2(Math.sin(goal - w.turn), Math.cos(goal - w.turn)) * Math.min(1, dt * 8);
  }
}
