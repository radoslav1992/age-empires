import * as THREE from 'three';
import { MeshKit, type Model, type Opts } from './MeshKit';
import { C } from './parts';

const GOLD = '#e0a63a', SILVER = '#c9d0d6', IVORY = '#efe3c6', CLAY = '#a5694a', DARK = '#2a1d14', SHINE: Opts = { slot: 'metal' };

/** A turned shape: radius and height, from the foot up. */
const turned = (k: MeshKit, profile: [number, number][], color: string, x = 0, y = 0, z = 0, o: Opts = {}) =>
  k.add(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(Math.max(0.001, r), h)), 22), color, x, y, z, { tex: 'plain', ...o }, 'lathe', true);
/** An arc of a ring standing upright and facing the viewer. */
const arc = (k: MeshKit, r: number, tube: number, x: number, y: number, z: number, color: string, from: number, sweep: number, o: Opts = {}) =>
  k.add(new THREE.TorusGeometry(r, tube, 7, 20, sweep).rotateZ(from), color, x, y, z, { tex: 'plain', ...o }, 'box', true);
const gem = (k: MeshKit, r: number, x: number, y: number, z: number, color: string) => k.ball(r, x, y, z, color, 1, { rough: 0.15, tex: 'plain' });
/** Leans a flat thing back a little, so that its face can be seen. */
const leaning = (k: MeshKit, y: number, fn: () => void) => k.at(0, y, 0, Math.PI / 4, fn);

