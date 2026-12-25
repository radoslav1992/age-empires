import * as THREE from 'three';
import type { UnitId } from '../game/types';
import { MeshKit, type Model } from './MeshKit';
import { body, limb, trunk } from './people';

const cache = new Map<string, Model>();
const STEEL = '#9aa2ab', BRONZE = '#c08a42', WOOD = '#7a5a3e', LEATHER = '#5b3f2a';

/** One soldier facing +x, about 0.75 tall. */
export function unitModel(type: UnitId, side: 'player' | 'enemy'): Model {
  const key = `${type}:${side}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const k = new MeshKit(type.length * 7 + side.length);
  const mine = side === 'player';
  const team = mine ? '#2c69a0' : '#a93528', dark = mine ? '#1f4a73' : '#7a241b', skin = mine ? '#d9a47a' : '#c08b62', hair = mine ? '#4a2e1b' : '#231a15';
  SOLDIERS[type](k, { team, dark, skin, hair });
  const model = k.build();
  cache.set(key, model);
  return model;
}

interface Kit { team: string; dark: string; skin: string; hair: string }
const metal = { slot: 'metal' as const };

const shieldBoss = (k: MeshKit, x: number, y: number, z: number, r: number, face: string, rim: string): void => {
  k.at(x, y, z, 0, () => {
    k.add(new THREE.SphereGeometry(r * 1.5, 18, 5, 0, Math.PI * 2, 0, 0.73).translate(0, -r * 1.12, 0), face, 0, 0, 0, { rz: -Math.PI / 2, tex: 'planks' }, 'box', true);
    k.add(new THREE.TorusGeometry(r, 0.012, 6, 22).rotateY(Math.PI / 2), rim, 0, 0, 0, metal, 'box', true).ball(0.032, r * 0.38, 0, 0, rim, 1, metal);
  });
};

const SOLDIERS: Record<UnitId, (k: MeshKit, c: Kit) => void> = {
  club(k, { team, skin, hair }) {
    body(k, { skin, hair, legs: skin, tunic: '#8f6a48', skirt: '#7a573a', beard: true, stride: 0.07, boots: '#5b4630', right: [[0.05, 0.47, 0.18], [0.12, 0.58, 0.15]], left: [[0.05, 0.38, -0.15], [0.13, 0.4, -0.1]] });
    // Fur over one shoulder, war paint, a sash in the band's colour.
    k.add(new THREE.CylinderGeometry(0.075, 0.13, 0.12, 10).scale(0.8, 1, 1), '#6b5138', -0.01, 0.485, 0, { rx: 0.18, tex: 'thatch' }, 'box', true);
    k.box(0.022, 0.24, 0.05, 0.07, 0.33, 0, team, { rx: 0.62, tex: 'cloth' }).box(0.022, 0.24, 0.05, -0.072, 0.33, 0, team, { rx: -0.62, tex: 'cloth' });
    trunk(k, 0.335, 0.035, 0.09, 0.09, team, {}, 0.78);
    k.box(0.012, 0.014, 0.07, 0.066, 0.617, 0, team);
    limb(k, [0.1, 0.55, 0.15], [0.3, 0.84, 0.15], 0.016, 0.05, WOOD, { tex: 'wood' }); k.ball(0.053, 0.305, 0.85, 0.15, WOOD, 1, { tex: 'wood' });
    for (let i = 0; i < 5; i++) k.boulder(0.022, 0.29 + Math.cos(i * 1.26) * 0.045, 0.83 + (i % 2) * 0.03, 0.15 + Math.sin(i * 1.26) * 0.05, '#5f5f5b');
  },
  spear(k, { team, dark, skin, hair }) {
    body(k, { skin, hair, legs: skin, tunic: team, skirt: dark, stride: 0.08, right: [[0.02, 0.4, 0.17], [0.12, 0.42, 0.16]], left: [[0.06, 0.4, -0.15], [0.14, 0.38, -0.12]] });
    trunk(k, 0.35, 0.16, 0.088, 0.115, BRONZE, metal, 0.74);
    for (let i = 0; i < 7; i++) { const a = -1.3 + i * 0.43; k.box(0.014, 0.12, 0.04, Math.cos(a) * 0.088, 0.225, Math.sin(a) * 0.115, LEATHER, { ry: -a }); }
    for (const z of [-0.055, 0.055]) limb(k, [z > 0 ? 0.06 : -0.03, 0.17, z], [z > 0 ? 0.08 : -0.08, 0.05, z], 0.037, 0.028, BRONZE, metal);
    // Crested helmet with cheek guards.
    k.add(new THREE.SphereGeometry(0.08, 14, 8, 0, Math.PI * 2, 0, 1.75), BRONZE, 0, 0.622, 0, { rz: 0.22, ...metal }, 'box', true);
    for (const s of [-1, 1]) k.box(0.045, 0.06, 0.012, 0.045, 0.555, s * 0.062, BRONZE, metal);
    for (let i = 0; i < 7; i++) { const a = 0.5 + i * 0.32; k.box(0.05, 0.065, 0.026, Math.cos(a) * 0.105, 0.615 + Math.sin(a) * 0.105, 0, team, { rz: a - Math.PI / 2, tex: 'thatch' }); }
    limb(k, [0.1, 0.02, 0.17], [0.17, 1.02, 0.15], 0.011, 0.01, WOOD, { tex: 'wood' }); k.cone(0.028, 0.13, 0.174, 1.02, 0.15, BRONZE, 4, metal);
    shieldBoss(k, 0.17, 0.36, -0.1, 0.165, team, BRONZE);
  },
  archer(k, { team, dark, skin, hair }) {
    body(k, { skin, hair, legs: '#5d4c36', tunic: dark, skirt: dark, stride: 0.09, boots: LEATHER, sleeve: dark, right: [[-0.08, 0.5, 0.17], [0.03, 0.51, 0.07]], left: [[0.12, 0.49, -0.12], [0.24, 0.5, -0.06]] });
    trunk(k, 0.33, 0.028, 0.093, 0.093, LEATHER, {}, 0.8);
    k.box(0.02, 0.26, 0.03, 0.072, 0.32, 0, LEATHER, { rx: -0.62 });
    // Hood and short mantle.
    k.add(new THREE.SphereGeometry(0.084, 14, 8, 0, Math.PI * 2, 0, 1.95), team, -0.014, 0.622, 0, { rz: 0.55, tex: 'cloth' }, 'box', true);
    k.add(new THREE.CylinderGeometry(0.055, 0.135, 0.09, 12).scale(0.85, 1, 1), team, -0.005, 0.5, 0, { tex: 'cloth' }, 'box', true).cone(0.04, 0.1, -0.09, 0.6, 0, team, 8, { rz: 1.1, tex: 'cloth' });
    // Quiver, drawn bow and nocked arrow.
    limb(k, [-0.1, 0.32, -0.05], [-0.14, 0.56, 0.06], 0.032, 0.036, LEATHER); for (let i = 0; i < 4; i++) limb(k, [-0.135 + (i % 2) * 0.02, 0.55, 0.05 + i * 0.008], [-0.15 + (i % 2) * 0.02, 0.65, 0.09 + i * 0.012], 0.006, 0.012, '#e6dcc4');
    const bow = (t: number): [number, number, number] => [0.25 - t * t * 0.13, 0.5 + t * 0.29, -0.06];
    for (let i = -4; i < 4; i++) limb(k, bow(i / 4), bow((i + 1) / 4), 0.013 - Math.abs(i + 0.5) * 0.0016, 0.013 - Math.abs(i + 0.5) * 0.0016, '#9a6b3c', { tex: 'wood' });
    limb(k, bow(1), [0.03, 0.51, 0.04], 0.003, 0.003, '#efe6d2'); limb(k, bow(-1), [0.03, 0.51, 0.04], 0.003, 0.003, '#efe6d2');
    limb(k, [0.03, 0.51, 0.04], [0.31, 0.5, -0.05], 0.006, 0.006, '#b98d56'); k.cone(0.012, 0.035, 0.33, 0.485, -0.057, STEEL, 4, { rz: -Math.PI / 2, slot: 'metal' });
  },
  heavy(k, { team, dark, skin, hair }) {
    body(k, { skin, hair, legs: '#595f66', tunic: '#7b828a', skirt: dark, stride: 0.07, boots: STEEL, sleeve: '#7b828a', right: [[0.0, 0.4, 0.18], [0.1, 0.45, 0.18]], left: [[0.07, 0.39, -0.15], [0.14, 0.37, -0.12]] });
    trunk(k, 0.345, 0.17, 0.093, 0.122, STEEL, metal, 0.78);
    trunk(k, 0.2, 0.15, 0.13, 0.095, team, {}, 0.78); k.box(0.012, 0.3, 0.1, 0.1, 0.2, 0, team, { tex: 'cloth' }).box(0.014, 0.05, 0.05, 0.102, 0.39, 0, '#d2a23c', { rx: Math.PI / 4 });
    for (const s of [-1, 1]) { k.add(new THREE.SphereGeometry(0.062, 12, 6, 0, Math.PI * 2, 0, 1.6), STEEL, 0, 0.485, s * 0.118, metal, 'box', true); limb(k, [s * 0.04, 0.18, s * 0.054], [s * 0.066, 0.05, s * 0.055], 0.04, 0.032, STEEL, metal); }
    // Great helm with eye slit and a small plume.
    k.cyl(0.076, 0.084, 0.15, 0, 0.545, 0, STEEL, 14, metal).cone(0.077, 0.05, 0, 0.695, 0, STEEL, 14, metal);
    k.box(0.02, 0.014, 0.11, 0.073, 0.625, 0, '#14171b').box(0.018, 0.12, 0.014, 0.078, 0.55, 0, '#c99a3c', metal);
    for (let i = 0; i < 4; i++) k.box(0.05, 0.05, 0.022, -0.02 - i * 0.032, 0.745 - i * i * 0.012, 0, team, { rz: 0.3 + i * 0.35, tex: 'thatch' });
    // Longsword and heater shield.
    limb(k, [0.1, 0.45, 0.18], [0.3, 0.86, 0.17], 0.016, 0.012, '#c9d0d8', metal); k.box(0.024, 0.018, 0.12, 0.125, 0.49, 0.18, '#c99a3c', { rz: -0.45, slot: 'metal' }).ball(0.018, 0.085, 0.42, 0.18, '#c99a3c', 1, metal);
    const s = new THREE.Shape(); s.moveTo(-0.13, 0.17); s.lineTo(0.13, 0.17); s.quadraticCurveTo(0.14, -0.05, 0, -0.2); s.quadraticCurveTo(-0.14, -0.05, -0.13, 0.17);
    const plate = (scale: number, t: number, color: string, x: number, o = {}) => k.add(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).scale(scale, scale, 1).rotateY(Math.PI / 2), color, x, 0.36, -0.12, { ry: 0.12, ...o });
    plate(1.08, 0.016, STEEL, 0.155, metal); plate(1, 0.01, team, 0.17, { tex: 'planks' });
    k.box(0.012, 0.3, 0.035, 0.184, 0.2, -0.122, '#d2a23c', { ry: 0.12 }).box(0.012, 0.035, 0.22, 0.184, 0.4, -0.122, '#d2a23c', { ry: 0.12 });
  },
  musket(k, { team, dark, skin, hair }) {
    body(k, { skin, hair, legs: '#4a4650', tunic: team, skirt: dark, stride: 0.09, boots: LEATHER, sleeve: team, right: [[-0.05, 0.42, 0.17], [0.07, 0.49, 0.11]], left: [[0.1, 0.42, -0.13], [0.23, 0.49, 0.03]] });
    // Lace collar, a bandolier of powder flasks, a short cloak.
    trunk(k, 0.505, 0.03, 0.115, 0.06, '#efe6d2', {}, 0.8); trunk(k, 0.335, 0.03, 0.093, 0.093, LEATHER, {}, 0.8);
    k.box(0.02, 0.26, 0.035, 0.075, 0.32, 0, LEATHER, { rx: 0.62 }); for (let i = 0; i < 4; i++) k.cyl(0.011, 0.013, 0.045, 0.09, 0.36 + i * 0.04, 0.055 - i * 0.034, '#b98d56', 5, { tex: 'wood' });
    k.box(0.02, 0.27, 0.19, -0.092, 0.24, 0, dark, { rz: -0.14, tex: 'cloth' });
    // Wide hat with a plume.
    k.cyl(0.128, 0.132, 0.014, 0, 0.652, 0, '#33291f', 14, { rz: 0.08, tex: 'cloth' }).cyl(0.058, 0.074, 0.075, -0.004, 0.66, 0, '#33291f', 12, { tex: 'cloth' }).cyl(0.076, 0.076, 0.018, -0.002, 0.666, 0, team, 12, { tex: 'cloth' });
    for (let i = 0; i < 5; i++) k.ball(0.028 - i * 0.003, -0.03 - i * 0.034, 0.71 + Math.sin(i * 0.8) * 0.035, 0.066, '#f3ead6', 1, { tex: 'thatch' });
    // Musket levelled at the shoulder, sword at the hip.
    limb(k, [-0.03, 0.46, 0.1], [0.12, 0.505, 0.085], 0.024, 0.017, WOOD, { tex: 'wood' }); limb(k, [0.1, 0.5, 0.086], [0.34, 0.525, 0.04], 0.016, 0.012, WOOD, { tex: 'wood' }); limb(k, [0.12, 0.52, 0.083], [0.46, 0.548, 0.02], 0.0105, 0.0095, STEEL, metal);
    k.box(0.035, 0.03, 0.02, 0.1, 0.52, 0.1, STEEL, metal);
    limb(k, [0.03, 0.34, -0.1], [-0.17, 0.14, -0.14], 0.009, 0.007, STEEL, metal); k.ball(0.02, 0.035, 0.345, -0.1, BRONZE, 1, metal);
  },
};
