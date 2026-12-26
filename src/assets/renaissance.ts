import * as THREE from 'three';
import type { Builder } from './buildings';
import { bush } from './foliage';
import type { MeshKit, Opts } from './MeshKit';
import { archAt, barrel, C, crate, doorAt, logs, onWall, pot, sack, windowAt, type Side } from './parts';
import { limb } from './people';

const TAU = Math.PI * 2;
const METAL: Opts = { slot: 'metal' };
const PLAIN: Opts = { tex: 'plain' };

export interface Front { wall: string; roof: string; shutter: string; floors: number; outer: 'x' | '-x' }

/** A narrow house whose gables climb in steps, at the street and at the back. */
export function gabled(k: MeshKit, x: number, z: number, w: number, d: number, h: number, f: Front): void {
  const y = 0.05, rise = w * 0.66, top = y + h, steps = 4;
  k.box(w, h, d, x, y, z, f.wall).box(w + 0.03, 0.09, d + 0.03, x, y, z, C.stone, { tex: 'ashlar' });
  k.gable(d - 0.2, rise, w, x, top, z, f.roof, f.wall, { ry: Math.PI / 2, over: 0.03, t: 0.045, tex: 'tile' });
  for (const s of [-1, 1]) {
    const end = z + s * (d / 2 - 0.045);
    for (let i = 0; i < steps; i++) {
      const wide = w * (1 - i / steps) + (i ? 0.02 : 0), tall = rise / steps + 0.09;
      k.box(wide, tall, 0.1, x, top + (rise * i) / steps, end, f.wall).box(wide + 0.035, 0.028, 0.13, x, top + (rise * i) / steps + tall, end, C.marble, PLAIN);
    }
    k.ball(0.036, x, top + rise + 0.155, end, C.marble, 1, PLAIN);
    onWall(k, x, top + rise * 0.2, z + (s * d) / 2, s > 0 ? 'z' : '-z', () => { k.cyl(0.085, 0.085, 0.03, 0, 0.07, 0, C.marble, 14, { rx: Math.PI / 2, ...PLAIN }).cyl(0.06, 0.06, 0.034, 0, 0.068, 0.002, C.glass, 14, { rx: Math.PI / 2, rough: 0.14 }); });
  }
  const storey = h / f.floors;
  for (let i = 1; i <= f.floors; i++) k.box(w + 0.025, 0.026, d + 0.025, x, y + storey * i - 0.02, z, C.marble, PLAIN);
  for (let i = 0; i < f.floors; i++) {
    const at = y + storey * i + storey * 0.26, tall = storey * 0.54;
    for (const o of [-0.29, 0, 0.29]) {
      if (i) windowAt(k, x + o * w, at, z + d / 2, 'z', 0.12, tall, { sill: C.marble, shutter: o ? undefined : f.shutter });
      onWall(k, x + o * w, at, z - d / 2, '-z', () => k.box(0.17, tall + 0.05, 0.02, 0, -0.025, 0, C.marble, PLAIN).box(0.12, tall, 0.026, 0, 0, 0.004, C.glass, { rough: 0.14 }));
    }
    for (const o of [-0.34, 0, 0.34]) windowAt(k, x + (f.outer === 'x' ? w / 2 : -w / 2), at, z + o * d, f.outer, 0.13, tall, { sill: C.marble, shutter: f.shutter });
  }
}

export function lamp(k: MeshKit, x: number, z: number): void {
  k.cyl(0.016, 0.026, 0.42, x, 0.045, z, C.iron, 6, METAL).hip(0.055, 0.055, 0.09, x, 0.465, z, C.window, 1.5, { slot: 'glow' }).hip(0.11, 0.11, 0.05, x, 0.555, z, C.iron, 0, METAL);
}

