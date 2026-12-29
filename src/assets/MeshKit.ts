import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHEET } from './foliage';
import { surfaceCode, surfaceSize, type Surface } from './surfaces';

export type Slot = 'matte' | 'metal' | 'glow' | 'leaf';
export interface Opts { ry?: number; rx?: number; rz?: number; slot?: Slot; flat?: boolean; tex?: Surface; rough?: number }
export type Model = Partial<Record<Slot, THREE.BufferGeometry>>;

const SLOTS: Slot[] = ['matte', 'metal', 'glow', 'leaf'];
/** Longest triangle edge on large faces, so baked shading has somewhere to live. */
const MAX_EDGE = 0.42;
const VOXEL = 0.08;

const SURFACE_OF = new Map<string, Surface>();
/** Declares what a palette colour is made of, so builders only have to name the colour. */
export function registerSurfaces(table: Partial<Record<Surface, string[]>>): void {
  for (const [s, colors] of Object.entries(table) as [Surface, string[]][]) for (const c of colors) SURFACE_OF.set(c.toLowerCase(), s);
}

type Shape = 'box' | 'round' | 'ball' | 'lathe';

/**
 * Collects primitives and bakes them into one geometry per material slot, so a whole building
 * costs one to four draw calls. Every vertex carries colour, texture layer and corner shading.
 * Every primitive's `y` is the height of its base.
 */
export class MeshKit {
  private parts: Record<Slot, THREE.BufferGeometry[]> = { matte: [], metal: [], glow: [], leaf: [] };
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private seed: number;
  /** Every window is lit. */
  readonly lamps: boolean;
  private dye: Record<string, string>;

  /** `dye` paints some colours over with others. What a thing is made of stays the same. */
  constructor(seed = 7, o: { dye?: Record<string, string>; lamps?: boolean } = {}) {
    this.seed = seed;
    this.dye = o.dye ?? {};
    this.lamps = !!o.lamps;
  }

  private hue(color: THREE.ColorRepresentation): THREE.ColorRepresentation { return typeof color === 'string' ? this.dye[color] ?? color : color; }

  rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** Runs `fn` with a local transform applied to everything it adds. */
  at(x: number, y: number, z: number, ry: number, fn: () => void, scale = 1): this {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(scale, scale, scale),
    );
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    fn();
    this.stack.pop();
    return this;
  }

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, x: number, y: number, z: number, o: Opts = {}, shape: Shape = 'box', smooth = false): this {
    let g = geo.index ? geo.toNonIndexed() : geo;
    const slot = o.slot ?? 'matte';
    if (!smooth || o.flat) g.computeVertexNormals();
    const surface = slot === 'metal' ? 'metal' : this.surfaceFor(color, o.tex, shape, g);
    this.wrapTexture(g, surface, shape, y, o.rough);
    if (slot === 'matte') g = tessellate(g);

    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(this.stack[this.stack.length - 1].clone().multiply(local));
    const c = new THREE.Color(this.hue(color)).multiplyScalar(slot === 'matte' ? 0.93 + this.rnd() * 0.14 : 1);
    this.paint(g, c);
    this.parts[slot].push(g);
    return this;
  }

  /** A leaf card: `cell` picks one picture from the foliage sheet, `out` is the way its light falls. */
  card(cell: number, w: number, h: number, pos: THREE.Vector3, rot: THREE.Euler, out: THREE.Vector3, color: THREE.Color): this {
    const g = new THREE.PlaneGeometry(w, h).toNonIndexed();
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + (cell % SHEET[0])) / SHEET[0], (uv.getY(i) + Math.floor(cell / SHEET[0])) / SHEET[1]);
    g.applyMatrix4(this.stack[this.stack.length - 1].clone().multiply(new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(1, 1, 1))));
    const n = g.getAttribute('normal');
    const dir = out.clone().transformDirection(this.stack[this.stack.length - 1]);
    for (let i = 0; i < n.count; i++) n.setXYZ(i, dir.x, dir.y, dir.z);
    this.paint(g, color);
    this.parts.leaf.push(g);
    return this;
  }

  private paint(g: THREE.BufferGeometry, c: THREE.Color): void {
    const n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  private surfaceFor(color: THREE.ColorRepresentation, tex: Surface | undefined, shape: Shape, g: THREE.BufferGeometry): Surface {
    if (tex) return tex;
    const s = (typeof color === 'string' && SURFACE_OF.get(color.toLowerCase())) || 'plain';
    if (shape === 'ball') return s === 'masonry' || s === 'ashlar' || s === 'paving' ? 'rock' : s === 'leaf' || s === 'cloth' ? s : 'plain';
    if (s === 'masonry' || s === 'tile' || s === 'slate') {
      // A piece smaller than a course is one stone, not a wall of them.
      g.computeBoundingBox();
      const d = g.boundingBox!.getSize(new THREE.Vector3());
      if (Math.max(d.x, d.y, d.z) < 0.24) return s === 'masonry' ? 'rock' : 'plain';
    }
    return s;
  }

  /** Lays the texture on in world units. Roofs run it down the slope, timber along the grain. */
  private wrapTexture(g: THREE.BufferGeometry, surface: Surface, shape: Shape, lift: number, rough?: number): void {
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const size = surfaceSize(surface);
    const code = surfaceCode(surface, rough);
    const out = new Float32Array(pos.count * 3);
    g.computeBoundingBox();
    const box = g.boundingBox!;
    const d = box.getSize(new THREE.Vector3());
    const shift = this.rnd();
    const grained = surface === 'wood' || surface === 'planks';
    const roof = surface === 'thatch' || surface === 'tile' || surface === 'slate';
    const radius = Math.max(d.x, d.z) / 2;
    const slant = roof ? Math.hypot(d.y, radius) : d.y;
    const turns = Math.max(1, Math.round((Math.PI * 2 * radius) / size));
    const long = d.y >= d.x && d.y >= d.z ? 1 : d.x >= d.z ? 0 : 2;
    const face = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      face.set(0, 0, 0);
      for (let j = i; j < i + 3; j++) face.add(new THREE.Vector3(nor.getX(j), nor.getY(j), nor.getZ(j)));
      const ax = Math.abs(face.x), ay = Math.abs(face.y), az = Math.abs(face.z);
      for (let j = i; j < i + 3; j++) {
        const p = [pos.getX(j), pos.getY(j), pos.getZ(j)];
        let u: number, v: number;
        if (shape !== 'box' && shape !== 'ball' && uv && ay < 2.9) {
          u = uv.getX(j) * turns;
          v = roof ? ((1 - uv.getY(j)) * slant) / size : (p[1] + lift) / size;
        } else {
          const [a, b] = ay >= ax && ay >= az ? [0, 2] : ax >= az ? [2, 1] : [0, 1];
          const along = grained && a === long;
          u = p[along ? b : a] / size + shift;
          v = (p[along ? a : b] + (b === 1 && !along ? lift + d.y / 2 : 0)) / size;
        }
        out[j * 3] = u; out[j * 3 + 1] = v; out[j * 3 + 2] = code;
      }
    }
    g.setAttribute('surf', new THREE.BufferAttribute(out, 3));
    g.deleteAttribute('uv');
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, o?: Opts): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, o);
  }

  cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, seg = 8, o?: Opts): this {
    const r = Math.max(rt, rb);
    const round = !o?.flat && (seg > 5 || r <= 0.07);
    return this.add(new THREE.CylinderGeometry(rt, rb, h, round ? sides(r) : seg), color, x, y + h / 2, z, o, 'round', round);
  }

  cone(r: number, h: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, seg = 8, o?: Opts): this {
    const round = !o?.flat && seg > 5;
    return this.add(new THREE.ConeGeometry(r, h, round ? sides(r) : seg), color, x, y + h / 2, z, o, 'round', round);
  }

  ball(r: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, detail = 1, o?: Opts): this {
    const round = detail > 0 && !o?.flat;
    return this.add(new THREE.IcosahedronGeometry(r, round ? (r > 0.12 ? 3 : 2) : 0), color, x, y, z, o, 'ball', round);
  }

  /** A weathered boulder: a ball pushed in and out so no two sides match. */
  boulder(r: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, o?: Opts): this {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const pos = g.getAttribute('position');
    const k = this.rnd() * 10;
    for (let i = 0; i < pos.count; i++) {
      const [px, py, pz] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const f = 0.86 + 0.3 * Math.abs(Math.sin(px * 9 / r * 0.3 + k) * Math.cos(pz * 8 / r * 0.3 + k * 2) + 0.4 * Math.sin(py * 7 / r * 0.3 + k));
      pos.setXYZ(i, px * f, py * f * 0.82, pz * f);
    }
    return this.add(g, color, x, y, z, { tex: 'rock', ...o }, 'ball');
  }

  dome(r: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, _seg = 12, o?: Opts): this {
    return this.add(new THREE.SphereGeometry(r, sides(r), 8, 0, Math.PI * 2, 0, Math.PI / 2), color, x, y, z, o, 'box', true);
  }

  ring(r: number, tube: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, o?: Opts): this {
    return this.add(new THREE.TorusGeometry(r, tube, 6, 22), color, x, y, z, { rx: Math.PI / 2, ...o }, 'box', true);
  }

  /** Square pyramid or frustum aligned to the axes. */
  hip(w: number, d: number, h: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, top = 0, o?: Opts): this {
    const g = new THREE.CylinderGeometry(top * Math.SQRT1_2, Math.SQRT1_2, h, 4);
    g.rotateY(Math.PI / 4);
    g.scale(w, 1, d);
    return this.add(g, color, x, y + h / 2, z, o, top > 0.3 ? 'box' : 'round');
  }

  /** Pitched roof with its ridge along local x, gable walls, rafters under the eaves and ridge caps. */
  gable(w: number, h: number, d: number, x: number, y: number, z: number, roof: THREE.ColorRepresentation, wall: THREE.ColorRepresentation, o: { ry?: number; over?: number; t?: number; tex?: Surface; slot?: Slot } = {}): this {
    const over = o.over ?? 0.1;
    const t = o.t ?? 0.05;
    const beam = '#4e3828';
    return this.at(x, y, z, o.ry ?? 0, () => {
      const shape = new THREE.Shape();
      shape.moveTo(-d / 2, 0); shape.lineTo(d / 2, 0); shape.lineTo(0, h); shape.closePath();
      const prism = new THREE.ExtrudeGeometry(shape, { depth: w - 0.02, bevelEnabled: false });
      prism.translate(0, 0, -(w - 0.02) / 2);
      prism.rotateY(Math.PI / 2);
      this.add(prism, wall, 0, 0, 0);
      const slope = Math.atan2(h, d / 2);
      const len = Math.hypot(h, d / 2) + over;
      const width = w + over * 2;
      for (const ry of [0, Math.PI]) {
        this.add(new THREE.BoxGeometry(width, t, len).translate(0, t / 2 + 0.02, len / 2), roof, 0, h, 0, { rx: slope, ry, tex: o.tex, slot: o.slot });
        // Barge boards close the gable ends, rafter tails carry the eaves.
        for (const s of [-1, 1]) this.add(new THREE.BoxGeometry(0.035, t + 0.045, len + 0.01).translate(s * (width / 2 + 0.012), t / 2 + 0.005, len / 2), beam, 0, h, 0, { rx: slope, ry, tex: 'wood' });
        const n = Math.max(2, Math.round(w / 0.24));
        for (let i = 0; i <= n; i++) this.add(new THREE.BoxGeometry(0.032, 0.04, 0.15).translate(-w / 2 + (w * i) / n, 0, len - 0.09), beam, 0, h, 0, { rx: slope, ry, tex: 'wood' });
      }
      const cap = new THREE.Color(this.hue(roof)).multiplyScalar(0.86);
      const caps = Math.round(width / 0.17);
      for (let i = 0; i < caps; i++) this.cyl(0.04, 0.046, width / caps + 0.02, -width / 2 + ((i + 0.5) * width) / caps, h + t + 0.012 - (width / caps + 0.02) / 2, 0, cap, 6, { rz: Math.PI / 2, tex: 'plain', slot: o.slot });
    });
  }

  build(): Model {
    const out: Model = {};
    for (const slot of SLOTS) if (this.parts[slot].length) out[slot] = mergeGeometries(this.parts[slot]);
    shade(out);
    for (const g of Object.values(out)) g.computeBoundingSphere();
    return out;
  }
}

