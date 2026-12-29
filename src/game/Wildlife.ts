import * as THREE from 'three';
import { bird, deer, duck, sheep } from '../assets/animals';
import { materials } from '../assets/materials';
import { castOf } from '../assets/skies';
import type { Model } from '../assets/MeshKit';
import { heightAt, riverX, slopeAt, WATER_Y } from '../assets/terrain';
import { GRID } from './data';
import type { Game } from './Game';

const HALF = GRID / 2;
/** Where the herds live. Sheep come with the Bronze Age, when people start to keep them. */
const HERDS = [
  { kind: 'deer', x: 12, z: 12.4, n: 4 }, { kind: 'deer', x: 21, z: 5, n: 5 }, { kind: 'deer', x: -13.5, z: 4, n: 4 },
  { kind: 'sheep', x: 19.5, z: -5, n: 8 }, { kind: 'sheep', x: -4, z: -13, n: 7 },
] as const;
const DUCKS = 7, GULLS = 5, FLOCK = 11;
/** Seconds between two flocks passing over. */
const PASSING = 45;

interface Beast { kind: 'deer' | 'sheep'; form: number; x: number; z: number; home: readonly [number, number]; goal: [number, number]; turn: number; rest: number; grazing: boolean }

/** Animals around the city. Only for show: nothing here touches the rules. */
export class Wildlife {
  readonly group = new THREE.Group();
  private beasts: Beast[] = [];
  private meshes = new Map<string, THREE.InstancedMesh>();
  private shadows: THREE.InstancedMesh;
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private flight = { from: new THREE.Vector3(), turn: 0, at: 0 };
  private m = new THREE.Matrix4();
  private counts = new Map<THREE.InstancedMesh, number>();

  constructor(private game: Game) {
    for (const grazing of [true, false]) for (const form of [0, 1]) {
      this.mesh(`deer${form}${grazing}`, deer(grazing, form === 1), 13);
      this.mesh(`sheep${form}${grazing}`, sheep(grazing, form === 1), 15);
    }
    this.mesh('duck', duck(), DUCKS);
    this.mesh('gull', bird(true), GULLS, materials.wing);
    this.mesh('bird', bird(false), FLOCK, materials.wing);
    const spot = new THREE.CircleGeometry(0.12, 12).rotateX(-Math.PI / 2).scale(1.5, 1, 0.8);
    this.shadows = new THREE.InstancedMesh(spot, new THREE.MeshBasicMaterial({ color: '#1c1a10', transparent: true, opacity: 0.3, depthWrite: false }), 60);
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = 2;
    this.group.add(this.shadows);
    this.callFlock(12);
    for (const herd of HERDS) for (let i = 0; i < herd.n; i++) {
      const home = [herd.x, herd.z] as const, [x, z] = this.spot(home);
      this.beasts.push({ kind: herd.kind, form: i % 4 === 0 ? 1 : 0, x, z, home, goal: [x, z], turn: Math.random() * 6, rest: Math.random() * 12, grazing: Math.random() < 0.6 });
    }
  }

  private mesh(key: string, model: Model, n: number, mat = materials.folk): void {
    const mesh = new THREE.InstancedMesh(model.matte!, mat, n);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.meshes.set(key, mesh);
    this.group.add(mesh);
  }

