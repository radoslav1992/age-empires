import * as THREE from 'three';
import type { Builder } from './buildings';
import { bush, cypress } from './foliage';
import type { MeshKit, Opts } from './MeshKit';
import { C, barrel, crate, doorAt, onWall, pot, sack, windowAt } from './parts';

const TAU = Math.PI * 2;
const GOLD: Opts = { slot: 'metal' };
/** The first five levels build a wonder up. After that it gains less height and more finery. */
const grow = (level: number) => Math.min(level, 5) + Math.max(0, level - 5) * 0.4;

const turned = (k: MeshKit, profile: [number, number][], color: string, o: Opts & { from?: number; span?: number } = {}) =>
  k.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 36, o.from ?? 0, o.span ?? TAU), color, 0, 0, 0, o, 'lathe');

function column(k: MeshKit, x: number, y: number, z: number, h: number, r = 0.05): void {
  k.box(r * 3, 0.035, r * 3, x, y, z, C.marble, { tex: 'plain' }).cyl(r * 0.82, r, h - 0.08, x, y + 0.035, z, C.marble, 10, { tex: 'plain' }).box(r * 2.9, 0.045, r * 2.9, x, y + h - 0.045, z, C.marble, { tex: 'plain' });
}

/** A robed figure on a plinth. */
function statue(k: MeshKit, x: number, y: number, z: number, s: number, color: string, arm = 1): void {
  k.at(x, y, z, Math.PI / 4, () => {
    k.box(0.24, 0.2, 0.24, 0, 0, 0, C.stoneLight, { tex: 'ashlar' }).box(0.28, 0.03, 0.28, 0, 0.2, 0, C.marble, { tex: 'plain' });
    k.cyl(0.055, 0.1, 0.3, 0, 0.23, 0, color, 9, GOLD).cyl(0.045, 0.075, 0.1, 0, 0.5, 0, color, 9, GOLD).ball(0.05, 0, 0.66, 0, color, 1, GOLD);
    k.cyl(0.018, 0.022, 0.2, arm * 0.09, 0.52, 0.02, color, 6, { ...GOLD, rz: -arm * 0.7 }).cyl(0.018, 0.022, 0.16, -arm * 0.07, 0.4, 0.05, color, 6, { ...GOLD, rz: arm * 0.5 });
  }, s);
}

function brazier(k: MeshKit, x: number, y: number, z: number, s = 1): void {
  k.cyl(0.025 * s, 0.05 * s, 0.18 * s, x, y, z, C.bronze, 7, GOLD).cyl(0.09 * s, 0.035 * s, 0.07 * s, x, y + 0.18 * s, z, C.bronze, 9, GOLD).cone(0.06 * s, 0.19 * s, x, y + 0.24 * s, z, '#ffa032', 6, { slot: 'glow' });
}

function pennant(k: MeshKit, x: number, y: number, z: number, h: number, color: string): void {
  k.cyl(0.009, 0.013, h, x, y, z, C.woodDark, 5).box(0.2, 0.11, 0.01, x + 0.1, y + h - 0.12, z, color, { ry: 0.25, tex: 'cloth' }).ball(0.018, x, y + h, z, C.gold, 1, GOLD);
}

