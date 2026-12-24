import * as THREE from 'three';
import { buildingModel, scaffoldModel } from '../assets/buildings';
import { ghostBad, ghostOk, materials, modelToGroup } from '../assets/materials';
import type { Model, Slot } from '../assets/MeshKit';
import { frameTexture, grassTexture, roadTexture, waterTexture } from '../assets/textures';
import { BIOMES, WATER_Y, heightAt, rockModel, signModel, terrainGeometry, terrainHash, treeModels, waterGeometry } from '../assets/terrain';
import { BuildingManager } from './BuildingManager';
import { clock } from './clock';
import { BUILDINGS, GRID, PLOT } from './data';
import type { Engine, Stage } from './Engine';
import type { Game } from './Game';
import { plotKey } from './GameState';
import { IsoCamera } from './IsoCamera';
import { Particles } from './Particles';
import { Tweens, easeOutBack } from './Tweens';
import type { PlacedBuilding } from './types';

interface Entity { root: THREE.Group; body: THREE.Group; scaffold: THREE.Group | null; b: PlacedBuilding }
interface Scatter { x: number; z: number; y: number; s: number; r: number; kind: number; plot: string | null }

const HALF = GRID / 2;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/** Chimney and campfire positions that give off smoke, in local building space. */
const SMOKE: Record<string, [number, number, number][]> = {
  smithy: [[1.12, 1.65, -0.62]],
  foundry: [[0.88, 2.1, -0.5], [1.22, 1.58, -0.3]],
  townhouse: [[-0.6, 2.5, -0.5]],
};

