import * as THREE from 'three';
import type { Builder } from './buildings';
import { broadTree, bush, flowers, reeds } from './foliage';
import { MeshKit, type Model, type Opts } from './MeshKit';
import { C } from './parts';
import { limb, type V3 } from './people';

const PLAIN: Opts = { tex: 'plain' }, METAL: Opts = { slot: 'metal' }, GLOW: Opts = { slot: 'glow' }, LEAF: Opts = { tex: 'leaf' };
const TAU = Math.PI * 2;
const around = (n: number, r: number, fn: (x: number, z: number, a: number, i: number) => void, from = 0): void => {
  for (let i = 0; i < n; i++) { const a = from + (i / n) * TAU; fn(Math.cos(a) * r, Math.sin(a) * r, a, i); }
};
/** One slice of a striped canopy or balloon: a profile of [radius, height] turned through part of a circle. */
function slice(k: MeshKit, profile: [number, number][], n: number, i: number, color: string, y = 0, o: Opts = { tex: 'cloth' }): void {
  const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 3, (i / n) * TAU, TAU / n);
  k.add(g, color, 0, y, 0, o, 'box', true);
}
/** Cobbled edging and a bed of earth. */
const bed = (k: MeshKit, r: number): void => {
  k.cyl(r, r, 0.03, 0, 0, 0, C.earth, 16);
  around(Math.round(r * 30), r, (x, z, a) => k.box(0.075, 0.05, 0.05, x, 0, z, C.stoneLight, { ry: -a + Math.PI / 2, tex: 'rock' }));
};
const tuft = (k: MeshKit, x: number, z: number, petals: string, s = 0.8, y = 0.02): void => { k.at(x, y, z, x * 9 + z * 5, () => flowers(k, C.leaf, petals), s); };

