import * as THREE from 'three';
import { MeshKit, type Model } from './MeshKit';
import { limb, type V3 } from './people';

/** A body along x with four legs. Built about 0.6 long and scaled down by `size`. */
function beast(seed: number, size: number, draw: (k: MeshKit) => void): Model {
  const k = new MeshKit(seed);
  k.at(0, 0, 0, 0, () => draw(k), size);
  return k.build();
}

function legs(k: MeshKit, length: number, height: number, width: number, thick: number, color: string): void {
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    limb(k, [x * length, height, z * width], [x * length + x * 0.012, height * 0.5, z * width], thick, thick * 0.62, color);
    limb(k, [x * length + x * 0.012, height * 0.5, z * width], [x * length, 0, z * width], thick * 0.62, thick * 0.5, color);
  }
}

export function deer(grazing: boolean, stag: boolean): Model {
  const coat = stag ? '#7d5c40' : '#a1805a', pale = '#d9c4a0';
  return beast(81, 0.72, (k) => {
    legs(k, 0.17, 0.3, 0.055, 0.032, coat);
    k.add(new THREE.SphereGeometry(0.115, 12, 9).scale(2.05, 1, 0.82), coat, 0, 0.36, 0, { tex: 'cloth' }, 'ball', true);
    k.ball(0.055, -0.22, 0.4, 0, pale, 1, { tex: 'cloth' });
    const head: V3 = grazing ? [0.42, 0.1, 0] : [0.33, 0.64, 0];
    limb(k, [0.17, 0.4, 0], head, 0.07, 0.036, coat, { tex: 'cloth' });
    const nose: V3 = grazing ? [0.45, 0.02, 0] : [0.44, 0.61, 0];
    limb(k, head, nose, 0.045, 0.022, coat, { tex: 'cloth' });
    for (const z of [-1, 1]) {
      limb(k, [head[0] - 0.01, head[1] + 0.03, z * 0.03], [head[0] - 0.05, head[1] + 0.08, z * 0.09], 0.016, 0.006, pale);
      if (stag) for (const [a, b] of [[[0, 0.04, 0.02], [-0.05, 0.17, 0.09]], [[-0.05, 0.17, 0.09], [-0.01, 0.29, 0.11]], [[-0.05, 0.17, 0.09], [0.05, 0.2, 0.11]], [[-0.02, 0.09, 0.05], [0.06, 0.12, 0.06]]] as const) limb(k, [head[0] + a[0], head[1] + a[1], z * a[2]], [head[0] + b[0], head[1] + b[1], z * b[2]], 0.011, 0.007, '#cdb893');
    }
  });
}

export function sheep(grazing: boolean, dark: boolean): Model {
  const wool = dark ? '#6d6257' : '#e6dfcd', face = '#4a4038';
  return beast(82, 0.55, (k) => {
    legs(k, 0.12, 0.2, 0.06, 0.022, face);
    for (const [x, y, r] of [[0, 0.3, 0.15], [-0.11, 0.29, 0.13], [0.11, 0.3, 0.125]] as const) k.ball(r, x, y, 0, wool, 1, { tex: 'leaf' });
    const head: V3 = grazing ? [0.27, 0.1, 0] : [0.27, 0.38, 0];
    limb(k, [0.16, 0.32, 0], head, 0.06, 0.045, wool, { tex: 'leaf' });
    limb(k, head, [head[0] + 0.07, head[1] - (grazing ? 0.07 : 0.03), 0], 0.045, 0.028, face);
    for (const z of [-1, 1]) limb(k, [head[0], head[1] + 0.02, z * 0.03], [head[0] - 0.02, head[1] + 0.01, z * 0.08], 0.014, 0.008, face);
  });
}

export function duck(): Model {
  return beast(83, 0.5, (k) => {
    k.add(new THREE.SphereGeometry(0.1, 12, 8).scale(1.7, 0.75, 0.9), '#a39a8c', 0, 0.045, 0, { tex: 'cloth' }, 'ball', true);
    k.ball(0.05, -0.15, 0.09, 0, '#e8e2d4').ball(0.07, 0.11, 0.07, 0, '#6b4632');
    limb(k, [0.12, 0.08, 0], [0.16, 0.19, 0], 0.035, 0.028, '#2f5d45');
    k.ball(0.043, 0.17, 0.2, 0, '#2f5d45');
    limb(k, [0.2, 0.195, 0], [0.26, 0.185, 0], 0.016, 0.012, '#d8a13a');
  });
}

/** A bird in flight. The wing material beats everything that lies away from the body. */
export function bird(gull: boolean): Model {
  const back = gull ? '#e9ebea' : '#4a4640', tip = gull ? '#565b60' : '#2e2b28';
  return beast(84, gull ? 0.62 : 0.5, (k) => {
    k.add(new THREE.SphereGeometry(0.05, 10, 7).scale(2.6, 0.9, 1), back, 0, 0, 0, { tex: 'plain' }, 'ball', true);
    k.ball(0.036, 0.13, 0.014, 0, back);
    k.cone(0.012, 0.05, 0.175, -0.015, 0, gull ? '#e0a53a' : '#6b5a3c', 5, { rz: -Math.PI / 2 });
    k.box(0.12, 0.008, 0.07, -0.16, 0, 0, tip);
    for (const z of [-1, 1]) for (const [reach, chord, from, color] of [[0.2, 0.12, 0.02, back], [0.2, 0.085, 0.2, back], [0.12, 0.05, 0.38, tip]] as const) {
      const g = new THREE.BoxGeometry(chord, 0.008, reach), p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getZ(i) * z > 0) p.setX(i, p.getX(i) * 0.72 - chord * 0.16);
      k.add(g, color, 0.02 - from * 0.16, 0.012, z * (from + reach / 2), { tex: 'plain' });
    }
  });
}
