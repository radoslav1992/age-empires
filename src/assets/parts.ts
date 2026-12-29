import * as THREE from 'three';
import { registerSurfaces, type MeshKit } from './MeshKit';

/** Palette of the whole game. The table below says what each colour is made of. */
export const C = {
  thatch: '#bd9b5e', thatchLight: '#c9ac74', thatchDark: '#a08049', wood: '#7a5a3e', woodDark: '#4e3828', woodLight: '#a58457',
  daub: '#bd9d76', hide: '#cbb48f', stone: '#a29c91', stoneLight: '#b9b2a4', stoneDark: '#78736b', flint: '#66686a',
  lime: '#e2d6bd', limeDark: '#c4b696', terra: '#a9623f', terraDark: '#8a4e33', bronze: '#bd8740',
  plaster: '#e8dec7', slate: '#5f6b7d', brick: '#94594a', iron: '#595e66', leaf: '#6a8a42', leafDark: '#4c6e3a', leafLight: '#86a04e',
  blue: '#3b6c82', red: '#9c3a30', gold: '#dca63c', water: '#3f8f9c', earth: '#987950', window: '#ffcf7d', glass: '#2b3a45', flag: '#8c8f90', marble: '#ddd3be', turf: '#7c9444',
  ochre: '#d9ac72', rose: '#cc9279', copper: '#6fa08c', copperDark: '#4f7d6d', brickRed: '#a3553f', velvet: '#7d2f45',
};
registerSurfaces({
  thatch: [C.thatch, C.thatchLight, C.thatchDark], wood: [C.wood, C.woodDark, C.woodLight], cloth: [C.hide, C.red, C.velvet], masonry: [C.stone, C.stoneLight, C.stoneDark],
  plaster: [C.daub, C.lime, C.plaster, C.ochre, C.rose], ashlar: [C.limeDark, C.marble], tile: [C.terra, C.terraDark], slate: [C.slate], brick: [C.brick, C.brickRed], leaf: [C.leaf, C.leafDark, C.leafLight],
  earth: [C.earth], paving: [C.flag], rock: [C.flint], grass: [C.turf],
});

export function barrel(k: MeshKit, x: number, z: number, s = 1): void {
  k.cyl(0.075 * s, 0.09 * s, 0.1 * s, x, 0.1 * s, z, C.wood, 8, { tex: 'planks' }).cyl(0.09 * s, 0.075 * s, 0.1 * s, x, 0, z, C.wood, 8, { tex: 'planks' });
  for (const y of [0.03, 0.15]) k.cyl(0.089 * s, 0.089 * s, 0.018, x, y * s, z, C.iron, 8);
}
export function crate(k: MeshKit, x: number, z: number, s = 0.2, ry = 0.3, y = 0): void {
  k.box(s, s, s, x, y, z, C.woodLight, { ry, tex: 'planks' });
  for (const h of [0, s * 0.84]) k.box(s * 1.07, s * 0.16, s * 1.07, x, y + h, z, C.wood, { ry });
}
export function sack(k: MeshKit, x: number, z: number, s = 1, y = 0): void {
  k.ball(0.085 * s, x, y + 0.065 * s, z, C.hide).ball(0.035 * s, x, y + 0.15 * s, z, C.hide);
}
export function pot(k: MeshKit, x: number, z: number, s = 1, y = 0): void {
  k.cyl(0.07 * s, 0.045 * s, 0.1 * s, x, y, z, C.terra, 8, { tex: 'plain' }).cyl(0.035 * s, 0.07 * s, 0.05 * s, x, y + 0.1 * s, z, C.terra, 8, { tex: 'plain' }).cyl(0.045 * s, 0.045 * s, 0.018, x, y + 0.145 * s, z, C.terraDark, 8, { tex: 'plain' });
}
export function logs(k: MeshKit, x: number, z: number, ry = 0): void {
  k.at(x, 0, z, ry, () => { for (const [i, y] of [[-1.5, 0], [-0.5, 0], [0.5, 0], [1.5, 0], [-1, 1], [0, 1], [1, 1], [-0.5, 2], [0.5, 2]]) k.cyl(0.038, 0.038, 0.36, i * 0.078, 0.04 + y * 0.066 - 0.18, 0, y % 2 ? C.wood : '#86674a', 6, { rx: Math.PI / 2, tex: 'wood' }); });
}
export function fence(k: MeshKit, w: number, d: number, gap: number): void {
  const post = (x: number, z: number) => k.cyl(0.026, 0.034, 0.3 + k.rnd() * 0.07, x, 0, z, C.wood, 5, { rz: (k.rnd() - 0.5) * 0.14, rx: (k.rnd() - 0.5) * 0.14 });
  for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.28) { post(x, -d / 2); if (Math.abs(x) > gap) post(x, d / 2); }
  for (let z = -d / 2 + 0.28; z < d / 2; z += 0.28) { post(-w / 2, z); post(w / 2, z); }
  for (const y of [0.1, 0.22]) {
    k.cyl(0.016, 0.02, w, 0, y - w / 2, -d / 2, C.wood, 5, { rz: Math.PI / 2 });
    for (const s of [-1, 1]) {
      k.cyl(0.016, 0.02, d, s * (w / 2), y - d / 2, 0, C.wood, 5, { rx: Math.PI / 2 });
      const side = w / 2 - gap;
      k.cyl(0.016, 0.02, side, s * (gap + side / 2), y - side / 2, d / 2, C.wood, 5, { rz: Math.PI / 2 });
    }
  }
}