/** Things to look at, for diamonds. */
export const ORNAMENTS: Record<string, Builder> = {
  rosearch(k) {
    k.box(0.42, 0.035, 0.92, 0, 0, 0, C.limeDark, { tex: 'paving' });
    for (const z of [-0.13, 0.13]) {
      for (const s of [-1, 1]) k.box(0.045, 0.56, 0.045, s * 0.31, 0, z, '#e9e2d2', { tex: 'wood' }).box(0.075, 0.05, 0.075, s * 0.31, 0, z, C.stoneLight, { tex: 'rock' });
      k.add(new THREE.TorusGeometry(0.31, 0.024, 5, 18, Math.PI), '#e9e2d2', 0, 0.56, z, { tex: 'wood' }, 'box', true);
    }
    for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI; k.box(0.03, 0.022, 0.32, Math.cos(a) * 0.32, 0.55 + Math.sin(a) * 0.32, 0, '#e9e2d2', { rz: a, tex: 'wood' }); }
    for (const s of [-1, 1]) for (const y of [0.14, 0.28, 0.42]) k.box(0.022, 0.022, 0.26, s * 0.31, y, 0, '#e9e2d2', { tex: 'wood' });
    const rose = ['#c23a52', '#e58a9c', '#c23a52', '#f4e3dc'];
    for (let i = 0; i < 17; i++) {
      const t = i / 16, a = t * Math.PI, low = t < 0.18 || t > 0.82, s = t < 0.5 ? 1 : -1;
      const [x, y] = low ? [s * 0.33, 0.04 + (t < 0.5 ? t : 1 - t) * 2.7] : [Math.cos((a - 0.565) * 1.56) * 0.33, 0.55 + Math.sin((a - 0.565) * 1.56) * 0.34];
      bush(k, x, (i % 2 ? 0.1 : -0.09) + (k.rnd() - 0.5) * 0.06, 0.1, i % 3 ? C.leaf : C.leafLight, y - 0.06);
      for (let j = 0; j < 2; j++) k.ball(0.034 + k.rnd() * 0.014, x * 1.12 + (k.rnd() - 0.5) * 0.12, y + 0.03 + k.rnd() * 0.08, (k.rnd() - 0.5) * 0.36, rose[(i + j) % 4], 1, { tex: 'leaf' });
    }
    for (const s of [-1, 1]) for (const z of [-0.33, 0.36]) tuft(k, s * 0.34, z, z < 0 ? '#f4e3dc' : '#e58a9c', 0.7);
  },

  sundial(k) {
    k.cyl(0.44, 0.45, 0.05, 0, 0, 0, C.limeDark, 24, { tex: 'paving' }).cyl(0.31, 0.32, 0.06, 0, 0.05, 0, C.marble, 20);
    around(12, 0.38, (x, z, a, i) => k.box(i % 3 ? 0.03 : 0.06, 0.014, 0.022, x, 0.048, z, i % 3 ? C.stoneDark : C.gold, { ry: -a, ...(i % 3 ? PLAIN : METAL) }));
    k.cyl(0.12, 0.17, 0.05, 0, 0.11, 0, C.marble, 14, PLAIN).cyl(0.075, 0.095, 0.3, 0, 0.16, 0, C.marble, 14, PLAIN).cyl(0.17, 0.08, 0.06, 0, 0.46, 0, C.marble, 14, PLAIN);
    // The plate leans towards the sun.
    const tilt = { rx: 0.3, rz: 0.22 };
    k.cyl(0.24, 0.24, 0.028, 0, 0.535, 0, C.bronze, 20, { ...tilt, ...METAL }).add(new THREE.TorusGeometry(0.235, 0.018, 6, 24).rotateX(Math.PI / 2), C.gold, 0, 0.56, 0, { ...tilt, ...METAL }, 'box', true);
    k.at(0, 0.55, 0, 0.7, () => {
      const g = new THREE.Shape([new THREE.Vector2(-0.16, 0), new THREE.Vector2(0.14, 0), new THREE.Vector2(0.14, 0.22)]);
      k.add(new THREE.ExtrudeGeometry(g, { depth: 0.022, bevelEnabled: false }).translate(0, 0, -0.011), C.gold, 0, 0, 0, METAL);
    });
    around(4, 0.42, (x, z) => { bush(k, x, z, 0.07, C.leaf, 0.0); }, Math.PI / 4);
  },

  topiary(k) {
    k.box(0.9, 0.03, 0.9, 0, 0, 0, C.limeDark, { tex: 'paving' }).box(0.7, 0.04, 0.7, 0, 0, 0, C.earth);
    for (const s of [-1, 1]) k.box(0.78, 0.13, 0.09, 0, 0.02, s * 0.345, C.leafDark, LEAF).box(0.09, 0.13, 0.78, s * 0.345, 0.02, 0, C.leafDark, LEAF);
    // A spiral wound round a slim stem.
    k.cyl(0.025, 0.035, 0.95, -0.05, 0, -0.05, C.wood, 6);
    const turns = 3.4, n = 40, at = (i: number): V3 => { const t = i / n, a = t * turns * TAU, r = 0.19 * (1 - t) + 0.015; return [-0.05 + Math.cos(a) * r, 0.12 + t * 0.92, -0.05 + Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) limb(k, at(i), at(i + 1), 0.085 * (1 - i / n) + 0.028, 0.085 * (1 - (i + 1) / n) + 0.028, i % 2 ? '#55803c' : '#5e8a43', LEAF, 8);
    k.ball(0.045, -0.05, 1.07, -0.05, '#5e8a43', 1, LEAF);
    for (const [x, z] of [[0.24, -0.2], [-0.2, 0.24]]) k.cyl(0.018, 0.022, 0.4, x, 0.03, z, C.wood, 6).ball(0.115, x, 0.45, z, '#6a9449', 1, LEAF).ball(0.065, x, 0.61, z, '#77a153', 1, LEAF);
    k.ball(0.11, 0.22, 0.12, 0.22, '#6a9449', 1, LEAF);
    for (const [x, z, c] of [[0.05, 0.24, '#e8d9f0'], [0.25, 0.03, '#d6697f'], [-0.24, -0.22, '#e8d9f0'], [0.02, -0.26, '#d6697f']] as const) tuft(k, x, z, c, 0.6, 0.04);
  },

  cherry(k) {
    bed(k, 0.4);
    k.at(0, 0, 0, 0.4, () => broadTree(k, '#ec9fb8', 0), 1.08);
    k.at(0.02, 0.1, -0.02, 2.6, () => broadTree(k, '#f6cbd6', 2), 1.02);
    for (let i = 0; i < 46; i++) { const a = k.rnd() * TAU, r = Math.sqrt(k.rnd()) * 0.46; k.cyl(0.013, 0.013, 0.004, Math.cos(a) * r, 0.032, Math.sin(a) * r, i % 3 ? '#f3bccb' : '#fbe9ee', 5, PLAIN); }
    // A round bench to sit under it.
    around(8, 0.25, (x, z, a) => k.box(0.2, 0.022, 0.09, x, 0.13, z, C.woodLight, { ry: -a + Math.PI / 2, tex: 'planks' }));
    around(4, 0.25, (x, z) => k.box(0.03, 0.13, 0.03, x, 0, z, C.woodDark), 0.4);
  },

  lanterns(k) {
    bed(k, 0.38);
    k.at(0, 0.02, 0, 1.1, () => broadTree(k, C.leafDark, 0), 0.98);
    k.at(0, 0.1, 0, 3.4, () => broadTree(k, C.leaf, 0), 0.86);
    const paper = ['#ffe2a8', '#ffb98a', '#ffd27a', '#ff9f86'];
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4, ring = i % 3, r = [0.4, 0.43, 0.27][ring], y = [0.45, 0.72, 0.36][ring] + k.rnd() * 0.1, x = Math.cos(a) * r, z = Math.sin(a) * r;
      k.cyl(0.004, 0.004, 0.13, x, y + 0.05, z, C.woodDark, 4, PLAIN).ball(0.056, x, y, z, paper[i % 4], 1, GLOW);
      for (const s of [-1, 1]) k.cyl(0.022, 0.022, 0.014, x, y + s * 0.047 - 0.007, z, C.red, 7, PLAIN);
    }
    for (const [x, z] of [[0.24, 0.2], [-0.22, 0.24], [0.22, -0.24]]) tuft(k, x, z, '#f1d27a', 0.6);
  },

  well(k) {
    k.cyl(0.43, 0.44, 0.03, 0, 0, 0, C.limeDark, 20, { tex: 'paving' });
    around(14, 0.25, (x, z, a, i) => { for (let j = 0; j < 3; j++) k.box(0.118, 0.085, 0.09, x, 0.03 + j * 0.086, z, (i + j) % 3 ? C.stone : C.stoneLight, { ry: -a + Math.PI / 2 + (j % 2) * 0.05, tex: 'rock' }); });
    k.ring(0.25, 0.036, 0, 0.3, 0, C.stoneLight, { tex: 'rock' }).cyl(0.21, 0.21, 0.02, 0, 0.16, 0, C.water, 16, { rough: 0.05 });
    for (const s of [-1, 1]) k.box(0.05, 0.62, 0.05, s * 0.28, 0.03, 0, C.wood).box(0.03, 0.2, 0.03, s * 0.23, 0.5, 0, C.wood, { rz: s * 0.7 });
    k.cyl(0.032, 0.032, 0.6, 0, 0.53 - 0.3, 0, C.woodLight, 8, { rz: Math.PI / 2 }).cyl(0.05, 0.05, 0.16, 0, 0.53 - 0.08, 0, C.hide, 8, { rz: Math.PI / 2, tex: 'cloth' });
    k.cyl(0.006, 0.006, 0.16, 0.02, 0.37, 0.045, C.hide, 4, PLAIN).cyl(0.055, 0.042, 0.09, 0.02, 0.29, 0.045, C.woodLight, 9, { tex: 'planks' }).ring(0.054, 0.007, 0.02, 0.37, 0.045, C.iron, METAL);
    limb(k, [0.32, 0.53, 0], [0.38, 0.53, 0], 0.012, 0.012, C.iron, METAL); limb(k, [0.38, 0.53, 0], [0.38, 0.43, 0.04], 0.012, 0.012, C.iron, METAL);
    k.gable(0.62, 0.24, 0.5, 0, 0.64, 0, C.terra, C.woodLight, { over: 0.07, t: 0.035 });
    // Coins that missed.
    for (let i = 0; i < 9; i++) { const a = k.rnd() * TAU, r = 0.32 + k.rnd() * 0.09; k.cyl(0.016, 0.016, 0.007, Math.cos(a) * r, 0.03, Math.sin(a) * r, C.gold, 8, METAL); }
    bush(k, -0.33, 0.24, 0.08, C.leaf); bush(k, 0.36, -0.22, 0.07, C.leafLight);
  },

  pond(k) {
    k.box(1.84, 0.025, 1.84, 0, 0, 0, C.turf);
    const edge = (a: number) => 0.72 + Math.sin(a * 2 + 0.6) * 0.07 + Math.sin(a * 3) * 0.05;
    const water = new THREE.Shape(Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * TAU; return new THREE.Vector2(Math.cos(a) * edge(a), -Math.sin(a) * edge(a)); }));
    k.add(new THREE.ShapeGeometry(water).rotateX(-Math.PI / 2), '#3f8893', 0, 0.045, 0, { tex: 'plain', rough: 0.07 });
    for (let i = 0; i < 34; i++) { const a = (i / 34) * TAU + k.rnd() * 0.08, r = edge(a) + 0.03; k.boulder(0.055 + k.rnd() * 0.04, Math.cos(a) * r, 0.03, Math.sin(a) * r, [C.stone, C.stoneLight, C.stoneDark][i % 3]); }
    for (const [x, z, s] of [[-0.62, -0.42, 0.95], [-0.48, -0.56, 0.8], [0.6, -0.4, 0.85], [-0.66, 0.36, 0.7]]) k.at(x, 0.02, z, x * 7, () => reeds(k, '#8a9a52'), s);
    for (const [x, z, r, bloom] of [[0.42, 0.34, 0.085, 1], [0.52, 0.2, 0.06, 0], [0.33, 0.45, 0.055, 0], [-0.44, 0.02, 0.075, 1], [-0.5, 0.15, 0.05, 0], [0.12, -0.5, 0.065, 0]]) {
      k.cyl(r, r, 0.008, x, 0.05, z, '#5b8a48', 12, PLAIN);
      if (bloom) { around(6, 0.026, (px, pz, a) => k.cone(0.014, 0.05, x + px, 0.055, z + pz, '#f7dfe8', 5, { rz: -Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5, tex: 'plain' })); k.ball(0.013, x, 0.075, z, C.gold); }
    }
    for (const [x, z, c] of [[0.76, 0.72, '#f0c548'], [-0.78, 0.74, '#ffffff'], [-0.8, -0.78, '#c9688f'], [0.8, -0.76, '#ffffff'], [0.82, 0.1, '#c9688f']] as const) tuft(k, x, z, c, 0.8);
    // A bench for two.
    k.at(0.64, 0.02, 0.78, Math.PI + 0.7, () => { k.box(0.34, 0.025, 0.12, 0, 0.12, 0, C.woodLight, { tex: 'planks' }).box(0.34, 0.09, 0.02, 0, 0.2, 0.06, C.woodLight, { tex: 'planks', rx: 0.15 }); for (const s of [-1, 1]) k.box(0.025, 0.29, 0.025, s * 0.15, 0, 0.055, C.iron, METAL).box(0.025, 0.12, 0.025, s * 0.15, 0, -0.045, C.iron, METAL); });
  },

  maze(k) {
    k.box(1.86, 0.03, 1.86, 0, 0, 0, '#cdbf9f', { tex: 'earth' });
    // Rows of the plan from the back to the front. The way in is at the bottom.
    const plan = ['###########', '#...#.....#', '#.#.#.###.#', '#.#...#...#', '#.#####.###', '#.#...o.#.#', '#.#.###.#.#', '#...#...#.#', '#####.###.#', '#.....#...#', '#####.#####'];
    const cell = 1.8 / plan.length, tall = 0.27, solid = (x: number, y: number) => plan[y]?.[x] === '#';
    plan.forEach((row, y) => [...row].forEach((c, x) => {
      const X = (x + 0.5) * cell - 0.9, Z = (y + 0.5) * cell - 0.9, green = (x + y) % 2 ? '#4f7a3a' : '#57843f';
      if (c === '#') k.box(cell * (solid(x + 1, y) || solid(x - 1, y) ? 1.02 : 0.8), tall + k.rnd() * 0.015, cell * (solid(x, y + 1) || solid(x, y - 1) ? 1.02 : 0.8), X, 0, Z, green, LEAF);
      if (c === 'o') k.cyl(0.05, 0.065, 0.2, X, 0.03, Z, C.marble, 10, PLAIN).ball(0.062, X, 0.29, Z, C.gold, 1, METAL).cone(0.016, 0.1, X, 0.33, Z, C.gold, 6, METAL);
    }));
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.ball(0.115, x * 0.82, tall + 0.08, z * 0.82, '#6a9449', 1, LEAF);
    for (const s of [-1, 1]) k.box(0.05, 0.42, 0.05, s * 0.115, 0, 0.87, C.marble, PLAIN).ball(0.04, s * 0.115, 0.45, 0.87, C.gold, 1, METAL);
  },

  pavilion(k) {
    k.cyl(0.92, 0.93, 0.05, 0, 0, 0, C.limeDark, 28, { tex: 'paving' }).cyl(0.76, 0.78, 0.07, 0, 0.05, 0, C.marble, 24).cyl(0.68, 0.7, 0.07, 0, 0.12, 0, C.marble, 24);
    k.cyl(0.62, 0.62, 0.012, 0, 0.19, 0, '#b98f63', 24, { tex: 'planks' });
    const columns = 8;
    around(columns, 0.58, (x, z, a) => {
      k.box(0.13, 0.04, 0.13, x, 0.19, z, C.marble, { ry: -a, tex: 'plain' }).cyl(0.038, 0.048, 0.66, x, 0.23, z, '#f1ebdd', 12, PLAIN).cyl(0.07, 0.04, 0.05, x, 0.88, z, C.gold, 10, METAL);
      const b = a + TAU / columns / 2;
      // Garlands between the columns and a railing below, except at the steps.
      if (Math.abs(b - Math.PI / 4) > 0.5) k.box(0.4, 0.025, 0.025, Math.cos(b) * 0.545, 0.4, Math.sin(b) * 0.545, '#f1ebdd', { ry: -b + Math.PI / 2, tex: 'plain' }).box(0.4, 0.025, 0.02, Math.cos(b) * 0.545, 0.24, Math.sin(b) * 0.545, '#f1ebdd', { ry: -b + Math.PI / 2, tex: 'plain' });
      for (let i = 1; i < 6; i++) { const t = i / 6, c = a + (TAU / columns) * t, r = 0.58, dip = Math.sin(t * Math.PI) * 0.09; k.ball(0.024, Math.cos(c) * r, 0.88 - dip, Math.sin(c) * r, i % 2 ? '#d6697f' : C.leafLight, 1, LEAF); }
    }, Math.PI / 8);
    k.cyl(0.66, 0.64, 0.06, 0, 0.93, 0, C.marble, 24, PLAIN).cyl(0.7, 0.68, 0.03, 0, 0.99, 0, C.gold, 24, METAL);
    k.dome(0.64, 0, 1.02, 0, C.copper, 14, { tex: 'plain', rough: 0.55 });
    around(12, 1, (_x, _z, a) => { for (let j = 0; j < 5; j++) { const p = (t: number): V3 => [Math.cos(a) * Math.cos(t) * 0.645, 1.02 + Math.sin(t) * 0.645, Math.sin(a) * Math.cos(t) * 0.645]; limb(k, p((j / 5) * 1.4), p(((j + 1) / 5) * 1.4), 0.012, 0.012, C.copperDark, PLAIN, 5); } });
    k.cyl(0.1, 0.13, 0.09, 0, 1.63, 0, C.marble, 12, PLAIN).ball(0.07, 0, 1.76, 0, C.gold, 1, METAL).cone(0.025, 0.2, 0, 1.8, 0, C.gold, 7, METAL);
    // A stool, a lute and the notes for Sunday.
    k.cyl(0.075, 0.06, 0.13, -0.1, 0.2, 0.02, C.wood, 10).cyl(0.012, 0.012, 0.3, 0.14, 0.2, 0.14, C.woodDark, 5).box(0.17, 0.12, 0.012, 0.14, 0.47, 0.14, '#f4ecd8', { rx: -0.5, ry: 0.8, tex: 'cloth' });
    k.add(new THREE.SphereGeometry(0.07, 12, 8).scale(1, 1.3, 0.5), '#b3702f', -0.1, 0.42, 0.06, { tex: 'wood', rough: 0.3, ry: 0.7 }, 'ball', true); limb(k, [-0.1, 0.48, 0.06], [-0.13, 0.7, 0.04], 0.015, 0.011, C.woodDark);
    k.ball(0.045, 0, 0.84, 0, C.window, 1, GLOW).cyl(0.004, 0.004, 0.12, 0, 0.87, 0, C.iron, 4, METAL);
    around(6, 0.83, (x, z) => bush(k, x, z, 0.085, C.leaf, 0.03), 0.3 + Math.PI / 2);
  },

  balloon(k) {
    k.box(1.8, 0.03, 1.8, 0, 0, 0, C.turf).cyl(0.72, 0.74, 0.1, 0, 0, 0, C.woodLight, 24, { tex: 'planks' }).ring(0.72, 0.022, 0, 0.1, 0, C.red, PLAIN);
    k.at(0.78, 0, 0.78, Math.PI / 4, () => { for (let i = 0; i < 2; i++) k.box(0.36, 0.05 + i * 0.045, 0.12, 0, 0, 0.0 - i * 0.12, C.wood, { tex: 'planks' }); });
    around(4, 0.62, (x, z) => { k.cyl(0.028, 0.034, 0.16, x, 0.1, z, C.woodDark, 7).ring(0.032, 0.01, x, 0.2, z, C.hide, PLAIN); }, Math.PI / 4);
    around(5, 0.56, (x, z, a) => { if (Math.abs(a - Math.PI / 4) > 0.4) k.ball(0.07, x, 0.15, z, C.hide, 1, { tex: 'cloth' }).ball(0.028, x, 0.23, z, C.hide, 1, { tex: 'cloth' }); }, 1.9);
    for (const [x, z] of [[-0.78, 0.76], [0.8, -0.76]]) { k.cyl(0.014, 0.018, 0.62, x, 0, z, C.wood, 6); for (let i = 0; i < 3; i++) k.box(0.09, 0.13 - i * 0.03, 0.01, x + 0.05 + i * 0.085, 0.46 + i * 0.012, z, i % 2 ? '#efe5cf' : C.red, { ry: [0.2, -0.2, 0.2][i], tex: 'cloth' }); }
  },

  carousel(k) {
    k.cyl(0.92, 0.93, 0.06, 0, 0, 0, C.limeDark, 28, { tex: 'paving' }).cyl(0.84, 0.86, 0.09, 0, 0.06, 0, '#8d3b4c', 28, PLAIN).ring(0.85, 0.02, 0, 0.15, 0, C.gold, METAL).cyl(0.82, 0.82, 0.012, 0, 0.145, 0, C.woodLight, 28, { tex: 'planks' });
    around(16, 0.862, (x, z, a, i) => k.box(0.12, 0.055, 0.012, x, 0.075, z, i % 2 ? '#e9dfc8' : '#3b6c82', { ry: -a + Math.PI / 2, tex: 'plain' }));
    k.cyl(0.05, 0.05, 1.3, 0, 0.15, 0, C.wood, 10);
  },

  spheres(k) {
    k.box(2.86, 0.05, 2.86, 0, 0, 0, C.limeDark, { tex: 'paving' }).cyl(1.3, 1.33, 0.09, 0, 0.05, 0, C.marble, 36).cyl(1.06, 1.09, 0.09, 0, 0.14, 0, C.marble, 36);
    // The twelve signs, inlaid in the steps.
    around(12, 1.19, (x, z, a, i) => k.cyl(0.055, 0.055, 0.012, x, 0.138, z, i % 2 ? '#2c4f8a' : C.gold, 14, i % 2 ? { tex: 'plain', rough: 0.3 } : METAL).box(0.02, 0.014, 0.1, Math.cos(a + TAU / 24) * 1.19, 0.138, Math.sin(a + TAU / 24) * 1.19, C.gold, { ry: -a - TAU / 24 + Math.PI / 2, ...METAL }));
    k.ring(1.0, 0.016, 0, 0.23, 0, C.gold, METAL).cyl(0.34, 0.42, 0.1, 0, 0.23, 0, '#2f3f63', 24, { tex: 'plain', rough: 0.3 }).cyl(0.2, 0.3, 0.12, 0, 0.33, 0, C.marble, 20, PLAIN).cyl(0.08, 0.16, 0.16, 0, 0.45, 0, C.gold, 14, METAL);
    // Four bearers hold the outer ring.
    around(4, 0.62, (x, z, a) => {
      k.box(0.17, 0.12, 0.17, x, 0.23, z, C.marble, { ry: -a, tex: 'plain' });
      limb(k, [x, 0.35, z], [x * 0.98, 0.5, z * 0.98], 0.05, 0.035, C.gold, METAL); limb(k, [x * 0.98, 0.5, z * 0.98], [x * 0.78, 0.66, z * 0.78], 0.035, 0.03, C.gold, METAL); k.ball(0.05, x * 0.98, 0.5, z * 0.98, C.gold, 1, METAL);
    }, Math.PI / 4);
    around(4, 1.24 * Math.SQRT2, (x, z) => {
      k.box(0.2, 0.22, 0.2, x * 0.92, 0.05, z * 0.92, C.marble, PLAIN).box(0.25, 0.035, 0.25, x * 0.92, 0.27, z * 0.92, C.gold, METAL).cyl(0.02, 0.03, 0.34, x * 0.92, 0.3, z * 0.92, C.gold, 8, METAL);
      k.ball(0.075, x * 0.92, 0.7, z * 0.92, '#ffe0a0', 1, GLOW).ring(0.078, 0.01, x * 0.92, 0.7, z * 0.92, C.gold, METAL);
    }, Math.PI / 4);
    around(4, 1.32, (x, z) => { k.box(0.34, 0.13, 0.34, x, 0.05, z, '#4f7a3a', LEAF); k.ball(0.15, x, 0.26, z, '#5e8a43', 1, LEAF); });
  },
};

