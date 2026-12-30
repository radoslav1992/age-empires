import * as THREE from 'three';
import { materials, modelToGroup, time as sharedTime } from '../assets/materials';
import type { Model, Slot } from '../assets/MeshKit';
import { GroundMap, groundMaterial, hexMaterial } from '../assets/ground';
import { BIOMES, plantModels, rockModel, terrainHash, treeModels } from '../assets/terrain';
import { unitModel } from '../assets/units';
import { t } from '../i18n';
import type { AudioEngine } from '../audio/AudioEngine';
import type { Engine, Stage } from './Engine';
import { COLS, HexBattleEngine, ROWS, type BattleEvent, type BattleUnit, type Hex, type Side } from './HexBattleEngine';
import type { Gesture, InputTarget } from './InputController';
import { Particles } from './Particles';
import { Tweens, easeInOut } from './Tweens';

const R = 0.62;
const W = Math.sqrt(3) * R;

interface Squad { root: THREE.Group; figures: THREE.Group[]; hp: number }
export interface UnitOverlay { id: number; side: Side; ratio: number; x: number; y: number; active: boolean }

/** 3D presentation and turn flow for one hex battle. */
export class BattleView implements Stage, InputTarget {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 80);
  onTurn: () => void = () => {};
  onDamage: (x: number, y: number, amount: number, strong: boolean) => void = () => {};
  onFinish: (winner: Side) => void = () => {};
  auto = false;
  busy = false;
  private closed = false;
  /** What a captain would do now. New players are pointed to it. */
  private advice: { text: string; at: Hex } | null = null;
  private squads = new Map<number, Squad>();
  private marks: THREE.InstancedMesh;
  private tweens = new Tweens();
  private particles = new Particles();
  private width = 1;
  private height = 1;
  private ownGeometry: THREE.BufferGeometry[] = [];
  private ownMaterials: THREE.Material[] = [];
  private plan = new GroundMap();

  constructor(readonly battle: HexBattleEngine, private engine: Engine, private audio: AudioEngine, biome: string) {
    const p = BIOMES[biome] ?? BIOMES.valley;
    this.scene.background = new THREE.Color(p.wild);
    engine.addLights(this.scene, 9);

    // `rim` runs from 0 in the middle of a hex to 1 at its edge; the sides are marked 2.
    const hex = this.own(new THREE.CylinderGeometry(R, R * 1.06, 0.3, 6).toNonIndexed());
    const at = hex.getAttribute('position'), rim = new Float32Array(at.count);
    for (let i = 0; i < at.count; i += 3) {
      const flat = at.getY(i) === at.getY(i + 1) && at.getY(i) === at.getY(i + 2);
      for (let j = i; j < i + 3; j++) rim[j] = flat ? Math.min(1, Math.hypot(at.getX(j), at.getZ(j)) / R) : 2;
    }
    hex.setAttribute('rim', new THREE.BufferAttribute(rim, 1));
    const tiles = new THREE.InstancedMesh(hex, this.ownMaterial(hexMaterial()), COLS * ROWS);
    tiles.receiveShadow = tiles.castShadow = true;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const colors = { plain: p.lawn, forest: p.wild, hill: p.dry, rock: p.dirt };
    const upright = engine.height > engine.width;
    const trees: THREE.Matrix4[] = [], rocks: THREE.Matrix4[] = [], bumps: THREE.Matrix4[] = [];
    for (let r = 0; r < ROWS; r++) for (let col = 0; col < COLS; col++) {
      const t = battle.terrainAt({ c: col, r });
      const w = this.world({ c: col, r });
      const i = r * COLS + col;
      tiles.setMatrixAt(i, m.makeTranslation(w.x, w.y - 0.15, w.z));
      tiles.setColorAt(i, c.set(colors[t]).multiplyScalar(0.96 + ((col * 7 + r * 13) % 5) * 0.02));
      // Trees stand behind the soldiers. On upright screens the board is seen from its left side, so behind is to the right.
      if (t === 'forest') for (const [ox, oz, s] of [[-0.3, -0.24, 0.62], [0.32, -0.2, 0.52], [0.02, -0.42, 0.56]]) trees.push(new THREE.Matrix4().makeScale(s, s, s).setPosition(w.x + (upright ? -oz : ox), w.y, w.z + (upright ? ox : oz)));
      if (t === 'rock') for (const [ox, oz, s] of [[-0.12, 0.05, 1.5], [0.2, -0.16, 1.1]]) rocks.push(new THREE.Matrix4().makeScale(s, s * 1.4, s).setPosition(w.x + ox, w.y, w.z + oz));
      if (t === 'hill') bumps.push(new THREE.Matrix4().makeScale(0.5, 0.4, 0.5).setPosition(w.x - 0.34, w.y, w.z - 0.24));
    }
    // The field runs on past the hexes into open country with woods around it.
    this.plan.update({ open: () => false, buildings: [], roads: [] });
    const field = new THREE.Mesh(this.own(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2)), this.ownMaterial(groundMaterial(p, this.plan.texture)));
    field.position.y = -0.012;
    field.receiveShadow = true;
    this.scene.add(tiles, field);
    const bx = (COLS * W) / 2, bz = (ROWS * R * 1.5) / 2;
    const tufts: THREE.Matrix4[] = [];
    for (let i = 0; i < 420; i++) {
      const x = (terrainHash(i, 11) - 0.5) * 30, z = (terrainHash(i, 12) - 0.5) * 26;
      const out = Math.max(Math.abs(x) - bx, Math.abs(z) - bz);
      const s = 0.8 + terrainHash(i, 13) * 0.6, turn = new THREE.Matrix4().makeRotationY(i);
      if (out > 0.15) tufts.push(new THREE.Matrix4().makeScale(s, s, s).multiply(turn).setPosition(x, 0, z));
      // Kept back from the two edges the camera looks over.
      if (i < 170 && out > 0.9 && z < bz + 0.2 && x > -bx - 0.2) (terrainHash(i, 14) < 0.12 ? rocks : trees).push(new THREE.Matrix4().makeScale(s, s, s).multiply(turn).setPosition(x, 0, z));
    }
    this.instanced({ leaf: plantModels(p)[0] }, tufts);
    const treeSet = treeModels(p);
    treeSet.forEach((tree, kind) => this.instanced(tree, trees.filter((_, i) => i % treeSet.length === kind)));
    this.instanced(rockModel(p), [...rocks, ...bumps]);

    const disc = this.own(new THREE.CylinderGeometry(R * 0.86, R * 0.86, 0.02, 6));
    this.marks = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), COLS * ROWS);
    this.marks.frustumCulled = false;
    this.marks.setColorAt(0, c);
    this.marks.count = 0;
    this.scene.add(this.marks, this.particles.mesh);

    for (const u of battle.units) this.addSquad(u);
  }

  begin(): Gesture { return 'none'; }
  drag(): void {}
  hover(): void {}
  pan(): void {}
  fling(): void {}
  zoom(): void {}
  cancel(): void {}

  start(): void { this.nextTurn(); }

  setAuto(on: boolean): void {
    this.auto = on;
    if (on && !this.busy) this.nextTurn();
  }

  skip(): void {
    if (this.busy || this.battle.active.side !== 'player') return;
    this.battle.play('e');
    this.nextTurn();
  }

  tap(x: number, y: number): void {
    if (this.busy || this.auto || this.closed || this.battle.winner) return;
    const hex = this.hexAt(x, y);
    if (!hex) return;
    const u = this.battle.active;
    const foe = this.battle.unitAt(hex.c, hex.r);
    if (foe && foe.side === 'enemy') {
      if (this.battle.targets(u).has(foe.id)) void this.perform(this.battle.play(`t${foe.id}`));
      else this.audio.play('error');
      return;
    }
    if (foe || this.battle.hasMoved) return;
    const events = this.battle.play(`m${hex.c},${hex.r}`);
    if (!events.length) return;
    // A unit that has nobody in reach after moving is done.
    if (!this.battle.targets(u).size) this.battle.play('e');
    void this.perform(events);
  }

  overlays(): UnitOverlay[] {
    const active = this.battle.winner ? -1 : this.battle.active.id;
    const out: UnitOverlay[] = [];
    for (const u of this.battle.units) {
      const s = this.squads.get(u.id);
      if (!s || s.hp <= 0) continue;
      const p = this.project(s.root.position.x, s.root.position.y + 1.02, s.root.position.z);
      out.push({ id: u.id, side: u.side, ratio: s.hp / u.maxHp, x: p.x, y: p.y, active: u.id === active });
    }
    return out;
  }

  tip(): { text: string; x: number; y: number } | null {
    if (!this.advice || this.busy || this.auto) return null;
    const w = this.world(this.advice.at);
    return { text: this.advice.text, ...this.project(w.x, w.y + 0.2, w.z) };
  }

  // --- Stage ---------------------------------------------------------------------

  resize(w: number, h: number): void {
    this.width = w; this.height = h;
    // Portrait phones see the board from your army's side so its long edge runs up the screen.
    const portrait = h > w;
    const dir = portrait ? new THREE.Vector3(-1, 1.25, 0) : new THREE.Vector3(0, 1.1, 1);
    this.camera.position.copy(dir.normalize().multiplyScalar(30));
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    const inv = this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert();
    const bx = (COLS * W) / 2 + 0.55, bz = (ROWS * R * 1.5) / 2 + 0.45;
    let mx = 0, my = 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const v = new THREE.Vector3(sx * bx, 0.4, sz * bz).applyMatrix4(inv);
      mx = Math.max(mx, Math.abs(v.x)); my = Math.max(my, Math.abs(v.y));
    }
    // Leave room for the header and the action bar.
    const head = h < 520 ? 84 : 128, foot = h < 520 ? 62 : 74;
    const hh = Math.max((my * h) / (h - head - foot), (mx * h) / w);
    const hw = (hh * w) / h;
    const shift = ((head - foot) / h) * hh;
    Object.assign(this.camera, { left: -hw, right: hw, top: hh + shift, bottom: -hh + shift });
    this.camera.updateProjectionMatrix();
  }

  update(dt: number, time: number): void {
    sharedTime.value = time;
    if (this.tweens.active) this.engine.invalidateShadows();
    this.tweens.update(dt * (this.auto ? 2 : 1));
    this.particles.update(dt);
    (this.marks.material as THREE.MeshBasicMaterial).opacity = 0.48 + Math.sin(performance.now() / 260) * 0.1;
  }

  dispose(): void {
    this.closed = true;
    this.plan.texture.dispose();
    this.ownGeometry.forEach((g) => g.dispose());
    this.ownMaterials.forEach((m) => m.dispose());
    this.scene.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); if (o instanceof THREE.DirectionalLight) o.shadow.dispose(); });
  }

  // --- Turn flow --------------------------------------------------------------------

  private nextTurn(): void {
    if (this.closed) return;
    if (this.battle.winner) { this.onFinish(this.battle.winner); return; }
    const u = this.battle.active;
    this.showOptions();
    this.onTurn();
    if (this.auto || u.side === 'enemy') {
      this.busy = true;
      this.tweens.add(0.22, () => {}, () => void this.perform(this.battle.play('a')));
    }
  }

  private async perform(events: BattleEvent[]): Promise<void> {
    this.busy = true;
    this.marks.count = 0;
    for (const e of events) {
      if (this.closed) return;
      if (e.kind === 'move') await this.animateMove(e.unit, e.path);
      else if (e.kind === 'attack') await this.animateAttack(e);
    }
    if (this.closed) return;
    this.busy = false;
    this.nextTurn();
  }

  private showOptions(): void {
    const u = this.battle.active;
    const cells: [Hex, string][] = [[u, '#ffd24a']];
    if (u.side === 'player' && !this.auto) {
      for (const k of this.battle.reachable(u).keys()) {
        const h = { c: k % COLS, r: Math.floor(k / COLS) };
        if (h.c !== u.c || h.r !== u.r) cells.push([h, '#bfeaff']);
      }
      for (const id of this.battle.targets(u).keys()) cells.push([this.battle.unit(id)!, '#ff3d2a']);
    }
    const plan = u.side === 'player' ? this.battle.plan() : null;
    this.advice = !plan ? null : 'foe' in plan ? { text: t('Tap this enemy to strike'), at: this.battle.unit(plan.foe)! } : { text: t('Tap here to move closer'), at: plan.hex };
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    cells.forEach(([h, color], i) => {
      const w = this.world(h);
      this.marks.setMatrixAt(i, m.makeTranslation(w.x, w.y + 0.02, w.z));
      this.marks.setColorAt(i, c.set(color));
    });
    this.marks.count = cells.length;
    this.marks.instanceMatrix.needsUpdate = true;
    this.marks.instanceColor!.needsUpdate = true;
  }

  private tween(dur: number, step: (k: number) => void): Promise<void> {
    return new Promise((res) => this.tweens.add(dur, step, res));
  }

  private async animateMove(id: number, path: Hex[]): Promise<void> {
    const s = this.squads.get(id)!;
    for (const h of path) {
      const from = s.root.position.clone();
      const to = this.world(h);
      s.root.rotation.y = Math.atan2(-(to.z - from.z), to.x - from.x);
      this.audio.play('step');
      await this.tween(0.17, (k) => {
        s.root.position.lerpVectors(from, to, k);
        s.root.position.y += Math.sin(k * Math.PI) * 0.12;
      });
    }
  }

  private async animateAttack(e: Extract<BattleEvent, { kind: 'attack' }>): Promise<void> {
    const a = this.squads.get(e.from)!, b = this.squads.get(e.to)!;
    const from = a.root.position.clone();
    const dir = b.root.position.clone().sub(from).setY(0).normalize();
    a.root.rotation.y = Math.atan2(-dir.z, dir.x);
    if (e.ranged && this.battle.units.find((u) => u.id === e.from)!.type === 'musket') {
      // A flash, a bank of smoke, and the shot is there.
      this.audio.play('shot');
      const at = from.clone().addScaledVector(dir, 0.55).setY(from.y + 0.52);
      this.particles.burst({ x: at.x, y: at.y, z: at.z, count: 8, colors: ['#ffd76a', '#ff9a35'], speed: 0.8, up: 0.3, life: 0.14, size: 0.09 });
      this.particles.burst({ x: at.x, y: at.y, z: at.z, count: 22, colors: ['#f2efe8', '#d9d5cc', '#bdb9b0'], speed: 0.55, up: 0.45, gravity: -0.3, life: 1.2, size: 0.16, spread: 0.3, puff: true });
      await this.tween(0.16, (k) => a.root.position.copy(from).addScaledVector(dir, -Math.sin(k * Math.PI) * 0.07));
    } else if (e.ranged) {
      this.audio.play('arrow');
      const start = from.clone().setY(from.y + 0.45);
      const end = b.root.position.clone().setY(b.root.position.y + 0.4);
      await this.tween(0.26, (k) => {
        const p = start.clone().lerp(end, k);
        this.particles.burst({ x: p.x, y: p.y + Math.sin(k * Math.PI) * 0.6, z: p.z, count: 3, colors: ['#fff3dc', '#c08a4c'], speed: 0.1, up: 0.1, gravity: 1, life: 0.18, size: 0.05, spread: 0.12 });
      });
    } else await this.tween(0.13, (k) => a.root.position.copy(from).addScaledVector(dir, easeInOut(k) * 0.42));

    this.audio.play(e.ranged ? 'hit' : 'clash');
    b.hp = Math.max(0, b.hp - e.damage);
    const t = b.root.position.clone();
    this.particles.burst({ x: t.x, y: t.y + 0.4, z: t.z, count: e.strong ? 20 : 11, colors: e.strong ? ['#ffd24a', '#ff7a2a', '#ffffff'] : ['#ffffff', '#ffd9a0'], speed: 2, up: 2.4, life: 0.5, size: 0.055 });
    const p = this.project(t.x, t.y + 0.9, t.z);
    this.onDamage(p.x, p.y, e.damage, e.strong);
    this.updateFigures(e.to);
    await this.tween(0.24, (k) => {
      if (!e.ranged) a.root.position.copy(from).addScaledVector(dir, (1 - k) * 0.42);
      b.root.position.copy(t).addScaledVector(dir, Math.sin(k * Math.PI) * 0.14);
    });
    if (e.dead) {
      await this.tween(0.24, (k) => { b.root.scale.setScalar(Math.max(0.01, 1 - k)); });
      b.root.visible = false;
    }
  }

  // --- Helpers -------------------------------------------------------------------------

  private own<T extends THREE.BufferGeometry>(g: T): T { this.ownGeometry.push(g); return g; }
  private ownMaterial<T extends THREE.Material>(m: T): T { this.ownMaterials.push(m); return m; }

  private world(h: Hex): THREE.Vector3 {
    const y = this.battle.terrainAt(h) === 'hill' ? 0.2 : 0;
    return new THREE.Vector3((h.c + (h.r & 1) * 0.5 - (COLS - 0.5) / 2) * W, y, (h.r - (ROWS - 1) / 2) * R * 1.5);
  }

  private project(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
  }

  private hexAt(x: number, y: number): Hex | null {
    let best: Hex | null = null;
    let bestD = Infinity;
    const centre = this.project(0, 0, 0), side = this.project(W, 0, 0), deep = this.project(0, 0, W);
    const reach = Math.max(Math.hypot(side.x - centre.x, side.y - centre.y), Math.hypot(deep.x - centre.x, deep.y - centre.y)) * 0.62;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const w = this.world({ c, r });
      const occupied = this.battle.unitAt(c, r);
      const p = this.project(w.x, w.y + (occupied ? 0.25 : 0), w.z);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = { c, r }; }
    }
    return bestD <= reach ? best : null;
  }

  private addSquad(u: BattleUnit): void {
    const root = new THREE.Group();
    root.position.copy(this.world(u));
    root.rotation.y = u.side === 'player' ? 0 : Math.PI;
    const spots = [[0.2, 0], [-0.17, 0.23], [-0.17, -0.23]];
    const figures = spots.map(([x, z]) => {
      const f = modelToGroup(unitModel(u.type, u.side));
      f.position.set(x, 0, z);
      f.scale.setScalar(0.94);
      root.add(f);
      return f;
    });
    this.scene.add(root);
    this.squads.set(u.id, { root, figures, hp: u.hp });
  }

  /** Soldiers leave the squad as it takes losses. */
  private updateFigures(id: number): void {
    const s = this.squads.get(id)!;
    const max = this.battle.units.find((u) => u.id === id)!.maxHp;
    const n = Math.max(1, Math.ceil((s.hp / max) * 3));
    s.figures.forEach((f, i) => (f.visible = i < n));
  }

  private instanced(model: Model, at: THREE.Matrix4[]): void {
    if (!at.length) return;
    for (const [slot, geo] of Object.entries(model) as [Slot, THREE.BufferGeometry][]) {
      this.own(geo);
      const mesh = new THREE.InstancedMesh(geo, materials[slot], at.length);
      mesh.castShadow = mesh.receiveShadow = true;
      at.forEach((m, i) => mesh.setMatrixAt(i, m));
      this.scene.add(mesh);
    }
  }
}
