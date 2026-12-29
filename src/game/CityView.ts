import * as THREE from 'three';
import { buildingGroup, modelHeight, scaffoldModel, variantOf } from '../assets/buildings';
import { roadMaterial } from '../assets/ground';
import { ghostBad, ghostOk, materials, modelToGroup, time as sharedTime } from '../assets/materials';
import { MOVERS } from '../assets/ornaments';
import { SKIES, type Sky } from '../assets/skies';
import { COVE } from '../assets/terrain';
import { frameTexture, puddleTexture } from '../assets/textures';
import { BuildingManager } from './BuildingManager';
import { footprint } from './CityGrid';
import { clock } from './clock';
import { BUILDINGS, GRID, PLOT } from './data';
import type { Engine, Stage } from './Engine';
import type { Game } from './Game';
import { HarbourView } from './HarbourView';
import { IsoCamera } from './IsoCamera';
import { Landscape } from './Landscape';
import { Particles } from './Particles';
import { Townsfolk } from './Townsfolk';
import { Tweens, easeOutBack } from './Tweens';
import type { BuildingDef, PlacedBuilding } from './types';
import { Wildlife } from './Wildlife';

interface Entity { root: THREE.Group; body: THREE.Group; moving: THREE.Group[]; b: PlacedBuilding }

const HALF = GRID / 2;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/** Chimney and campfire positions that give off smoke, in local building space. */
const SMOKE: Record<string, [number, number, number][]> = {
  smithy: [[1.12, 1.65, -0.62]],
  foundry: [[0.88, 2.1, -0.5], [1.22, 1.58, -0.3]],
  townhouse: [[-0.62, 2.55, -0.5]],
  hut: [[-0.2, 1.3, -0.2]],
  longhouse: [[0.4, 1.35, -0.3]],
  kiln: [[-0.78, 0.95, -0.32]],
  merchant: [[-0.62, 2.36, -0.5], [0.3, 2.04, -0.6]],
};

/** Ornaments and monuments with a light of their own. */
const BRIGHT = new Set(['lanterns', 'pavilion', 'carousel', 'spheres', 'balloon', 'chapel', 'playhouse']);

const UP = new THREE.Vector3(0, 1, 0);
const facing = (turn: number) => (-turn * Math.PI) / 2;
function cellsOf(b: { x: number; y: number; turn: number }, def: BuildingDef, color: string): [number, number, string][] {
  const { w, h } = footprint(def, b.turn);
  return Array.from({ length: w * h }, (_, i) => [b.x + (i % w), b.y + Math.floor(i / w), color]);
}