/** The way a wall faces. */
export type Side = 'z' | 'x' | '-z' | '-x';
const FACING: Record<Side, number> = { z: 0, x: Math.PI / 2, '-z': Math.PI, '-x': -Math.PI / 2 };
/** Runs `fn` on a wall face: local x along the wall, y up, z out of it. */
export const onWall = (k: MeshKit, x: number, y: number, z: number, side: Side, fn: () => void) => k.at(x, y, z, FACING[side], fn);

/** One storey of a timber-framed house: posts, plates, braces in the end bays and joist ends under the street side. */
export function timberFloor(k: MeshKit, wall: string, w: number, h: number, d: number, x: number, y: number, z: number): void {
  k.box(w, h, d, x, y, z, wall, { tex: 'plaster' });
  const b = 0.045;
  for (const [side, len, off] of [['z', w, d / 2], ['x', d, w / 2]] as const) for (const s of [-1, 1]) onWall(k, side === 'z' ? x : x + s * off, y, side === 'z' ? z + s * off : z, side, () => {
    const n = Math.max(2, Math.round(len / 0.32));
    for (let i = 0; i <= n; i++) k.box(b, h, b, -len / 2 + b / 2 + ((len - b) * i) / n, 0, 0, C.woodDark);
    for (const yy of [0, h - b]) k.box(len + 0.02, b, b + 0.01, 0, yy, 0, C.woodDark);
    const bay = len / n, a = Math.atan2(bay, h);
    for (const e of [-1, 1]) k.box(0.034, Math.hypot(bay, h) - 0.05, b * 0.8, e * (len / 2 - bay / 2), 0.02, 0, C.wood, { rz: e * a });
  });
  for (let i = 0; i < 5; i++) k.box(0.05, 0.045, 0.1, x - w / 2 + 0.08 + (i * (w - 0.16)) / 4, y - 0.035, z + d / 2 - 0.02, C.woodDark);
}