const made = (seed: number, draw: (k: MeshKit) => void, lamps = false): Model => { const k = new MeshKit(seed, { lamps }); draw(k); return k.build(); };

function swan(): Model {
  return made(71, (k) => {
    k.at(0, 0, 0, 0, () => {
      k.add(new THREE.SphereGeometry(0.1, 14, 10).scale(1.55, 0.72, 0.86), '#f7f5ef', 0, 0.05, 0, { tex: 'cloth' }, 'ball', true);
      for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(0.075, 12, 8).scale(1.75, 0.75, 0.35), '#ffffff', -0.035, 0.085, s * 0.066, { tex: 'cloth', rz: 0.14 }, 'ball', true);
      k.cone(0.035, 0.1, -0.17, 0.045, 0, '#ffffff', 7, { rz: 1.15, tex: 'cloth' });
      const neck: V3[] = [[0.11, 0.07, 0], [0.165, 0.14, 0], [0.15, 0.22, 0], [0.135, 0.28, 0], [0.165, 0.33, 0]];
      for (let i = 0; i < 4; i++) limb(k, neck[i], neck[i + 1], 0.034 - i * 0.004, 0.03 - i * 0.004, '#f7f5ef', { tex: 'cloth' }, 9);
      k.ball(0.032, 0.18, 0.335, 0, '#f7f5ef'); limb(k, [0.2, 0.332, 0], [0.255, 0.312, 0], 0.016, 0.008, '#d9762b'); k.ball(0.012, 0.203, 0.344, 0, '#2b2622');
    }, 0.92);
  });
}

