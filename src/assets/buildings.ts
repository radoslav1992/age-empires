import * as THREE from 'three';
import type { Era } from '../game/types';
import { MeshKit, type Model } from './MeshKit';
import { townHall } from './townhall';

const C = {
  thatch: '#d8a545', thatchLight: '#e6bb62', thatchDark: '#b98634', wood: '#8b5c36', woodDark: '#5f3d25', woodLight: '#bb8a56',
  daub: '#cfa678', hide: '#d8bb92', stone: '#a9a49a', stoneLight: '#c6c1b5', stoneDark: '#7d7a74',
  lime: '#f4e8cd', limeDark: '#dfcca3', terra: '#cf6a3d', terraDark: '#a94f2b', bronze: '#d3923f',
  plaster: '#f5ead2', slate: '#54688a', brick: '#b0563f', iron: '#5a616b', leaf: '#6f9f45', leafDark: '#4f7f3a', leafLight: '#93bb55',
  blue: '#2e7c9e', red: '#d2503f', gold: '#f2b73a', water: '#58bfd0', earth: '#b98f5c', window: '#ffd27a',
};

function shrub(k: MeshKit, x: number, z: number, r = 0.12): void {
  k.ball(r, x, r * 0.8, z, C.leaf, 1).ball(r * 0.7, x + r * 0.8, r * 0.6, z + r * 0.3, C.leafLight, 1);
}
function barrel(k: MeshKit, x: number, z: number, s = 1): void {
  k.cyl(0.09 * s, 0.09 * s, 0.2 * s, x, 0, z, C.wood, 8).cyl(0.1 * s, 0.1 * s, 0.03, x, 0.12 * s, z, C.iron, 8);
}
function crate(k: MeshKit, x: number, z: number, s = 0.2, ry = 0.3): void {
  k.box(s, s, s, x, 0, z, C.woodLight, { ry }).box(s * 1.06, s * 0.18, s * 1.06, x, s * 0.4, z, C.wood, { ry });
}
function fence(k: MeshKit, w: number, d: number, gap: number): void {
  const post = (x: number, z: number) => k.cyl(0.035, 0.035, 0.32, x, 0, z, C.woodDark, 5);
  for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.28) { post(x, -d / 2); if (Math.abs(x) > gap) post(x, d / 2); }
  for (let z = -d / 2 + 0.28; z < d / 2; z += 0.28) { post(-w / 2, z); post(w / 2, z); }
  k.box(w, 0.04, 0.03, 0, 0.2, -d / 2, C.wood).box(0.03, 0.04, d, -w / 2, 0.2, 0, C.wood).box(0.03, 0.04, d, w / 2, 0.2, 0, C.wood);
  const side = w / 2 - gap;
  for (const s of [-1, 1]) k.box(side, 0.04, 0.03, s * (gap + side / 2), 0.2, d / 2, C.wood);
}
function windowAt(k: MeshKit, x: number, y: number, z: number, side: 'z' | 'x', w = 0.16, h = 0.2): void {
  if (side === 'z') k.box(w + 0.05, h + 0.05, 0.03, x, y - 0.025, z, C.woodDark).box(w, h, 0.05, x, y, z, C.window, { slot: 'glow' });
  else k.box(0.03, h + 0.05, w + 0.05, x, y - 0.025, z, C.woodDark).box(0.05, h, w, x, y, z, C.window, { slot: 'glow' });
}

type Builder = (k: MeshKit, level: number) => void;