function cannon(k: MeshKit, x: number, y: number, z: number, ry: number): void {
  k.at(x, y, z, ry, () => {
    k.box(0.17, 0.05, 0.1, -0.03, 0.05, 0, C.wood, { tex: 'planks' });
    for (const s of [-1, 1]) k.cyl(0.042, 0.042, 0.022, 0.02, 0.032, s * 0.06, C.woodDark, 10, { rx: Math.PI / 2, tex: 'wood' });
    limb(k, [-0.09, 0.115, 0], [0.2, 0.15, 0], 0.036, 0.026, C.bronze, METAL);
    k.ball(0.03, -0.1, 0.114, 0, C.bronze, 1, METAL);
  });
}

/** Points of a four-cornered bastion fort: `c` is how far out the straight walls stand, `t` the tips. */
function star(c: number, t: number): THREE.Shape {
  const quarter = [[c * 0.62, c], [c * 0.74, c * 1.24], [t, t], [c * 1.24, c * 0.74], [c, c * 0.62]];
  return new THREE.Shape([0, 1, 2, 3].flatMap((q) => quarter.map(([a, b]) => { const s = Math.sin((-q * Math.PI) / 2), o = Math.cos((-q * Math.PI) / 2); return new THREE.Vector2(a * o - b * s, a * s + b * o); })));
}
const slab = (k: MeshKit, shape: THREE.Shape, y: number, h: number, color: string, o: Opts) => k.add(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), color, 0, y, 0, o);