/** Renders the city from game state. Holds no rules of its own. */
export class CityView implements Stage {
  readonly scene = new THREE.Scene();
  readonly iso = new IsoCamera();
  readonly camera = this.iso.camera;
  readonly particles = new Particles();
  readonly tweens = new Tweens();
  private entities = new Map<number, Entity>();
  private env = new THREE.Group();
  private scatterGroup = new THREE.Group();
  private tiles!: THREE.InstancedMesh;
  private roadCores: THREE.InstancedMesh;
  private roadArms: THREE.InstancedMesh;
  private roadMaterial = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  private waterMap = waterTexture();
  private ghost: THREE.Group | null = null;
  private ghostKey = '';
  private cellMarks: THREE.InstancedMesh;
  private gridLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32 }));
  private scatter: Scatter[] = [];
  private smokeClock = 0;

  constructor(private game: Game, private engine: Engine) {
    engine.addLights(this.scene, 17);
    this.scene.fog = new THREE.Fog(0xffffff, 108, 138);
    this.scatter = this.generateScatter();

    const n = GRID * GRID;
    const core = new THREE.BoxGeometry(0.76, 0.08, 0.76);
    const arm = new THREE.BoxGeometry(0.76, 0.08, 0.13);
    const uv = arm.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.17);
    this.roadCores = new THREE.InstancedMesh(core, this.roadMaterial, n);
    this.roadArms = new THREE.InstancedMesh(arm, this.roadMaterial, n * 4);
    for (const m of [this.roadCores, this.roadArms]) { m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color(1, 1, 1)); }

    const mark = new THREE.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2);
    this.cellMarks = new THREE.InstancedMesh(mark, new THREE.MeshBasicMaterial({ map: frameTexture(), transparent: true, depthWrite: false, toneMapped: false }), 32);
    this.cellMarks.frustumCulled = false;
    this.cellMarks.renderOrder = 2;
    this.cellMarks.count = 0;
    this.cellMarks.setColorAt(0, new THREE.Color());
    this.gridLines.visible = false;
    this.gridLines.position.y = 0.02;
    this.gridLines.frustumCulled = false;

    this.scene.add(this.env, this.scatterGroup, this.roadCores, this.roadArms, this.cellMarks, this.gridLines, this.particles.mesh);
    this.rebuildEnvironment();
    for (const b of game.state.buildings) this.addEntity(b, false);
    this.rebuildRoads();
    this.listen();
  }

  // --- Stage -------------------------------------------------------------------

  resize(w: number, h: number): void { this.iso.resize(w, h); }

  update(dt: number, time: number): void {
    this.iso.update(dt);
    if (this.tweens.active) this.engine.invalidateShadows();
    this.tweens.update(dt);
    this.particles.update(dt);
    this.waterMap.offset.set(time * 0.012, Math.sin(time * 0.3) * 0.02 + time * 0.006);
    materials.glow.emissiveIntensity = 0.85 + Math.sin(time * 9) * 0.06 + Math.sin(time * 23) * 0.05;

    const now = clock.now();
    for (const e of this.entities.values()) {
      if (e.scaffold) {
        const k = THREE.MathUtils.clamp((now - e.b.startedAt) / Math.max(1, e.b.finishAt - e.b.startedAt), 0, 1);
        e.body.scale.y = 0.06 + k * 0.84;
      }
    }
    this.smokeClock += dt;
    if (this.smokeClock > 0.42) { this.smokeClock = 0; this.emitSmoke(); }
  }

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
      const hit = ray.intersectObject(e.scaffold ?? e.body, true)[0];
      if (hit && hit.distance < bestD) { bestD = hit.distance; best = e.b; }
    }
    if (best) return best;
    const c = this.cellAt(cx, cy);
    return this.game.grid.at(c.x, c.y);
  }

  /** World position above a building where floating icons sit. */
  anchorOf(b: PlacedBuilding): { x: number; y: number; z: number } {
    const def = BUILDINGS[b.def];
    const c = BuildingManager.center(b, def);
    const tall = b.def === 'obelisk' ? 3.2 + b.level * 0.4 : b.def === 'townhall' ? 2.6 : def.category === 'culture' ? 1.2 : def.w * def.h === 1 ? 1.3 : 1.7;
    return { x: c.x, y: tall, z: c.z };
  }

  // --- Placement preview -------------------------------------------------------------

  showGhost(defId: string, x: number, y: number, ok: boolean, level = 1): void {
    const def = BUILDINGS[defId];
    const key = `${defId}:${ok}`;
    if (this.ghostKey !== key) {
      this.clearGhost();
      this.ghostKey = key;
      if (defId !== 'road') {
        this.ghost = modelToGroup(buildingModel(defId, { era: this.game.state.era, theme: this.game.state.themes.townhall, level }), ok ? ghostOk : ghostBad);
        this.scene.add(this.ghost);
      }
      this.gridLines.visible = true;
    }
    const c = BuildingManager.center({ x, y }, def);
    this.ghost?.position.set(c.x, 0.06, c.z);
    const cells: [number, number, string][] = [];
    for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) cells.push([x + dx, y + dy, ok ? '#5dff62' : '#ff4a38']);
    this.setMarks(cells);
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
    const def = BUILDINGS[b.def];
    const cells: [number, number, string][] = [];
    for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) cells.push([b.x + dx, b.y + dy, '#ffd24a']);
    this.setMarks(cells);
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
      this.particles.burst({ ...c, y: 0.1, count: b.def === 'road' ? 5 : 16, colors: ['#e2cfa4', '#cdb27f'], speed: 2, up: 1.6, life: 0.6, size: 0.08, spread: BUILDINGS[b.def].w * 0.8 });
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
      this.particles.burst({ ...c, y: 0.4, count: 22, colors: ['#d8c39a', '#a98e63', '#8b5c36'], speed: 2.2, up: 2.6, size: 0.09, spread: 1 });
      this.engine.invalidateShadows();
    });
    bus.on('building:completed', (b) => {
      this.refreshEntity(b);
      const c = BuildingManager.center(b, BUILDINGS[b.def]);
      this.particles.burst({ ...c, y: 1, count: 26, colors: ['#ffd24a', '#fff3d2', '#7fd0ee'], speed: 2.3, up: 4, life: 1, size: 0.07, spread: 1 });
    });
    bus.on('building:collected', ({ building, coins }) => {
      const a = this.anchorOf(building);
      this.particles.burst({ x: a.x, y: a.y * 0.8, z: a.z, count: 14, colors: coins ? ['#ffcf3f', '#ffe48a', '#f2a81d'] : ['#d99a5b', '#f0c78f', '#8b5c36'], speed: 1.6, up: 4.2, life: 0.8, size: 0.075 });
      const e = this.entities.get(building.id);
      if (e) this.tweens.add(0.28, (k) => e.body.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.06));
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
      this.refreshHall();
    });
    bus.on('era', () => {
      this.refreshHall();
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
    const e: Entity = { root, body: new THREE.Group(), scaffold: null, b };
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
    e.body = modelToGroup(buildingModel(e.b.def, { era: s.era, theme: s.themes.townhall, level: e.b.level }));
    e.scaffold = e.b.built ? null : modelToGroup(scaffoldModel(def.w, def.h));
    e.root.add(e.body);
    if (e.scaffold) e.root.add(e.scaffold);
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
        if (this.game.state.era === 0) this.particles.burst({ x: x + 0.5, y: 0.5, z: z + 0.88, count: 1, colors: ['#d8d4cc'], speed: 0.12, up: 0.7, gravity: -0.1, life: 1.9, size: 0.09, puff: true, spread: 0.05 });
        continue;
      }
      if (e.b.recipe === null && BUILDINGS[e.b.def].supplyMult) continue;
      for (const [sx, sy, sz] of SMOKE[e.b.def] ?? []) {
        this.particles.burst({ x: x + sx, y: sy, z: z + sz, count: 1, colors: ['#e3e1dc'], speed: 0.12, up: 0.75, gravity: -0.15, life: 2.2, size: 0.12, puff: true, spread: 0.05 });
      }
    }
  }

  // --- Roads --------------------------------------------------------------------------------

  private rebuildRoads(): void {
    const { grid, roads, state } = this.game;
    this.roadMaterial.map = roadTexture(state.era);
    this.roadMaterial.needsUpdate = true;
    const m = new THREE.Matrix4();
    const rot = new THREE.Matrix4();
    const color = new THREE.Color();
    let cores = 0, arms = 0;
    for (const b of state.buildings) {
      if (b.def !== 'road') continue;
      const cx = b.x - HALF + 0.5, cz = b.y - HALF + 0.5;
      color.set(roads.isLinkedRoad(b.x, b.y) ? '#ffffff' : '#b59a94');
      this.roadCores.setMatrixAt(cores, m.makeTranslation(cx, 0.02, cz));
      this.roadCores.setColorAt(cores++, color);
      DIRS.forEach(([dx, dy], i) => {
        const near = grid.at(b.x + dx, b.y + dy);
        if (near?.def !== 'road' && near?.def !== 'townhall') return;
        rot.makeRotationY(i % 2 ? 0 : Math.PI / 2);
        m.makeTranslation(cx + dx * 0.44, 0.02, cz + dy * 0.44).multiply(rot);
        this.roadArms.setMatrixAt(arms, m);
        this.roadArms.setColorAt(arms++, color);
      });
    }
    this.roadCores.count = cores;
    this.roadArms.count = arms;
    for (const mesh of [this.roadCores, this.roadArms]) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; }
    this.engine.invalidateShadows();
  }

  // --- Landscape ----------------------------------------------------------------------------

  private rebuildEnvironment(): void {
    const p = BIOMES[this.game.state.themes.biome] ?? BIOMES.valley;
    this.disposeGroup(this.env);
    this.scene.background = new THREE.Color(p.sky);
    (this.scene.fog as THREE.Fog).color.set(p.sky);

    const land = new THREE.Mesh(terrainGeometry(p), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    land.receiveShadow = true;
    const water = new THREE.Mesh(waterGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, map: this.waterMap, roughness: 0.28, metalness: 0.05, transparent: true, opacity: 0.9 }));
    water.position.y = WATER_Y;
    this.env.add(land, water);

    // Ground tiles: a bright checker on city land, meadow tones on plots still to be claimed.
    const tileGeo = new THREE.BoxGeometry(1, 0.3, 1);
    this.tiles = new THREE.InstancedMesh(tileGeo, new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.95 }), GRID * GRID);
    this.tiles.receiveShadow = true;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const lines: number[] = [];
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
      const open = this.game.grid.isUnlocked(x, y);
      const i = y * GRID + x;
      this.tiles.setMatrixAt(i, m.makeTranslation(x - HALF + 0.5, open ? -0.15 : -0.255, y - HALF + 0.5));
      this.tiles.setColorAt(i, open ? c.set(p.tile[(x + y) % 2]) : c.set(p.wild).multiplyScalar(0.96 + terrainHash(x, y) * 0.1));
      if (open) {
        const X = x - HALF, Z = y - HALF;
        lines.push(X, 0, Z, X + 1, 0, Z, X, 0, Z, X, 0, Z + 1, X + 1, 0, Z, X + 1, 0, Z + 1, X, 0, Z + 1, X + 1, 0, Z + 1);
      }
    }
    this.env.add(this.tiles);
    this.gridLines.geometry.dispose();
    this.gridLines.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));

    // Instanced trees, rocks and survey signs.
    this.disposeGroup(this.scatterGroup);
    const models = [...treeModels(p), rockModel(p)];
    const visible = this.scatter.filter((s) => !s.plot || !this.game.state.plots.includes(s.plot));
    const place = (model: Model, spots: Scatter[]) => {
      for (const [slot, geo] of Object.entries(model) as [Slot, THREE.BufferGeometry][]) {
        const mesh = new THREE.InstancedMesh(geo, materials[slot], spots.length);
        mesh.castShadow = mesh.receiveShadow = true;
        const q = new THREE.Quaternion();
        const up = new THREE.Vector3(0, 1, 0);
        spots.forEach((s, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromAxisAngle(up, s.r), new THREE.Vector3(s.s, s.s, s.s))));
        mesh.computeBoundingSphere();
        this.scatterGroup.add(mesh);
      }
    };
    models.forEach((model, kind) => {
      const spots = visible.filter((s) => s.kind === kind);
      if (spots.length) place(model, spots);
    });
    const signs = this.game.grid.expandable().map(([px, py]) => ({ x: (px + 0.5) * PLOT - HALF, z: (py + 0.5) * PLOT - HALF, y: -0.09, s: 1.15, r: Math.PI / 4, kind: 0, plot: null }));
    if (signs.length) place(signModel(), signs);
    this.engine.invalidateShadows();
  }

  private disposeGroup(group: THREE.Group): void {
    const shared = new Set<THREE.Material>(Object.values(materials));
    for (const child of [...group.children] as THREE.Mesh[]) {
      child.geometry.dispose();
      const mat = child.material as THREE.MeshStandardMaterial;
      if (!shared.has(mat)) {
        if (mat.map && mat.map !== this.waterMap) mat.map.dispose();
        mat.dispose();
      }
      if (child instanceof THREE.InstancedMesh) child.dispose();
      group.remove(child);
    }
  }

  private generateScatter(): Scatter[] {
    const out: Scatter[] = [];
    // Woods on unclaimed plots (kept clear of the sign in the middle).
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
      const px = Math.floor(x / PLOT), py = Math.floor(y / PLOT);
      if (px >= 1 && px <= 3 && py >= 1 && py <= 3) continue;
      const roll = terrainHash(x + 3, y + 17);
      if (roll > 0.52 || Math.hypot((x % PLOT) - 1.5, (y % PLOT) - 1.5) < 1) continue;
      out.push({
        x: x - HALF + 0.3 + terrainHash(x, y + 50) * 0.4, z: y - HALF + 0.3 + terrainHash(x + 50, y) * 0.4, y: -0.1,
        s: 0.75 + terrainHash(x, y) * 0.5, r: roll * 30, kind: roll < 0.08 ? 4 : Math.floor(terrainHash(y, x) * 3.99), plot: plotKey(px, py),
      });
    }
    // Forests across the hills and river banks.
    for (let i = 0; i < 1500; i++) {
      const x = terrainHash(i, 101) * 84 - 46;
      const z = terrainHash(i, 202) * 84 - 46;
      if (Math.max(Math.abs(x), Math.abs(z)) < HALF + 0.6) continue;
      const y = heightAt(x, z);
      if (y < -0.1 || y > 5.2) continue;
      const clump = terrainHash(Math.floor(x / 5), Math.floor(z / 5));
      if (clump < 0.36) continue;
      const roll = terrainHash(i, 303);
      out.push({ x, z, y: y - 0.06, s: 0.8 + terrainHash(i, 404) * 0.75, r: roll * 30, kind: roll < 0.09 ? 4 : y > 2 || roll > 0.62 ? 3 : Math.floor(roll * 4.8) % 3, plot: null });
    }
    return out;
  }
}