const BUILDERS: Record<string, Builder> = {
  // --- Stone Age ---------------------------------------------------------------
  hut(k) {
    k.cyl(0.86, 0.9, 0.06, 0, 0, 0, C.earth, 12);
    const hut = (x: number, z: number, s: number, ry: number) => k.at(x, 0.04, z, ry, () => {
      k.cyl(0.44, 0.47, 0.42, 0, 0, 0, C.daub, 10);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + 0.3; k.cyl(0.03, 0.03, 0.46, Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46, C.wood, 4); }
      k.cone(0.66, 0.4, 0, 0.38, 0, C.thatchDark, 10).cone(0.52, 0.42, 0, 0.55, 0, C.thatch, 10).cone(0.32, 0.4, 0, 0.78, 0, C.thatchLight, 10);
      k.cyl(0.025, 0.025, 0.3, 0.03, 1.08, 0, C.woodDark, 4, { rz: 0.4 }).cyl(0.025, 0.025, 0.3, -0.03, 1.08, 0, C.woodDark, 4, { rz: -0.4 });
      k.box(0.24, 0.34, 0.12, 0, 0, 0.42, C.woodDark).box(0.32, 0.05, 0.16, 0, 0.33, 0.43, C.woodLight);
    }, s);
    hut(-0.2, -0.2, 1.05, 0.5);
    hut(0.5, 0.42, 0.62, 0.9);
    k.cyl(0.02, 0.02, 0.4, -0.7, 0, 0.55, C.wood, 4).cyl(0.02, 0.02, 0.4, -0.25, 0, 0.72, C.wood, 4);
    k.box(0.5, 0.2, 0.02, -0.47, 0.18, 0.635, C.hide, { ry: -0.36 });
    shrub(k, 0.62, -0.62);
  },
  workshop(k) {
    k.box(1.8, 0.05, 1.8, 0, 0, 0, C.earth);
    // Open lean-to on posts.
    for (const x of [-0.7, 0.35]) { k.cyl(0.05, 0.06, 0.95, x, 0, -0.72, C.wood, 6).cyl(0.05, 0.06, 0.68, x, 0, 0.12, C.wood, 6); }
    k.box(1.35, 0.08, 1.15, -0.17, 0.84, -0.3, C.thatch, { rx: 0.3 }).box(1.4, 0.06, 0.5, -0.17, 1.0, -0.62, C.thatchLight, { rx: 0.3 });
    k.box(1.1, 0.55, 0.06, -0.17, 0.04, -0.7, C.daub);
    // Knapping table, flint pile and drying rack.
    k.box(0.62, 0.06, 0.32, -0.3, 0.28, -0.25, C.woodLight);
    for (const x of [-0.55, -0.05]) k.box(0.07, 0.28, 0.26, x, 0.02, -0.25, C.wood);
    k.cone(0.06, 0.16, -0.4, 0.34, -0.25, '#4e5560', 4).cone(0.05, 0.13, -0.18, 0.34, -0.22, '#4e5560', 4);
    for (const [x, z, r] of [[0.62, -0.45, 0.2], [0.42, -0.6, 0.15], [0.72, -0.18, 0.13], [0.6, -0.4, 0.14]]) k.ball(r, x, r + (r === 0.14 ? 0.22 : 0), z, '#7c8794', 0);
    for (const x of [-0.7, 0.0]) k.cyl(0.03, 0.04, 0.62, x, 0, 0.66, C.wood, 5);
    k.cyl(0.025, 0.025, 0.8, -0.35, 0.18, 0.66, C.wood, 5, { rz: Math.PI / 2 });
    k.box(0.28, 0.36, 0.03, -0.52, 0.2, 0.66, C.hide).box(0.26, 0.3, 0.03, -0.18, 0.26, 0.66, '#b98a5e');
    k.cyl(0.13, 0.15, 0.24, 0.55, 0, 0.55, C.wood, 8).cyl(0.12, 0.12, 0.02, 0.55, 0.24, 0.55, C.woodLight, 8);
    k.box(0.04, 0.3, 0.04, 0.55, 0.26, 0.55, C.woodDark, { rz: 0.5 }).box(0.18, 0.09, 0.06, 0.48, 0.48, 0.55, '#4e5560', { rz: 0.5 });
  },
  totem(k) {
    k.cyl(0.34, 0.38, 0.1, 0, 0, 0, C.stone, 8);
    k.cyl(0.15, 0.16, 0.32, 0, 0.08, 0, C.red, 8).cyl(0.16, 0.15, 0.32, 0, 0.4, 0, C.woodLight, 8).cyl(0.15, 0.16, 0.34, 0, 0.72, 0, C.blue, 8);
    for (const [y, c] of [[0.24, C.lime], [0.55, C.woodDark], [0.88, C.gold]] as const) {
      for (const s of [-1, 1]) k.ball(0.04, s * 0.07, y, 0.14, c, 0);
      k.box(0.13, 0.04, 0.04, 0, y - 0.12, 0.14, c);
    }
    for (const s of [-1, 1]) k.box(0.36, 0.16, 0.05, s * 0.26, 0.84, 0, C.gold, { rz: s * 0.4 });
    k.cone(0.06, 0.16, 0, 0.78, 0.17, C.gold, 4, { rx: 1.4 }).cone(0.16, 0.2, 0, 1.05, 0, C.red, 8);
  },
  circle(k) {
    k.cyl(0.92, 0.94, 0.05, 0, 0, 0, '#9cb060', 16);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      const h = i % 2 ? 0.62 : 0.72;
      k.at(Math.cos(a) * 0.7, 0.02, Math.sin(a) * 0.7, -a, () => { k.box(0.17, h, 0.26, 0, 0, 0, i % 3 ? C.stone : C.stoneLight, { rz: (i % 3 - 1) * 0.04 }); });
    }
    for (const i of [0, 2, 5]) {
      const a = ((i + 0.5) / 8) * 6.283;
      k.at(Math.cos(a) * 0.68, 0.7, Math.sin(a) * 0.68, -a, () => { k.box(0.2, 0.13, 0.76, 0, 0, 0, C.stoneLight); });
    }
    k.box(0.5, 0.16, 0.3, 0, 0.04, 0, C.stoneLight).cone(0.08, 0.22, 0, 0.2, 0, '#ffb03b', 5, { slot: 'glow' });
  },
  warcamp(k) {
    k.box(1.84, 0.05, 1.84, 0, 0, 0, C.earth);
    fence(k, 1.76, 1.76, 0.36);
    const tent = (x: number, z: number, s: number, ry: number, c: string) => k.at(x, 0.04, z, ry, () => {
      k.cone(0.5, 0.95, 0, 0, 0, c, 7).cone(0.3, 0.14, 0, 0.32, 0, C.red, 7);
      for (let i = 0; i < 3; i++) k.cyl(0.02, 0.02, 0.36, 0, 0.82, 0, C.woodDark, 4, { rz: 0.35, ry: i * 2.1 });
      k.box(0.22, 0.4, 0.06, 0, 0, 0.36, C.woodDark, { rx: -0.35 });
    }, s);
    tent(-0.38, -0.36, 1.05, 0.5, C.hide);
    tent(0.45, -0.4, 0.82, 0.2, '#c79f70');
    // Weapon rack and practice post.
    for (const x of [-0.65, -0.15]) k.cyl(0.03, 0.03, 0.42, x, 0, 0.45, C.woodDark, 5);
    k.box(0.58, 0.04, 0.04, -0.4, 0.34, 0.45, C.wood);
    for (const x of [-0.55, -0.4, -0.25]) { k.cyl(0.02, 0.02, 0.4, x, 0.04, 0.5, C.woodLight, 4, { rx: -0.2 }).cyl(0.06, 0.03, 0.18, x, 0.4, 0.46, C.stoneDark, 6); }
    k.cyl(0.06, 0.07, 0.62, 0.45, 0, 0.35, C.wood, 6).cyl(0.17, 0.17, 0.28, 0.45, 0.3, 0.35, C.thatch, 8).cyl(0.18, 0.18, 0.05, 0.45, 0.4, 0.35, C.red, 8);
  },
  // --- Bronze Age --------------------------------------------------------------
  villa(k) {
    k.box(1.84, 0.08, 1.84, 0, 0, 0, C.limeDark);
    k.box(1.6, 0.6, 0.72, 0, 0.08, -0.44, C.lime);
    k.gable(1.6, 0.3, 0.8, 0, 0.68, -0.44, C.terra, C.lime);
    k.box(0.72, 0.95, 0.72, -0.44, 0.08, -0.4, C.lime);
    k.hip(0.94, 0.94, 0.34, -0.44, 1.03, -0.4, C.terra);
    k.box(0.6, 0.5, 0.85, 0.5, 0.08, 0.36, C.lime);
    k.gable(0.9, 0.26, 0.68, 0.5, 0.58, 0.36, C.terra, C.lime, { ry: Math.PI / 2 });
    // Courtyard: colonnade, pool and jars.
    for (let i = 0; i < 4; i++) k.cyl(0.04, 0.05, 0.42, -0.76 + i * 0.3, 0.08, 0.12, '#fff8e8', 7);
    k.box(1.06, 0.07, 0.26, -0.3, 0.5, 0.06, C.terraDark);
    k.box(0.62, 0.08, 0.42, -0.36, 0.06, 0.5, C.stoneLight).box(0.5, 0.03, 0.3, -0.36, 0.13, 0.5, C.water);
    k.box(0.2, 0.36, 0.04, 0.12, 0.08, -0.07, C.blue).box(0.04, 0.34, 0.2, 0.81, 0.08, 0.36, C.blue);
    windowAt(k, -0.44, 0.7, -0.03, 'z', 0.14, 0.16); windowAt(k, 0.5, 0.3, 0.79, 'z', 0.14, 0.16);
    for (const x of [-0.78, -0.02]) k.cone(0.09, 0.5, x, 0.08, 0.78, C.leafDark, 7);
    k.ball(0.08, 0.02, 0.17, 0.3, C.terra, 1).cyl(0.04, 0.03, 0.06, 0.02, 0.22, 0.3, C.terraDark, 7);
  },
  smithy(k) {
    k.box(2.84, 0.07, 1.84, 0, 0, 0, C.limeDark);
    k.box(1.45, 0.75, 1.2, -0.62, 0.07, -0.22, C.lime).box(1.47, 0.14, 1.22, -0.62, 0.07, -0.22, C.stone);
    k.gable(1.45, 0.38, 1.3, -0.62, 0.82, -0.22, C.terra, C.lime);
    k.box(0.36, 0.5, 0.05, -0.75, 0.07, 0.4, C.woodDark); windowAt(k, -0.25, 0.42, 0.39, 'z');
    // Forge canopy.
    for (const x of [0.3, 1.2]) k.box(0.09, 0.75, 0.09, x, 0.07, 0.5, C.wood);
    k.box(1.25, 0.07, 1.4, 0.72, 0.92, -0.12, C.terraDark, { rx: 0.18 });
    // Domed furnace and chimney.
    k.dome(0.46, 0.82, 0.07, -0.38, '#c57a4f', 10).box(0.24, 0.22, 0.12, 0.82, 0.1, 0.02, '#ff8a2e', { slot: 'glow' });
    k.cyl(0.13, 0.18, 1.25, 1.12, 0.3, -0.62, C.brick, 8).cyl(0.17, 0.17, 0.08, 1.12, 1.5, -0.62, C.stone, 8);
    // Anvil, ingots and a cooling trough.
    k.cyl(0.1, 0.12, 0.2, 0.5, 0.07, 0.42, C.wood, 7).box(0.28, 0.09, 0.13, 0.5, 0.27, 0.42, C.bronze, { slot: 'metal' });
    for (let i = 0; i < 5; i++) k.box(0.2, 0.06, 0.09, 1.08, 0.07 + Math.floor(i / 3) * 0.06, 0.6 + (i % 3) * 0.1 - 0.1, C.bronze, { slot: 'metal' });
    k.cyl(0.24, 0.24, 0.04, -0.62, 0.98, 0.46, C.bronze, 12, { rx: Math.PI / 2, slot: 'metal' });
    k.box(0.42, 0.14, 0.2, -1.1, 0.07, 0.68, C.stoneDark).box(0.34, 0.02, 0.13, -1.1, 0.2, 0.68, C.water);
    barrel(k, -0.3, 0.72);
  },
  yard(k) {
    k.box(2.84, 0.06, 1.84, 0, 0, 0, '#d6b47c');
    // Low limestone wall with corner posts.
    k.box(2.8, 0.26, 0.1, 0, 0.05, -0.87, C.lime).box(0.1, 0.26, 1.8, -1.37, 0.05, 0, C.lime).box(0.1, 0.26, 1.8, 1.37, 0.05, 0, C.lime);
    for (const s of [-1, 1]) k.box(0.95, 0.26, 0.1, s * 0.92, 0.05, 0.87, C.lime).box(0.18, 0.44, 0.18, s * 0.45, 0.05, 0.87, C.limeDark).ball(0.08, s * 0.45, 0.54, 0.87, C.bronze, 1, { slot: 'metal' });
    // Barracks hall.
    k.box(1.3, 0.72, 0.8, -0.6, 0.05, -0.36, C.lime);
    k.gable(1.3, 0.34, 0.9, -0.6, 0.77, -0.36, C.terra, C.lime);
    k.box(0.26, 0.44, 0.05, -0.6, 0.05, 0.05, C.woodDark);
    for (const x of [-1.0, -0.2]) k.cyl(0.15, 0.15, 0.04, x, 0.42, 0.06, C.blue, 10, { rx: Math.PI / 2 }).ball(0.045, x, 0.44, 0.09, C.bronze, 0, { slot: 'metal' });
    // Archery targets and spear rack.
    for (const [x, z] of [[0.5, -0.62], [1.02, -0.62]]) {
      k.cyl(0.22, 0.22, 0.07, x, 0.3, z, '#fff3dc', 12, { rx: Math.PI / 2 - 0.15 }).cyl(0.14, 0.14, 0.08, x, 0.3, z + 0.005, C.red, 12, { rx: Math.PI / 2 - 0.15 }).cyl(0.06, 0.06, 0.09, x, 0.3, z + 0.01, C.gold, 10, { rx: Math.PI / 2 - 0.15 });
      for (const s of [-1, 1]) k.cyl(0.02, 0.025, 0.46, x + s * 0.13, 0.03, z - 0.06, C.wood, 4, { rz: s * 0.2 });
    }
    k.box(0.7, 0.04, 0.05, 0.85, 0.36, 0.3, C.wood).box(0.05, 0.36, 0.05, 0.52, 0.03, 0.3, C.wood).box(0.05, 0.36, 0.05, 1.18, 0.03, 0.3, C.wood);
    for (const x of [0.64, 0.78, 0.92, 1.06]) k.cyl(0.015, 0.015, 0.75, x, 0.04, 0.33, C.woodLight, 4, { rx: -0.1 }).cone(0.035, 0.12, x, 0.77, 0.29, C.bronze, 4, { slot: 'metal' });
    k.cyl(0.02, 0.02, 1.4, 0, 0.05, -0.75, C.wood, 5).box(0.36, 0.24, 0.02, 0.19, 1.16, -0.75, C.blue);
  },
  olive(k) {
    k.cyl(0.4, 0.42, 0.08, 0, 0, 0, C.limeDark, 10).cyl(0.34, 0.34, 0.03, 0, 0.07, 0, '#8c6a44', 10);
    k.cyl(0.06, 0.1, 0.42, 0, 0.08, 0, C.wood, 6, { rz: 0.12 }).cyl(0.04, 0.05, 0.3, 0.09, 0.36, 0, C.wood, 5, { rz: -0.6 });
    k.ball(0.27, -0.07, 0.72, 0, '#8ea86a', 1).ball(0.21, 0.19, 0.62, 0.08, '#7b9a5a', 1).ball(0.18, -0.04, 0.92, -0.06, '#a4bb7c', 1);
    for (const [x, y, z] of [[0.1, 0.6, 0.24], [-0.2, 0.68, 0.2], [0.02, 0.84, 0.2]]) k.ball(0.03, x, y, z, '#4d3b5c', 0);
  },
  fountain(k) {
    k.box(1.84, 0.06, 1.84, 0, 0, 0, C.limeDark);
    k.cyl(0.78, 0.82, 0.2, 0, 0.05, 0, C.lime, 14).cyl(0.68, 0.68, 0.03, 0, 0.23, 0, C.water, 14);
    k.cyl(0.13, 0.2, 0.42, 0, 0.2, 0, C.lime, 8).cyl(0.42, 0.18, 0.12, 0, 0.6, 0, C.lime, 12).cyl(0.36, 0.36, 0.03, 0, 0.7, 0, C.water, 12);
    k.cyl(0.07, 0.1, 0.3, 0, 0.7, 0, C.lime, 8).cyl(0.2, 0.09, 0.08, 0, 0.98, 0, C.bronze, 10, { slot: 'metal' }).ball(0.1, 0, 1.12, 0, C.bronze, 1, { slot: 'metal' });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.cyl(0.025, 0.035, 0.44, Math.cos(a) * 0.4, 0.24, Math.sin(a) * 0.4, '#cdf1f5', 5); }
    for (const x of [-0.76, 0.76]) for (const z of [-0.76, 0.76]) k.box(0.18, 0.12, 0.18, x, 0.05, z, C.terraDark).ball(0.13, x, 0.27, z, C.leaf, 1);
  },
  obelisk(k, level) {
    // Each level adds a tier, a taller shaft and more gilding.
    k.box(2.86, 0.12, 2.86, 0, 0, 0, C.limeDark);
    const tiers = 2 + Math.min(level, 3);
    let y = 0.12;
    for (let i = 0; i < tiers; i++) {
      const w = 2.5 - i * 0.36;
      k.box(w, 0.2, w, 0, y, 0, i % 2 ? C.lime : '#ead9b4');
      k.box(w + 0.04, 0.035, w + 0.04, 0, y + 0.13, 0, i % 2 ? C.bronze : C.blue, { slot: i % 2 ? 'metal' : 'matte' });
      y += 0.2;
    }
    for (let i = 0; i < 4; i++) k.box(0.46, 0.05 + 0.2 * (tiers * (4 - i)) / 4, 0.14, 0, 0.12, 1.32 - i * 0.13 * (tiers / 3), C.lime);
    const h = 1.1 + level * 0.28;
    const base = 0.34 + level * 0.02;
    k.box(base * 1.8, 0.16, base * 1.8, 0, y, 0, C.stoneLight);
    y += 0.16;
    k.hip(base * 1.45, base * 1.45, h, 0, y, 0, '#fff0cf', 0.68);
    for (let i = 1; i <= Math.min(level + 1, 4); i++) { const t = i / 5.2; const s = base * 1.45 * (1 - 0.32 * t) + 0.03; k.box(s, 0.06, s, 0, y + h * t, 0, C.gold, { slot: 'metal' }); }
    y += h;
    k.cone(base * 0.72, 0.36, 0, y, 0, C.gold, 4, { ry: Math.PI / 4, slot: 'metal' });
    k.ball(0.13 + level * 0.018, 0, y + 0.52, 0, '#ffd76a', 1, { slot: 'glow' });
    if (level >= 2) k.ring(0.28 + level * 0.025, 0.025, 0, y + 0.52, 0, C.gold, { rx: 0, ry: Math.PI / 4, slot: 'metal' });
    if (level >= 3) k.ring(0.38, 0.02, 0, y + 0.52, 0, C.gold, { slot: 'metal' });
    for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) {
      const ph = 0.4 + Math.min(level, 5) * 0.1;
      k.hip(0.2, 0.2, ph, x, 0.12, z, C.lime, 0.7).cone(0.11, 0.14, x, 0.12 + ph, z, C.gold, 4, { ry: Math.PI / 4, slot: 'metal' });
      if (level >= 4) k.cone(0.06, 0.18, x, 0.26 + ph, z, '#ffb03b', 5, { slot: 'glow' });
    }
  },
  // --- Iron Age ----------------------------------------------------------------
  townhouse(k) {
    k.box(1.84, 0.06, 1.84, 0, 0, 0, C.stone);
    const timber = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      k.box(w, h, d, x, y, z, C.plaster);
      const b = 0.055;
      for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) k.box(b, h, b, x + (sx * (w - b)) / 2, y, z + (sz * d) / 2, C.woodDark);
      for (const sz of [-1, 1]) k.box(b, h, b, x + w / 2, y, z + (sz * d) / 4, C.woodDark).box(b, h, b, x - w / 2, y, z + (sz * d) / 4, C.woodDark);
      for (const yy of [0, h - b]) k.box(w + 0.03, b, d + 0.05, x, y + yy, z, C.woodDark);
    };
    k.box(1.1, 0.5, 1.2, -0.2, 0.06, -0.12, C.stoneLight);
    timber(1.24, 0.46, 1.34, -0.2, 0.56, -0.12);
    timber(1.32, 0.4, 1.42, -0.2, 1.02, -0.12);
    k.gable(1.42, 0.72, 1.34, -0.2, 1.42, -0.12, C.slate, C.plaster, { ry: Math.PI / 2, over: 0.12 });
    timber(0.62, 0.42, 0.8, 0.52, 0.06, 0.3);
    k.gable(0.8, 0.36, 0.66, 0.52, 0.48, 0.3, '#a9473a', C.plaster, { ry: Math.PI / 2 });
    k.box(0.24, 0.38, 0.05, -0.35, 0.06, 0.49, C.wood).box(0.36, 0.05, 0.16, -0.35, 0.46, 0.54, C.slate);
    windowAt(k, 0.08, 0.2, 0.49, 'z'); windowAt(k, -0.5, 0.7, 0.57, 'z'); windowAt(k, 0.08, 0.7, 0.57, 'z'); windowAt(k, -0.5, 1.12, 0.61, 'z'); windowAt(k, 0.08, 1.12, 0.61, 'z'); windowAt(k, -0.2, 1.58, 0.6, 'z', 0.13, 0.16);
    windowAt(k, 0.44, 0.7, -0.3, 'x'); windowAt(k, 0.48, 1.12, -0.3, 'x'); windowAt(k, 0.85, 0.2, 0.3, 'x', 0.18, 0.15);
    k.box(0.2, 0.9, 0.2, -0.6, 1.5, -0.5, C.brick).box(0.25, 0.07, 0.25, -0.6, 2.38, -0.5, C.stoneDark);
    barrel(k, 0.62, -0.5); barrel(k, 0.76, -0.32, 0.8); crate(k, 0.5, 0.82, 0.16);
  },
  foundry(k) {
    k.box(2.84, 0.07, 1.84, 0, 0, 0, C.stone);
    k.box(1.7, 0.95, 1.25, -0.42, 0.07, -0.22, C.stoneLight);
    for (const x of [-1.27, -0.42, 0.43]) k.box(0.12, 1.0, 1.32, x, 0.07, -0.22, C.stoneDark);
    k.gable(1.7, 0.55, 1.35, -0.42, 1.04, -0.22, C.slate, C.stoneLight);
    k.box(0.6, 0.62, 0.05, -0.85, 0.07, 0.42, C.woodDark).box(0.66, 0.07, 0.09, -0.85, 0.69, 0.42, C.iron, { slot: 'metal' });
    k.box(0.44, 0.3, 0.05, 0.0, 0.3, 0.42, '#ff8a2e', { slot: 'glow' });
    // Twin stacks.
    k.cyl(0.2, 0.28, 1.95, 0.88, 0.05, -0.5, C.brick, 10).cyl(0.25, 0.25, 0.1, 0.88, 1.96, -0.5, C.stoneDark, 10).ring(0.24, 0.025, 0.88, 1.1, -0.5, C.iron, { slot: 'metal' });
    k.cyl(0.13, 0.18, 1.45, 1.22, 0.05, -0.3, C.brick, 8).cyl(0.17, 0.17, 0.08, 1.22, 1.46, -0.3, C.stoneDark, 8);
    // Water wheel in its channel.
    k.box(0.44, 0.08, 1.5, 0.98, 0.06, 0.32, C.stoneDark).box(0.3, 0.04, 1.5, 0.98, 0.12, 0.32, C.water);
    k.add(wheel(0.42), C.wood, 0.98, 0.5, 0.4, { rz: 0 });
    for (let i = 0; i < 8; i++) k.box(0.2, 0.06, 0.14, 0.98, 0.5 + Math.sin((i / 8) * 6.283) * 0.42 - 0.03, 0.4 + Math.cos((i / 8) * 6.283) * 0.42, C.woodLight, { rx: -(i / 8) * 6.283 });
    for (let i = 0; i < 6; i++) k.box(0.26, 0.07, 0.1, -0.1 + (i % 3) * 0.02, 0.07 + Math.floor(i / 3) * 0.07, 0.62 + (i % 3) * 0.1, '#7f8792', { slot: 'metal' });
    for (const [x, z, r] of [[-1.2, 0.68, 0.15], [-1.02, 0.76, 0.11]]) k.ball(r, x, r, z, '#3b3f45', 0);
  },
  barracks(k) {
    k.box(2.86, 0.07, 2.86, 0, 0, 0, C.stone);
    const teeth = (x0: number, z0: number, x1: number, z1: number, y: number) => {
      const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.26);
      for (let i = 0; i <= n; i++) k.box(0.13, 0.12, 0.13, x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n, C.stoneLight);
    };
    k.box(2.5, 0.95, 0.85, 0, 0.07, -0.85, C.stoneLight);
    k.gable(2.5, 0.5, 0.95, 0, 1.02, -0.85, '#a9473a', C.stoneLight);
    k.box(0.8, 0.85, 1.5, -0.88, 0.07, 0.32, C.stoneLight);
    k.gable(1.5, 0.42, 0.9, -0.88, 0.92, 0.32, '#a9473a', C.stoneLight, { ry: Math.PI / 2 });
    for (const x of [-0.2, 0.4, 1.0]) windowAt(k, x, 0.45, -0.41, 'z', 0.14, 0.24);
    windowAt(k, -0.88, 0.45, 1.08, 'z', 0.18, 0.24);
    // Square watchtower.
    k.box(0.72, 1.75, 0.72, 0.98, 0.07, 0.95, C.stone).box(0.86, 0.12, 0.86, 0.98, 1.78, 0.95, C.stoneLight);
    teeth(0.62, 0.59, 1.34, 0.59, 1.9); teeth(0.62, 1.31, 1.34, 1.31, 1.9); teeth(0.62, 0.85, 0.62, 1.05, 1.9); teeth(1.34, 0.85, 1.34, 1.05, 1.9);
    windowAt(k, 0.98, 1.2, 1.32, 'z', 0.12, 0.26); windowAt(k, 1.35, 1.2, 0.95, 'x', 0.12, 0.26);
    k.cyl(0.02, 0.02, 0.8, 0.98, 1.9, 0.95, C.wood, 5).box(0.4, 0.26, 0.02, 1.19, 2.38, 0.95, C.red);
    // Gate wall and drill yard.
    k.box(1.1, 0.5, 0.16, 0.08, 0.07, 1.22, C.stoneLight); teeth(-0.4, 1.22, 0.56, 1.22, 0.57);
    k.box(0.4, 0.42, 0.2, 0.08, 0.07, 1.22, C.woodDark);
    for (const x of [0.0, 0.5]) k.cyl(0.04, 0.05, 0.5, x, 0.07, 0.3, C.wood, 6).box(0.34, 0.05, 0.05, x, 0.4, 0.3, C.wood).box(0.16, 0.22, 0.05, x, 0.28, 0.34, C.iron, { slot: 'metal' }).ball(0.08, x, 0.62, 0.3, C.thatch, 1);
    k.box(0.3, 0.6, 0.03, 0.4, 0.38, -0.4 + 0.0, C.red);
  },
  banner(k) {
    k.box(0.62, 0.1, 0.62, 0, 0, 0, C.stone).box(0.42, 0.12, 0.42, 0, 0.1, 0, C.stoneLight);
    k.cyl(0.035, 0.045, 1.55, 0, 0.2, 0, C.woodDark, 6).ball(0.06, 0, 1.8, 0, C.gold, 1, { slot: 'metal' });
    k.box(0.56, 0.05, 0.05, 0, 1.58, 0.05, C.gold, { slot: 'metal' });
    k.box(0.46, 0.8, 0.03, 0, 0.78, 0.07, C.red).box(0.46, 0.8, 0.02, 0, 0.78, 0.04, '#a43a2d');
    for (const s of [-1, 1]) k.box(0.19, 0.19, 0.03, s * 0.115, 0.68, 0.07, C.red, { rz: Math.PI / 4 });
    k.box(0.24, 0.24, 0.03, 0, 1.06, 0.09, C.gold, { rz: Math.PI / 4, slot: 'metal' }).box(0.1, 0.1, 0.03, 0, 1.13, 0.11, C.red, { rz: Math.PI / 4 });
  },
  chapel(k) {
    k.box(1.84, 0.07, 1.84, 0, 0, 0, '#8fae5a').box(0.4, 0.09, 1.0, 0.18, 0, 0.45, C.stoneLight);
    k.box(0.92, 0.78, 1.25, 0.18, 0.07, -0.2, C.lime);
    k.gable(1.25, 0.62, 1.0, 0.18, 0.85, -0.2, C.slate, C.lime, { ry: Math.PI / 2 });
    k.box(0.56, 1.45, 0.56, -0.5, 0.07, 0.15, C.lime).box(0.64, 0.08, 0.64, -0.5, 1.5, 0.15, C.stone);
    k.hip(0.66, 0.66, 1.0, -0.5, 1.57, 0.15, C.slate).ball(0.05, -0.5, 2.6, 0.15, C.gold, 1, { slot: 'metal' });
    k.box(0.2, 0.3, 0.6, -0.5, 1.12, 0.15, C.woodDark).box(0.6, 0.3, 0.2, -0.5, 1.12, 0.15, C.woodDark).cone(0.09, 0.16, -0.5, 1.16, 0.44, C.bronze, 7, { slot: 'metal' });
    k.box(0.28, 0.44, 0.05, 0.18, 0.07, 0.43, C.wood).cyl(0.17, 0.17, 0.05, 0.18, 0.82, 0.43, '#6fb8e0', 10, { rx: Math.PI / 2, slot: 'glow' });
    for (const z of [-0.55, -0.15, 0.2]) k.box(0.05, 0.36, 0.14, 0.64, 0.3, z, '#8fd0ee', { slot: 'glow' });
    shrub(k, 0.75, 0.6, 0.13); shrub(k, -0.65, 0.72, 0.1); k.cone(0.13, 0.6, -0.68, 0.05, -0.6, C.leafDark, 7);
  },
  // --- Premium -----------------------------------------------------------------
  goldvilla(k) {
    k.box(1.86, 0.1, 1.86, 0, 0, 0, '#fbf7ee').box(1.88, 0.03, 1.88, 0, 0.08, 0, C.gold, { slot: 'metal' });
    k.box(1.4, 0.7, 1.1, 0, 0.1, -0.22, '#fdf6e6').box(1.5, 0.07, 1.2, 0, 0.8, -0.22, C.gold, { slot: 'metal' });
    k.box(0.9, 0.5, 0.75, 0, 0.87, -0.25, '#fdf6e6').box(1.0, 0.06, 0.85, 0, 1.36, -0.25, C.gold, { slot: 'metal' });
    k.dome(0.4, 0, 1.42, -0.25, C.gold, 14, { slot: 'metal' }).cone(0.05, 0.26, 0, 1.8, -0.25, C.gold, 6, { slot: 'metal' });
    for (let i = 0; i < 5; i++) k.cyl(0.05, 0.06, 0.62, -0.6 + i * 0.3, 0.1, 0.52, '#ffffff', 8);
    k.box(1.4, 0.08, 0.34, 0, 0.72, 0.46, '#fdf6e6').box(1.44, 0.03, 0.38, 0, 0.79, 0.46, C.gold, { slot: 'metal' });
    for (const s of [-1, 1]) { k.hip(0.32, 0.32, 0.3, s * 0.55, 0.87, 0.12, '#2f55a4'); windowAt(k, s * 0.24, 1.0, 0.13, 'z', 0.12, 0.2); k.box(0.22, 0.1, 0.22, s * 0.72, 0.1, 0.78, C.gold, { slot: 'metal' }).ball(0.12, s * 0.72, 0.28, 0.78, C.leaf, 1); }
    k.box(0.24, 0.4, 0.04, 0, 0.1, 0.34, '#2f55a4');
  },
  goldgarden(k) {
    k.box(1.86, 0.08, 1.86, 0, 0, 0, '#8dbb55').box(0.34, 0.1, 1.86, 0, 0, 0, '#fbf0d6').box(1.86, 0.1, 0.34, 0, 0, 0, '#fbf0d6');
    k.cyl(0.42, 0.45, 0.16, 0, 0.05, 0, '#fdf6e6', 14).cyl(0.36, 0.36, 0.02, 0, 0.2, 0, C.water, 14).cyl(0.08, 0.12, 0.5, 0, 0.16, 0, C.gold, 8, { slot: 'metal' }).ball(0.14, 0, 0.76, 0, C.gold, 1, { slot: 'metal' });
    for (const x of [-0.58, 0.58]) for (const z of [-0.58, 0.58]) {
      k.box(0.56, 0.14, 0.56, x, 0.06, z, C.leafDark).box(0.4, 0.15, 0.4, x, 0.07, z, '#b9d96b');
      k.cyl(0.03, 0.04, 0.3, x, 0.16, z, C.wood, 5).ball(0.21, x, 0.6, z, '#f0c64a', 1).ball(0.13, x, 0.84, z, '#ffdf7c', 1);
      k.ball(0.05, x + 0.2, 0.24, z + 0.2, '#e8628c', 0).ball(0.05, x - 0.2, 0.24, z + 0.16, '#ffffff', 0).ball(0.05, x + 0.18, 0.24, z - 0.2, '#e8628c', 0);
    }
  },
};

