import * as THREE from 'three';
import { MeshKit, type Model, type Opts } from './MeshKit';
import type { Era } from '../game/types';

export type V3 = readonly [number, number, number];

/** A tapered limb between two points. Thin things like ropes do with fewer `sides`, and then have no ends. */
export function limb(k: MeshKit, a: V3, b: V3, r0: number, r1: number, color: string, o: Opts = {}, sides = 7): void {
  const from = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(from);
  const g = new THREE.CylinderGeometry(r1, r0, dir.length(), sides, 1, sides < 7);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
  g.translate(from.x + dir.x / 2, from.y + dir.y / 2, from.z + dir.z / 2);
  k.add(g, color, 0, 0, 0, { tex: 'plain', ...o }, 'box', true);
}

/** A barrel shape flatter front to back than side to side: chests, skirts, breastplates. */
export function trunk(k: MeshKit, y: number, h: number, bottom: number, top: number, color: string, o: Opts = {}, flat = 0.68): void {
  k.add(new THREE.CylinderGeometry(top, bottom, h, 12).scale(flat, 1, 1), color, 0, y + h / 2, 0, { tex: 'cloth', ...o }, 'box', true);
}

export interface Body { skin: string; legs: string; tunic: string; skirt?: string; long?: boolean; hair: string; beard?: boolean; stride?: number; right: [V3, V3]; left: [V3, V3]; sleeve?: string; boots?: string }

/** One person about 0.72 tall, facing +x. Arms go from the shoulder through an elbow to a hand. */
export function body(k: MeshKit, b: Body): void {
  const s = b.stride ?? 0.05;
  for (const z of [-1, 1]) {
    const foot = s * z;
    limb(k, [0, 0.31, z * 0.045], [foot * 0.6 + 0.012, 0.17, z * 0.052], 0.043, 0.034, b.legs);
    limb(k, [foot * 0.6 + 0.012, 0.17, z * 0.052], [foot, 0.03, z * 0.055], 0.034, 0.024, b.boots ?? b.legs);
    k.box(0.09, 0.035, 0.045, foot + 0.018, 0, z * 0.055, b.boots ?? '#4a3423');
  }
  const hem = b.long ? 0.03 : 0.2;
  trunk(k, hem, 0.36 - hem, b.long ? 0.13 : 0.112, 0.082, b.skirt ?? b.tunic, {}, b.long ? 0.85 : 0.75);
  trunk(k, 0.34, 0.17, 0.08, 0.108, b.tunic);
  trunk(k, 0.505, 0.03, 0.108, 0.05, b.tunic);
  limb(k, [0, 0.5, 0], [0.006, 0.57, 0], 0.03, 0.028, b.skin);
  k.ball(0.064, 0.01, 0.615, 0, b.skin).ball(0.014, 0.074, 0.608, 0, b.skin);
  k.add(new THREE.SphereGeometry(0.071, 12, 8, 0, Math.PI * 2, 0, 1.75), b.hair, -0.004, 0.622, 0, { rz: 0.35, tex: 'thatch' }, 'box', true);
  if (b.beard) k.ball(0.042, 0.036, 0.572, 0, b.hair, 1, { tex: 'thatch' });
  for (const [side, arm] of [[1, b.right], [-1, b.left]] as const) {
    const shoulder: V3 = [0, 0.49, side * 0.106];
    k.ball(0.04, ...shoulder, b.sleeve ?? b.tunic, 1, { tex: 'cloth' });
    limb(k, shoulder, arm[0], 0.034, 0.028, b.sleeve ?? b.skin); limb(k, arm[0], arm[1], 0.027, 0.02, b.skin);
    k.ball(0.026, ...arm[1], b.skin);
  }
}

const HANG = (side: number): [V3, V3] => [[0.0, 0.37, side * 0.135], [0.035, 0.27, side * 0.13]];
const HOLD = (side: number): [V3, V3] => [[0.02, 0.38, side * 0.13], [0.12, 0.38, side * 0.07]];

const DRESS: Record<Era, [string, string, string][]> = {
  0: [['#a27c55', '#8f6b48', '#c2965f'], ['#8a6a4a', '#7a5a3e', '#8d4a34'], ['#b8976a', '#9a7850', '#6d5a45'], ['#94704b', '#a58457', '#5f6b52']],
  1: [['#dccfb4', '#c9b893', '#a1573c'], ['#a4553c', '#b8663f', '#e0d4ba'], ['#4a7284', '#3f6476', '#dccfb4'], ['#c9a45c', '#b8924c', '#7c3b2c']],
  3: [['#8a5a3c', '#5f4433', '#d9c7a2'], ['#7d2f45', '#5d2436', '#efe3cb'], ['#3f6b5c', '#2f5147', '#d8b46a'], ['#3b4f73', '#2c3b57', '#c9a35a']],
  2: [['#6b4a3a', '#54402f', '#c9b48e'], ['#46586b', '#39485a', '#cfc2a8'], ['#7a3a32', '#5e2e29', '#d8c9a8'], ['#5f6b45', '#4c5638', '#b99a6a']],
};
export const TOWNSFOLK_KINDS = 4;

/** People who fill the streets: a porter, someone with a jar, a trader and an elder. */
export function townsperson(era: Era, kind: number): Model {
  const k = new MeshKit(71 + kind * 5 + era);
  const [tunic, skirt, extra] = DRESS[era][kind];
  const skin = ['#d9a47a', '#b57f58', '#e0b38c', '#8f5f42'][kind], hair = ['#3a271b', '#1f1713', '#7a5230', '#a9a39a'][kind];
  k.at(0, 0, 0, 0, () => {
    body(k, {
      skin, hair, tunic, skirt, legs: era >= 2 ? '#4b4038' : skin, long: kind === 1 || kind === 3, beard: kind === 3 || kind === 0, stride: 0,
      right: kind === 0 ? [[0.03, 0.46, 0.17], [0.03, 0.6, 0.13]] : kind === 3 ? HOLD(1) : HANG(1), left: kind === 1 ? HOLD(-1) : HANG(-1), sleeve: era === 0 ? undefined : tunic,
    });
    k.box(0.13, 0.022, 0.175, 0, 0.345, 0, '#4a3423');
    if (kind === 0) k.ball(0.085, 0.0, 0.67, 0.1, '#bda37a', 1, { tex: 'cloth' }).ball(0.04, 0.03, 0.75, 0.1, '#bda37a', 1, { tex: 'cloth' });
    if (kind === 1) { k.cyl(0.05, 0.035, 0.08, 0.14, 0.34, -0.04, '#a9623f', 9).cyl(0.026, 0.05, 0.04, 0.14, 0.42, -0.04, '#a9623f', 9); k.add(new THREE.SphereGeometry(0.078, 12, 8, 0, Math.PI * 2, 0, 1.9), extra, -0.012, 0.62, 0, { rz: 0.5, tex: 'cloth' }, 'box', true); }
    if (kind === 2) { k.cyl(0.13, 0.135, 0.012, 0, 0.655, 0, '#c9ac74', 12, { tex: 'thatch' }).cone(0.075, 0.07, 0, 0.665, 0, '#c9ac74', 12, { tex: 'thatch' }); k.cyl(0.07, 0.055, 0.09, -0.12, 0.38, 0, '#a08049', 10, { tex: 'thatch' }); }
    if (kind === 3) { limb(k, [0.15, 0, 0.09], [0.12, 0.6, 0.07], 0.012, 0.01, '#6b4a30'); trunk(k, 0.3, 0.215, 0.118, 0.115, extra, {}, 0.8); }
  }, 0.46);
  return k.build();
}
