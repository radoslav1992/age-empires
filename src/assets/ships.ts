import * as THREE from 'three';
import type { Era } from '../game/types';
import { MeshKit, type Model, type Opts } from './MeshKit';
import { C, barrel, crate } from './parts';
import { limb, type V3 } from './people';

/** Ships are built from the keel up. This is how far the waterline lies above it. */
export const DRAUGHT = 0.2;

interface Hull { long: number; beam: number; deck: number; /** How far bow and stern rise above the deck amidships. */ bow: number; stern: number; /** Fullness of the ends: higher is blunter. */ full: number; color: string; trim: string; deckColor?: string }

/** Everything that depends on where along the ship you stand: `t` runs from the stern, 0, to the bow, 1. */
const lines = (h: Hull) => ({
  x: (t: number) => (t - 0.5) * h.long,
  half: (t: number) => (h.beam / 2) * Math.min(1, Math.max(0.02, (1 - Math.abs(t * 2 - 1) ** (h.full * (t < 0.5 ? 1.5 : 1))) ** 0.6)),
  top: (t: number) => h.deck + (t > 0.5 ? h.bow * (t * 2 - 1) ** 2.6 : h.stern * (1 - t * 2) ** 2.2),
  keel: (t: number) => 0.24 * Math.abs(t * 2 - 1) ** 3.4,
});

const WOOD: Opts = { tex: 'wood' };

/** A planked hull with a deck, a rail along the edge and wales along the sides. */
function hull(k: MeshKit, h: Hull): ReturnType<typeof lines> {
  const at = lines(h), n = 18, m = 6, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const t = i / n, a = (j / m) * Math.PI, top = at.top(t);
    pos.push(at.x(t), top - (top - at.keel(t)) * Math.sin(a) ** 0.7, at.half(t) * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.62);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a = i * (m + 1) + j, b = a + m + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  k.add(g, h.color, 0, 0, 0, { tex: 'planks' }, 'box', true);
  const deck: number[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n].map((t) => [at.x(t), at.top(t) - 0.05, at.half(t) * 0.96]);
    deck.push(a[0], a[1], -a[2], a[0], a[1], a[2], b[0], b[1], b[2], a[0], a[1], -a[2], b[0], b[1], b[2], b[0], b[1], -b[2]);
  }
  const d = new THREE.BufferGeometry();
  d.setAttribute('position', new THREE.Float32BufferAttribute(deck, 3));
  k.add(d, h.deckColor ?? C.woodLight, 0, 0, 0, { tex: 'planks' });
  const rail = (drop: number, r: number, color: string) => {
    for (const s of [-1, 1]) for (let i = 0; i < 12; i++) {
      const [a, b] = [i / 12, (i + 1) / 12].map((t): V3 => [at.x(t), at.top(t) - drop, s * at.half(t) * (drop ? 1.005 : 1)]);
      limb(k, a, b, r, r, color, WOOD, 4);
    }
  };
  const thick = Math.min(0.02, h.beam * 0.034);
  rail(0, thick, h.trim);
  rail(0.11, thick * 0.65, h.trim);
  return at;
}