/** Renders the city from game state. Holds no rules of its own. */
export class CityView implements Stage {
  readonly scene = new THREE.Scene();
  readonly iso = new IsoCamera();
  readonly camera = this.iso.camera;
  readonly particles = new Particles();
  readonly tweens = new Tweens();
  private entities = new Map<number, Entity>();
  private land: Landscape;
  private wildlife: Wildlife;
  private harbour: HarbourView;
  private roads: THREE.InstancedMesh;
  private roadLook = '';
  /** Lamplight on the ground around the houses, once it is dark enough to see. */
  private lamplight: THREE.InstancedMesh;
  private setSky: (sky: Sky) => void;
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private folk: Townsfolk;
  private ghost: THREE.Group | null = null;
  private ghostKey = '';
  private cellMarks: THREE.InstancedMesh;
  private gridLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32 }));
  private smokeClock = 0;

  constructor(private game: Game, private engine: Engine) {
    this.setSky = engine.addLights(this.scene, 17);
    this.scene.fog = new THREE.Fog(0xffffff, 108, 138);
    this.land = new Landscape(game);
    this.wildlife = new Wildlife(game);
    this.harbour = new HarbourView(game, () => engine.invalidateShadows());
    this.folk = new Townsfolk(game);

    this.roads = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), undefined, GRID * GRID);
    this.roads.receiveShadow = true;
    this.roads.frustumCulled = false;
    this.roads.renderOrder = 1;
    this.roads.setColorAt(0, new THREE.Color());

    const mark = new THREE.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2);
    this.cellMarks = new THREE.InstancedMesh(mark, new THREE.MeshBasicMaterial({ map: frameTexture(), transparent: true, depthWrite: false, toneMapped: false }), 32);
    this.cellMarks.frustumCulled = false;
    this.cellMarks.renderOrder = 2;
    this.cellMarks.count = 0;
    this.cellMarks.setColorAt(0, new THREE.Color());
    this.lamplight = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: puddleTexture(), color: '#ff9d42', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), GRID * GRID);
    this.lamplight.frustumCulled = false;
    this.lamplight.renderOrder = 3;
    this.gridLines.visible = false;
    this.gridLines.position.y = 0.02;
    this.gridLines.frustumCulled = false;

    this.scene.add(this.land.group, this.wildlife.group, this.harbour.group, this.roads, this.lamplight, this.cellMarks, this.gridLines, this.particles.mesh, this.folk.group);
    this.rebuildEnvironment();
    for (const b of game.state.buildings) this.addEntity(b, false);
    this.listen();
  }

  // --- Stage -------------------------------------------------------------------

  resize(w: number, h: number): void { this.iso.resize(w, h); }

  pose(on: boolean): void {
    this.land.signs.visible = !on;
    this.engine.invalidateShadows();
  }

  update(dt: number, time: number): void {
    this.iso.update(dt);
    if (this.tweens.active) this.engine.invalidateShadows();
    this.tweens.update(dt);
    this.particles.update(dt);
    this.folk.update(dt);
    this.wildlife.update(dt, time);
    this.harbour.update(time);
    sharedTime.value = time;
    materials.glow.emissiveIntensity = this.sky.glow * (1 + Math.sin(time * 9) * 0.07 + Math.sin(time * 23) * 0.06);

    const now = clock.now();
    for (const e of this.entities.values()) {
      if (!e.b.built) {
        const k = THREE.MathUtils.clamp((now - e.b.startedAt) / Math.max(1, e.b.finishAt - e.b.startedAt), 0, 1);
        e.body.scale.y = 0.06 + k * 0.84;
      }
      if (e.moving.length && !this.still) MOVERS[e.b.def].move(e.moving, time + e.b.id * 7);
    }
    this.smokeClock += dt;
    if (this.smokeClock > 0.42) { this.smokeClock = 0; this.emitSmoke(); }
  }

  private get sky(): Sky { return SKIES[this.game.looks().sky] ?? SKIES.day; }

  // --- Coordinates ----------------------------------------------------------------

  cellAt(cx: number, cy: number): { x: number; y: number } {
    const p = this.iso.groundAt(cx, cy);
    return { x: Math.floor(p.x + HALF), y: Math.floor(p.z + HALF) };
  }

  /** Building under a screen point: tests the 3D models first, then the ground cell. */
  pick(cx: number, cy: number): PlacedBuilding | null {
    const ndc = new THREE.Vector2((cx / this.engine.width) * 2 - 1, 1 - (cy / this.engine.height) * 2);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    let best: PlacedBuilding | null = null;
    let bestD = Infinity;
    for (const e of this.entities.values()) {
      const hit = ray.intersectObject(e.root, true)[0];
      if (hit && hit.distance < bestD) { bestD = hit.distance; best = e.b; }
    }
    if (best) return best;
    const c = this.cellAt(cx, cy);
    return this.game.grid.at(c.x, c.y);
  }

  /** Whether the harbour is under a screen point: the ground it stands on, or a ship or roof above it. */
  pickHarbour(cx: number, cy: number): boolean {
    const p = this.iso.groundAt(cx, cy);
    if (this.harbour.covers(p.x, p.z)) return true;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((cx / this.engine.width) * 2 - 1, 1 - (cy / this.engine.height) * 2), this.camera);
    return ray.intersectObject(this.harbour.group, true).some(({ object }) => {
      for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
      return true;
    });
  }

  berthAnchor(berth: number): { x: number; y: number; z: number } { return this.harbour.anchor(berth); }

  showHall(): void {
    const hall = this.game.state.buildings.find((b) => b.def === 'townhall');
    if (hall) { const c = BuildingManager.center(hall, BUILDINGS.townhall); this.iso.focusOn(c.x, c.z); }
  }

  /** Moves the ships to just below the middle of the screen, where no panel covers them and there is room to sail off. */
  showHarbour(): void { this.iso.focusOn(COVE.x - 1.5, COVE.z - 2.2); }

  /** World position above a building where floating icons sit. */
  anchorOf(b: PlacedBuilding): { x: number; y: number; z: number } {
    const def = BUILDINGS[b.def];
    const c = BuildingManager.center(b, def);
    const tall = def.category === 'wonder' ? modelHeight(b.def, b.level) + 0.3 : b.def === 'townhall' ? 2.6 : def.category === 'culture' ? 1.2 : def.w * def.h === 1 ? 1.3 : 1.7;
    return { x: c.x, y: tall, z: c.z };
  }

  // --- Placement preview -------------------------------------------------------------

  showGhost(defId: string, x: number, y: number, turn: number, ok: boolean, level = 1): void {
    const def = BUILDINGS[defId];
    const key = `${defId}:${ok}`;
    if (this.ghostKey !== key) {
      this.clearGhost();
      this.ghostKey = key;
      if (defId !== 'road') {
        this.ghost = buildingGroup(defId, { era: this.game.state.era, look: this.game.looks(), level }, ok ? ghostOk : ghostBad).group;
        this.scene.add(this.ghost);
      }
      this.gridLines.visible = true;
    }
    const c = BuildingManager.center({ x, y, turn }, def);
    this.ghost?.position.set(c.x, 0.06, c.z);
    if (this.ghost) this.ghost.rotation.y = facing(turn);
    this.setMarks(cellsOf({ x, y, turn }, def, ok ? '#5dff62' : '#ff4a38'));
  }

  /** Marks the tile that would be taken away. */
  showEraser(x: number, y: number, hit: boolean): void {
    if (this.ghostKey !== 'eraser') { this.clearGhost(); this.ghostKey = 'eraser'; this.gridLines.visible = true; }
    this.setMarks([[x, y, hit ? '#ff4a38' : '#ffffff']]);
  }

  clearGhost(): void {
    if (this.ghost) this.scene.remove(this.ghost);
    this.ghost = null;
    this.ghostKey = '';
    this.gridLines.visible = false;
    this.setMarks([]);
  }

  highlight(b: PlacedBuilding | null): void {
    if (this.ghostKey) return;
    if (!b) return this.setMarks([]);
    this.setMarks(cellsOf(b, BUILDINGS[b.def], '#ffd24a'));
  }

  highlightPlot(px: number, py: number): void {
    const cells: [number, number, string][] = [];
    for (let dy = 0; dy < PLOT; dy++) for (let dx = 0; dx < PLOT; dx++) cells.push([px * PLOT + dx, py * PLOT + dy, '#ffd24a']);
    this.setMarks(cells);
  }

  setEntityVisible(id: number, visible: boolean): void {
    const e = this.entities.get(id);
    if (e) { e.root.visible = visible; this.engine.invalidateShadows(); }
  }

  private setMarks(cells: [number, number, string][]): void {
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    cells.forEach(([x, y, color], i) => {
      this.cellMarks.setMatrixAt(i, m.makeTranslation(x - HALF + 0.5, 0.1, y - HALF + 0.5));
      this.cellMarks.setColorAt(i, c.set(color));
    });
    this.cellMarks.count = cells.length;
    this.cellMarks.instanceMatrix.needsUpdate = true;
    this.cellMarks.instanceColor!.needsUpdate = true;
  }

  // --- State events -----------------------------------------------------------------

  private listen(): void {
    const { bus } = this.game;
    bus.on('building:added', (b) => {
      this.addEntity(b, true);
      const c = BuildingManager.center(b, BUILDINGS[b.def]);
      this.particles.burst({ ...c, y: 0.1, count: b.def === 'road' ? 3 : 12, colors: ['#cdb893', '#b9a27a'], speed: 0.9, up: 0.5, gravity: 0.2, life: 0.9, size: 0.16, puff: true, spread: BUILDINGS[b.def].w * 0.8 });
    });
    bus.on('building:moved', (b) => {
      const e = this.entities.get(b.id);
      if (!e) return;
      this.positionEntity(e);
      this.bounce(e);
    });
    bus.on('building:removed', (b) => {
      const e = this.entities.get(b.id);
      if (e) this.scene.remove(e.root);
      this.entities.delete(b.id);
      const c = BuildingManager.center(b, BUILDINGS[b.def]);
      this.particles.burst({ ...c, y: 0.4, count: 22, colors: ['#d8c39a', '#a98e63', '#8b5c36'], speed: 2.2, up: 2.6, size: 0.07, spread: 1 });
      this.particles.burst({ ...c, y: 0.3, count: 12, colors: ['#c4b18f'], speed: 0.8, up: 0.8, gravity: 0, life: 1.1, size: 0.2, puff: true, spread: 1 });
      this.engine.invalidateShadows();
    });
    bus.on('building:raising', (b) => {
      this.refreshEntity(b);
      const c = BuildingManager.center(b, BUILDINGS[b.def]);
      this.particles.burst({ ...c, y: 0.2, count: 16, colors: ['#cdb893', '#b9a27a'], speed: 1, up: 0.8, gravity: 0.2, life: 1, size: 0.18, puff: true, spread: BUILDINGS[b.def].w * 0.8 });
    });
    bus.on('building:completed', (b) => {
      this.refreshEntity(b);
      this.lightLamps();
      const c = BuildingManager.center(b, BUILDINGS[b.def]);
      this.particles.burst({ ...c, y: 1, count: 26, colors: ['#ffd24a', '#fff3d2', '#7fd0ee'], speed: 2.3, up: 4, life: 1, size: 0.07, spread: 1 });
    });
    bus.on('building:collected', ({ building, coins }) => {
      const a = this.anchorOf(building);
      this.particles.burst({ x: a.x, y: a.y * 0.8, z: a.z, count: 14, colors: coins ? ['#ffcf3f', '#ffe48a', '#f2a81d'] : ['#d99a5b', '#f0c78f', '#8b5c36'], speed: 1.6, up: 4.2, life: 0.8, size: 0.075 });
      const e = this.entities.get(building.id);
      if (e) this.tweens.add(0.28, (k) => e.body.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.06));
    });
    bus.on('harbour', () => this.harbour.refresh());
    bus.on('harbour:built', () => {
      const a = this.harbour.anchor(this.game.state.harbour.level - 1);
      this.particles.burst({ ...a, y: 0.4, count: 26, colors: ['#cdb893', '#b9a27a'], speed: 1.2, up: 0.9, gravity: 0.2, life: 1.2, size: 0.2, puff: true, spread: 2.6 });
      this.particles.burst({ ...a, count: 34, colors: ['#ffd24a', '#fff3d2', '#7fd0ee'], speed: 2.4, up: 4.4, life: 1.1, size: 0.07, spread: 1.4 });
    });
    bus.on('cargo', (landed) => {
      for (const { berth, cargo } of landed) this.particles.burst({ ...this.harbour.anchor(berth), y: 0.6, count: 22, colors: cargo.coins ? ['#ffcf3f', '#ffe48a', '#f2a81d'] : ['#d99a5b', '#f0c78f', '#8b5c36'], speed: 1.8, up: 4.6, life: 0.9, size: 0.08, spread: 0.8 });
    });
    bus.on('network', () => this.rebuildRoads());
    bus.on('plots', (key) => {
      this.rebuildEnvironment();
      const [px, py] = key.split(',').map(Number);
      for (let i = 0; i < 6; i++) {
        this.particles.burst({ x: (px + Math.random()) * PLOT - HALF, y: 0.2, z: (py + Math.random()) * PLOT - HALF, count: 14, colors: ['#a7d65c', '#ffd24a', '#ffffff'], speed: 2.4, up: 4, life: 1.1, spread: 2 });
      }
    });
    bus.on('theme', () => {
      this.rebuildEnvironment();
      this.lightLamps();
      this.harbour.refresh();
      for (const e of this.entities.values()) this.buildBody(e);
    });
    bus.on('era', () => {
      this.refreshHall();
      this.harbour.refresh();
      this.rebuildRoads();
      this.celebrate();
    });
  }

  private refreshHall(): void {
    const hall = this.game.state.buildings.find((b) => b.def === 'townhall');
    if (hall) this.refreshEntity(hall);
  }

  /** Era-up fireworks over the Town Hall. */
  private celebrate(): void {
    const hall = this.game.state.buildings.find((b) => b.def === 'townhall');
    if (!hall) return;
    const c = BuildingManager.center(hall, BUILDINGS.townhall);
    this.iso.focusOn(c.x, c.z);
    for (let i = 0; i < 9; i++) {
      window.setTimeout(() => {
        const a = (i / 9) * Math.PI * 4;
        this.particles.burst({ x: c.x + Math.cos(a) * 1.4, y: 1 + (i % 3), z: c.z + Math.sin(a) * 1.4, count: 60, colors: ['#ffd24a', '#ff6f52', '#5fc7ea', '#ffffff', '#9be067'], speed: 4.2, up: 7, gravity: 7, life: 1.8, size: 0.1, spread: 0.6 });
      }, i * 190);
    }
  }

  // --- Entities ------------------------------------------------------------------------

  private addEntity(b: PlacedBuilding, animate: boolean): void {
    if (b.def === 'road') return;
    const root = new THREE.Group();
    this.scene.add(root);
    const e: Entity = { root, body: new THREE.Group(), moving: [], b };
    this.entities.set(b.id, e);
    this.buildBody(e);
    this.positionEntity(e);
    if (animate) this.bounce(e);
    this.engine.invalidateShadows();
  }

  private buildBody(e: Entity): void {
    e.root.clear();
    const s = this.game.state;
    const def = BUILDINGS[e.b.def];
    const { group, moving } = buildingGroup(e.b.def, { era: s.era, look: this.game.looks(), level: e.b.level, variant: variantOf(e.b.def, e.b.id) });
    e.body = group;
    e.moving = moving;
    e.root.add(e.body);
    if (!e.b.built || e.b.raising) e.root.add(modelToGroup(scaffoldModel(def.w, def.h)));
  }

  private refreshEntity(b: PlacedBuilding): void {
    const e = this.entities.get(b.id);
    if (!e) return;
    this.buildBody(e);
    this.bounce(e);
  }

  private positionEntity(e: Entity): void {
    const c = BuildingManager.center(e.b, BUILDINGS[e.b.def]);
    e.root.position.set(c.x, 0, c.z);
    e.root.rotation.y = facing(e.b.turn);
  }

  private bounce(e: Entity): void {
    this.tweens.add(0.5, (k) => {
      const s = Math.max(0.01, easeOutBack(k));
      e.root.scale.set(2 - s > 1.25 ? 1.25 * s : s, s, s);
      e.root.position.y = (1 - k) * (1 - k) * 1.1;
      if (k === 1) e.root.scale.setScalar(1);
    });
  }

  private emitSmoke(): void {
    for (const e of this.entities.values()) {
      if (!e.b.built) continue;
      const { x, z } = e.root.position;
      if (e.b.def === 'townhall') {
        if (this.game.state.era === 0) this.particles.burst({ x: x + 0.5, y: 0.5, z: z + 0.88, count: 1, colors: ['#b5b0a6'], speed: 0.08, up: 0.5, gravity: -0.08, life: 2.6, size: 0.1, puff: true, spread: 0.05 });
        continue;
      }
      if (e.b.recipe === null && BUILDINGS[e.b.def].supplyMult) continue;
      for (const [px, sy, pz] of SMOKE[e.b.def] ?? []) {
        // Hearths breathe now and then, furnaces without a pause.
        if (!BUILDINGS[e.b.def].supplyMult && Math.random() < 0.45) continue;
        const s = new THREE.Vector3(...(variantOf(e.b.def, e.b.id) === 1 ? [pz, sy, px] : [px, sy, pz]) as [number, number, number]).applyAxisAngle(UP, facing(e.b.turn));
        this.particles.burst({ x: x + s.x, y: sy, z: z + s.z, count: 1, colors: [BUILDINGS[e.b.def].supplyMult ? '#8f8a84' : '#c9c5bd'], speed: 0.1, up: 0.5, gravity: -0.08, life: 3, size: 0.12, puff: true, spread: 0.05 });
      }
    }
  }

  // --- Roads --------------------------------------------------------------------------------

  private rebuildRoads(): void {
    const { grid, roads, state } = this.game;
    const look = this.game.looks().roads, key = `${state.era}:${look}`;
    if (this.roadLook !== key) {
      this.roadLook = key;
      (this.roads.material as THREE.Material).dispose();
      this.roads.material = roadMaterial(state.era, look, this.land.ground.texture);
    }
    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    const paths = state.buildings.filter((b) => b.def === 'road');
    paths.forEach((b, i) => {
      this.roads.setMatrixAt(i, m.makeTranslation(b.x - HALF + 0.5, 0.012, b.y - HALF + 0.5));
      this.roads.setColorAt(i, color.set(roads.isLinkedRoad(b.x, b.y) ? '#ffffff' : '#b08f88'));
    });
    this.roads.count = paths.length;
    this.roads.instanceMatrix.needsUpdate = true;
    this.roads.instanceColor!.needsUpdate = true;
    this.land.ground.update({
      open: (x, y) => grid.isUnlocked(x, y),
      buildings: state.buildings.filter((b) => b.def !== 'road').map((b) => {
        const def = BUILDINGS[b.def];
        return { x: b.x, y: b.y, ...footprint(def, b.turn), wear: def.category === 'culture' ? 0.62 : 1 };
      }),
      roads: paths.map((b) => ({ x: b.x, y: b.y, links: DIRS.filter(([dx, dy]) => { const near = grid.at(b.x + dx, b.y + dy); return near?.def === 'road' || (state.era > 0 && near?.def === 'townhall'); }) })),
    });
    this.land.grow();
    this.lightLamps();
    this.folk.refresh();
    this.engine.invalidateShadows();
  }

  private lightLamps(): void {
    const m = new THREE.Matrix4();
    let n = 0;
    if (this.sky.lamps) for (const b of this.game.state.buildings) {
      const def = BUILDINGS[b.def];
      if (b.def === 'road' || !b.built || (def.category === 'culture' && !BRIGHT.has(b.def))) continue;
      const { w, h } = footprint(def, b.turn), c = BuildingManager.center(b, def);
      this.lamplight.setMatrixAt(n++, m.makeScale(w * 1.75 + 1.6, 1, h * 1.75 + 1.6).setPosition(c.x, 0.11, c.z));
    }
    this.lamplight.count = n;
    this.lamplight.visible = n > 0;
    this.lamplight.instanceMatrix.needsUpdate = true;
    (this.lamplight.material as THREE.MeshBasicMaterial).opacity = this.sky === SKIES.night ? 0.75 : 0.32;
  }

  // --- Landscape ----------------------------------------------------------------------------

  private rebuildEnvironment(): void {
    this.land.rebuild();
    this.setSky(this.sky);
    const sky = new THREE.Color(this.sky.air ?? this.land.palette.sky);
    this.scene.background = sky;
    (this.scene.fog as THREE.Fog).color.copy(sky);
    const lines: number[] = [];
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
      const X = x - HALF, Z = y - HALF;
      if (this.game.grid.isUnlocked(x, y)) lines.push(X, 0, Z, X + 1, 0, Z, X, 0, Z, X, 0, Z + 1, X + 1, 0, Z, X + 1, 0, Z + 1, X, 0, Z + 1, X + 1, 0, Z + 1);
    }
    this.gridLines.geometry.dispose();
    this.gridLines.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    this.rebuildRoads();
  }
}
