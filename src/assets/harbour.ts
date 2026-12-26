import type { Era } from '../game/types';
import { wheel } from './buildings';
import { MeshKit, type Model } from './MeshKit';
import { archAt, barrel, C, crate, doorAt, pot, sack, timberFloor, windowAt } from './parts';
import { limb } from './people';
import { gabled, lamp } from './renaissance';

/** Where each level's ship lies along the quay, counted from the harbour's middle. */
export const BERTHS = [0, 3.3, -3.3];
const REACH = 1.7;
/** The model stands on the sea bed. This is how far its paving lies above that. */
export const QUAY_TOP = 1.3;
/** Front edge of the quay and how far the yard behind it goes back. */
export const QUAY_EDGE = 1, YARD = -2.6;

/** The quay wall, a paved yard behind it and the buildings each level has added. */
export function harbourModel(era: Era, level: number): Model {
  const k = new MeshKit(71);
  k.at(0, QUAY_TOP, 0, 0, () => {
    const spots = BERTHS.slice(0, level), from = Math.min(...spots) - REACH, to = Math.max(...spots) + REACH, wide = to - from, mid = (from + to) / 2;
    const [wall, cap, paving, tex] = ([
      [C.limeDark, C.lime, '#b3a68c', 'cobble'], [C.limeDark, C.lime, '#b3a68c', 'cobble'], [C.stone, C.stoneLight, '#a3a39f', 'paving'], [C.brickRed, C.marble, '#b28a6c', 'brick'],
    ] as const)[era];
    k.box(wide, QUAY_TOP - 0.02, 1.6, mid, -QUAY_TOP, 0.2, wall).box(wide - 0.12, 0.5, 2.1, mid, -0.5, -1.6, paving, { tex });
    k.box(wide, 0.02, 1.5, mid, -0.02, 0.15, paving, { tex }).box(wide + 0.06, 0.1, 0.2, mid, -0.05, QUAY_EDGE - 0.08, cap, { tex: 'ashlar' });
    // The lane up to the city ends in a few loose stones.
    k.box(0.92, 0.5, 0.75, 0.5, -0.5, -2.95, paving, { tex });
    for (const [x, z, w] of [[0.24, -3.42, 0.36], [0.68, -3.46, 0.42], [0.36, -3.74, 0.3], [0.74, -3.84, 0.26], [0.5, -4.02, 0.2]]) k.box(w, 0.1, w * 0.62, x, -0.135, z, paving, { ry: (k.rnd() - 0.5) * 0.7, tex: era < 3 ? 'paving' : 'brick' });
    for (let x = from + 0.2; x < to; x += 0.55) k.cyl(0.05, 0.055, 1.24, x, -1.16, QUAY_EDGE + 0.05, C.woodDark, 7, { tex: 'wood' });
    for (const x of spots) {
      for (const o of [-1.05, 1.05]) k.cyl(0.05, 0.065, 0.13, x + o, 0, 0.78, era < 2 ? C.wood : C.iron, 9, era < 2 ? { tex: 'wood' } : { slot: 'metal' }).cyl(0.07, 0.07, 0.03, x + o, 0.12, 0.78, era < 2 ? C.wood : C.iron, 9, era < 2 ? { tex: 'wood' } : { slot: 'metal' });
      for (let i = 0; i < 3; i++) k.ring(0.075 - i * 0.012, 0.014, x + 0.7, 0.015 + i * 0.024, 0.66, C.hide, { tex: 'plain' });
    }
    stores[era](k);
    goods(k, era, -0.75, -0.3);
    if (level > 1) { crane(k, 2.1, -0.5); shed(k, era, 3.9, -1.65); goods(k, era, 4.4, -0.35); }
    if (level > 2) { tower(k, era, -3.9, -1.7); shed(k, era, -2.25, -1.8); goods(k, era, -2.9, -0.4); }
    if (era > 1) for (const x of spots) lamp(k, x - 1.5, 0.55);
  });
  return k.build();
}

