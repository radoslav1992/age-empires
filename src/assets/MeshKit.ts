import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Slot = 'matte' | 'metal' | 'glow';
export interface Opts { ry?: number; rx?: number; rz?: number; slot?: Slot; smooth?: boolean }
export type Model = Partial<Record<Slot, THREE.BufferGeometry>>;

const SLOTS: Slot[] = ['matte', 'metal', 'glow'];

/**
 * Collects coloured low-poly primitives and bakes them into one vertex-coloured geometry
 * per material slot, so a whole building costs one to three draw calls.
 * Every primitive's `y` is the height of its base.
 */
export class MeshKit {
  private parts: Record<Slot, THREE.BufferGeometry[]> = { matte: [], metal: [], glow: [] };
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private seed = 7;

  private jitter(): number {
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

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, x: number, y: number, z: number, o: Opts = {}): this {
    let g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    if (!o.smooth) g.computeVertexNormals();
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    );
    g = g.applyMatrix4(this.stack[this.stack.length - 1].clone().multiply(local));
    const slot = o.slot ?? 'matte';
    const c = new THREE.Color(color).multiplyScalar(slot === 'matte' ? 0.95 + this.jitter() * 0.1 : 1);
    const pos = g.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      // Cheap contact shading: surfaces darken as they approach the ground.
      const ao = slot === 'matte' ? 0.74 + 0.26 * THREE.MathUtils.smoothstep(pos.getY(i), -0.05, 0.55) : 1;
      colors[i * 3] = c.r * ao; colors[i * 3 + 1] = c.g * ao; colors[i * 3 + 2] = c.b * ao;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts[slot].push(g);
    return this;
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, o?: Opts): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, o);
  }

  cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, seg = 8, o?: Opts): this {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y + h / 2, z, o);
  }

  cone(r: number, h: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, seg = 8, o?: Opts): this {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, x, y + h / 2, z, o);
  }

  ball(r: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, detail = 1, o?: Opts): this {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, x, y, z, o);
  }

  dome(r: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, seg = 12, o?: Opts): this {
    return this.add(new THREE.SphereGeometry(r, seg, 5, 0, Math.PI * 2, 0, Math.PI / 2), color, x, y, z, o);
  }

  ring(r: number, tube: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, o?: Opts): this {
    return this.add(new THREE.TorusGeometry(r, tube, 5, 14), color, x, y, z, { rx: Math.PI / 2, ...o });
  }

  /** Square pyramid or frustum aligned to the axes. */
  hip(w: number, d: number, h: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, top = 0): this {
    const g = new THREE.CylinderGeometry(top * Math.SQRT1_2, Math.SQRT1_2, h, 4);
    g.rotateY(Math.PI / 4);
    g.scale(w, 1, d);
    return this.add(g, color, x, y + h / 2, z);
  }

  /** Pitched roof with its ridge along local x and a filled gable at each end. */
  gable(w: number, h: number, d: number, x: number, y: number, z: number, roof: THREE.ColorRepresentation, wall: THREE.ColorRepresentation, o: { ry?: number; over?: number; t?: number } = {}): this {
    const over = o.over ?? 0.09;
    const t = o.t ?? 0.07;
    return this.at(x, y, z, o.ry ?? 0, () => {
      const shape = new THREE.Shape();
      shape.moveTo(-d / 2, 0); shape.lineTo(d / 2, 0); shape.lineTo(0, h); shape.closePath();
      const prism = new THREE.ExtrudeGeometry(shape, { depth: w - 0.02, bevelEnabled: false });
      prism.translate(0, 0, -(w - 0.02) / 2);
      prism.rotateY(Math.PI / 2);
      this.add(prism, wall, 0, 0, 0);
      const slope = Math.atan2(h, d / 2);
      const len = Math.hypot(h, d / 2) + over;
      for (const s of [-1, 1]) {
        const g = new THREE.BoxGeometry(w + over * 2, t, len);
        g.translate(0, t / 2, (s * len) / 2);
        this.add(g, roof, 0, h, 0, { rx: s * slope });
      }
      this.box(w + over * 2 + 0.03, 0.06, 0.09, 0, h + t * 0.5, 0, new THREE.Color(roof).multiplyScalar(0.8));
    });
  }

  build(): Model {
    const out: Model = {};
    for (const slot of SLOTS) {
      if (!this.parts[slot].length) continue;
      const merged = mergeGeometries(this.parts[slot]);
      merged.computeBoundingSphere();
      out[slot] = merged;
    }
    return out;
  }
}