/** Everything in the town's collection, each on its own cushion. */
const ITEMS: Record<string, (k: MeshKit) => void> = {
  // Finds from the marsh
  amber(k) {
    turned(k, [[0, 0], [0.2, 0.03], [0.3, 0.16], [0.28, 0.32], [0.16, 0.5], [0.05, 0.62], [0, 0.66]], '#f08a14', 0, 0.02, 0, { rough: 0.1 });
    k.ball(0.035, 0.06, 0.28, 0.27, DARK, 1).ball(0.022, 0.1, 0.31, 0.26, DARK, 1);
    for (const s of [-1, 1]) k.box(0.1, 0.008, 0.02, 0.05 + s * 0.05, 0.31, 0.27, DARK, { rz: s * 0.6 });
    turned(k, [[0.055, 0], [0.06, 0.05], [0.03, 0.09]], C.bronze, 0, 0.64, 0, SHINE);
    k.ring(0.05, 0.014, 0, 0.77, 0, C.bronze, { rx: Math.PI / 2, ...SHINE });
  },
  flute(k) {
    k.at(0, 0.12, 0, -0.6, () => {
      k.cyl(0.07, 0.085, 1.15, 0, -0.45, 0, IVORY, 12, { rz: Math.PI / 2, tex: 'plain' });
      for (const x of [-0.52, 0.52]) k.cyl(0.1, 0.1, 0.09, x, -0.045 + 0.13, 0, '#dccda6', 12, { rz: Math.PI / 2, tex: 'plain' });
      for (const x of [-0.05, 0.13, 0.31]) k.cyl(0.026, 0.026, 0.02, x, 0.195, 0, DARK, 9);
      k.cyl(0.03, 0.03, 0.02, -0.34, 0.195, 0, DARK, 9);
      for (const x of [-0.18, 0.44]) k.cyl(0.088, 0.088, 0.05, x, 0.105, 0, C.red, 12, { rz: Math.PI / 2, tex: 'cloth' });
    });
  },
  idol(k) {
    leaning(k, 0, () => {
      turned(k, [[0.2, 0], [0.26, 0.08], [0.24, 0.26], [0.15, 0.42], [0.17, 0.52], [0.12, 0.62], [0.06, 0.66]], CLAY);
      k.ball(0.15, 0, 0.74, 0, CLAY, 2, { tex: 'plain' });
      for (const s of [-1, 1]) { k.box(0.07, 0.018, 0.03, s * 0.055, 0.75, 0.135, DARK, { rz: s * -0.2 }).cyl(0.05, 0.055, 0.26, s * 0.2, 0.3, 0.06, CLAY, 8, { rz: s * -0.5, rx: -0.5, tex: 'plain' }); }
      k.box(0.03, 0.07, 0.04, 0, 0.67, 0.14, CLAY).box(0.05, 0.012, 0.02, 0, 0.645, 0.13, DARK).ring(0.15, 0.025, 0, 0.56, 0, '#c08a5e');
      for (let i = 0; i < 3; i++) k.box(0.2 - i * 0.05, 0.02, 0.02, 0, 0.12 + i * 0.07, 0.235 - i * 0.02, '#7d4a32');
      for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28; k.cone(0.035, 0.1, Math.cos(a) * 0.1, 0.84, Math.sin(a) * 0.1, '#8a5237', 5); }
    });
  },
  blade(k) {
    leaning(k, 0.1, () => {
      const s = new THREE.Shape(); s.moveTo(-0.12, 0); s.quadraticCurveTo(-0.24, 0.45, 0.02, 0.95); s.quadraticCurveTo(0.24, 0.45, 0.12, 0); s.closePath();
      k.add(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 1 }), C.flint, 0, 0.3, -0.03, { tex: 'rock' });
      k.cyl(0.075, 0.09, 0.36, 0, -0.04, 0, C.wood, 9).cyl(0.092, 0.092, 0.16, 0, 0.22, 0, C.hide, 9, { tex: 'cloth' });
      for (const y of [0.24, 0.3, 0.36]) k.ring(0.096, 0.012, 0, y, 0, C.woodDark);
      k.box(0.02, 0.2, 0.02, 0.11, 0.1, 0.02, C.red, { rz: 0.4, tex: 'cloth' });
    });
  },
  // The bronze hoard
  mirror(k) {
    leaning(k, 0.1, () => {
      k.cyl(0.36, 0.36, 0.05, 0, 0.66 - 0.025, 0, C.bronze, 26, { rx: Math.PI / 2 - 0.12, ...SHINE }).cyl(0.3, 0.3, 0.02, 0, 0.66, 0.035, '#f2d9a0', 26, { rx: Math.PI / 2 - 0.12, ...SHINE });
      k.cyl(0.035, 0.045, 0.36, 0, -0.06, 0, C.bronze, 9, SHINE).ball(0.06, 0, -0.04, 0, C.bronze, 1, SHINE);
      k.box(0.22, 0.06, 0.06, 0, 0.27, 0, C.bronze, SHINE); for (const s of [-1, 1]) k.ball(0.045, s * 0.12, 0.3, 0, GOLD, 1, SHINE);
    });
  },
  amphora(k) {
    turned(k, [[0.12, 0], [0.13, 0.04], [0.09, 0.08], [0.24, 0.26], [0.32, 0.48], [0.29, 0.66], [0.13, 0.8], [0.1, 0.98], [0.15, 1.04], [0.15, 1.08], [0.11, 1.08], [0.09, 1]], '#c2683a'); k.cyl(0.1, 0.1, 0.01, 0, 1.03, 0, DARK, 14);
    turned(k, [[0.315, 0], [0.325, 0.04], [0.325, 0.18], [0.315, 0.22]], DARK, 0, 0.38, 0);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; k.at(0, 0.49, 0, a, () => { k.box(0.09, 0.05, 0.012, 0, 0, 0.328, '#e0a878').box(0.03, 0.06, 0.012, 0.05, 0.03, 0.326, '#e0a878').box(0.012, 0.05, 0.012, -0.03, -0.04, 0.328, '#e0a878').box(0.012, 0.05, 0.012, 0.03, -0.04, 0.328, '#e0a878'); }); }
    k.at(0, 0, 0, Math.PI / 4, () => { for (const s of [-1, 1]) arc(k, 0.14, 0.024, s * 0.16, 0.84, 0, DARK, s > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI); });
  },
  lyre(k) {
    leaning(k, 0.05, () => {
      k.ball(0.27, 0, 0.22, 0, '#8a6a3c', 2, { tex: 'plain' }).ball(0.24, 0, 0.23, 0.07, '#c39a58', 2, { tex: 'plain' });
      for (const s of [-1, 1]) { arc(k, 0.32, 0.035, s * -0.02, 0.62, 0, C.woodLight, s > 0 ? -0.95 : Math.PI - 0.95, 1.9, { tex: 'wood' }); }
      k.cyl(0.03, 0.03, 0.66, 0, 0.92 - 0.33, 0, C.wood, 8, { rz: Math.PI / 2 });
      for (let i = 0; i < 7; i++) { const x = -0.12 + i * 0.04; k.cyl(0.005, 0.005, 0.66, x, 0.27, 0.13 - i * 0, GOLD, 4, { rx: -0.13, ...SHINE }).ball(0.018, x, 0.925, 0.03, C.red); }
      k.box(0.3, 0.03, 0.05, 0, 0.26, 0.28, C.woodDark);
      for (const s of [-1, 1]) k.ball(0.05, s * 0.31, 0.92, 0, GOLD, 1, SHINE);
    });
  },
  sundisc(k) {
    leaning(k, 0.12, () => {
      k.cyl(0.36, 0.36, 0.05, 0, 0.5, 0, GOLD, 30, { rx: Math.PI / 2, ...SHINE }).cyl(0.22, 0.22, 0.03, 0, 0.51, 0.035, '#f4c65a', 24, { rx: Math.PI / 2, ...SHINE }).ball(0.07, 0, 0.525, 0.05, C.red, 1, { rough: 0.2, tex: 'plain' });
      for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; k.cone(0.045, i % 2 ? 0.14 : 0.2, Math.cos(a) * (i % 2 ? 0.43 : 0.46), 0.525 + Math.sin(a) * (i % 2 ? 0.43 : 0.46) - (i % 2 ? 0.07 : 0.1), 0, GOLD, 4, { rz: a - Math.PI / 2, ...SHINE }); k.ball(0.02, Math.cos(a) * 0.29, 0.525 + Math.sin(a) * 0.29, 0.03, '#f9dc8c', 1, SHINE); }
      k.box(0.08, 0.16, 0.08, 0, -0.1, -0.03, C.woodDark);
    });
  },
  // The sailors' chest
  pearl(k) {
    const fan = () => {
      const s = new THREE.Shape(); s.moveTo(-0.1, 0);
      for (let i = 0; i <= 28; i++) { const a = Math.PI * (0.94 - (i / 28) * 0.88), r = 0.46 + Math.abs(Math.sin((i / 28) * Math.PI * 7)) * 0.045; s.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.05); }
      s.lineTo(0.1, 0); s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 2 });
    };
    leaning(k, 0, () => {
      k.add(fan(), '#d9b9b4', 0, 0.1, -0.24, { rx: -0.32, tex: 'plain', rough: 0.3 });
      for (let i = 0; i < 8; i++) { const a = Math.PI * (0.88 - i * 0.1086); k.at(0, 0, 0, 0, () => k.cyl(0.012, 0.006, 0.4, Math.cos(a) * 0.26, 0.13 + Math.sin(a) * 0.25 - 0.2, -0.235 - Math.sin(a) * 0.082, '#b98f8c', 5, { rz: a - Math.PI / 2, rx: -0.32, tex: 'plain' })); }
      k.add(fan(), '#c9a5a2', 0, 0.07, -0.22, { rx: Math.PI / 2 - 0.1, tex: 'plain', rough: 0.3 });
    });
    k.cyl(0.24, 0.18, 0.05, 0.05, 0.09, 0.05, '#f1e2e4', 18, { tex: 'cloth' });
    k.ball(0.15, 0.05, 0.25, 0.05, '#34344a', 3, { rough: 0.06, tex: 'plain' }).ball(0.028, 0.11, 0.36, 0.13, '#d5daec', 1, { rough: 0.1, tex: 'plain' });
  },
  compass(k) {
    k.cyl(0.42, 0.44, 0.14, 0, 0.02, 0, C.bronze, 30, SHINE).cyl(0.36, 0.36, 0.02, 0, 0.15, 0, IVORY, 30, { tex: 'plain' });
    for (let i = 0; i < 8; i++) k.at(0, 0.172, 0, (i / 8) * 6.283, () => k.box(i % 2 ? 0.02 : 0.045, 0.006, i % 2 ? 0.14 : 0.24, 0, 0, i % 2 ? 0.14 : 0.18, i % 2 ? '#7d8d96' : C.blue, { ry: 0 }));
    k.at(0, 0.19, 0, 0.5, () => { k.hip(0.07, 0.3, 0.02, 0, 0, 0.15, C.red, 0.1).hip(0.07, 0.3, 0.02, 0, 0, -0.15, SILVER, 0.1, SHINE); });
    k.ball(0.035, 0, 0.215, 0, GOLD, 1, SHINE).ring(0.4, 0.028, 0, 0.17, 0, GOLD, SHINE);
    k.at(0, 0, 0, Math.PI / 4, () => k.cyl(0.42, 0.42, 0.05, 0, 0.42, -0.5, C.bronze, 30, { rx: 1.25, ...SHINE }).cyl(0.36, 0.36, 0.02, 0, 0.44, -0.47, '#d9b26a', 30, { rx: 1.25, ...SHINE }));
  },
  bell(k) {
    turned(k, [[0.34, 0], [0.36, 0.03], [0.32, 0.09], [0.24, 0.24], [0.21, 0.42], [0.16, 0.52], [0, 0.55]], GOLD, 0, 0.16, 0, SHINE);
    k.ring(0.29, 0.016, 0, 0.32, 0, '#f4c65a', SHINE).ring(0.225, 0.014, 0, 0.5, 0, '#f4c65a', SHINE).ball(0.07, 0, 0.13, 0, C.bronze, 1, SHINE);
    k.at(0, 0, 0, Math.PI / 4, () => { for (const s of [-1, 1]) k.box(0.07, 0.98, 0.1, s * 0.46, 0, 0, C.wood); k.box(1.06, 0.09, 0.12, 0, 0.92, 0, C.woodLight).box(0.05, 0.24, 0.05, 0, 0.7, 0, C.iron); });
    k.cyl(0.018, 0.018, 0.2, 0.0, -0.02, 0, C.hide, 6);
  },
  bottle(k) {
    k.at(0, 0.24, 0, Math.PI / 4, () => {
      k.box(0.66, 0.05, 0.13, 0.04, -0.08, 0, '#3f6b8a').hip(0.34, 0.12, -0.07, 0.02, 0.05, 0, C.wood, 0.8).box(0.38, 0.05, 0.11, 0.02, -0.02, 0, C.wood);
      for (const [x, h] of [[-0.08, 0.26], [0.1, 0.22]]) { k.cyl(0.008, 0.01, h, x, 0.02, 0, C.woodDark, 5).box(0.13, h * 0.38, 0.012, x, 0.05, 0.005, IVORY, { tex: 'cloth' }).box(0.1, h * 0.28, 0.012, x, 0.06 + h * 0.4, 0.005, IVORY, { tex: 'cloth' }); }
      k.box(0.07, 0.03, 0.01, -0.05, 0.27, 0, C.red, { tex: 'cloth' });
      // Thin bands of glass stand in for the glass itself, so the ship stays in view.
      for (const s of [-1, 1]) arc(k, 0.25, 0.012, s * 0.3, 0.05, 0, '#a9d3cf', 0, Math.PI * 2, { ry: Math.PI / 2, rough: 0.05 });
      for (const a of [0.6, 2.5, 3.9, 5.4]) k.cyl(0.011, 0.011, 0.62, 0, 0.05 + Math.sin(a) * 0.25 - 0.31, Math.cos(a) * 0.25, '#a9d3cf', 6, { rz: Math.PI / 2, rough: 0.05 });
      k.cyl(0.08, 0.2, 0.2, 0.42, -0.05, 0, '#8fc4be', 14, { rz: -Math.PI / 2, rough: 0.05, tex: 'plain' }).cyl(0.075, 0.075, 0.2, 0.58, -0.05, 0, '#8fc4be', 12, { rz: -Math.PI / 2, rough: 0.05, tex: 'plain' }).cyl(0.07, 0.065, 0.13, 0.72, -0.015, 0, '#b98d5a', 10, { rz: -Math.PI / 2 });
      for (const x of [-0.24, 0.24]) k.box(0.07, 0.2, 0.46, x, -0.24, 0, C.woodDark);
    });
  },
  // Spoils of the keep
  crown(k) {
    k.cyl(0.36, 0.34, 0.16, 0, 0.02, 0, GOLD, 24, SHINE).cyl(0.31, 0.31, 0.12, 0, 0.09, 0, C.velvet, 20, { tex: 'cloth' });
    for (const y of [0.03, 0.17]) k.ring(0.365, 0.018, 0, y, 0, '#f4c65a', SHINE);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, tall = i % 2 === 0; k.at(Math.cos(a) * 0.35, 0.16, Math.sin(a) * 0.35, -a + Math.PI / 2, () => { k.cone(0.09, tall ? 0.34 : 0.2, 0, 0, 0, GOLD, 4, SHINE).ball(tall ? 0.045 : 0.03, 0, tall ? 0.36 : 0.22, 0, tall ? '#f4c65a' : IVORY, 1, SHINE); }); gem(k, 0.04, Math.cos(a) * 0.36, 0.1, Math.sin(a) * 0.36, tall ? '#b3262f' : '#2f6fa8'); }
  },
  rook(k) {
    turned(k, [[0.3, 0], [0.32, 0.05], [0.27, 0.12], [0.22, 0.16], [0.16, 0.3], [0.15, 0.56], [0.2, 0.62], [0.24, 0.66], [0.24, 0.7]], IVORY);
    k.cyl(0.25, 0.23, 0.12, 0, 0.7, 0, IVORY, 20, { tex: 'plain' }).cyl(0.17, 0.17, 0.02, 0, 0.815, 0, '#c9b88c', 16);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.at(Math.cos(a) * 0.2, 0.82, Math.sin(a) * 0.2, -a, () => k.box(0.09, 0.11, 0.14, 0, 0, 0, IVORY, { tex: 'plain' })); }
    k.ring(0.19, 0.016, 0, 0.22, 0, '#c9b88c').box(0.05, 0.12, 0.02, 0.105, 0.42, 0.105, '#6d5b3a', { ry: Math.PI / 4 });
  },
  goblet(k) {
    turned(k, [[0.24, 0], [0.25, 0.03], [0.1, 0.08], [0.05, 0.16], [0.08, 0.24], [0.045, 0.32], [0.06, 0.42], [0.22, 0.54], [0.27, 0.74], [0.28, 0.92], [0.25, 0.92], [0.24, 0.76]], SILVER, 0, 0, 0, SHINE);
    k.cyl(0.24, 0.24, 0.01, 0, 0.84, 0, '#5a1722', 18, { rough: 0.1 }).ring(0.28, 0.014, 0, 0.92, 0, GOLD, SHINE).ring(0.268, 0.02, 0, 0.64, 0, GOLD, SHINE);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; gem(k, 0.032, Math.cos(a) * 0.272, 0.74, Math.sin(a) * 0.272, i % 2 ? '#2f7a55' : '#b3262f'); }
  },
  seal(k) {
    k.at(0, 0, 0, 0.5, () => {
      k.box(0.86, 0.02, 0.6, 0, 0.02, 0.06, IVORY, { tex: 'plain' }); for (const z of [-0.23, 0.35]) k.cyl(0.05, 0.05, 0.88, 0, 0.05 - 0.44, z, '#d8c79c', 10, { rz: Math.PI / 2, tex: 'plain' });
      for (let i = 0; i < 4; i++) k.box(0.52 - (i === 3 ? 0.2 : 0), 0.004, 0.018, -0.1 - (i === 3 ? 0.1 : 0), 0.04, -0.12 + i * 0.08, '#6b5a44');
      k.cyl(0.14, 0.15, 0.035, 0.24, 0.035, 0.22, '#a5242c', 14, { rough: 0.25, tex: 'plain' }).cyl(0.095, 0.095, 0.012, 0.24, 0.068, 0.22, '#c23a40', 12, { rough: 0.25, tex: 'plain' });
      for (const s of [-1, 1]) k.box(0.05, 0.008, 0.2, 0.24 + s * 0.05, 0.03, 0.4, C.red, { ry: s * 0.2, tex: 'cloth' });
    });
    turned(k, [[0.13, 0], [0.14, 0.06], [0.06, 0.12], [0.05, 0.24], [0.09, 0.34], [0.1, 0.42], [0.05, 0.5], [0, 0.52]], GOLD, -0.2, 0.04, -0.16, SHINE);
  },
  // The scholars' cabinet
  hourglass(k) {
    turned(k, [[0.02, 0], [0.24, 0.04], [0.25, 0.2], [0.14, 0.36], [0.03, 0.43], [0.14, 0.5], [0.25, 0.66], [0.24, 0.82], [0.02, 0.86]], '#a9d3cf', 0, 0.09, 0, { rough: 0.06 });
    turned(k, [[0.255, 0], [0.262, 0.06], [0.2, 0.17], [0.05, 0.22]], '#e3bf6d', 0, 0.12, 0); turned(k, [[0.03, 0], [0.15, 0.1], [0.262, 0.2], [0.262, 0.24]], '#e3bf6d', 0, 0.5, 0);
    for (const y of [0, 0.95]) k.cyl(0.34, 0.34, 0.08, 0, y, 0, C.wood, 6).cyl(0.29, 0.29, 0.03, 0, y ? 0.93 : 0.075, 0, GOLD, 18, SHINE);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.26; turned(k, [[0.03, 0], [0.045, 0.1], [0.02, 0.24], [0.04, 0.43], [0.02, 0.62], [0.045, 0.76], [0.03, 0.88]], C.woodLight, Math.cos(a) * 0.29, 0.08, Math.sin(a) * 0.29, { tex: 'wood' }); }
  },
  astrolabe(k) {
    leaning(k, 0.1, () => {
      k.cyl(0.4, 0.4, 0.05, 0, 0.45, 0, C.bronze, 30, { rx: Math.PI / 2, ...SHINE }).cyl(0.33, 0.33, 0.02, 0, 0.46, 0.03, '#7b5a24', 28, { rx: Math.PI / 2, ...SHINE });
      arc(k, 0.36, 0.018, 0, 0.47, 0.04, GOLD, 0, 6.283, SHINE); arc(k, 0.2, 0.016, 0, 0.55, 0.05, GOLD, 0, 6.283, SHINE); arc(k, 0.3, 0.012, 0, 0.35, 0.05, GOLD, 0.35, 2.45, SHINE);
      for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; k.box(0.012, 0.03, 0.01, Math.cos(a) * 0.385, 0.455 + Math.sin(a) * 0.385, 0.03, '#f4d58a', { rz: a - Math.PI / 2 }); }
      k.box(0.7, 0.035, 0.02, 0, 0.455, 0.06, SILVER, { rz: 0.7, ...SHINE }).ball(0.04, 0, 0.47, 0.075, GOLD, 1, SHINE);
      k.box(0.12, 0.1, 0.04, 0, 0.84, 0, C.bronze, SHINE); arc(k, 0.065, 0.016, 0, 1.0, 0, GOLD, 0, 6.283, SHINE); k.box(0.2, 0.2, 0.06, 0, -0.1, -0.05, C.woodDark);
    });
  },
  quill(k) {
    turned(k, [[0.2, 0], [0.22, 0.04], [0.2, 0.2], [0.09, 0.27], [0.09, 0.33], [0.11, 0.36]], '#33506b', -0.08, 0, 0.1, { rough: 0.15 }); k.cyl(0.085, 0.085, 0.01, -0.08, 0.34, 0.1, '#14161e', 12, { rough: 0.05 });
    k.at(-0.08, 0.3, 0.1, Math.PI / 4, () => {
      k.cyl(0.008, 0.014, 0.95, 0.2, -0.05, 0, IVORY, 6, { rz: -0.42, tex: 'plain' });
      for (let i = 0; i < 13; i++) { const u = 0.3 + i * 0.055, w = Math.sin(Math.min(1, (i + 1.5) / 7) * 1.57) * (i > 9 ? 1.6 - i * 0.09 : 1) * 0.15; for (const s of [-1, 1]) k.box(w, 0.05, 0.012, 0.02 + u * 0.41 + s * w * 0.42, u * 0.9 - 0.02 + (s < 0 ? 0.03 : -0.02), 0, i % 4 === 1 ? '#c8d3da' : '#eef2f2', { rz: -0.42 + s * 0.5, tex: 'cloth' }); }
    });
    k.box(0.5, 0.03, 0.34, 0.22, 0, -0.12, IVORY, { ry: 0.5, tex: 'plain' }).box(0.32, 0.005, 0.015, 0.22, 0.03, -0.16, '#3d3a4a', { ry: 0.5 }).box(0.26, 0.005, 0.015, 0.22, 0.03, -0.08, '#3d3a4a', { ry: 0.5 });
  },
  globe(k) {
    turned(k, [[0.24, 0], [0.25, 0.04], [0.08, 0.09], [0.05, 0.2]], C.wood, 0, 0, 0, { tex: 'wood' });
    k.at(0, 0.56, 0, Math.PI / 4, () => {
      k.ball(0.33, 0, 0, 0, '#4d8ba0', 3, { rough: 0.4, tex: 'plain' });
      for (const [a, b, r] of [[0.2, 0.4, 0.13], [0.55, 0.12, 0.15], [0.35, -0.3, 0.1], [-0.6, 0.35, 0.12], [-0.45, -0.15, 0.13], [1.2, 0.3, 0.14], [1.4, -0.35, 0.1], [2.6, 0.2, 0.17], [-1.8, -0.1, 0.16]]) k.add(new THREE.SphereGeometry(r, 9, 7).scale(1, 0.8, 0.28).translate(0, 0, 0.312), '#c9a867', 0, 0, 0, { ry: a, rx: -b, tex: 'plain' }, 'box', true);
      arc(k, 0.38, 0.022, 0, 0, 0, GOLD, -Math.PI / 2 - 0.4, Math.PI + 0.35, { ry: 0, ...SHINE }); k.cyl(0.014, 0.014, 0.8, 0, -0.4, 0, GOLD, 6, { rz: -0.4, ...SHINE });
    });
  },
  // The masters' gallery
  mask(k) {
    leaning(k, 0.16, () => {
      const s = new THREE.Shape(); s.moveTo(0, 0.02); s.bezierCurveTo(0.12, -0.12, 0.46, -0.1, 0.5, 0.2); s.bezierCurveTo(0.42, 0.4, 0.16, 0.34, 0, 0.27); s.bezierCurveTo(-0.16, 0.34, -0.42, 0.4, -0.5, 0.2); s.bezierCurveTo(-0.46, -0.1, -0.12, -0.12, 0, 0.02);
      for (const e of [-1, 1]) { const h = new THREE.Path(); h.absellipse(e * 0.21, 0.14, 0.1, 0.055, 0, Math.PI * 2, false, e * 0.25); s.holes.push(h); }
      k.add(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 10 }), '#7a2140', 0, 0.2, 0, { tex: 'plain', rough: 0.35 });
      for (const e of [-1, 1]) { arc(k, 0.11, 0.014, e * 0.21, 0.34, 0.08, GOLD, 0, 6.283, { ...SHINE }); for (let i = 0; i < 4; i++) k.box(0.055, 0.42 - i * 0.05, 0.014, e * (0.2 + i * 0.09), 0.46, -0.01 - i * 0.012, ['#3b7a6e', '#e0a63a', '#4a4f8c', '#c24a3a'][i], { rz: e * -(0.12 + i * 0.2), tex: 'cloth' }); }
      gem(k, 0.05, 0, 0.43, 0.09, '#3b9a86'); k.cyl(0.018, 0.02, 0.5, 0.42, -0.14, 0, GOLD, 7, { rz: -0.12, ...SHINE });
    });
  },
  violin(k) {
    leaning(k, 0.06, () => {
      const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.24, -0.02, 0.27, 0.2, 0.17, 0.3); s.bezierCurveTo(0.13, 0.35, 0.13, 0.4, 0.17, 0.45); s.bezierCurveTo(0.23, 0.58, 0.12, 0.66, 0, 0.64);
      s.bezierCurveTo(-0.12, 0.66, -0.23, 0.58, -0.17, 0.45); s.bezierCurveTo(-0.13, 0.4, -0.13, 0.35, -0.17, 0.3); s.bezierCurveTo(-0.27, 0.2, -0.24, -0.02, 0, 0);
      k.add(new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2, curveSegments: 10 }), '#a24d1d', 0, 0.02, -0.04, { tex: 'plain', rough: 0.18 });
      k.box(0.06, 0.62, 0.035, 0, 0.42, 0.075, DARK).box(0.05, 0.3, 0.05, 0, 0.78, 0.03, '#8a4119').ball(0.05, 0, 1.1, 0.03, '#8a4119', 1).box(0.13, 0.06, 0.03, 0, 0.24, 0.085, IVORY).box(0.07, 0.16, 0.03, 0, 0.05, 0.075, DARK);
      for (let i = 0; i < 4; i++) { k.cyl(0.004, 0.004, 0.86, -0.021 + i * 0.014, 0.18, 0.115, SILVER, 4, SHINE); k.cyl(0.012, 0.012, 0.09, i % 2 ? 0.05 : -0.05, 0.93 + i * 0.035 - 0.045, 0.03, DARK, 6, { rz: Math.PI / 2 }); }
      for (const e of [-1, 1]) k.box(0.014, 0.12, 0.012, e * 0.095, 0.2, 0.068, DARK, { rz: e * -0.15 });
      k.cyl(0.011, 0.011, 1.05, 0.34, 0, 0.02, C.woodDark, 6, { rz: 0.16 }).cyl(0.004, 0.004, 0.98, 0.315, 0.03, 0.05, IVORY, 4, { rz: 0.16 });
    });
  },
  bust(k) {
    k.box(0.4, 0.14, 0.36, 0, 0, 0, '#8b8478', { ry: Math.PI / 4, tex: 'ashlar' }); turned(k, [[0.13, 0], [0.09, 0.07], [0.11, 0.12]], C.marble, 0, 0.14, 0);
    leaning(k, 0.24, () => {
      k.ball(0.26, 0, 0.1, 0, C.marble, 2, { tex: 'plain' }).box(0.6, 0.16, 0.24, 0, 0.02, -0.02, C.marble, { tex: 'plain' }); for (const s of [-1, 1]) k.ball(0.13, s * 0.27, 0.13, -0.01, C.marble, 2, { tex: 'plain' });
      k.box(0.5, 0.05, 0.05, 0, 0.12, 0.2, '#cfc3ab', { rz: 0.35 }).box(0.46, 0.05, 0.05, -0.02, 0.03, 0.2, '#cfc3ab', { rz: 0.42 });
      k.cyl(0.085, 0.11, 0.2, 0, 0.26, 0, C.marble, 12, { tex: 'plain' }); k.add(new THREE.SphereGeometry(0.17, 16, 12).scale(0.86, 1.15, 1), C.marble, 0, 0.58, 0.01, { tex: 'plain' }, 'box', true);
      k.box(0.05, 0.1, 0.07, 0, 0.53, 0.16, C.marble, { rx: -0.15, tex: 'plain' }).box(0.2, 0.03, 0.05, 0, 0.62, 0.14, '#e8dfcc', { tex: 'plain' }).box(0.09, 0.016, 0.03, 0, 0.485, 0.155, '#a89c84'); for (const s of [-1, 1]) k.ball(0.022, s * 0.06, 0.6, 0.15, '#b9ad95', 1).box(0.03, 0.08, 0.06, s * 0.15, 0.54, 0, C.marble, { tex: 'plain' });
      for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 0.03 + i * 0.009; k.ball(0.055, Math.cos(a) * r, 0.75 - i * 0.006, Math.sin(a) * r - 0.03, '#d2c7b1', 1, { tex: 'plain' }); }
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(0.028, 0.06, 0.05, s * 0.155, 0.6 + (i % 5) * 0.025, 0.1 - i * 0.026, '#9aa86a', { rz: s * 0.6, tex: 'plain' });
    });
  },
  watch(k) {
    leaning(k, 0.12, () => {
      k.cyl(0.36, 0.36, 0.09, 0, 0.36, 0, GOLD, 30, { rx: Math.PI / 2, ...SHINE }).cyl(0.31, 0.31, 0.02, 0, 0.395, 0.045, '#f6efdc', 28, { rx: Math.PI / 2, tex: 'plain' }); arc(k, 0.335, 0.024, 0, 0.4, 0.05, '#f4c65a', 0, 6.283, SHINE);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; k.box(i % 3 ? 0.014 : 0.026, i % 3 ? 0.03 : 0.06, 0.008, Math.cos(a) * 0.25, 0.4 + Math.sin(a) * 0.25 - (i % 3 ? 0.015 : 0.03), 0.062, DARK, { rz: a - Math.PI / 2 }); }
      k.box(0.024, 0.16, 0.012, 0, 0.4, 0.068, '#22344a').box(0.02, 0.22, 0.012, 0, 0.4, 0.074, '#22344a').ball(0.026, 0, 0.405, 0.075, GOLD, 1, SHINE);
      k.cyl(0.045, 0.045, 0.09, 0, 0.75, 0, GOLD, 10, SHINE); arc(k, 0.085, 0.018, 0, 0.9, 0, GOLD, 0, 6.283, SHINE);
      for (let i = 0; i < 9; i++) arc(k, 0.035, 0.011, 0.09 + i * 0.045, 0.93 - i * i * 0.0125, 0.01, GOLD, 0, 6.283, { ry: i % 2 ? 1.2 : 0, ...SHINE });
    });
  },
};

/** A treasure on its cushion. */
export function treasureModel(id: string): Model {
  const k = new MeshKit(11);
  k.cyl(0.62, 0.66, 0.08, 0, -0.16, 0, C.woodDark, 30).ring(0.63, 0.018, 0, -0.08, 0, GOLD, SHINE).cyl(0.52, 0.58, 0.08, 0, -0.08, 0, '#5a2a3c', 26, { tex: 'cloth' });
  ITEMS[id](k);
  return k.build();
}
