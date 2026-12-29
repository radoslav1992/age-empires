import { castOf } from '../assets/skies';
import * as THREE from 'three';
import { BERTHS, harbourModel, QUAY_EDGE, QUAY_TOP, YARD } from '../assets/harbour';
import { scaffoldModel } from '../assets/buildings';
import { materials, modelToGroup } from '../assets/materials';
import { townsperson } from '../assets/people';
import { boatModel, DRAUGHT, shipModel } from '../assets/ships';
import { COVE, WATER_Y } from '../assets/terrain';
import { wakeTexture } from '../assets/textures';
import { clock } from './clock';
import type { Game } from './Game';
import type { Voyage } from './types';

/** Seconds a ship is in sight after it leaves and before it is back. */
const IN_SIGHT = 32;
/** Where fishing boats go round, clear of the ships' course. */
const GROUNDS = [[-13.5, 19.5], [14.5, 21.8]];
/** How far the ships lie off the quay. */
const LANE = COVE.z + QUAY_EDGE + 0.62;

interface Ship { root: THREE.Group; port: THREE.Group; sea: THREE.Group; shade: THREE.Mesh; wake: THREE.Mesh; out: THREE.CubicBezierCurve3; back: THREE.CubicBezierCurve3; moored: boolean | null }

const v = (x: number, z: number) => new THREE.Vector3(x, 0, z);