function wheel(r: number): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, 0.045, 5, 16);
  g.rotateY(Math.PI / 2);
  return g;
}

const cache = new Map<string, Model>();

export function buildingModel(id: string, opts: { era: Era; theme: string; level?: number }): Model {
  const key = id === 'townhall' ? `${id}:${opts.era}:${opts.theme}` : id === 'obelisk' ? `${id}:${opts.level ?? 1}` : id;
  let model = cache.get(key);
  if (!model) {
    if (id === 'townhall') model = townHall(opts.era, opts.theme);
    else {
      const k = new MeshKit();
      BUILDERS[id](k, opts.level ?? 1);
      model = k.build();
    }
    cache.set(key, model);
  }
  return model;
}

/** Timber scaffolding shown around a footprint while it is under construction. */
export function scaffoldModel(w: number, h: number): Model {
  const key = `scaffold:${w}x${h}`;
  let model = cache.get(key);
  if (model) return model;
  const k = new MeshKit();
  const W = w - 0.16, D = h - 0.16, H = w === 1 && h === 1 ? 0.95 : 1.35;
  k.box(W, 0.05, D, 0, 0, 0, '#b3895a');
  const posts = (n: number, len: number) => Array.from({ length: n + 1 }, (_, i) => -len / 2 + (len * i) / n);
  for (const x of posts(w, W)) for (const z of [-D / 2, D / 2]) k.cyl(0.03, 0.035, H, x, 0, z, C.woodLight, 5);
  for (const z of posts(h, D)) for (const x of [-W / 2, W / 2]) k.cyl(0.03, 0.035, H, x, 0, z, C.woodLight, 5);
  for (const y of [H * 0.42, H * 0.88]) {
    for (const z of [-D / 2, D / 2]) k.box(W + 0.1, 0.035, 0.05, 0, y, z, C.wood);
    for (const x of [-W / 2, W / 2]) k.box(0.05, 0.035, D + 0.1, x, y, 0, C.wood);
  }
  k.box(W * 0.9, 0.03, 0.2, 0, H * 0.45, D / 2 - 0.08, '#d6ab74');
  k.box(0.04, H * 1.05, 0.04, W / 2 - 0.2, 0, D / 2 + 0.05, C.wood, { rx: -0.12 }).box(0.04, H * 1.05, 0.04, W / 2 - 0.36, 0, D / 2 + 0.05, C.wood, { rx: -0.12 });
  if (w > 1) { crate(k, -W / 2 + 0.3, D / 2 - 0.35); k.box(0.5, 0.07, 0.1, 0.1, 0.05, D / 2 - 0.3, '#d6ab74', { ry: 0.4 }).box(0.5, 0.07, 0.1, 0.12, 0.12, D / 2 - 0.3, '#d6ab74', { ry: 0.1 }); }
  model = k.build();
  cache.set(key, model);
  return model;
}