function goods(k: MeshKit, era: Era, x: number, z: number): void {
  k.at(x, 0, z, 0.1, () => {
    crate(k, 0, 0, 0.22, 0.2); crate(k, 0.26, 0.05, 0.18, 0.5); crate(k, 0.05, 0.01, 0.16, 0.7, 0.22);
    barrel(k, -0.28, 0.1); barrel(k, -0.3, -0.12);
    if (era < 2) for (const [a, b] of [[0.5, 0.14], [0.62, 0], [0.52, -0.12], [0.72, 0.16]]) pot(k, a, b, 1.25);
    else { sack(k, 0.5, 0.1, 1.1); sack(k, 0.66, 0.02); sack(k, 0.57, 0.06, 0.9, 0.12); barrel(k, 0.5, -0.18, 1.1); }
  });
}

/** The first storehouse, in the manner of each age. */
const stores: ((k: MeshKit) => void)[] = [villaStore, villaStore,
  (k) => {
    k.box(1.7, 0.42, 1.2, -0.75, 0, -1.75, C.stoneLight);
    timberFloor(k, C.plaster, 1.78, 0.46, 1.28, -0.75, 0.42, -1.75);
    k.gable(1.78, 0.66, 1.28, -0.75, 0.88, -1.75, '#8f5744', C.plaster, { over: 0.12, tex: 'tile' });
    archAt(k, -1.1, 0, -1.15, 'z', 0.4, 0.36, { fill: '#2a1d14', frame: C.stoneLight }); archAt(k, -0.4, 0, -1.15, 'z', 0.4, 0.36, { fill: '#2a1d14', frame: C.stoneLight });
    for (const x of [-1.3, -0.75, -0.2]) windowAt(k, x, 0.54, -1.1, 'z', 0.15, 0.18, { shutter: C.blue });
    windowAt(k, 0.15, 0.54, -1.75, 'x', 0.15, 0.18, { shutter: C.blue, lit: true });
    hoist(k, 0.14, 1.28, -1.75);
  },
  (k) => {
    gabled(k, -1.12, -1.78, 0.74, 1.2, 0.98, { wall: C.brickRed, roof: C.terra, shutter: '#4f7d6d', floors: 3, outer: '-x' });
    gabled(k, -0.36, -1.78, 0.74, 1.2, 1.12, { wall: C.ochre, roof: C.terraDark, shutter: C.velvet, floors: 3, outer: 'x' });
    doorAt(k, -1.12, 0.05, -1.17, 'z', 0.26, 0.3, C.marble, '#4f7d6d'); doorAt(k, -0.36, 0.05, -1.17, 'z', 0.26, 0.3, C.marble, C.velvet);
  },
];

function villaStore(k: MeshKit): void {
  k.box(1.7, 0.62, 0.85, -0.75, 0, -1.98, C.lime).box(1.78, 0.07, 1.4, -0.75, 0, -1.72, C.limeDark);
  // An open front under the same roof, where cargo stays dry.
  for (let i = 0; i < 5; i++) k.cyl(0.05, 0.06, 0.5, -1.55 + i * 0.4, 0.07, -1.12, C.lime, 9, { tex: 'plain' }).box(0.14, 0.05, 0.14, -1.55 + i * 0.4, 0.57, -1.12, C.lime, { tex: 'plain' });
  k.box(1.78, 0.07, 0.12, -0.75, 0.62, -1.12, C.limeDark);
  k.gable(1.76, 0.42, 1.36, -0.75, 0.68, -1.75, C.terra, C.lime, { over: 0.1, tex: 'tile' });
  for (const x of [-1.35, -0.95, -0.55, -0.15]) pot(k, x, -1.38, 1.5, 0.07);
  doorAt(k, -0.75, 0.07, -1.55, 'z', 0.26, 0.42, C.limeDark);
}

const hoist = (k: MeshKit, x: number, y: number, z: number) => { limb(k, [x - 0.1, y, z], [x + 0.36, y, z], 0.025, 0.02, C.woodDark, { tex: 'wood' }); limb(k, [x + 0.32, y, z], [x + 0.32, y - 0.5, z], 0.007, 0.007, '#574a3a', { tex: 'wood' }); sack(k, x + 0.32, z, 0.9, y - 0.64); };