/** The quay, its ships and the small boats around them. Ships follow the clock, so they are where they should be after any absence. */
export class HarbourView {
  readonly group = new THREE.Group();
  private quay = new THREE.Group();
  private works = new THREE.Group();
  private ships: Ship[] = [];
  private boats: THREE.Group[] = [];
  private hands: THREE.InstancedMesh | null = null;
  private built = '';
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private wakeLook = new THREE.MeshBasicMaterial({ map: wakeTexture(), transparent: true, depthWrite: false });
  private wakeShape = new THREE.PlaneGeometry(6.6, 3.6).rotateX(-Math.PI / 2).translate(-2, 0, 0);
  private shadeShape = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2).scale(1.35, 1, 0.5);
  private shadeLook = new THREE.MeshBasicMaterial({ color: '#06222c', transparent: true, opacity: 0.4, depthWrite: false });

  constructor(private game: Game, private changed: () => void) {
    this.quay.position.set(COVE.x, -QUAY_TOP + 0.05, COVE.z);
    this.group.add(this.quay, this.works);
    this.refresh();
  }

  /** Call when the harbour, the age or the sails have changed. */
  refresh(): void {
    const { era, harbour } = this.game.state;
    const key = `${era}:${this.game.looks().sails}:${this.showing}:${harbour.level}:${harbour.finishAt !== null}`;
    if (key === this.built) return;
    this.built = key;
    for (const s of this.ships) this.group.remove(s.root, s.shade, s.wake);
    for (const b of this.boats) this.group.remove(b);
    if (this.hands) { this.group.remove(this.hands); this.hands.geometry.dispose(); this.hands.dispose(); this.hands = null; }
    for (const o of this.quay.children as THREE.Mesh[]) o.geometry.dispose();
    this.quay.clear();
    this.works.clear();
    if (harbour.level) this.quay.add(...modelToGroup(harbourModel(era, harbour.level)).children);
    // Someone trying on sails has to see them, wherever the ships are.
    this.ships = Array.from({ length: Math.max(harbour.ships.length, this.showing ? 1 : 0) }, (_, i) => this.addShip(i));
    // Before there is a quay, a boat lies on the beach. Later two of them fish off the coast.
    this.boats = harbour.level ? GROUNDS.map(([x, z]) => this.addBoat(true, x, WATER_Y - 0.16, z, 0.4)) : [this.addBoat(false, COVE.x - 0.4, -0.26, COVE.z - 0.5, 1.9)];
    if (harbour.finishAt !== null) {
      const site = modelToGroup(scaffoldModel(3, 2));
      site.position.set(COVE.x + BERTHS[harbour.level], 0.06, COVE.z - (harbour.level ? 0.6 : 1));
      this.works.add(site);
    }
    if (harbour.level && !this.still) {
      this.hands = new THREE.InstancedMesh(townsperson(era, 0).matte!, materials.folk, harbour.level + 1);
      this.hands.receiveShadow = true;
      this.hands.frustumCulled = false;
      this.group.add(this.hands);
    }
    this.changed();
  }

  private get showing(): boolean { return this.game.trial?.slot === 'sails'; }

  private addShip(berth: number): Ship {
    const { era } = this.game.state, x = COVE.x + BERTHS[berth], root = new THREE.Group();
    const [port, sea] = [false, true].map((set) => modelToGroup(shipModel(era, set, this.game.looks().sails)));
    root.add(port, sea);
    const shade = new THREE.Mesh(this.shadeShape, this.shadeLook), wake = new THREE.Mesh(this.wakeShape, this.wakeLook);
    shade.renderOrder = wake.renderOrder = 3;
    this.group.add(root, shade, wake);
    return {
      root, port, sea, shade, wake, moored: null,
      out: new THREE.CubicBezierCurve3(v(x, LANE), v(x + 1.6, LANE + 0.3), v(x + 3.6, LANE + 5), v(x + 15, LANE + 25)),
      back: new THREE.CubicBezierCurve3(v(x - 15, LANE + 25), v(x - 5, LANE + 6), v(x - 3.4, LANE + 0.5), v(x, LANE)),
    };
  }

  private addBoat(set: boolean, x: number, y: number, z: number, turn: number): THREE.Group {
    const b = modelToGroup(boatModel(set, this.game.looks().sails));
    b.position.set(x, y, z);
    b.rotation.y = turn;
    if (!set) b.rotation.x = 0.16;
    // Shadows are not drawn again for a boat that never stands still.
    else b.traverse((o) => { o.castShadow = false; });
    this.group.add(b);
    return b;
  }

  update(time: number): void {
    const now = clock.now(), { ships } = this.game.state.harbour;
    this.ships.forEach((s, i) => this.steer(s, ships[i] ?? null, now, time + i * 1.7));
    this.boats.forEach((b, i) => {
      if (!this.game.state.harbour.level || this.still) return;
      // Nets are hauled in a slow circle.
      const a = time * 0.05 + i * 3;
      const [x, z] = GROUNDS[i];
      b.position.set(x + Math.cos(a) * 1.8, WATER_Y - 0.16 + Math.sin(time * 1.3 + i) * 0.012, z - Math.sin(a) * 1.2);
      b.rotation.set(Math.sin(time * 1.1 + i) * 0.05, a + Math.PI / 2, 0);
    });
    if (this.hands) this.work(this.hands, time);
  }

  private steer(s: Ship, voyage: Voyage | null, now: number, time: number): void {
    const gone = voyage ? (now - voyage.startedAt) / 1000 : 0, left = voyage ? (voyage.finishAt - now) / 1000 : 0;
    const { showing } = this, moored = showing || !voyage || left <= 0 || (!this.still && gone <= 0);
    const leaving = !moored && gone < IN_SIGHT, coming = !moored && left < IN_SIGHT;
    s.root.visible = moored || (!this.still && (leaving || coming));
    s.shade.visible = s.wake.visible = s.root.visible && !moored;
    if (s.moored !== moored) {
      s.moored = moored;
      s.port.visible = moored && !showing;
      s.sea.visible = !moored || showing;
      // Shadows are only drawn again when something changes, so a ship under way carries a painted one.
      s.root.traverse((o) => { o.castShadow = moored; });
      this.changed();
    }
    if (!s.root.visible) return;
    let speed = 0, turn = 0;
    const at = s.root.position;
    if (moored) at.set(s.out.v0.x, 0, LANE);
    else {
      const path = leaving ? s.out : s.back, t = leaving ? gone / IN_SIGHT : left / IN_SIGHT, u = leaving ? t * t : 1 - t * t, dir = path.getTangentAt(u);
      path.getPointAt(u, at);
      turn = Math.atan2(-dir.z, dir.x);
      speed = Math.min(1, t * 1.6);
    }
    const swell = this.still ? 0 : 0.35 + speed * 0.65;
    at.y = WATER_Y - DRAUGHT + Math.sin(time * 1.2) * 0.018 * swell;
    s.root.rotation.set(Math.sin(time * 0.9) * 0.045 * swell, turn, Math.sin(time * 1.3 + 1) * 0.022 * swell, 'YXZ');
    if (moored) return;
    const [cx, cz] = castOf(this.game.looks().sky);
    s.shade.position.set(at.x + cx * 0.5, WATER_Y + 0.012, at.z + cz * 0.5);
    s.shade.rotation.y = s.wake.rotation.y = turn;
    s.wake.position.set(at.x, WATER_Y + 0.02, at.z);
    s.wake.scale.set(0.2 + speed * 0.8, 1, 0.6 + speed * 0.4);
  }

  /** Dockers walk up and down the quay, and stop at either end. */
  private work(mesh: THREE.InstancedMesh, time: number): void {
    const m = new THREE.Matrix4(), berths = BERTHS.slice(0, this.game.state.harbour.level);
    const from = COVE.x + Math.min(...berths) - 1.3, wide = Math.max(...berths) - Math.min(...berths) + 2.6;
    for (let i = 0; i < mesh.count; i++) {
      const lap = (time * 0.3) / wide + i * 0.77, way = lap % 2, there = way < 1;
      const x = from + THREE.MathUtils.smoothstep(there ? way : 2 - way, 0.04, 0.96) * wide;
      mesh.setMatrixAt(i, m.makeRotationY(there ? 0 : Math.PI).setPosition(x, 0.06, COVE.z + 0.3 + (there ? 0.1 : -0.1) - i * 0.08));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Whether a point on the ground belongs to the harbour. */
  covers(x: number, z: number): boolean {
    const berths = BERTHS.slice(0, Math.max(1, this.game.state.harbour.level)), dx = x - COVE.x, dz = z - COVE.z;
    return dx > Math.min(...berths) - 1.8 && dx < Math.max(...berths) + 1.8 && dz > YARD && dz < QUAY_EDGE + 1.2;
  }

  /** Where the icon of a berth floats. */
  anchor(berth: number): { x: number; y: number; z: number } {
    const { level, finishAt } = this.game.state.harbour;
    if (berth < level) return { x: COVE.x + BERTHS[berth], y: 1.5, z: LANE };
    return { x: COVE.x + BERTHS[berth], y: finishAt === null ? 0.7 : 1.4, z: COVE.z - 0.6 };
  }
}