export function windowAt(k: MeshKit, x: number, y: number, z: number, side: Side, w = 0.16, h = 0.2, o: { lit?: boolean; shutter?: string; sill?: string } = {}): void {
  onWall(k, x, y, z, side, () => {
    const chance = o.lit ?? k.rnd() < 0.3, lit = chance || k.lamps;
    k.box(w, h, 0.02, 0, 0, 0.005, lit ? C.window : C.glass, lit ? { slot: 'glow' } : { rough: 0.12 });
    for (const s of [-1, 1]) k.box(0.022, h + 0.03, 0.035, (s * (w + 0.018)) / 2, -0.015, 0.008, C.woodDark);
    k.box(w + 0.05, 0.026, 0.045, 0, h, 0.01, C.woodDark).box(w + 0.07, 0.026, 0.06, 0, -0.03, 0.014, o.sill ?? C.stoneLight);
    k.box(0.012, h, 0.026, 0, 0, 0.008, C.woodDark).box(w, 0.012, 0.026, 0, h * 0.52, 0.008, C.woodDark);
    if (o.shutter) for (const s of [-1, 1]) k.box(w * 0.52, h, 0.018, s * w * 0.8, 0, 0.016, o.shutter, { ry: s * -0.16, tex: 'planks' });
  });
}
export function doorAt(k: MeshKit, x: number, y: number, z: number, side: Side, w = 0.24, h = 0.42, frame = C.stoneLight, color = C.wood): void {
  onWall(k, x, y, z, side, () => {
    k.box(w, h, 0.02, 0, 0, 0.004, color, { tex: 'planks' });
    for (const s of [-1, 1]) k.box(0.035, h + 0.02, 0.05, (s * (w + 0.03)) / 2, 0, 0.012, frame);
    k.box(w + 0.1, 0.04, 0.06, 0, h, 0.014, frame).box(w + 0.1, 0.025, 0.12, 0, 0, 0.05, C.stoneDark);
    for (const t of [0.2, 0.75]) k.box(w * 0.8, 0.018, 0.012, 0, h * t, 0.018, C.iron, { slot: 'metal' });
    k.ball(0.012, w * 0.32, h * 0.48, 0.022, C.gold, 1, { slot: 'metal' });
  });
}
/** A round-headed opening `w` wide and `h` high to the crown, in a stone surround. */
export function archAt(k: MeshKit, x: number, y: number, z: number, side: Side, w: number, h: number, o: { fill?: string; lit?: boolean; frame?: string; bars?: boolean } = {}): void {
  const lit = o.lit || (k.lamps && !o.fill), fill = o.fill ?? (lit ? C.window : C.glass), look = lit ? { slot: 'glow' as const } : { rough: 0.14 }, frame = o.frame ?? C.marble, spring = h - w / 2;
  onWall(k, x, y, z, side, () => {
    k.box(w, spring, 0.02, 0, 0, 0.004, fill, look).cyl(w / 2, w / 2, 0.02, 0, spring - 0.01, 0.004, fill, 12, { rx: Math.PI / 2, ...look });
    for (const s of [-1, 1]) k.box(w * 0.16, spring, 0.045, s * w * 0.58, 0, 0.012, frame, { tex: 'plain' });
    k.add(new THREE.TorusGeometry(w * 0.58, w * 0.08, 5, 10, Math.PI), frame, 0, spring, 0.014, { tex: 'plain' }, 'box', true).box(w * 1.5, 0.026, 0.06, 0, -0.024, 0.018, frame, { tex: 'plain' });
    if (o.bars) k.box(0.012, h - 0.01, 0.026, 0, 0, 0.007, C.woodDark).box(w, 0.012, 0.026, 0, spring * 0.52, 0.007, C.woodDark).box(w, 0.012, 0.026, 0, spring, 0.007, C.woodDark);
  });
}
/** A wall `w` wide pierced by `bays` arches, standing free. */
export function arcade(k: MeshKit, x: number, y: number, z: number, side: Side, w: number, h: number, bays: number, color: string, depth = 0.09, open = 0.74): void {
  const bay = w / bays, r = (bay * open) / 2, spring = h - r - 0.08;
  const wall = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2, h), new THREE.Vector2(-w / 2, h)]);
  for (let i = 0; i < bays; i++) {
    const c = -w / 2 + bay * (i + 0.5), hole = new THREE.Path();
    hole.moveTo(c - r, 0.001); hole.lineTo(c - r, spring); hole.absarc(c, spring, r, Math.PI, 0, true); hole.lineTo(c + r, 0.001); hole.closePath();
    wall.holes.push(hole);
  }
  onWall(k, x, y, z, side, () => { k.add(new THREE.ExtrudeGeometry(wall, { depth, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -depth / 2), color, 0, 0, 0, { tex: 'plaster' }); });
}
/** Thatch cone with a sagging slope, a thick shaggy eave and a bound cap. */
export function thatchRoof(k: MeshKit, r: number, h: number, x: number, y: number, z: number, color = C.thatch): void {
  const profile = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return new THREE.Vector2(Math.max(0.001, r * t * (0.86 + 0.14 * t)), h * (1 - t) ** 1.12); });
  k.add(new THREE.LatheGeometry(profile.reverse(), 26), color, x, y, z, { tex: 'thatch' }, 'lathe', true);
  k.cyl(r * 0.99, r * 0.9, 0.07, x, y - 0.065, z, C.thatchDark, 12, { tex: 'thatch' });
  k.add(new THREE.LatheGeometry([new THREE.Vector2(r * 0.34, 0), new THREE.Vector2(r * 0.16, h * 0.2), new THREE.Vector2(0.03, h * 0.42)], 16), C.thatchDark, x, y + h * 0.72, z, { tex: 'thatch' }, 'lathe', true);
  k.ring(r * 0.27, 0.018, x, y + h * 0.79, z, C.woodDark, { tex: 'wood' });
}