function envelope(): Model {
  return made(72, (k) => {
    // The basket hangs a little above the deck.
    k.box(0.3, 0.2, 0.3, 0, 0.16, 0, '#a77b47', { tex: 'thatch' }).box(0.34, 0.035, 0.34, 0, 0.35, 0, C.wood);
    for (const s of [-1, 1]) for (const t of [-1, 1]) limb(k, [s * 0.15, 0.38, t * 0.15], [s * 0.13, 0.86, t * 0.13], 0.007, 0.007, C.hide, PLAIN, 4);
    k.cyl(0.05, 0.05, 0.06, 0, 0.6, 0, C.bronze, 10, METAL).cone(0.04, 0.13, 0, 0.66, 0, '#ffb03b', 7, GLOW);
    const n = 16, profile: [number, number][] = Array.from({ length: 15 }, (_, i) => { const t = i / 14, a = t * Math.PI; return [Math.max(0.002, t < 0.42 ? 0.17 + Math.sin((t / 0.42) * Math.PI / 2) ** 1.15 * 0.47 : Math.max(0, Math.cos(((t - 0.42) / 0.58) * Math.PI / 2)) ** 0.72 * 0.64), t * 1.42 + Math.sin(a) * 0.02]; });
    for (let i = 0; i < n; i++) slice(k, profile, n, i, ['#b23a36', '#f0e4c9', '#2f6690', '#f0e4c9'][i % 4], 0.84);
    // A painted belt with gold studs, and a crown on top.
    k.add(new THREE.CylinderGeometry(0.648, 0.64, 0.13, 32, 1, true), '#d9a13a', 0, 1.42, 0, { tex: 'cloth' }, 'box', true);
    around(16, 0.65, (x, z, _a, i) => k.ball(0.022, x, 1.42, z, i % 2 ? '#b23a36' : '#f0e4c9', 1, PLAIN));
    k.cyl(0.18, 0.17, 0.05, 0, 0.82, 0, '#d9a13a', 16, { tex: 'cloth' }).cyl(0.09, 0.12, 0.03, 0, 2.25, 0, '#d9a13a', 14, { tex: 'cloth' });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; limb(k, [Math.cos(a) * 0.13, 0.86, Math.sin(a) * 0.13], [Math.cos(a) * 0.6, 1.26, Math.sin(a) * 0.6], 0.005, 0.005, C.hide, PLAIN, 3); }
  });
}