  /** Open, level ground near a herd's home, clear of the city. */
  private spot(home: readonly [number, number]): [number, number] {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * 2.8, x = home[0] + Math.cos(a) * d, z = home[1] + Math.sin(a) * d;
      if (Math.max(Math.abs(x), Math.abs(z)) > HALF + 0.4 && heightAt(x, z) > -0.1 && slopeAt(x, z) < 0.6) return [x, z];
    }
    return [home[0], home[1]];
  }

  update(dt: number, time: number): void {
    this.counts.clear();
    const kept = this.game.state.era > 0;
    for (const b of this.beasts) {
      if (b.kind === 'sheep' && !kept) continue;
      if (!this.still) this.wander(b, dt);
      const y = heightAt(b.x, b.z);
      this.put(`${b.kind}${b.form}${b.grazing}`, b.x, y, b.z, b.turn, 1);
      this.put('shadow', b.x + 0.04, y + 0.03, b.z - 0.02, b.turn, 1);
    }
    for (let i = 0; i < DUCKS; i++) {
      const drift = this.still ? i * 3 : time * 0.09 + i * 0.9 + Math.floor(i / 4) * 9, z = 9 - (drift % 22), side = Math.sin(time * 0.13 + i * 2.1) * 0.35;
      this.put('duck', riverX(z) + side + ((i % 3) - 1) * 0.22, WATER_Y - 0.005 + Math.sin(time * 1.7 + i) * 0.006, z, Math.PI / 2 + Math.sin(time * 0.3 + i) * 0.3, 1);
    }
    if (!this.still) this.fly(time);
    for (const mesh of [...this.meshes.values(), this.shadows]) { mesh.count = this.counts.get(mesh) ?? 0; mesh.instanceMatrix.needsUpdate = true; }
  }

  private put(key: string, x: number, y: number, z: number, turn: number, s: number, bank = 0): void {
    const mesh = key === 'shadow' ? this.shadows : this.meshes.get(key)!, n = this.counts.get(mesh) ?? 0;
    if (n >= mesh.instanceMatrix.count) return;
    this.m.makeRotationFromEuler(new THREE.Euler(bank, turn, 0, 'YXZ')).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z);
    mesh.setMatrixAt(n, this.m);
    this.counts.set(mesh, n + 1);
  }

  private wander(b: Beast, dt: number): void {
    b.rest -= dt;
    if (b.rest > 0) return;
    const dx = b.goal[0] - b.x, dz = b.goal[1] - b.z, far = Math.hypot(dx, dz);
    if (far < 0.05) {
      // Mostly head down, now and then a look around, sometimes a few steps on.
      if (Math.random() < 0.4) { b.goal = this.spot(b.home); b.grazing = false; } else { b.grazing = Math.random() < 0.7; b.rest = b.grazing ? 6 + Math.random() * 12 : 2 + Math.random() * 3; }
      return;
    }
    const go = Math.min(far, dt * 0.22), want = Math.atan2(-dz, dx);
    b.x += (dx / far) * go;
    b.z += (dz / far) * go;
    b.turn += Math.atan2(Math.sin(want - b.turn), Math.cos(want - b.turn)) * Math.min(1, dt * 4);
    if (far - go < 0.05) b.rest = 1;
  }

  /** Sends the next flock over the city, from any side. */
  private callFlock(when: number): void {
    const f = this.flight, off = (Math.random() - 0.5) * 12;
    f.at = when;
    f.turn = Math.random() * Math.PI * 2;
    f.from.set(-Math.cos(f.turn) * 30 - Math.sin(f.turn) * off, 5, Math.sin(f.turn) * 30 - Math.cos(f.turn) * off);
  }

  /** Gulls circle over the shore, and from time to time a flock crosses the valley. */
  private fly(time: number): void {
    // Where a shadow falls for every unit of height, away from the light.
    const cast = castOf(this.game.looks().sky);
    const wing = (key: string, x: number, y: number, z: number, turn: number, bank: number) => {
      this.put(key, x, y, z, turn, 1, bank);
      const g = Math.max(WATER_Y, heightAt(x + cast[0] * y, z + cast[1] * y));
      this.put('shadow', x + cast[0] * (y - g), g + 0.04, z + cast[1] * (y - g), turn, 0.8);
    };
    for (let i = 0; i < GULLS; i++) {
      const a = time * (0.16 + i * 0.012) + i * 1.9, r = 2.2 + (i % 3) * 0.9, cx = 6 + Math.sin(time * 0.03 + i) * 5, cz = 16.5;
      wing('gull', cx + Math.cos(a) * r, 2.6 + (i % 4) * 0.35 + Math.sin(time * 0.4 + i) * 0.2, cz + Math.sin(a) * r * 0.8, -a - Math.PI / 2, 0.35);
    }
    const f = this.flight, t = time - f.at;
    if (t > 34) this.callFlock(time + PASSING * (0.6 + Math.random() * 0.8));
    else if (t > 0) for (let i = 0; i < FLOCK; i++) {
      const rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
      const along = t * 1.9 - rank * 0.42 + Math.sin(time * 0.6 + i) * 0.06, across = side * rank * 0.34 + Math.sin(time * 0.5 + i * 2) * 0.05;
      wing('bird', f.from.x + Math.cos(f.turn) * along + Math.sin(f.turn) * across, f.from.y + Math.sin(time * 0.8 + i) * 0.08, f.from.z - Math.sin(f.turn) * along + Math.cos(f.turn) * across, f.turn, 0);
    }
  }
}