/** Buildings of the fourth age: brick, pale stone, tall glass and copper left to go green. */
export const RENAISSANCE: Record<string, Builder> = {
  merchant(k, _level, v) {
    const [left, right] = [[C.brickRed, C.ochre], [C.rose, C.brickRed], [C.ochre, '#8d9c93']][v];
    const shutter = ['#3f6b5c', '#39597a', C.velvet][v];
    k.box(1.86, 0.05, 1.86, 0, 0, 0, C.limeDark, { tex: 'paving' });
    gabled(k, -0.45, -0.22, 0.86, 1.3, 1.44, { wall: left, roof: C.terra, shutter, floors: 3, outer: '-x' });
    gabled(k, 0.44, -0.27, 0.84, 1.2, 1.16, { wall: right, roof: '#8a4e3c', shutter: v === 1 ? '#3f6b5c' : '#6b3a3f', floors: 3, outer: 'x' });
    // A stone doorway up two steps, and a shop with its shutters down as a counter.
    doorAt(k, -0.62, 0.11, 0.43, 'z', 0.2, 0.34, C.marble, shutter); windowAt(k, -0.26, 0.17, 0.43, 'z', 0.2, 0.24, { lit: true, sill: C.marble });
    k.box(0.36, 0.05, 0.2, -0.62, 0.05, 0.52, C.marble, PLAIN).box(0.38, 0.035, 0.12, -0.62, 0.49, 0.48, C.marble, PLAIN);
    windowAt(k, 0.32, 0.17, 0.33, 'z', 0.3, 0.2, { lit: true, sill: C.wood }); doorAt(k, 0.68, 0.05, 0.33, 'z', 0.18, 0.32, C.marble, '#6b3a3f');
    for (let i = 0; i < 5; i++) k.box(0.09, 0.014, 0.27, 0.14 + i * 0.09, 0.43, 0.45, i % 2 ? '#e8dcc6' : C.velvet, { rx: 0.42, tex: 'cloth' });
    k.box(0.44, 0.03, 0.14, 0.32, 0.18, 0.43, C.woodLight, { tex: 'planks' }); for (let i = 0; i < 5; i++) k.ball(0.028, 0.16 + i * 0.08, 0.23, 0.43 + (i % 2) * 0.03, ['#c65a3a', '#d8a83c', '#7c9444'][i % 3], 1, PLAIN);
    // Goods go up to the attic on a rope.
    k.box(0.045, 0.045, 0.34, -0.45, 1.93, 0.5, C.woodDark).cyl(0.028, 0.028, 0.03, -0.45, 1.9, 0.63, C.iron, 8, { rx: Math.PI / 2, ...METAL }).cyl(0.006, 0.006, 0.86, -0.45, 1.05, 0.63, '#cbb48f', 4);
    crate(k, -0.45, 0.63, 0.13, 0.5, 0.92);
    for (const [x, z] of [[-0.62, -0.5], [0.3, -0.6]]) k.box(0.15, 0.62, 0.15, x, x < 0 ? 1.66 : 1.34, z, C.brickRed).box(0.19, 0.04, 0.19, x, x < 0 ? 2.28 : 1.96, z, C.marble, PLAIN);
    lamp(k, -0.02, 0.78); barrel(k, 0.76, 0.62); sack(k, 0.6, 0.68); crate(k, -0.82, 0.78, 0.14); pot(k, -0.32, 0.6, 0.9, 0.05); bush(k, -0.32, 0.6, 0.07, C.leaf, 0.2);
  },
  windmill(k) {
    k.box(2.86, 0.045, 1.86, 0, 0, 0, C.limeDark, { tex: 'paving' });
    // Brick foot, a gallery to turn the cap from, then a tapering tower.
    k.at(-0.62, 0, -0.18, 0, () => {
      k.cyl(0.52, 0.6, 0.62, 0, 0.045, 0, C.brickRed, 14).cyl(0.7, 0.68, 0.05, 0, 0.66, 0, C.wood, 14, { tex: 'planks' });
      for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, x = Math.cos(a), z = Math.sin(a); k.cyl(0.012, 0.014, 0.17, x * 0.67, 0.7, z * 0.67, C.woodDark, 5); if (i % 2) limb(k, [x * 0.53, 0.42, z * 0.53], [x * 0.66, 0.66, z * 0.66], 0.022, 0.018, C.wood, { tex: 'wood' }); }
      k.ring(0.67, 0.013, 0, 0.87, 0, C.wood, { tex: 'wood' });
      k.cyl(0.33, 0.5, 1.12, 0, 0.71, 0, C.plaster, 14); for (const [y, r] of [[1.08, 0.452], [1.46, 0.395]]) k.ring(r, 0.012, 0, y, 0, C.marble, PLAIN);
      for (const [x, y, z, side] of [[0, 0.95, 0.465, 'z'], [0.465, 0.95, 0, 'x'], [0, 1.4, 0.4, 'z'], [0.4, 1.4, 0, 'x'], [0, 0.95, -0.465, '-z'], [-0.465, 0.95, 0, '-x'], [-0.4, 1.4, 0, '-x']] as [number, number, number, Side][]) windowAt(k, x, y, z, side, 0.12, 0.17);
      archAt(k, 0.12, 0.05, 0.575, 'z', 0.24, 0.42, { fill: C.wood }); archAt(k, 0.575, 0.05, 0.1, 'x', 0.18, 0.34);
      k.cyl(0.37, 0.35, 0.09, 0, 1.82, 0, C.wood, 14, { tex: 'planks' }).dome(0.36, 0, 1.9, 0, C.copper, 14, { tex: 'plain', rough: 0.5 }).ball(0.04, 0, 2.29, 0, C.gold, 1, METAL);
      // Sails face the open corner, where the wind and the eye come from.
      k.at(0, 1.92, 0, Math.PI / 4, () => {
        k.cyl(0.05, 0.05, 0.62, 0, -0.31, 0.34, C.woodDark, 8, { rx: Math.PI / 2, tex: 'wood' }).ball(0.075, 0, 0, 0.62, C.bronze, 1, METAL);
        for (let i = 0; i < 4; i++) {
          const a = 0.32 + (i * Math.PI) / 2, bar = (along: number, across: number, w: number, h: number, dz: number, color: string, o: Opts) => k.box(w, h, 0.016, -Math.sin(a) * along + Math.cos(a) * across, Math.cos(a) * along + Math.sin(a) * across - h / 2, 0.57 + dz, color, { rz: a, ...o });
          bar(0.56, 0, 0.042, 1.12, 0, C.woodDark, { tex: 'wood' });
          bar(0.68, 0.115, 0.17, 0.8, 0.008, '#eadfc8', { tex: 'cloth' });
          for (let s = 0; s < 6; s++) bar(0.3 + s * 0.155, 0.1, 0.24, 0.018, 0.02, C.wood, PLAIN);
          bar(0.68, 0.21, 0.018, 0.84, 0.02, C.wood, PLAIN);
        }
      });
    });
    // The sawing hall beside it.
    k.box(1.2, 0.5, 1.12, 0.72, 0.045, -0.24, C.woodLight, { tex: 'planks' }).box(1.23, 0.12, 1.15, 0.72, 0.045, -0.24, C.brickRed);
    for (const x of [0.13, 0.72, 1.31]) for (const z of [0.325, -0.805]) k.box(0.06, 0.5, 0.05, x, 0.045, z, C.woodDark);
    k.gable(1.2, 0.42, 1.2, 0.72, 0.545, -0.24, C.terra, C.woodLight, { tex: 'tile' });
    k.box(0.5, 0.36, 0.02, 0.62, 0.05, 0.325, '#231a13').box(0.6, 0.04, 0.05, 0.62, 0.41, 0.335, C.woodDark); windowAt(k, 1.12, 0.24, 0.325, 'z', 0.18, 0.16, { lit: true }); windowAt(k, 1.325, 0.24, -0.24, 'x', 0.22, 0.16); for (const x of [0.42, 1.0]) windowAt(k, x, 0.24, -0.805, '-z', 0.2, 0.16);
    k.cyl(0.13, 0.13, 0.016, 0.62, 0.22, 0.35, '#aab0b6', 14, { rx: Math.PI / 2, ...METAL });
    logs(k, 0.36, 0.72, 0.1); logs(k, 0.74, 0.74, -0.06);
    for (let i = 0; i < 6; i++) k.box(0.42, 0.03, 0.15, 1.14, 0.045 + i * 0.034, 0.7, i % 2 ? C.woodLight : '#b8966a', { ry: (i % 3) * 0.05, tex: 'planks' });
    sack(k, -0.02, 0.62); sack(k, -0.16, 0.7, 0.9); sack(k, -0.08, 0.74, 0.8, 0.02); barrel(k, -1.28, 0.62); barrel(k, -1.14, 0.76, 0.85);
  },
  fort(k) {
    // Moat, sloping brick walls in a four-pointed star, turf on top.
    k.box(2.9, 0.05, 2.9, 0, 0, 0, C.stoneLight, { tex: 'ashlar' }).box(2.74, 0.02, 2.74, 0, 0.045, 0, C.water, { rough: 0.07 });
    slab(k, star(0.99, 1.34), 0.05, 0.05, C.stoneDark, { tex: 'masonry' });
    slab(k, star(0.95, 1.3), 0.08, 0.38, C.brickRed, { tex: 'brick' }); slab(k, star(0.98, 1.33), 0.44, 0.045, C.marble, PLAIN);
    slab(k, star(0.95, 1.3), 0.48, 0.13, C.brickRed, { tex: 'brick' }); slab(k, star(0.87, 1.2), 0.6, 0.02, C.turf, { tex: 'grass' });
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const a = Math.atan2(-z, x);
      // Sentry boxes on the tips, a gun behind each.
      k.cyl(0.075, 0.035, 0.12, x * 1.24, 0.42, z * 1.24, C.marble, 10, PLAIN).cyl(0.075, 0.075, 0.2, x * 1.24, 0.54, z * 1.24, C.plaster, 10).dome(0.09, x * 1.24, 0.74, z * 1.24, C.copper, 10, { tex: 'plain', rough: 0.5 }).ball(0.02, x * 1.24, 0.84, z * 1.24, C.gold, 1, METAL);
      cannon(k, x * 0.98, 0.61, z * 0.98, a); cannon(k, x * 1.0, 0.61, z * 0.66, x > 0 ? 0 : Math.PI);
      for (let i = 0; i < 4; i++) k.ball(0.022, x * 0.8 + (i % 2) * 0.045, 0.64 + (i === 3 ? 0.03 : 0), z * 0.86 + (i >> 1) * 0.04, C.iron, 1, METAL);
    }
    // Barracks round a court, with a cupola.
    k.box(1.06, 0.4, 1.06, 0, 0.61, 0, C.plaster).box(1.09, 0.07, 1.09, 0, 0.61, 0, C.stone, { tex: 'ashlar' }).box(1.14, 0.04, 1.14, 0, 1.0, 0, C.marble, PLAIN);
    k.hip(1.24, 1.24, 0.4, 0, 1.04, 0, C.slate, 0.32, { tex: 'slate' }).box(0.34, 0.26, 0.34, 0, 1.4, 0, C.plaster).box(0.4, 0.03, 0.4, 0, 1.66, 0, C.marble, PLAIN).dome(0.19, 0, 1.69, 0, C.copper, 14, { tex: 'plain', rough: 0.5 });
    k.cyl(0.012, 0.016, 0.5, 0, 1.86, 0, C.wood, 6).box(0.3, 0.17, 0.012, 0.16, 2.16, 0, C.velvet, { tex: 'cloth' }).ball(0.022, 0, 2.37, 0, C.gold, 1, METAL);
    for (const side of ['z', 'x', '-z', '-x'] as Side[]) {
      const [x, z] = { z: [0, 1], x: [1, 0], '-z': [0, -1], '-x': [-1, 0] }[side];
      for (const o of [-0.36, 0.36]) windowAt(k, x * 0.53 + z * o, 0.73, z * 0.53 + x * o, side, 0.13, 0.17, { sill: C.marble, shutter: C.velvet });
      archAt(k, x * 0.53, 0.62, z * 0.53, side, 0.2, 0.32, { fill: C.wood }); archAt(k, x * 0.17, 1.45, z * 0.17, side, 0.13, 0.18, { fill: '#1d1a18' });
    }
    // Gate and bridge.
    k.box(0.5, 0.62, 0.12, 0, 0.08, 0.98, C.marble, { tex: 'ashlar' }).box(0.58, 0.05, 0.17, 0, 0.7, 0.98, C.marble, PLAIN).hip(0.52, 0.14, 0.12, 0, 0.75, 0.98, C.marble, 0, PLAIN);
    archAt(k, 0, 0.09, 1.045, 'z', 0.26, 0.42, { fill: '#1a1512' }); k.box(0.3, 0.035, 0.42, 0, 0.075, 1.24, C.wood, { tex: 'planks' });
    for (const s of [-1, 1]) k.box(0.02, 0.05, 0.42, s * 0.15, 0.1, 1.24, C.woodDark).cyl(0.006, 0.006, 0.44, s * 0.14, 0.18, 1.24, C.iron, 4, { rx: -0.92, ...METAL });
  },
  rider(k) {
    k.box(0.84, 0.05, 0.84, 0, 0, 0, C.limeDark, { tex: 'paving' });
    k.at(0, 0, 0, Math.PI / 4, () => {
      const b = '#8a7a45', o = METAL;
      k.box(0.62, 0.07, 0.38, 0, 0.05, 0, C.stoneLight, { tex: 'ashlar' }).box(0.52, 0.42, 0.28, 0, 0.12, 0, C.marble, { tex: 'ashlar' }).box(0.6, 0.045, 0.35, 0, 0.53, 0, C.marble, PLAIN);
      for (const s of [-1, 1]) k.box(0.3, 0.16, 0.014, 0, 0.25, s * 0.142, C.bronze, o);
      // Horse at a walk, one foreleg lifted.
      k.at(0, 0.575, 0, 0, () => {
        limb(k, [-0.15, 0.27, 0], [0.13, 0.29, 0], 0.085, 0.09, b, o); k.ball(0.09, -0.15, 0.27, 0, b, 1, o).ball(0.092, 0.13, 0.29, 0, b, 1, o);
        limb(k, [0.16, 0.31, 0], [0.26, 0.5, 0], 0.07, 0.044, b, o); limb(k, [0.24, 0.51, 0], [0.36, 0.43, 0], 0.045, 0.027, b, o); for (const s of [-1, 1]) k.cone(0.014, 0.05, 0.245, 0.53, s * 0.022, b, 5, o);
        for (const [x, z, knee, foot, lift] of [[-0.17, 0.045, -0.2, -0.17, 0], [-0.17, -0.045, -0.15, -0.21, 0], [0.14, 0.045, 0.15, 0.13, 0], [0.14, -0.045, 0.25, 0.2, 0.09]]) { limb(k, [x, 0.25, z], [knee, 0.13 + lift, z], 0.04, 0.024, b, o); limb(k, [knee, 0.13 + lift, z], [foot, lift, z], 0.024, 0.02, b, o); k.box(0.045, 0.022, 0.036, foot + 0.008, lift, z, b, o); }
        limb(k, [-0.23, 0.3, 0], [-0.32, 0.16, 0], 0.026, 0.034, b, o); limb(k, [-0.32, 0.16, 0], [-0.31, 0.04, 0], 0.034, 0.008, b, o);
        // Rider pointing the way.
        limb(k, [0, 0.35, 0], [0, 0.55, 0], 0.062, 0.075, b, o); k.ball(0.05, 0.005, 0.64, 0, b, 1, o); limb(k, [0, 0.67, 0], [0, 0.7, 0], 0.055, 0.02, b, o);
        for (const s of [-1, 1]) { limb(k, [0.0, 0.37, s * 0.07], [0.08, 0.24, s * 0.115], 0.036, 0.027, b, o); limb(k, [0.08, 0.24, s * 0.115], [0.05, 0.1, s * 0.115], 0.027, 0.022, b, o); }
        limb(k, [0, 0.54, 0.075], [0.12, 0.6, 0.1], 0.03, 0.024, b, o); limb(k, [0.12, 0.6, 0.1], [0.27, 0.66, 0.1], 0.024, 0.012, b, o); limb(k, [0, 0.54, -0.075], [0.09, 0.42, -0.06], 0.03, 0.02, b, o);
        k.box(0.03, 0.3, 0.17, -0.09, 0.3, 0, b, { ...o, rz: -0.35 });
      });
    });
    for (const [x, z] of [[-0.33, 0.33], [0.33, -0.33], [0.33, 0.33], [-0.33, -0.33]]) k.cyl(0.022, 0.03, 0.14, x, 0.05, z, C.iron, 6, METAL).ball(0.026, x, 0.205, z, C.iron, 1, METAL);
    for (const s of [-1, 1]) { limb(k, [-0.33, 0.15, s * 0.33], [0.33, 0.15, s * 0.33], 0.007, 0.007, C.iron, METAL); limb(k, [s * 0.33, 0.15, -0.33], [s * 0.33, 0.15, 0.33], 0.007, 0.007, C.iron, METAL); }
  },
  playhouse(k) {
    k.box(1.86, 0.045, 1.86, 0, 0, 0, C.limeDark, { tex: 'paving' });
    const n = 12, out = 0.84, pit = 0.45, H = 0.92, ap = Math.cos(Math.PI / n);
    const lathe = (pts: [number, number][], color: string, o: Opts) => k.add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n, Math.PI / n), color, 0, 0, 0, o, 'lathe');
    // A ring of galleries round an open yard.
    lathe([[out, 0.04], [out, H]], C.plaster, { tex: 'plaster' }); lathe([[pit, H], [pit, 0.04]], '#c9b48c', { tex: 'planks' }); lathe([[pit, 0.055], [0.001, 0.055]], C.earth, { tex: 'earth' });
    lathe([[out + 0.09, H - 0.05], [(out + pit) / 2 + 0.02, H + 0.26], [pit - 0.05, H + 0.02], [pit - 0.03, H - 0.03]], C.thatch, { tex: 'thatch' }); lathe([[out + 0.01, H - 0.02], [out + 0.09, H - 0.05]], C.thatchDark, { tex: 'thatch' });
    k.ring((out + pit) / 2 + 0.02, 0.028, 0, H + 0.265, 0, C.thatchDark, { tex: 'thatch' });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, corner = a + Math.PI / n;
      k.box(0.05, H, 0.05, Math.sin(corner) * out, 0.045, Math.cos(corner) * out, C.woodDark, { ry: corner });
      k.at(0, 0, 0, a, () => {
        const face = out * ap, wide = 2 * out * Math.sin(Math.PI / n);
        k.box(wide, 0.1, 0.03, 0, 0.045, face, C.stone, { tex: 'ashlar' }); for (const y of [0.34, 0.62, 0.86]) k.box(wide, 0.035, 0.035, 0, y, face, C.woodDark);
        for (const s of [-1, 1]) k.box(0.025, 0.3, 0.03, s * wide * 0.36, 0.35, face, C.wood, { rz: s * 0.42 });
        if (i) windowAt(k, 0, 0.42, face + 0.002, 'z', 0.1, 0.13, { lit: i % 3 === 0 }); windowAt(k, 0, 0.69, face + 0.002, 'z', 0.1, 0.11);
        for (const y of [0.3, 0.6]) k.box(2 * pit * Math.sin(Math.PI / n), 0.05, 0.03, 0, y, pit * ap, C.woodDark);
      });
    }
    // The stage and its tower face the door.
    k.box(0.62, 0.16, 0.36, 0, 0.05, -0.2, C.woodLight, { tex: 'planks' }); for (const s of [-1, 1]) k.cyl(0.028, 0.032, 0.62, s * 0.22, 0.21, -0.06, C.rose, 8, PLAIN).box(0.12, 0.5, 0.014, s * 0.3, 0.24, -0.33, C.velvet, { tex: 'cloth' });
    k.box(0.62, 0.62, 0.4, 0, 0.83, -0.5, C.plaster); for (const s of [-1, 1]) k.box(0.05, 0.62, 0.05, s * 0.3, 0.83, -0.31, C.woodDark).box(0.05, 0.62, 0.05, s * 0.3, 0.83, -0.69, C.woodDark); k.box(0.64, 0.04, 0.42, 0, 1.1, -0.5, C.woodDark);
    k.gable(0.62, 0.26, 0.46, 0, 1.45, -0.5, C.thatch, C.plaster, { tex: 'thatch', over: 0.07 });
    for (const s of [-1, 1]) windowAt(k, s * 0.16, 1.18, -0.3, 'z', 0.12, 0.16, { lit: true }); windowAt(k, 0.31, 1.18, -0.5, 'x', 0.13, 0.16, { lit: true }); windowAt(k, 0, 1.18, -0.7, '-z', 0.13, 0.16);
    k.cyl(0.012, 0.016, 0.62, 0, 1.66, -0.5, C.wood, 6).ball(0.024, 0, 2.29, -0.5, C.gold, 1, METAL); for (let i = 0; i < 3; i++) k.box(0.13, 0.19 - i * 0.03, 0.01, 0.075 + i * 0.12, 2.07 + i * 0.012, -0.5 + [0.012, 0.01, -0.01][i], C.velvet, { ry: [0.25, -0.22, 0.3][i], tex: 'cloth' });
    // Porch, posters, someone's lunch.
    k.box(0.44, 0.52, 0.16, 0, 0.045, out - 0.0, C.plaster).gable(0.18, 0.16, 0.48, 0, 0.565, out + 0.0, C.terra, C.plaster, { ry: Math.PI / 2, over: 0.04, t: 0.03, tex: 'tile' }); archAt(k, 0, 0.05, out + 0.08, 'z', 0.24, 0.4, { fill: '#2a1c14', frame: C.stoneLight });
    for (const [x, c] of [[-0.44, '#e8dcc6'], [0.46, '#d8a83c']] as const) k.at(x, 0, 0.72, x * 1.15, () => { k.box(0.14, 0.19, 0.012, 0, 0.13, 0.03, c, { tex: 'cloth' }).box(0.09, 0.02, 0.014, 0, 0.27, 0.032, C.velvet, PLAIN).box(0.06, 0.05, 0.014, 0, 0.18, 0.032, C.velvet, PLAIN); });
    lamp(k, -0.8, 0.8); lamp(k, 0.8, 0.8); barrel(k, 0.82, 0.55, 0.85); bush(k, -0.82, -0.8, 0.11, C.leaf, 0.04); bush(k, 0.82, -0.8, 0.12, C.leafDark, 0.04);
  },
};