function horse(k: MeshKit, coat: string, mane: string, saddle: string, leap: number): void {
  k.add(new THREE.SphereGeometry(0.072, 12, 9).scale(1.75, 0.95, 0.8), coat, 0, 0.0, 0, { tex: 'plain', rough: 0.35 }, 'ball', true);
  const gloss: Opts = { tex: 'plain', rough: 0.35 };
  limb(k, [0.08, 0.03, 0], [0.155, 0.135, 0], 0.045, 0.03, coat, gloss); limb(k, [0.15, 0.14, 0], [0.235, 0.105, 0], 0.03, 0.017, coat, gloss);
  for (const s of [-1, 1]) {
    k.cone(0.01, 0.035, 0.145, 0.16, s * 0.016, coat, 5, gloss);
    limb(k, [0.09, -0.03, s * 0.035], [0.165, -0.05 - leap * 0.02, s * 0.038], 0.02, 0.013, coat, gloss); limb(k, [0.165, -0.05 - leap * 0.02, s * 0.038], [0.15, -0.125, s * 0.038], 0.013, 0.011, coat, gloss);
    limb(k, [-0.09, -0.03, s * 0.035], [-0.13, -0.09, s * 0.04], 0.024, 0.014, coat, gloss); limb(k, [-0.13, -0.09, s * 0.04], [-0.2, -0.115, s * 0.04], 0.013, 0.011, coat, gloss);
  }
  for (let i = 0; i < 4; i++) k.ball(0.021, 0.075 + i * 0.022, 0.085 + i * 0.03, 0, mane, 1, { tex: 'thatch' });
  limb(k, [-0.12, 0.02, 0], [-0.2, -0.045, 0], 0.024, 0.008, mane, { tex: 'thatch' });
  k.add(new THREE.CylinderGeometry(0.071, 0.071, 0.085, 12, 1, true, -1.3, 2.6).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), saddle, 0, 0.002, 0, { tex: 'cloth' }, 'box', true);
  k.box(0.07, 0.018, 0.06, 0, 0.066, 0, C.gold, METAL);
}