/** Cloth filled by the wind, seen from both sides. `corners` go bottom left, bottom right, top right, top left; it bellies towards +x. */
function sail(k: MeshKit, corners: [V3, V3, V3, V3], belly: number, colors: string[]): void {
  const [a, b, c, d] = corners.map((p) => new THREE.Vector3(...p)), rows = 5;
  const point = (u: number, v: number) => {
    const p = a.clone().lerp(b, u).lerp(d.clone().lerp(c, u), v);
    p.x += belly * Math.sin(Math.PI * Math.min(1, u)) ** 0.8 * Math.sin(Math.PI * (0.12 + v * 0.88)) ** 0.8;
    return p;
  };
  colors.forEach((color, i) => {
    const pos: number[] = [], u0 = i / colors.length, u1 = (i + 1) / colors.length;
    for (let r = 0; r < rows; r++) {
      const [p, q, s, t] = [point(u0, r / rows), point(u1, r / rows), point(u1, (r + 1) / rows), point(u0, (r + 1) / rows)];
      for (const v of [p, q, s, p, s, t, p, s, q, p, t, s]) pos.push(v.x, v.y, v.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    k.add(g, color, 0, 0, 0, { tex: 'cloth' });
  });
}

/** A yard across the ship with its square sail set, or rolled up beneath it. */
function squareSail(k: MeshKit, x: number, top: number, foot: number, wide: number, colors: string[], set: boolean): void {
  limb(k, [x + 0.03, top, -wide / 2 - 0.05], [x + 0.03, top, wide / 2 + 0.05], 0.018, 0.018, C.wood, WOOD);
  if (set) sail(k, [[x + 0.05, foot, wide / 2], [x + 0.05, foot, -wide / 2], [x + 0.04, top, -wide * 0.45], [x + 0.04, top, wide * 0.45]], wide * 0.24, colors);
  else for (let i = 0; i < 6; i++) limb(k, [x + 0.035, top - 0.035, (i / 6 - 0.5) * wide * 0.92], [x + 0.035, top - 0.035, ((i + 1) / 6 - 0.5) * wide * 0.92], 0.034 + (i % 2) * 0.008, 0.034 + ((i + 1) % 2) * 0.008, colors[Math.min(colors.length - 1, Math.floor((i / 6) * colors.length))], { tex: 'cloth' }, 5);
}

function mast(k: MeshKit, x: number, y: number, h: number, r = 0.032): void { k.cyl(r * 0.55, r, h, x, y, 0, C.wood, 7, { tex: 'wood' }); }
const stay = (k: MeshKit, a: V3, b: V3) => limb(k, a, b, 0.007, 0.007, '#574a3a', WOOD, 3);
/** Rope ladders from the masthead to both sides. */
function shrouds(k: MeshKit, x: number, y: number, top: number, half: number): void {
  for (const s of [-1, 1]) for (const o of [-0.1, 0, 0.1]) stay(k, [x + o, y, s * half], [x, top, 0]);
}
function pennant(k: MeshKit, x: number, y: number, color: string): void {
  for (let i = 0; i < 3; i++) k.box(0.13, 0.075 - i * 0.018, 0.008, x + 0.07 + i * 0.12, y + i * 0.004, [0.01, 0.012, -0.008][i], color, { ry: [0.2, -0.22, 0.24][i], tex: 'cloth' });
}

/** A galley with a painted eye, a bronze ram and a curling sternpost. */
function galley(k: MeshKit, set: boolean): void {
  const at = hull(k, { long: 2.3, beam: 0.52, deck: 0.42, bow: 0.12, stern: 0.3, full: 2.6, color: '#8a5a38', trim: '#a9623f' });
  limb(k, [1.08, 0.2, 0], [1.42, 0.17, 0], 0.05, 0.018, C.bronze, { slot: 'metal' });
  const curl: V3[] = [[-1.12, 0.7, 0], [-1.24, 0.9, 0], [-1.18, 1.08, 0], [-1.02, 1.12, 0], [-0.96, 1.02, 0]];
  for (let i = 0; i < 4; i++) limb(k, curl[i], curl[i + 1], 0.04 - i * 0.006, 0.034 - i * 0.006, '#a9623f', WOOD);
  limb(k, [1.08, 0.5, 0], [1.2, 0.74, 0], 0.036, 0.022, '#a9623f', WOOD);
  for (const s of [-1, 1]) {
    const z = s * (at.half(0.9) + 0.008);
    k.cyl(0.045, 0.045, 0.012, at.x(0.9), 0.36, z, '#efe6d0', 12, { rx: Math.PI / 2, tex: 'plain' }).cyl(0.02, 0.02, 0.018, at.x(0.9), 0.36, z, '#26343a', 10, { rx: Math.PI / 2, tex: 'plain' });
    for (let i = 0; i < 8; i++) {
      const t = 0.24 + i * 0.068, x = at.x(t), side = at.half(t);
      limb(k, [x + 0.03, 0.43, s * (side - 0.1)], [x - 0.12, 0.14, s * (side + 0.42)], 0.009, 0.009, C.woodLight, WOOD, 4);
      k.box(0.09, 0.015, 0.028, x - 0.12, 0.125, s * (side + 0.43), C.woodLight, { tex: 'plain' });
      if (i % 2 === 0) k.cyl(0.055, 0.055, 0.014, x + 0.03, 0.4, s * (side + 0.012), ['#9c3a30', '#dca63c', '#3b6c82', '#9c3a30'][i / 2], 12, { rx: Math.PI / 2, tex: 'plain' });
    }
  }
  k.box(0.3, 0.17, 0.3, -0.82, 0.46, 0, '#b59a6c', { tex: 'planks' }).box(0.36, 0.02, 0.36, -0.82, 0.64, 0, C.red, { tex: 'cloth' });
  mast(k, 0.08, 0.36, 1.5);
  squareSail(k, 0.08, 1.62, 0.78, 1.16, ['#ead9b2', '#b5623a', '#ead9b2', '#b5623a', '#ead9b2'], set);
  shrouds(k, 0.02, 0.44, 1.7, 0.22);
  stay(k, [0.08, 1.84, 0], [1.14, 0.62, 0]); stay(k, [0.08, 1.84, 0], [-1.0, 0.84, 0]);
  pennant(k, 0.08, 1.8, C.red);
  crate(k, 0.5, 0, 0.13, 0.2, 0.37);
}

/** A high-sided cog with fighting castles at both ends. */
function cog(k: MeshKit, set: boolean): void {
  const at = hull(k, { long: 2.2, beam: 0.84, deck: 0.6, bow: 0.2, stern: 0.18, full: 3.2, color: '#765036', trim: C.woodDark });
  limb(k, [1.02, 0.18, 0], [1.24, 0.96, 0], 0.04, 0.03, C.woodDark, WOOD);
  limb(k, [-1.02, 0.18, 0], [-1.14, 0.86, 0], 0.04, 0.034, C.woodDark, WOOD);
  k.box(0.13, 0.5, 0.05, -1.16, 0.12, 0, C.wood, { tex: 'planks' });
  const castle = (x: number, y: number, w: number, d: number) => {
    k.box(w, 0.05, d, x, y, 0, C.wood, { tex: 'planks' });
    for (const s of [-1, 1]) {
      k.box(w, 0.12, 0.03, x, y + 0.04, s * (d / 2), '#8a6444', { tex: 'planks' }).box(0.03, 0.12, d, x + s * (w / 2), y + 0.04, 0, '#8a6444', { tex: 'planks' });
      for (let i = 0; i < 4; i++) k.box(w / 6, 0.07, 0.034, x - w / 2 + (w * (i + 0.5)) / 4, y + 0.16, s * (d / 2), '#8a6444', { tex: 'planks' });
      for (const o of [-1, 1]) k.cyl(0.02, 0.024, 0.2, x + (o * w) / 2.3, y - 0.18, s * (d / 2 - 0.03), C.woodDark, 5);
    }
  };
  castle(-0.8, 0.84, 0.5, 0.6);
  castle(0.88, 0.94, 0.34, 0.42);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const t = 0.3 + i * 0.1;
    k.box(0.085, 0.11, 0.014, at.x(t), 0.47, s * (at.half(t) + 0.012), ['#a5362c', '#e8dec7', '#3b6c82'][i % 3], { tex: 'plain' });
  }
  mast(k, 0.02, 0.5, 1.72, 0.044);
  squareSail(k, 0.02, 1.96, 0.96, 1.36, ['#a5362c', '#ece2cc', '#a5362c', '#ece2cc', '#a5362c'], set);
  k.cyl(0.11, 0.08, 0.13, 0.02, 2.03, 0, C.wood, 9, { tex: 'planks' });
  shrouds(k, -0.06, 0.62, 1.98, 0.38);
  stay(k, [0.02, 2.1, 0], [1.24, 0.98, 0]); stay(k, [0.02, 2.1, 0], [-1.06, 1.0, 0]);
  pennant(k, 0.02, 2.24, C.red);
  k.at(0, 0.55, 0, 0, () => { barrel(k, 0.4, -0.16); crate(k, -0.34, 0.12, 0.16); });
}

/** A three-master with a carved stern, lit cabin windows and guns behind lids. */
function galleon(k: MeshKit, set: boolean): void {
  const at = hull(k, { long: 2.6, beam: 0.8, deck: 0.62, bow: 0.16, stern: 0.4, full: 3, color: '#7a5034', trim: C.gold });
  // Decks step up towards the stern.
  k.box(0.72, 0.16, 0.6, -0.9, 0.66, 0, '#845a3a', { tex: 'planks' }).box(0.42, 0.17, 0.54, -1.05, 0.82, 0, '#845a3a', { tex: 'planks' });
  const deck = (w: number, d: number, x: number, y: number) => k.box(w, 0.02, d, x, y, 0, C.gold, { tex: 'plain' }).box(w - 0.045, 0.02, d - 0.045, x, y + 0.004, 0, C.woodLight, { tex: 'planks' });
  deck(0.74, 0.62, -0.9, 0.815); deck(0.45, 0.57, -1.05, 0.985);
  k.box(0.36, 0.13, 0.4, 0.86, 0.68, 0, '#845a3a', { tex: 'planks' });
  deck(0.38, 0.42, 0.86, 0.81);
  for (const z of [-0.17, 0, 0.17]) k.box(0.02, 0.1, 0.09, -1.27, 0.84, z, C.window, { slot: 'glow' });
  for (const s of [-1, 1]) {
    for (const x of [-1.12, -0.95]) k.box(0.08, 0.08, 0.012, x, 0.86, s * 0.275, C.window, { slot: 'glow' });
    for (let i = 0; i < 6; i++) {
      const t = 0.24 + i * 0.1, z = s * (at.half(t) + 0.006);
      k.box(0.075, 0.07, 0.014, at.x(t), 0.4, z, '#2a1d14', { tex: 'plain' }).box(0.08, 0.012, 0.06, at.x(t), 0.475, z + s * 0.022, C.red, { tex: 'plain' });
      limb(k, [at.x(t), 0.433, z - s * 0.02], [at.x(t), 0.436, z + s * 0.045], 0.017, 0.014, C.iron, { slot: 'metal' });
    }
  }
  k.cyl(0.03, 0.03, 0.06, -1.3, 1.02, 0, C.iron, 7, { slot: 'metal' }).box(0.055, 0.07, 0.055, -1.3, 1.08, 0, C.window, { slot: 'glow' });
  limb(k, [1.16, 0.74, 0], [1.68, 1.02, 0], 0.03, 0.014, C.wood, WOOD);
  k.ball(0.045, 1.3, 0.72, 0, C.gold, 1, { slot: 'metal' });
  const cream = ['#ece3cd', '#e4d8bd', '#ece3cd'];
  mast(k, 0.02, 0.56, 1.96, 0.042); mast(k, 0.72, 0.6, 1.62, 0.036); mast(k, -0.72, 0.8, 1.2, 0.028);
  squareSail(k, 0.02, 1.6, 0.92, 1.2, cream, set); squareSail(k, 0.02, 2.22, 1.7, 0.86, cream, set);
  squareSail(k, 0.72, 1.42, 0.92, 1.02, cream, set); squareSail(k, 0.72, 1.96, 1.52, 0.72, cream, set);
  limb(k, [-0.42, 1.0, 0], [-1.06, 1.86, 0], 0.016, 0.012, C.wood, WOOD);
  if (set) sail(k, [[-1.16, 1.12, 0.03], [-0.46, 1.04, 0], [-0.74, 1.42, 0], [-1.04, 1.82, 0]], 0.02, cream);
  for (const [x, y, half] of [[-0.04, 2.0, 0.36], [0.66, 1.8, 0.32], [-0.78, 1.7, 0.27]]) shrouds(k, x, 0.7, y, half);
  stay(k, [0.02, 2.5, 0], [0.72, 2.18, 0]); stay(k, [0.72, 2.18, 0], [1.66, 1.02, 0]); stay(k, [-0.72, 1.96, 0], [0.02, 2.4, 0]);
  pennant(k, 0.02, 2.46, C.velvet); pennant(k, 0.72, 2.14, C.gold); pennant(k, -0.72, 1.92, C.velvet);
}

/** What light and dark cloth, and the pennants, become under sails for diamonds. */
const CLOTH: Record<string, [light: string, dark: string, flag: string]> = {
  bluesails: ['#eee8da', '#2f6690', '#2f6690'], blacksails: ['#33343a', '#26272c', '#b23a2e'], royalsails: ['#6d3a86', '#d8a53c', '#d8a53c'],
};
const dyed = (sails: string): Record<string, string> => {
  const [light, dark, flag] = CLOTH[sails] ?? [];
  if (!light) return {};
  return Object.fromEntries([...['#ead9b2', '#ece2cc', '#ece3cd', '#d9b483'].map((c) => [c, light]), ...['#b5623a', '#a5362c', '#e4d8bd', '#cfa673'].map((c) => [c, dark]), [C.red, flag], [C.velvet, flag]]);
};

const cache = new Map<string, Model>();
function made(key: string, seed: number, sails: string, draw: (k: MeshKit) => void): Model {
  key += `:${sails}`;
  let m = cache.get(key);
  if (!m) { const k = new MeshKit(seed, { dye: dyed(sails) }); draw(k); cache.set(key, (m = k.build())); }
  return m;
}

/** The big ship of an age, bow towards +x. */
export const shipModel = (era: Era, set: boolean, sails: string): Model => made(`${era}:${set}`, 91 + era, sails, (k) => [galley, galley, cog, galleon][era](k, set));

/** A fishing boat, under sail or with its mast down. */
export const boatModel = (set: boolean, sails: string): Model => made(`boat:${set}`, 97, sails, (k) => {
  hull(k, { long: 0.92, beam: 0.34, deck: 0.31, bow: 0.1, stern: 0.05, full: 2.2, color: '#5f7f86', trim: '#e2d6bd' });
  for (const x of [-0.2, 0.12]) k.box(0.07, 0.02, 0.3, x, 0.28, 0, C.woodLight, { tex: 'planks' });
  if (!set) { limb(k, [-0.3, 0.31, 0.05], [0.42, 0.33, 0.12], 0.009, 0.009, C.woodLight, WOOD); return; }
  mast(k, 0.08, 0.24, 0.78, 0.016);
  limb(k, [0.3, 0.46, 0], [-0.22, 1.02, 0], 0.01, 0.007, C.wood, WOOD);
  sail(k, [[-0.34, 0.42, 0.05], [0.28, 0.46, 0], [0.06, 0.72, 0], [-0.2, 0.98, 0]], 0.02, ['#d9b483', '#cfa673']);
  limb(k, [-0.26, 0.29, 0], [-0.26, 0.46, 0], 0.045, 0.035, '#8a5a3c', { tex: 'cloth' });
  k.ball(0.032, -0.26, 0.5, 0, '#c99b74').cone(0.06, 0.04, -0.26, 0.515, 0, C.thatch, 8);
});