const sides = (r: number) => (r > 0.7 ? 28 : r > 0.4 ? 20 : r > 0.16 ? 14 : r > 0.08 ? 10 : r > 0.035 ? 7 : 5);

/** Splits long edges at their middle. Neighbours split the same edge the same way, so no cracks appear. */
function tessellate(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.computeBoundingBox();
  const d = g.boundingBox!.getSize(new THREE.Vector3()).toArray().sort((a, b) => b - a);
  if (d[0] < MAX_EDGE || d[1] < 0.24) return g;
  const names = ['position', 'normal', 'surf'];
  const src = names.map((n) => g.getAttribute(n).array);
  const out: number[][] = [[], [], []];
  type V = number[];
  const read = (i: number): V => src.flatMap((a) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]);
  const mid = (a: V, b: V): V => a.map((v, i) => (v + b[i]) / 2);
  const len = (a: V, b: V) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const limit = MAX_EDGE * MAX_EDGE;
  const emit = (a: V, b: V, c: V): void => {
    const ab = len(a, b), bc = len(b, c), ca = len(c, a);
    const most = Math.max(ab, bc, ca);
    if (most > limit) {
      if (most === ab) { const m = mid(a, b); emit(a, m, c); emit(m, b, c); }
      else if (most === bc) { const m = mid(b, c); emit(a, b, m); emit(a, m, c); }
      else { const m = mid(c, a); emit(a, b, m); emit(m, b, c); }
      return;
    }
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) out[k].push(v[k * 3], v[k * 3 + 1], v[k * 3 + 2]);
  };
  for (let i = 0; i < src[0].length / 3; i += 3) emit(read(i), read(i + 1), read(i + 2));
  const r = new THREE.BufferGeometry();
  names.forEach((n, k) => r.setAttribute(n, new THREE.Float32BufferAttribute(out[k], 3)));
  return r;
}