function carouselTop(): Model {
  return made(73, (k) => {
    k.cyl(0.17, 0.17, 0.7, 0, 0.17, 0, '#e9dfc8', 12, { flat: true, tex: 'plain' });
    around(6, 0.168, (x, z, a, i) => k.box(0.09, 0.46, 0.012, x, 0.27, z, ['#b23a36', '#3b6c82', '#d9a13a'][i % 3], { ry: -a + Math.PI / 2, tex: 'plain' }).ball(0.02, x * 1.04, 0.8, z * 1.04, '#ffe0a0', 1, GLOW));
    const coats = [['#f4efe4', '#c59a5a', '#b23a36'], ['#7a4a30', '#2d211b', '#3b6c82'], ['#d9cbb6', '#8a6a4a', '#5c7a45'], ['#43372f', '#e6dcc8', '#d9a13a'], ['#f4efe4', '#5a4a40', '#6d3a86'], ['#b87b4b', '#f0e4cc', '#b23a36']];
    coats.forEach(([coat, mane, saddle], i) => {
      const a = (i / 6) * TAU, x = Math.cos(a) * 0.6, z = Math.sin(a) * 0.6, y = 0.42 + (i % 2) * 0.1;
      k.cyl(0.013, 0.013, 0.86, x, 0.16, z, C.gold, 7, METAL);
      k.at(x, y, z, -a + Math.PI / 2, () => horse(k, coat, mane, saddle, i % 2), 1.18);
    });
    // Striped canvas, a scalloped edge with lamps, a flag.
    const n = 24;
    for (let i = 0; i < n; i++) {
      slice(k, [[0.88, 0], [0.62, 0.13], [0.3, 0.34], [0.03, 0.62]], n, i, i % 2 ? '#f0e4c9' : '#b23a36', 1.02);
      slice(k, [[0.885, -0.13], [0.89, 0]], n, i, i % 2 ? '#b23a36' : '#f0e4c9', 1.02);
      const a = ((i + 0.5) / n) * TAU;
      k.cyl(0.055, 0.055, 0.014, Math.sin(a) * 0.88, 0.882, Math.cos(a) * 0.88, i % 2 ? '#b23a36' : '#f0e4c9', 10, { rx: Math.PI / 2, ry: a, tex: 'cloth' });
      if (i % 2) k.ball(0.021, Math.sin(a) * 0.905, 1.02, Math.cos(a) * 0.905, '#ffe0a0', 1, GLOW);
    }
    k.cyl(0.86, 0.86, 0.02, 0, 0.99, 0, '#caa36a', 24, { tex: 'planks' }).ring(0.888, 0.018, 0, 1.03, 0, C.gold, METAL);
    k.cyl(0.012, 0.012, 0.26, 0, 1.62, 0, C.gold, 6, METAL).ball(0.04, 0, 1.66, 0, C.gold, 1, METAL).box(0.17, 0.09, 0.01, 0.09, 1.78, 0, '#3b6c82', { tex: 'cloth' });
  });
}