/** The city's Great Wonders. Every level changes the look, so progress shows from across the valley. */
export const WONDERS: Record<string, Builder> = {
  obelisk(k, reached) {
    const level = grow(reached);
    // Each level adds a tier, a taller shaft and more gilding.
    k.box(2.88, 0.08, 2.88, 0, 0, 0, C.limeDark, { tex: 'paving' });
    const tiers = Math.floor(2 + Math.min(level, 3));
    let y = 0.08;
    for (let i = 0; i < tiers; i++) {
      const w = 2.5 - i * 0.36;
      k.box(w, 0.2, w, 0, y, 0, i % 2 ? C.marble : '#cdbf9d', { tex: 'ashlar' }).box(w + 0.05, 0.03, w + 0.05, 0, y + 0.175, 0, C.marble, { tex: 'plain' });
      k.box(w + 0.02, 0.035, w + 0.02, 0, y + 0.1, 0, i % 2 ? C.bronze : C.blue, { slot: i % 2 ? 'metal' : 'matte' });
      y += 0.2;
    }
    const steps = tiers * 3;
    for (let i = 0; i < steps; i++) { const h = ((i + 1) / steps) * tiers * 0.2, out = 1.42 - (i / steps) * (0.18 * tiers + 0.02); k.box(0.5, h, 0.07, 0, 0.08, out, C.marble, { tex: 'plain' }); }
    for (const s of [-1, 1]) k.box(0.07, 0.16 * tiers, 0.36, s * 0.3, 0.08, 1.24 - tiers * 0.05, C.limeDark);
    const h = 1.1 + level * 0.28, base = 0.34 + level * 0.02;
    k.box(base * 1.9, 0.1, base * 1.9, 0, y, 0, C.stoneLight, { tex: 'ashlar' }).box(base * 1.7, 0.08, base * 1.7, 0, y + 0.1, 0, C.marble, { tex: 'plain' });
    y += 0.18;
    k.hip(base * 1.45, base * 1.45, h, 0, y, 0, '#d8c8a2', 0.68, { tex: 'ashlar' });
    for (let i = 1; i <= Math.min(level + 1, 4); i++) { const t = i / 5.2, s = base * 1.45 * (1 - 0.32 * t) + 0.02; k.box(s, 0.05, s, 0, y + h * t, 0, C.gold, { slot: 'metal' }); }
    // Carved signs down the two faces that catch the eye.
    for (let i = 0; i < 6 + level * 2; i++) {
      const t = 0.1 + (i / (6 + level * 2)) * 0.82, o = (base * 1.45 * (1 - 0.32 * t)) / 2 + 0.002, w = 0.05 + k.rnd() * 0.07;
      k.box(w, 0.035 + k.rnd() * 0.03, 0.012, (k.rnd() - 0.5) * 0.1, y + h * t, o, '#8b7549', { tex: 'plain' }).box(0.012, 0.035 + k.rnd() * 0.03, w, o, y + h * t, (k.rnd() - 0.5) * 0.1, '#8b7549', { tex: 'plain' });
    }
    y += h;
    k.cone(base * 0.72, 0.36, 0, y, 0, C.gold, 4, { ry: Math.PI / 4, slot: 'metal' });
    k.ball(0.12 + level * 0.018, 0, y + 0.52, 0, '#ffd76a', 1, { slot: 'glow' });
    if (level >= 2) k.ring(0.28 + level * 0.025, 0.02, 0, y + 0.52, 0, C.gold, { rx: 0, ry: Math.PI / 4, slot: 'metal' });
    if (level >= 3) k.ring(0.38, 0.016, 0, y + 0.52, 0, C.gold, { slot: 'metal' });
    for (const x of [-1.22, 1.22]) for (const z of [-1.22, 1.22]) {
      const ph = 0.4 + Math.min(level, 5) * 0.1;
      k.box(0.26, 0.06, 0.26, x, 0.08, z, C.limeDark).hip(0.19, 0.19, ph, x, 0.14, z, C.marble, 0.7, { tex: 'plain' }).cone(0.1, 0.13, x, 0.14 + ph, z, C.gold, 4, { ry: Math.PI / 4, slot: 'metal' });
      if (level >= 4) k.cone(0.05, 0.16, x, 0.27 + ph, z, '#ffb03b', 5, { slot: 'glow' });
    }
    // Later levels: smaller needles between the corners, then a second halo.
    if (reached >= 7) for (const [x, z] of [[0, -1.26], [-1.26, 0], [1.26, 0]]) k.box(0.22, 0.06, 0.22, x, 0.08, z, C.limeDark).hip(0.15, 0.15, 0.62, x, 0.14, z, '#d8c8a2', 0.66, { tex: 'ashlar' }).cone(0.075, 0.12, x, 0.76, z, C.gold, 4, { ry: Math.PI / 4, slot: 'metal' });
    if (reached >= 9) for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; k.cone(0.022, 0.24, Math.cos(a) * 0.56, y + 0.4, Math.sin(a) * 0.56, C.gold, 4, { rz: -Math.cos(a) * 1.45, rx: Math.sin(a) * 1.45, slot: 'metal' }); }
  },
  library(k, level) {
    const g = grow(level), H = 0.8 + g * 0.05, y0 = 0.3;
    k.box(2.88, 0.08, 2.88, 0, 0, 0, C.limeDark, { tex: 'paving' });
    k.box(2.6, 0.11, 2.2, 0, 0.08, -0.26, C.limeDark, { tex: 'ashlar' }).box(2.44, 0.11, 2.04, 0, 0.19, -0.26, C.marble, { tex: 'ashlar' });
    for (let i = 0; i < 4; i++) k.box(1.3, 0.055 * (i + 1), 0.09, 0, 0.08, 1.16 - i * 0.09, C.marble, { tex: 'plain' });
    // Reading hall behind a porch of six columns.
    k.box(2.0, H, 1.2, 0, y0, -0.5, C.plaster).box(2.06, 0.06, 1.26, 0, y0, -0.5, C.stoneLight, { tex: 'ashlar' }).box(2.1, 0.07, 1.3, 0, y0 + H, -0.5, C.marble, { tex: 'plain' });
    if (level < 3) k.gable(2.1, 0.44, 1.3, 0, y0 + H + 0.07, -0.5, C.terra, C.plaster);
    for (let i = 0; i < 6; i++) column(k, -0.6 + i * 0.24, y0, 0.5, H - 0.08);
    k.box(1.42, 0.1, 0.62, 0, y0 + H - 0.08, 0.3, C.marble, { tex: 'plain' }).box(1.44, 0.03, 0.64, 0, y0 + H - 0.03, 0.3, level >= 6 ? C.gold : C.blue, level >= 6 ? GOLD : {});
    k.gable(0.62, 0.36, 1.42, 0, y0 + H + 0.02, 0.3, C.terra, C.marble, { ry: Math.PI / 2, over: 0.07 });
    k.cyl(0.1, 0.1, 0.03, 0, y0 + H + 0.12, 0.625, C.gold, 14, { ...GOLD, rx: Math.PI / 2 });
    doorAt(k, 0, y0, 0.105, 'z', 0.34, 0.6, C.marble, '#6d4a2e');
    for (const x of [-0.42, 0.42]) windowAt(k, x, y0 + 0.26, 0.105, 'z', 0.15, 0.32, { lit: true });
    // Tall windows light the desks from the side.
    const bays = level >= 2 ? [-0.95, -0.72] : [-0.95, -0.6, -0.25];
    for (const z of bays) onWall(k, 1.0, y0 + 0.2, z, 'x', () => { k.box(0.17, 0.42, 0.02, 0, 0, 0.004, C.glass, { rough: 0.1 }).box(0.23, 0.04, 0.05, 0, 0.42, 0.01, C.marble, { tex: 'plain' }).box(0.23, 0.03, 0.06, 0, -0.03, 0.012, C.marble, { tex: 'plain' }); for (const s of [-1, 1]) k.box(0.03, 0.42, 0.035, s * 0.1, 0, 0.01, C.marble, { tex: 'plain' }); });
    if (level >= 2) for (const s of [-1, 1]) {
      // Wings for the scroll stores.
      k.box(0.56, 0.52, 1.12, s * 0.94, y0, 0.08, C.plaster).box(0.62, 0.05, 1.18, s * 0.94, y0 + 0.52, 0.08, C.marble, { tex: 'plain' });
      k.gable(1.18, 0.27, 0.62, s * 0.94, y0 + 0.57, 0.08, C.terra, C.plaster, { ry: Math.PI / 2, over: 0.05 });
      windowAt(k, s * 0.94, y0 + 0.16, 0.645, 'z', 0.2, 0.24, { lit: true });
      if (s > 0) for (const z of [-0.24, 0.08, 0.4]) windowAt(k, 1.225, y0 + 0.16, z, 'x', 0.14, 0.22, { lit: z > 0 });
    }
    if (level >= 3) {
      // Rotunda over the main reading room.
      const r = 0.5 + g * 0.018, top = y0 + H + 0.07, drum = 0.16 + g * 0.035, gilt = level >= 8;
      k.hip(2.24, 1.42, 0.3, 0, top, -0.5, C.terra, 0.56, { tex: 'tile' }).cyl(r, r, 0.24, 0, top, -0.5, C.plaster, 20);
      k.at(0, top + 0.24, -0.5, 0, () => {
        k.cyl(r, r, drum, 0, 0, 0, C.plaster, 20).cyl(r + 0.05, r + 0.05, 0.045, 0, drum, 0, C.marble, 20, { tex: 'plain' });
        for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; k.box(0.1, drum * 0.66, 0.02, Math.sin(a) * r, drum * 0.17, Math.cos(a) * r, C.window, { ry: a, slot: 'glow' }); const b = a + TAU / 28; k.box(0.045, drum, 0.05, Math.sin(b) * (r + 0.005), 0, Math.cos(b) * (r + 0.005), C.marble, { ry: b, tex: 'plain' }); }
        k.dome(r, 0, drum + 0.045, 0, gilt ? C.gold : '#7d9a86', 20, gilt ? GOLD : { tex: 'plain', rough: 0.45 });
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.add(new THREE.TorusGeometry(r + 0.004, 0.012, 4, 9, Math.PI / 2), gilt ? '#f0c766' : C.bronze, 0, drum + 0.045, 0, { ...GOLD, ry: a }, 'box', true); }
        const apex = drum + 0.045 + r;
        k.cyl(0.09, 0.11, 0.09, 0, apex - 0.02, 0, C.marble, 10, { tex: 'plain' });
        if (level >= 5) {
          // An armillary sphere: the whole sky in a few hoops.
          const a = 0.13 + (level - 5) * 0.022, c = apex + 0.1 + a, m = level >= 7 ? C.gold : C.bronze;
          for (const [rx, ry] of [[0, 0.3], [0, 1.9], [Math.PI / 2, 0], [1.15, 0.6]]) k.ring(a, 0.011, 0, c, 0, m, { ...GOLD, rx, ry });
          k.ball(0.035 + (level - 5) * 0.006, 0, c, 0, '#ffd76a', 1, { slot: 'glow' });
        } else k.ball(0.05, 0, apex + 0.11, 0, C.bronze, 1, GOLD);
      });
    }
    if (level >= 4) for (const s of [-1, 1]) statue(k, s * 0.86, 0.08, 1.1, 0.95 + g * 0.03, level >= 9 ? C.gold : C.bronze, s);
    if (level >= 6) for (const s of [-1, 0, 1]) k.at(s * 0.72, y0 + H + (s ? 0.03 : 0.42), 0.62, 0, () => k.cone(0.045, 0.16, 0, 0, 0, C.gold, 5, GOLD).ball(0.035, 0, 0.17, 0, C.gold, 1, GOLD));
    if (level >= 7) for (const s of [-1, 1]) brazier(k, s * 0.56, 0.08, 1.24, 1.1);
    if (level >= 10) for (const s of [-1, 1]) for (const z of [-0.98, 0.0]) statue(k, s * 1.12, y0 + (z ? H * 0.02 : 0.8), z ? -1.14 : 0.08, 0.62, C.gold, s);
    cypress(k, -1.26, 1.18, 1.0 + g * 0.05, 0.08); cypress(k, 1.27, -1.27, 0.95 + g * 0.05, 0.08);
    for (const [x, z] of [[1.26, 0.86], [1.3, 1.08], [-1.26, 0.86]]) bush(k, x, z, 0.12, C.leaf, 0.08, 0.8);
    // Scrolls that arrived this morning.
    crate(k, 1.1, 1.26, 0.17, 0.2, 0.08); for (let i = 0; i < 4; i++) k.cyl(0.02, 0.02, 0.2, 1.05 + i * 0.035, 0.25 + (i % 2) * 0.03, 1.26, '#e9dcbc', 6, { rx: 1.2, rz: i * 0.2, tex: 'plain' });
    pot(k, -1.05, 1.26, 0.9, 0.08);
  },
  arena(k, level) {
    const g = grow(level), bays = 24, R = 1.31, T = 0.37;
    const back = 2 + (level >= 3 ? 1 : 0) + (level >= 5 ? 1 : 0);
    // The side towards the street stays low, so the sand and the crowd can be seen.
    const tiersAt = (a: number) => { const f = Math.cos(a - Math.PI / 4); return f > 0.42 ? 1 : f > -0.05 ? Math.min(2, back) : f > -0.45 ? Math.min(3, back) : back; };
    k.box(2.88, 0.06, 2.88, 0, 0, 0, C.flag).cyl(1.42, 1.43, 0.06, 0, 0.05, 0, C.limeDark, 28, { tex: 'paving' });
    k.cyl(0.7, 0.7, 0.04, 0, 0.1, 0, '#d8bd88', 26, { tex: 'earth' });
    const stone = ['#d9c8a4', '#cfbd98', C.limeDark, '#d9c8a4'];
    for (let i = 0; i < bays; i++) {
      const a = (i / bays) * TAU, n = tiersAt(a), w = (TAU * R) / bays;
      k.at(Math.sin(a) * R, 0.1, Math.cos(a) * R, a, () => {
        for (let t = 0; t < n; t++) {
          const y = t * T, top = t === back - 1 && back > 2;
          k.box(w + 0.02, T, 0.14, 0, y, -0.06, stone[t], { tex: 'ashlar' });
          if (top) k.box(0.1, 0.12, 0.03, 0, y + 0.12, 0.012, '#2a211a').box(0.15, 0.03, 0.05, 0, y + 0.08, 0.02, C.marble, { tex: 'plain' });
          else {
            k.box(w * 0.52, T * 0.52, 0.03, 0, y + 0.02, 0.005, '#2a211a').cyl(w * 0.26, w * 0.26, 0.03, 0, y + 0.02 + T * 0.52 - 0.015, 0.005, '#2a211a', 12, { rx: Math.PI / 2 });
            k.add(new THREE.TorusGeometry(w * 0.29, 0.016, 4, 10, Math.PI), C.marble, 0, y + 0.02 + T * 0.52, 0.02, { tex: 'plain' }, 'box', true);
            if (level >= 6 && t === 1 && i % 2 === 0) k.cyl(0.02, 0.035, 0.14, 0, y + 0.03, 0.03, C.gold, 7, GOLD).ball(0.024, 0, y + 0.19, 0.03, C.gold, 1, GOLD);
          }
          k.cyl(0.024, 0.028, T - 0.05, w / 2, y, 0.03, C.marble, 7, { tex: 'plain' });
          k.box(w + 0.03, 0.05, 0.2, 0, y + T - 0.05, -0.05, t === n - 1 && level >= 8 ? C.gold : C.marble, t === n - 1 && level >= 8 ? GOLD : { tex: 'plain' });
        }
      });
    }
    // Steps of seats, and a second bank against the high wall.
    const seats = (r0: number, r1: number, y0: number, y1: number, n: number): [number, number][] => {
      const out: [number, number][] = [];
      for (let i = 0; i < n; i++) { const r = r1 - ((r1 - r0) * i) / n, y = y1 - ((y1 - y0) * i) / n; out.push([r, y], [r - (r1 - r0) / n, y]); }
      return [...out, [r0, y0]];
    };
    turned(k, seats(0.72, 1.24, 0.16, 0.1 + T, 5), C.stoneLight, { tex: 'plain' });
    k.add(new THREE.CylinderGeometry(0.72, 0.72, 0.1, 36, 1, true), '#a4502f', 0, 0.15, 0, { tex: 'plain' }, 'round', true);
    for (const [step, half, r] of [[2, 1.55, 0.99], [3, 1.05, 1.06], [4, 1.05, 1.1]] as const) if (back >= step) turned(k, seats(r, 1.24, 0.1 + T * (step - 1) - 0.02, 0.06 + T * step, 3), step % 2 ? C.stoneLight : '#c4b697', { tex: 'plain', from: Math.PI * 1.25 - half, span: half * 2 });
    // The crowd grows with the arena's fame.
    const cloth = [C.red, '#e6d9bd', C.blue, '#c98f3b', '#8a6b9a', '#6f8a4a'];
    for (let i = 0; i < 30 + g * 26; i++) {
      // Three times out of five down by the sand, otherwise on a bank higher up.
      const bank = back > 1 && k.rnd() > 0.6 ? 2 + Math.floor(k.rnd() * (back - 1)) : 1, row = Math.floor(k.rnd() * (bank > 1 ? 3 : 5));
      const from = [0, 0, 0.99, 1.06, 1.1][bank], a = Math.PI * 1.25 + (k.rnd() - 0.5) * [0, 4.6, 2.9, 2, 2][bank];
      const r = bank > 1 ? from + ((1.24 - from) * (row + 0.5)) / 3 : 0.79 + row * 0.104;
      const y = bank > 1 ? 0.08 + T * (bank - 1) + ((T - 0.02) * (row + 1)) / 3 : 0.16 + ((T - 0.06) * (row + 1)) / 5;
      k.cyl(0.018, 0.028, 0.07, Math.sin(a) * r, y, Math.cos(a) * r, cloth[Math.floor(k.rnd() * 6)], 5, { tex: 'cloth' }).ball(0.019, Math.sin(a) * r, y + 0.085, Math.cos(a) * r, '#c99b76', 0);
    }
    // Two fighters, their shields and a trophy post.
    for (const [x, z, c, ry] of [[-0.14, 0.1, C.red, 0.8], [0.2, -0.1, C.blue, -2.2]] as const) k.at(x, 0.14, z, ry, () => {
      k.cyl(0.035, 0.055, 0.15, 0, 0, 0, c, 7, { tex: 'cloth' }).ball(0.035, 0, 0.19, 0, C.iron, 1, GOLD).cyl(0.06, 0.06, 0.014, -0.05, 0.06, 0.06, C.bronze, 10, { ...GOLD, rx: Math.PI / 2 }).cyl(0.007, 0.007, 0.26, 0.06, 0.03, 0.04, C.woodLight, 5, { rx: 0.5 });
    });
    // Gate of honour towards the street corner.
    k.at(Math.SQRT1_2 * 1.33, 0.06, Math.SQRT1_2 * 1.33, Math.PI / 4, () => {
      for (const s of [-1, 1]) k.box(0.13, 0.56, 0.2, s * 0.24, 0, 0, C.marble, { tex: 'ashlar' });
      k.box(0.36, 0.44, 0.05, 0, 0, -0.03, '#2a211a').box(0.66, 0.1, 0.26, 0, 0.56, 0, C.marble, { tex: 'plain' }).box(0.3, 0.07, 0.28, 0, 0.575, 0, C.red, { tex: 'plain' });
      if (level >= 7) for (const s of [-1, 1]) brazier(k, s * 0.46, 0, 0.08, 1.2);
      if (level >= 9) {
        k.cyl(0.05, 0.07, 0.2, 0, 0.66, 0, C.gold, 8, GOLD).ball(0.04, 0, 0.9, 0, C.gold, 1, GOLD);
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(0.2 - i * 0.03, 0.035, 0.014, s * (0.11 - i * 0.006), 0.8 - i * 0.045, -0.01, C.gold, { ...GOLD, rz: s * (0.75 - i * 0.2) });
      }
    });
    const rim = 0.1 + T * back;
    const poles = level >= 2 ? 5 + Math.min(level, 8) : 3;
    for (let i = 0; i < poles; i++) { const a = Math.PI * 1.25 + (i / (poles - 1) - 0.5) * 2.2; pennant(k, Math.sin(a) * 1.29, rim, Math.cos(a) * 1.29, 0.36, i % 2 ? C.blue : C.red); }
    // Sails that shade the best seats.
    if (level >= 4) for (let i = 0; i < 9; i++) {
      const a = Math.PI * 1.25 + ((i - 4) / 9) * 2.3;
      k.at(Math.sin(a) * 1.05, rim + 0.06, Math.cos(a) * 1.05, a, () => k.box(0.3, 0.012, 0.52, 0, 0, 0, i % 2 ? '#eadfc6' : C.red, { rx: -0.2, tex: 'cloth' }));
    }
    if (level >= 10) for (const s of [-1, 1]) { const a = Math.PI * 1.25 + s * 1.4; statue(k, Math.sin(a) * 1.24, 0.1 + T * 2, Math.cos(a) * 1.24, 0.8, C.gold, s); }
    for (const [x, z] of [[1.28, -1.28], [-1.28, 1.28]]) { bush(k, x, z, 0.12, C.leaf, 0.05, 0.8); barrel(k, x * 0.94, z * 1.04, 0.8); }
    crate(k, 1.3, 0.98, 0.14, 0.4, 0.05); sack(k, 0.98, 1.32, 0.8, 0.05);
  },
  lighthouse(k, level) {
    const g = grow(level);
    // A quay among the rocks, with its own little basin.
    k.box(2.88, 0.05, 2.88, 0, 0, 0, C.flag).box(2.5, 0.16, 2.1, -0.16, 0.05, -0.36, C.stone).box(2.54, 0.04, 2.14, -0.16, 0.19, -0.36, C.stoneLight, { tex: 'paving' });
    k.box(1.7, 0.03, 0.6, 0.46, 0.05, 1.08, C.water, { rough: 0.08 });
    for (const [w, d, x, z] of [[1.82, 0.08, 0.46, 1.4], [0.08, 0.72, 1.36, 1.08], [0.08, 0.72, -0.42, 1.08]]) k.box(w, 0.12, d, x, 0.05, z, C.stoneDark);
    for (let i = 0; i < 11; i++) { const a = 2.4 + (i / 11) * 3.6; k.boulder(0.12 + k.rnd() * 0.11, Math.cos(a) * 1.3, 0.09, Math.sin(a) * 1.28, i % 3 ? C.flint : C.stoneDark); }
    k.at(0.62, 0.1, 1.08, 0.18, () => {
      k.box(0.5, 0.06, 0.18, 0, 0, 0, C.wood, { tex: 'planks' }).box(0.12, 0.075, 0.13, 0.28, 0.005, 0, C.wood, { ry: Math.PI / 4 });
      for (const s of [-1, 1]) k.box(0.54, 0.035, 0.022, 0, 0.055, s * 0.095, C.woodDark);
      k.cyl(0.01, 0.012, 0.46, 0.04, 0.05, 0, C.woodDark, 5).box(0.012, 0.28, 0.24, 0.05, 0.17, 0.02, '#eadfc6', { tex: 'cloth', ry: 0.2 });
    });
    const y0 = 0.23, w = 1.16, h1 = 0.72 + g * 0.09;
    k.at(-0.2, 0, -0.38, 0, () => {
      let y = y0;
      k.box(w + 0.2, 0.09, w + 0.2, 0, y, 0, C.stoneDark, { tex: 'ashlar' }); y += 0.09;
      k.hip(w, w, h1, 0, y, 0, C.lime, 0.84, { tex: 'ashlar' });
      for (const side of ['z', 'x'] as const) for (let i = 0; i < 2 + Number(level >= 4); i++) {
        const o = (w * (1 - 0.16 * ((0.2 + i * 0.24) / h1))) / 2 - 0.012;
        if (i || side === 'x') windowAt(k, side === 'z' ? 0 : o, y + 0.12 + i * 0.27, side === 'z' ? o : 0, side, 0.11, 0.16, { lit: true });
      }
      doorAt(k, 0, y - 0.09, w / 2 + 0.05, 'z', 0.24, 0.38, C.marble);
      y += h1;
      const top = w * 0.84;
      const gilt = level >= 6;
      const ledge = (r: number, square: boolean) => {
        if (square) k.box(r, 0.045, r, 0, y, 0, gilt ? C.gold : C.blue, gilt ? GOLD : { tex: 'plain' }).box(r + 0.03, 0.03, r + 0.03, 0, y + 0.035, 0, C.marble, { tex: 'plain' });
        else k.cyl(r, r * 0.94, 0.045, 0, y, 0, gilt ? C.gold : C.blue, 14, gilt ? GOLD : { tex: 'plain' }).cyl(r + 0.02, r + 0.02, 0.03, 0, y + 0.035, 0, C.marble, 14, { tex: 'plain' });
        y += 0.065;
      };
      ledge(top + 0.1, true);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = (sx * top) / 2, z = (sz * top) / 2;
        if (level >= 8) brazier(k, x, y, z, 1.15);
        else if (level >= 3) k.cone(0.05, 0.2, x, y, z, C.bronze, 6, GOLD).ball(0.03, x, y + 0.21, z, C.bronze, 1, GOLD);
        else k.box(0.09, 0.09, 0.09, x, y, z, C.marble, { tex: 'plain' });
      }
      const h2 = 0.42 + g * 0.1;
      k.cyl(0.32, 0.39, h2, 0, y, 0, '#dccdab', 8, { flat: true, tex: 'ashlar', ry: Math.PI / 8 });
      for (let i = 0; i < 2; i++) for (const side of ['z', 'x'] as const) windowAt(k, side === 'z' ? 0 : 0.335 - i * 0.03, y + 0.1 + i * h2 * 0.45, side === 'z' ? 0.335 - i * 0.03 : 0, side, 0.08, 0.13, { lit: true });
      y += h2; ledge(0.38, false);
      if (level >= 3) {
        const h3 = 0.16 + g * 0.07;
        k.cyl(0.21, 0.25, h3, 0, y, 0, C.lime, 14, { tex: 'ashlar' }); y += h3; ledge(0.29, false);
      }
      // The lantern room: an open ring of columns around the fire.
      const r = level >= 3 ? 0.2 : 0.25, hl = 0.26 + g * 0.012, fire = 0.09 + g * 0.012;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; k.cyl(0.018, 0.021, hl, Math.cos(a) * r, y, Math.sin(a) * r, gilt ? C.gold : C.marble, 6, gilt ? GOLD : { tex: 'plain' }); }
      k.cyl(0.1, 0.06, 0.05, 0, y, 0, C.bronze, 9, GOLD).ball(fire, 0, y + 0.13, 0, '#ffb23e', 1, { slot: 'glow' }).cone(fire * 0.8, 0.2, 0, y + 0.13, 0, '#ffd98a', 6, { slot: 'glow' });
      y += hl;
      k.cyl(r + 0.05, r + 0.05, 0.04, 0, y, 0, C.marble, 14, { tex: 'plain' });
      k.dome(r + 0.02, 0, y + 0.04, 0, level >= 9 ? C.gold : level >= 2 ? C.bronze : C.terra, 14, level >= 2 ? GOLD : { tex: 'plain' });
      y += 0.04 + r;
      if (level >= 5) {
        const s = 0.9 + (level - 5) * 0.08, m = level >= 7 ? C.gold : C.bronze;
        k.at(0, y, 0, Math.PI / 4, () => k.cyl(0.03, 0.06, 0.22, 0, 0, 0, m, 8, GOLD).ball(0.034, 0, 0.26, 0, m, 1, GOLD).cyl(0.008, 0.008, 0.42, 0.09, 0, 0, m, 5, GOLD).cyl(0.012, 0.014, 0.12, 0.05, 0.15, 0, m, 5, { ...GOLD, rz: -1.1 }).box(0.09, 0.012, 0.012, 0.09, 0.4, 0, m, GOLD), s);
      } else k.ball(0.035, 0, y + 0.02, 0, C.bronze, 1, GOLD);
      if (level >= 10) for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; k.cone(0.016, 0.2, Math.cos(a) * (r + 0.12), y - r - 0.09, Math.sin(a) * (r + 0.12), C.gold, 4, { ...GOLD, rz: -Math.cos(a) * 1.35, rx: Math.sin(a) * 1.35 }); }
    });
    // Keeper's house, and the day's freight.
    k.at(0.94, 0.23, -0.62, 0, () => {
      k.box(0.46, 0.4, 0.72, 0, 0, 0, C.plaster); k.gable(0.78, 0.24, 0.54, 0, 0.4, 0, C.terra, C.plaster, { ry: Math.PI / 2, over: 0.05 });
      doorAt(k, 0.235, 0, 0.12, 'x', 0.14, 0.26); windowAt(k, 0.235, 0.14, -0.18, 'x', 0.11, 0.13, { lit: true }); windowAt(k, 0, 0.14, 0.365, 'z', 0.13, 0.13, { shutter: C.blue });
    });
    crate(k, 0.76, 0.34, 0.19, 0.2, 0.23); crate(k, 0.98, 0.42, 0.16, 0.7, 0.23); crate(k, 0.8, 0.35, 0.14, 0.5, 0.42); sack(k, 0.9, 0.12, 1, 0.23);
    k.at(0, 0.23, 0, 0, () => { barrel(k, 0.52, 0.5, 0.9); barrel(k, -1.24, 0.5); pot(k, -1.08, 0.58); });
    for (const x of [-0.3, 0.3, 0.98]) k.cyl(0.03, 0.036, 0.16, x, 0.2, 0.62, C.woodDark, 7);
    if (level >= 4) for (const [x, z] of [[-1.3, 0.62], [1.02, 0.62]]) pennant(k, x, 0.23, z, 0.9, C.blue);
  },
};