const RAYS = Array.from({ length: 26 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 26, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});
const REACH = [0.02, 0.1, 0.2, 0.32, 0.47];

/** Darkens corners, eaves and the foot of walls by marching through a voxel copy of the model. */
function shade(model: Model): void {
  const solid = [model.matte, model.metal].filter((g) => !!g) as THREE.BufferGeometry[];
  if (!solid.length) return;
  const box = new THREE.Box3();
  for (const g of solid) { g.computeBoundingBox(); box.union(g.boundingBox!); }
  const min = box.min.clone().subScalar(VOXEL);
  const nx = Math.ceil((box.max.x - min.x) / VOXEL) + 2, ny = Math.ceil((box.max.y - min.y) / VOXEL) + 2, nz = Math.ceil((box.max.z - min.z) / VOXEL) + 2;
  const grid = new Uint8Array(nx * ny * nz);
  const cell = (x: number, y: number, z: number): number => {
    const i = Math.floor((x - min.x) / VOXEL), j = Math.floor((y - min.y) / VOXEL), k = Math.floor((z - min.z) / VOXEL);
    return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : (k * ny + j) * nx + i;
  };
  for (const g of solid) {
    const p = g.getAttribute('position').array;
    for (let i = 0; i < p.length; i += 9) {
      const e = Math.max(Math.hypot(p[i] - p[i + 3], p[i + 1] - p[i + 4], p[i + 2] - p[i + 5]), Math.hypot(p[i] - p[i + 6], p[i + 1] - p[i + 7], p[i + 2] - p[i + 8]));
      const n = Math.max(1, Math.ceil(e / 0.07));
      for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) {
        const u = a / n, v = b / n, w = 1 - u - v;
        const c = cell(p[i] * w + p[i + 3] * u + p[i + 6] * v, p[i + 1] * w + p[i + 4] * u + p[i + 7] * v, p[i + 2] * w + p[i + 5] * u + p[i + 8] * v);
        if (c >= 0) grid[c] = 1;
      }
    }
  }
  for (const g of solid) {
    const p = g.getAttribute('position').array, n = g.getAttribute('normal').array, c = g.getAttribute('color').array;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i] + n[i] * 0.1, y = p[i + 1] + n[i + 1] * 0.1, z = p[i + 2] + n[i + 2] * 0.1;
      let blocked = 0, total = 0;
      for (const [dx, dy, dz] of RAYS) {
        const facing = dx * n[i] + dy * n[i + 1] + dz * n[i + 2];
        if (facing < 0.2) continue;
        total += facing;
        for (let s = 0; s < REACH.length; s++) {
          const t = REACH[s], hy = y + dy * t;
          const k = hy < -0.01 ? 0 : cell(x + dx * t, hy, z + dz * t);
          if (hy < -0.01 || (k >= 0 && grid[k])) { blocked += facing * (1 - t * 1.3); break; }
        }
      }
      const open = 1 - blocked / Math.max(total, 0.001);
      // Splashed mud and damp gather on the lowest hand's breadth of every wall.
      const damp = 0.86 + 0.14 * Math.min(1, Math.max(0, p[i + 1] / 0.3));
      const f = (0.34 + 0.66 * open ** 1.15) * damp;
      c[i] *= f; c[i + 1] *= f * (0.985 + 0.015 * open); c[i + 2] *= f * (0.95 + 0.05 * open);
    }
  }
}