/** One ring of the heavens, standing upright, with a body riding on it. */
function ring(r: number, thick: number, draw: (k: MeshKit) => void): Model {
  return made(74, (k) => {
    k.add(new THREE.TorusGeometry(r, thick, 8, 56), C.gold, 0, 0, 0, METAL, 'box', true);
    k.add(new THREE.CylinderGeometry(r - thick * 0.4, r - thick * 0.4, thick * 2.4, 56, 1, true).rotateX(Math.PI / 2), '#c98f2c', 0, 0, 0, METAL, 'box', true);
    draw(k);
  });
}

export interface Mover {
  parts: () => Model[];
  /** Puts every part where it belongs at a time in seconds. */
  move: (parts: THREE.Object3D[], time: number) => void;
}

/** The parts of ornaments that never stand still. */
export const MOVERS: Record<string, Mover> = {
  pond: {
    parts: () => { const s = swan(); return [s, s]; },
    move: (parts, t) => parts.forEach((p, i) => {
      const a = -t * 0.11 + i * 2.5, r = i ? 0.3 : 0.42, wander = Math.sin(t * 0.23 + i * 2) * 0.06;
      p.position.set(Math.cos(a) * (r + wander), 0.035 + Math.sin(t * 1.4 + i * 2) * 0.004, Math.sin(a) * (r + wander) * 0.86);
      p.rotation.y = -a + Math.PI / 2;
    }),
  },
  balloon: {
    parts: () => [envelope()],
    move: ([p], t) => { p.position.set(Math.sin(t * 0.5) * 0.03, 0.12 + Math.sin(t * 0.8) * 0.055, Math.cos(t * 0.37) * 0.03); p.rotation.set(Math.sin(t * 0.6) * 0.025, Math.sin(t * 0.21) * 0.25, Math.cos(t * 0.47) * 0.025); },
  },
  carousel: { parts: () => [carouselTop()], move: ([p], t) => { p.rotation.y = -t * 0.38; } },
  spheres: {
    parts: () => [
      made(75, (k) => {
        k.ball(0.3, 0, 0, 0, '#2c5f94', 1, { tex: 'plain', rough: 0.25 });
        for (const [a, b, r] of [[0.3, 0.3, 0.13], [0.9, 0.05, 0.11], [2.2, 0.5, 0.12], [2.7, -0.2, 0.1], [4.0, 0.2, 0.14], [4.6, -0.4, 0.09], [5.4, 0.7, 0.08], [1.5, 0.9, 0.1]]) k.at(Math.cos(a) * Math.cos(b) * 0.205, Math.sin(b) * 0.205, Math.sin(a) * Math.cos(b) * 0.205, 0, () => k.ball(r, 0, 0, 0, '#c9a049', 1, { slot: 'metal' }));
        k.cyl(0.014, 0.014, 2.1, 0, -1.05, 0, C.gold, 8, METAL);
      }),
      ring(1.04, 0.038, (k) => around(24, 1.075, (x, y, a, i) => k.box(i % 6 ? 0.03 : 0.07, 0.016, 0.03, x, y - 0.008, 0, C.gold, { rz: a, ...METAL }))),
      ring(0.88, 0.028, (k) => { k.ball(0.1, 0.88, 0, 0, '#ffd98a', 1, GLOW); around(10, 0.88, (x, y, a) => k.cone(0.02, 0.09, 0.88 + x * 0.15, y * 0.15 - 0.045, 0, C.gold, 5, { rz: a - Math.PI / 2, ...METAL })); }),
      ring(0.7, 0.022, (k) => k.ball(0.065, -0.7, 0, 0, '#e7ecf4', 1, METAL)),
      ring(0.53, 0.018, (k) => k.ball(0.045, 0, 0.53, 0, '#c4573c', 1, { tex: 'plain', rough: 0.3 })),
    ],
    move: ([globe, outer, sun, moon, star], t) => {
      for (const p of [globe, outer, sun, moon, star]) p.position.y = 1.56;
      globe.rotation.set(0, t * 0.16, 0.41, 'ZYX');
      outer.rotation.set(0, Math.PI / 4 + 0.35, 0);
      sun.rotation.set(1.15, 0.2, t * 0.21, 'YXZ');
      moon.rotation.set(t * 0.26, t * 0.17 + 1, 0.4, 'YXZ');
      star.rotation.set(0.5 - t * 0.33, 2.1, t * 0.4, 'YXZ');
    },
  },
};

const still = new Map<string, Model[]>();
/** The moving parts of a building, drawn once and shared by every one of its kind. */
export function moversOf(id: string): Model[] {
  let parts = still.get(id);
  if (!parts) still.set(id, (parts = MOVERS[id]?.parts() ?? []));
  return parts;
}