/** A smaller shed for the later berths. */
function shed(k: MeshKit, era: Era, x: number, z: number): void {
  if (era > 2) { gabled(k, x, z, 0.8, 1.16, 0.86, { wall: C.rose, roof: C.terra, shutter: C.blue, floors: 2, outer: 'x' }); doorAt(k, x, 0.05, z + 0.59, 'z', 0.28, 0.34, C.marble, C.blue); return; }
  k.box(1.05, 0.12, 1.2, x, 0, z, C.stone);
  timberFloor(k, '#d9cfc2', 1.02, 0.52, 1.16, x, 0.12, z);
  k.gable(1.16, 0.56, 1.02, x, 0.64, z, C.slate, '#d9cfc2', { ry: Math.PI / 2, over: 0.1, tex: 'slate' });
  k.box(0.42, 0.42, 0.03, x, 0.12, z + 0.6, C.wood, { tex: 'planks' });
  windowAt(k, x + 0.51, 0.28, z, 'x', 0.15, 0.18, { shutter: '#8a4636' });
}

/** A crane driven by men walking inside its wheel. */
function crane(k: MeshKit, x: number, z: number): void {
  k.at(x, 0, z, 0, () => {
    k.box(0.9, 0.08, 0.7, 0, 0, 0, C.woodDark, { tex: 'planks' });
    for (const s of [-1, 1]) { limb(k, [-0.36, 0.08, s * 0.24], [0, 1.16, s * 0.07], 0.04, 0.032, C.wood, { tex: 'wood' }); limb(k, [0.36, 0.08, s * 0.24], [0, 1.16, s * 0.07], 0.04, 0.032, C.wood, { tex: 'wood' }); }
    for (const s of [-1, 1]) k.add(wheel(0.34).rotateY(Math.PI / 2), C.woodLight, 0, 0.46, s * 0.12, { tex: 'wood' }, 'box', true);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box(0.1, 0.015, 0.24, Math.cos(a) * 0.33, 0.45 + Math.sin(a) * 0.33, 0, C.wood, { rz: a + Math.PI / 2, tex: 'planks' }); if (i % 3 === 0) limb(k, [0, 0.46, 0.12], [Math.cos(a) * 0.33, 0.46 + Math.sin(a) * 0.33, 0.12], 0.016, 0.016, C.wood, { tex: 'wood' }); }
    limb(k, [0, 0.96, -0.36], [0, 1.94, 1.5], 0.052, 0.03, C.wood, { tex: 'wood' });
    limb(k, [0, 1.16, 0], [0, 1.6, 0.86], 0.02, 0.02, C.woodDark, { tex: 'wood' });
    limb(k, [0, 1.92, 1.46], [0, 0.96, 1.46], 0.008, 0.008, '#574a3a', { tex: 'wood' });
    crate(k, 0, 1.46, 0.2, 0.3, 0.74);
  });
}

/** The customs house: whoever sails in is seen from its lantern first. */
function tower(k: MeshKit, era: Era, x: number, z: number): void {
  const brick = era > 2, wall = brick ? C.brickRed : C.stone;
  k.box(0.98, 0.1, 0.98, x, 0, z, C.stoneLight).box(0.84, 1.5, 0.84, x, 0.1, z, wall);
  for (const y of [0.62, 1.12]) k.box(0.9, 0.05, 0.9, x, y, z, C.marble, { tex: 'ashlar' });
  k.box(1.02, 0.09, 1.02, x, 1.6, z, C.marble, { tex: 'ashlar' });
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl(0.035, 0.04, 0.4, x + a * 0.26, 1.69, z + b * 0.26, C.marble, 8, { tex: 'plain' });
  k.box(0.26, 0.26, 0.26, x, 1.72, z, C.window, { slot: 'glow' }).box(0.7, 0.06, 0.7, x, 2.08, z, C.marble, { tex: 'ashlar' });
  k.dome(0.32, x, 2.14, z, C.copper, 14, { tex: 'plain' }).ball(0.045, x, 2.52, z, C.gold, 1, { slot: 'metal' });
  doorAt(k, x, 0.1, z + 0.42, 'z', 0.28, 0.42, C.marble, C.velvet);
  for (const y of [0.72, 1.24]) for (const o of [-0.2, 0.2]) { windowAt(k, x + o, y, z + 0.42, 'z', 0.13, 0.2, { sill: C.marble, lit: y > 1 }); windowAt(k, x + 0.42, y, z + o, 'x', 0.13, 0.2, { sill: C.marble }); }
}
