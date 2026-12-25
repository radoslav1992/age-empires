import * as THREE from 'three';
import type { Era } from '../game/types';
import { bush, cypress } from './foliage';
import { MeshKit, type Model } from './MeshKit';
import { C, barrel, crate, doorAt, fence, logs, onWall, pot, sack, thatchRoof, windowAt } from './parts';
import { townHall } from './townhall';

type Builder = (k: MeshKit, level: number, variant: number) => void;

const BUILDERS: Record<string, Builder> = {
  // --- Stone Age ---------------------------------------------------------------
hut(k, _level, v) {
    const hut = (x: number, z: number, s: number, ry: number) => k.at(x, 0, z, ry, () => {
      k.cyl(0.43, 0.46, 0.46, 0, 0, 0, v === 2 ? '#a88a66' : C.daub, 12, { tex: 'plaster' });
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + 0.26; if (Math.abs(a - Math.PI / 2) > 0.3) k.cyl(0.022, 0.028, 0.5, Math.cos(a) * 0.455, 0, Math.sin(a) * 0.455, C.wood, 5); }
      for (const y of [0.14, 0.3]) k.ring(0.458, 0.012, 0, y, 0, C.woodLight, { tex: 'wood' });
      thatchRoof(k, 0.68, 0.78, 0, 0.46, 0);
      for (const r of [0.45, -0.45]) k.cyl(0.018, 0.022, 0.34, 0.04 * Math.sign(r), 1.1, 0, C.woodDark, 5, { rz: r });
      k.box(0.25, 0.36, 0.1, 0, 0, 0.42, '#2a1d14').box(0.05, 0.4, 0.09, -0.15, 0, 0.44, C.wood).box(0.05, 0.4, 0.09, 0.15, 0, 0.44, C.wood).box(0.4, 0.05, 0.1, 0, 0.38, 0.45, C.woodLight);
      k.box(0.13, 0.33, 0.015, 0.06, 0.02, 0.485, C.hide, { ry: 0.25, rx: -0.05 });
    }, s);
    hut(-0.2, -0.2, 1.02, 0.55);
    hut(0.5, 0.44, 0.62, 0.8);
    // Washing line or drying hides, firewood, jars.
    for (const x of [-0.76, -0.24]) k.cyl(0.018, 0.024, 0.46, x, 0, x < -0.5 ? 0.5 : 0.72, C.wood, 5);
    k.at(-0.5, 0.2, 0.61, -0.4, () => { k.box(0.56, 0.012, 0.012, 0, 0.23, 0, C.woodDark); k.box(0.2, 0.2, 0.012, -0.13, 0.03, 0.01, C.hide).box(0.17, 0.24, 0.012, 0.1, -0.01, 0.01, v ? '#8f6b4c' : '#a4502f', { tex: 'cloth' }); });
    logs(k, 0.62, -0.42, 0.9);
    pot(k, 0.04, 0.72); pot(k, 0.17, 0.8, 0.75); sack(k, -0.78, 0.12, 0.9);
    bush(k, 0.74, -0.74, 0.13, C.leaf); bush(k, -0.8, -0.72, 0.1, C.leafDark);
  },
  workshop(k) {
    // Open lean-to on posts, the slope towards the street.
    for (const x of [-0.78, 0.42]) { k.cyl(0.035, 0.05, 0.98, x, 0, -0.74, C.wood, 6).cyl(0.035, 0.05, 0.68, x, 0, 0.16, C.wood, 6); k.cyl(0.02, 0.022, 0.3, x, 0.42, 0.06, C.wood, 5, { rx: 0.7 }); }
    k.box(1.3, 0.05, 0.05, -0.18, 0.66, 0.16, C.wood).box(1.3, 0.05, 0.05, -0.18, 0.95, -0.74, C.wood);
    k.box(1.52, 0.1, 1.22, -0.18, 0.83, -0.28, C.thatch, { rx: 0.31 }).box(1.56, 0.07, 0.2, -0.18, 1.04, -0.84, C.thatchDark, { rx: 0.31 });
    for (let i = 0; i < 9; i++) k.cyl(0.028, 0.03, 0.5, -0.72 + i * 0.135, 0, -0.72, C.woodLight, 5, { rz: (k.rnd() - 0.5) * 0.05 });
    // Bench with blanks and finished blades, flint nodules, chippings.
    k.box(0.72, 0.05, 0.3, -0.36, 0.28, -0.22, C.woodLight, { tex: 'planks' });
    for (const x of [-0.64, -0.08]) for (const z of [-0.32, -0.12]) k.cyl(0.02, 0.026, 0.28, x, 0, z, C.wood, 5);
    for (const [x, r] of [[-0.6, 0.4], [-0.46, 1.2], [-0.3, 0.2], [-0.16, 2]]) k.cone(0.035, 0.12, x, 0.32, -0.22, C.flint, 4, { rz: 1.4, ry: r, tex: 'rock' });
    k.boulder(0.21, 0.66, 0.12, -0.5, C.flint).boulder(0.16, 0.44, 0.09, -0.3, C.flint).boulder(0.14, 0.76, 0.08, -0.16, C.flint).boulder(0.12, 0.6, 0.28, -0.4, C.flint);
    for (let i = 0; i < 9; i++) k.boulder(0.03 + k.rnd() * 0.02, 0.1 + k.rnd() * 0.5, 0.01, 0.1 + k.rnd() * 0.4, C.flint);
    // Hides on a stretching frame.
    for (const x of [-0.76, -0.38, 0.0]) k.cyl(0.022, 0.03, 0.62, x, 0, 0.7, C.wood, 5);
    for (const y of [0.12, 0.56]) k.cyl(0.018, 0.018, 0.84, -0.38, y - 0.42, 0.7, C.wood, 5, { rz: Math.PI / 2 });
    k.box(0.28, 0.36, 0.012, -0.57, 0.16, 0.71, C.hide).box(0.27, 0.32, 0.012, -0.19, 0.18, 0.71, '#a27b55', { tex: 'cloth' });
    // Chopping block with an axe left in it.
    k.cyl(0.12, 0.14, 0.2, 0.56, 0, 0.56, C.wood, 9).cyl(0.105, 0.105, 0.012, 0.56, 0.195, 0.56, C.woodLight, 9, { tex: 'plain' });
    k.cyl(0.014, 0.016, 0.34, 0.6, 0.24, 0.56, C.woodDark, 5, { rz: -0.7 }).box(0.05, 0.12, 0.05, 0.545, 0.2, 0.56, C.flint, { rz: -0.4, tex: 'rock' });
    logs(k, 0.72, 0.18, 0.2);
  },
  totem(k) {
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; k.boulder(0.1, Math.cos(a) * 0.24, 0.03, Math.sin(a) * 0.24, C.stone); }
    const faces: [number, string][] = [[0.04, '#8d3a2c'], [0.38, '#8c6a45'], [0.72, '#33596a']];
    for (const [y, c] of faces) {
      k.cyl(0.13, 0.15, 0.34, 0, y, 0, c, 9, { tex: 'wood' }).cyl(0.158, 0.158, 0.03, 0, y + 0.31, 0, C.woodDark, 9);
      // Brow, eyes, beak or snout, teeth.
      k.at(0, y, 0, Math.PI / 4, () => {
        k.box(0.24, 0.04, 0.08, 0, 0.23, 0.12, C.woodDark);
        for (const s of [-1, 1]) k.cyl(0.038, 0.038, 0.03, s * 0.065, 0.165, 0.13, C.lime, 7, { rx: Math.PI / 2, tex: 'plain' }).cyl(0.018, 0.018, 0.035, s * 0.065, 0.165, 0.134, '#1d1712', 6, { rx: Math.PI / 2 });
        k.box(0.17, 0.035, 0.05, 0, 0.05, 0.13, '#3a2318').box(0.13, 0.016, 0.055, 0, 0.06, 0.135, C.lime);
      });
    }
    k.at(0, 0.78, 0, Math.PI / 4, () => {
      k.cone(0.045, 0.2, 0, 0.02, 0.2, '#c99a45', 5, { rx: 1.75, tex: 'wood' });
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(0.34 - i * 0.07, 0.055, 0.03, s * (0.28 - i * 0.03), 0.16 - i * 0.055, -0.01, i % 2 ? '#8d3a2c' : '#c9a35a', { rz: s * 0.42, tex: 'wood' });
    });
    for (let i = 0; i < 5; i++) k.box(0.03, 0.2 - Math.abs(i - 2) * 0.03, 0.014, (i - 2) * 0.045 * 0.7, 1.05, (2 - i) * 0.045 * 0.7, i % 2 ? '#8d3a2c' : C.lime, { rz: (2 - i) * 0.18, ry: Math.PI / 4 });
  },
  circle(k) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283, h = 0.62 + k.rnd() * 0.16;
      if (i === 7) { k.box(0.2, 0.15, 0.62, Math.cos(a) * 0.76, 0, Math.sin(a) * 0.72, C.stone, { ry: 0.7, tex: 'rock' }); continue; }
      k.at(Math.cos(a) * 0.7, -0.02, Math.sin(a) * 0.7, -a, () => { k.hip(0.17, 0.27, h, 0, 0, 0, i % 3 ? C.stone : C.stoneLight, 0.82, { tex: 'rock', rz: (k.rnd() - 0.5) * 0.08, rx: (k.rnd() - 0.5) * 0.08 }); });
    }
    for (const i of [0, 2, 4]) {
      const a = ((i + 0.5) / 9) * 6.283;
      k.at(Math.cos(a) * 0.67, 0.68, Math.sin(a) * 0.67, -a, () => { k.box(0.19, 0.12, 0.66, 0, 0, 0, C.stoneLight, { tex: 'rock', rx: (k.rnd() - 0.5) * 0.06 }); });
    }
    k.box(0.46, 0.12, 0.28, 0, 0.1, 0, C.stoneLight, { tex: 'rock' }).boulder(0.1, -0.15, 0.05, 0, C.stone).boulder(0.1, 0.15, 0.05, 0, C.stone);
    k.cyl(0.09, 0.05, 0.05, 0, 0.22, 0, C.terraDark, 8, { tex: 'plain' }).cone(0.05, 0.16, 0, 0.25, 0, '#ffb03b', 5, { slot: 'glow' });
    for (let i = 0; i < 7; i++) { const a = k.rnd() * 6.28, r = 0.4 + k.rnd() * 0.5; k.boulder(0.04 + k.rnd() * 0.03, Math.cos(a) * r, 0.01, Math.sin(a) * r, C.stoneDark); }
  },
  warcamp(k) {
    fence(k, 1.76, 1.76, 0.36);
    const tent = (x: number, z: number, s: number, ry: number, c: string) => k.at(x, 0, z, ry, () => {
      k.cone(0.48, 0.95, 0, 0, 0, c, 9, { tex: 'cloth' }).cyl(0.2, 0.245, 0.09, 0, 0.47, 0, C.red, 9, { tex: 'cloth' }).cyl(0.445, 0.46, 0.035, 0, 0.05, 0, C.red, 9, { tex: 'cloth' });
      for (let i = 0; i < 6; i++) k.cyl(0.014, 0.016, 0.3, 0, 0.86, 0, C.woodDark, 5, { rz: 0.34, ry: i * 1.05 });
      for (let i = 0; i < 9; i++) { const a = i * 0.7; k.cyl(0.01, 0.012, 0.09, Math.cos(a) * 0.52, 0, Math.sin(a) * 0.52, C.woodDark, 4); }
      k.cone(0.13, 0.46, 0, 0, 0.37, '#241a13', 5, { rx: -0.42 });
    }, s);
    tent(-0.4, -0.38, 1.05, 0.55, C.hide);
    tent(0.46, -0.42, 0.82, 0.3, '#b39470');
    // Spear rack, straw dummy, fire pit.
    for (const x of [-0.7, -0.2]) k.cyl(0.022, 0.028, 0.44, x, 0, 0.46, C.woodDark, 5);
    k.cyl(0.018, 0.018, 0.58, -0.45, 0.35 - 0.29, 0.46, C.wood, 5, { rz: Math.PI / 2 });
    for (const x of [-0.6, -0.45, -0.3]) k.cyl(0.012, 0.012, 0.62, x, 0, 0.52, C.woodLight, 5, { rx: -0.16 }).cone(0.028, 0.1, x, 0.6, 0.42, C.flint, 4, { rx: -0.16, tex: 'rock' });
    k.cyl(0.03, 0.04, 0.6, 0.5, 0, 0.42, C.wood, 6).cyl(0.1, 0.13, 0.28, 0.5, 0.24, 0.42, C.thatch, 9).cyl(0.018, 0.018, 0.44, 0.5, 0.2, 0.42, C.wood, 5, { rz: Math.PI / 2 }).ball(0.075, 0.5, 0.6, 0.42, C.hide).cyl(0.135, 0.135, 0.025, 0.5, 0.36, 0.42, C.red, 9);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; k.boulder(0.045, 0.06 + Math.cos(a) * 0.13, 0.02, 0.16 + Math.sin(a) * 0.13, C.stone); }
    k.cone(0.06, 0.2, 0.06, 0.03, 0.16, '#ff9a35', 5, { slot: 'glow' });
    k.cyl(0.13, 0.13, 0.025, -0.02, 0.05, 0.68, C.hide, 10, { rx: 1.2, tex: 'cloth' }).ball(0.03, -0.02, 0.08, 0.7, C.bronze);
  },
  // --- Bronze Age --------------------------------------------------------------
  villa(k, _level, v) {
    const wall = [C.lime, '#e2cfaa', '#e6d9c4'][v], trim = [C.blue, '#7c3b2c', '#4c6e3a'][v];
    const dado = (w: number, d: number, x: number, z: number) => k.box(w + 0.02, 0.13, d + 0.02, x, 0.05, z, [C.terraDark, '#7d5a40', C.stoneDark][v], { tex: 'plaster' });
    k.box(1.86, 0.05, 1.86, 0, 0, 0, C.limeDark, { tex: 'paving' });
    k.box(1.6, 0.62, 0.72, 0, 0.05, -0.46, wall, { tex: 'plaster' }); dado(1.6, 0.72, 0, -0.46);
    k.gable(1.6, 0.3, 0.8, 0, 0.67, -0.46, C.terra, wall);
    k.box(0.74, 1.02, 0.74, -0.46, 0.05, -0.42, wall, { tex: 'plaster' }); dado(0.74, 0.74, -0.46, -0.42);
    k.box(0.98, 0.05, 0.98, -0.46, 1.05, -0.42, C.wood).hip(1.0, 1.0, 0.34, -0.46, 1.1, -0.42, C.terra).ball(0.04, -0.46, 1.46, -0.42, C.terraDark);
    k.box(0.6, 0.5, 0.86, 0.52, 0.05, 0.38, wall, { tex: 'plaster' }); dado(0.6, 0.86, 0.52, 0.38);
    k.gable(0.86, 0.26, 0.68, 0.52, 0.55, 0.38, C.terra, wall, { ry: Math.PI / 2 });
    // Peristyle and garden pool.
    for (let i = 0; i < 4; i++) { const x = -0.8 + i * 0.31; k.cyl(0.032, 0.04, 0.4, x, 0.07, 0.14, C.marble, 8, { tex: 'plain' }).box(0.1, 0.03, 0.1, x, 0.05, 0.14, C.limeDark).box(0.1, 0.03, 0.1, x, 0.46, 0.14, C.limeDark); }
    k.box(1.1, 0.045, 0.06, -0.34, 0.49, 0.14, C.wood).box(1.14, 0.045, 0.34, -0.34, 0.55, 0.02, C.terra, { rx: 0.22 });
    k.box(0.64, 0.07, 0.42, -0.38, 0.04, 0.52, C.marble).box(0.52, 0.02, 0.3, -0.38, 0.1, 0.52, C.water, { rough: 0.08 });
    doorAt(k, 0.02, 0.05, -0.1, 'z', 0.2, 0.38, C.marble, trim); doorAt(k, 0.82, 0.05, 0.46, 'x', 0.2, 0.36, C.marble, trim);
    windowAt(k, -0.46, 0.72, -0.05, 'z', 0.13, 0.17, { shutter: trim }); windowAt(k, 0.52, 0.27, 0.81, 'z', 0.13, 0.15, { shutter: trim }); windowAt(k, 0.81, 0.36, -0.46, 'x', 0.13, 0.16, { shutter: trim }); windowAt(k, -0.09, 0.8, -0.42, 'x', 0.12, 0.15);
    cypress(k, -0.82, 0.8, 0.72, 0.03); cypress(k, 0.08, 0.84, 0.6, 0.03);
    pot(k, 0.06, 0.32, 1, 0.05); pot(k, -0.8, 0.34, 0.9, 0.05); bush(k, -0.4, 0.82, 0.07, C.leaf, 0.05); bush(k, -0.24, 0.82, 0.07, v === 1 ? '#a8546a' : C.leafLight, 0.05);
  },
  smithy(k) {
    k.box(2.86, 0.05, 1.86, 0, 0, 0, C.limeDark, { tex: 'paving' });
    k.box(1.45, 0.76, 1.2, -0.64, 0.05, -0.24, C.lime).box(1.48, 0.2, 1.23, -0.64, 0.05, -0.24, C.stone);
    k.gable(1.45, 0.4, 1.3, -0.64, 0.81, -0.24, C.terra, C.lime);
    doorAt(k, -0.86, 0.05, 0.37, 'z', 0.32, 0.5); windowAt(k, -0.32, 0.4, 0.37, 'z', 0.2, 0.2, { lit: true, shutter: C.wood });
    // Forge canopy on posts and braces.
    for (const x of [0.26, 1.24]) k.box(0.075, 0.76, 0.075, x, 0.05, 0.52, C.wood).cyl(0.02, 0.02, 0.26, x + (x > 1 ? -0.09 : 0.09), 0.58, 0.52, C.wood, 5, { rz: x > 1 ? 0.8 : -0.8 });
    k.box(1.1, 0.06, 0.06, 0.75, 0.8, 0.52, C.wood).box(1.3, 0.06, 1.42, 0.75, 0.93, -0.12, C.terraDark, { rx: 0.18 });
    for (let i = 0; i < 6; i++) k.box(0.035, 0.04, 1.44, 0.2 + i * 0.22, 0.88, -0.12, C.woodDark, { rx: 0.18 });
    // Beehive furnace, glowing mouth, brick stack.
    k.cyl(0.47, 0.5, 0.2, 0.8, 0.05, -0.4, C.brick, 12).dome(0.46, 0.8, 0.24, -0.4, C.brick, 12, { tex: 'brick' });
    k.box(0.28, 0.27, 0.14, 0.8, 0.05, 0.04, C.stoneDark).box(0.18, 0.18, 0.02, 0.8, 0.07, 0.115, '#ff7d22', { slot: 'glow' });
    k.cyl(0.12, 0.18, 1.25, 1.14, 0.3, -0.64, C.brick, 9).cyl(0.155, 0.14, 0.08, 1.14, 1.5, -0.64, C.stoneDark, 9);
    // Anvil on its stump, quenching trough, ingots, charcoal, finished shields.
    k.cyl(0.09, 0.11, 0.18, 0.44, 0.05, 0.44, C.wood, 8).box(0.12, 0.06, 0.09, 0.44, 0.23, 0.44, C.iron, { slot: 'metal' }).box(0.24, 0.05, 0.11, 0.44, 0.29, 0.44, C.iron, { slot: 'metal' }).cone(0.045, 0.12, 0.62, 0.255, 0.44, C.iron, 6, { rz: -Math.PI / 2, slot: 'metal' });
    for (let i = 0; i < 7; i++) k.box(0.17, 0.045, 0.07, 1.12, 0.05 + Math.floor(i / 4) * 0.045, 0.62 + (i % 4) * 0.08 - 0.1, C.bronze, { slot: 'metal' });
    for (const x of [-0.08, -1.24]) k.at(x, 0.22, 0.42, 0, () => { k.cyl(0.13, 0.13, 0.025, 0, 0, 0, C.bronze, 12, { rx: 1.35, slot: 'metal' }).ball(0.035, 0, 0.02, 0.03, C.bronze, 1, { slot: 'metal' }); });
    k.box(0.44, 0.13, 0.2, -1.12, 0.05, 0.72, C.stoneDark).box(0.36, 0.02, 0.13, -1.12, 0.17, 0.72, C.water, { rough: 0.08 });
    for (let i = 0; i < 9; i++) k.boulder(0.05 + k.rnd() * 0.03, 0.02 + k.rnd() * 0.22, 0.06, 0.72 + k.rnd() * 0.12, '#2c2a29');
    barrel(k, -0.4, 0.74); barrel(k, -0.6, 0.78, 0.85); crate(k, 1.28, 0.8, 0.15);
  },
  yard(k) {
    k.box(2.86, 0.035, 1.86, 0, 0, 0, '#b59b70', { tex: 'earth' });
    const cope = (w: number, d: number, x: number, z: number) => k.box(w, 0.26, d, x, 0.03, z, C.limeDark, { tex: 'masonry' }).box(w + 0.04, 0.035, d + 0.04, x, 0.29, z, C.marble);
    cope(2.8, 0.1, 0, -0.87); cope(0.1, 1.7, -1.37, 0); cope(0.1, 1.7, 1.37, 0);
    for (const s of [-1, 1]) { cope(0.85, 0.1, s * 0.95, 0.87); k.box(0.17, 0.46, 0.17, s * 0.45, 0.03, 0.87, C.limeDark).box(0.21, 0.04, 0.21, s * 0.45, 0.49, 0.87, C.marble).ball(0.07, s * 0.45, 0.59, 0.87, C.bronze, 1, { slot: 'metal' }); }
    // Barracks hall with a porch.
    k.box(1.3, 0.72, 0.78, -0.6, 0.03, -0.4, C.lime).box(1.33, 0.16, 0.81, -0.6, 0.03, -0.4, C.terraDark, { tex: 'plaster' });
    k.gable(1.3, 0.34, 0.88, -0.6, 0.75, -0.4, C.terra, C.lime);
    k.box(1.2, 0.04, 0.32, -0.6, 0.6, 0.13, C.terra, { rx: 0.25 });
    for (let i = 0; i < 4; i++) k.cyl(0.025, 0.032, 0.54, -1.14 + i * 0.36, 0.03, 0.26, C.wood, 6);
    doorAt(k, -0.6, 0.03, -0.005, 'z', 0.26, 0.42, C.marble, C.blue); windowAt(k, -1.0, 0.28, -0.005, 'z', 0.14, 0.16); windowAt(k, -0.2, 0.28, -0.005, 'z', 0.14, 0.16);
    // Archery butts and spear rack.
    for (const x of [0.5, 1.02]) k.at(x, 0, -0.6, 0, () => {
      for (const s of [-1, 1]) k.cyl(0.018, 0.022, 0.52, s * 0.12, 0.03, -0.08, C.wood, 5, { rz: s * 0.16 });
      k.at(0, 0.3, 0, 0, () => { for (const [r, c, o] of [[0.21, C.thatch, 0], [0.17, C.lime, 0.012], [0.115, C.red, 0.022], [0.05, C.gold, 0.03]] as const) k.cyl(r, r, 0.06, 0, -0.03, o, c, 14, { rx: Math.PI / 2 - 0.16, tex: r > 0.2 ? 'thatch' : 'plain' }); });
      for (const [ax, ay] of [[0.03, 0.36], [-0.08, 0.26]]) k.cyl(0.006, 0.006, 0.2, ax, ay - 0.1, 0.13, C.woodLight, 4, { rx: Math.PI / 2 - 0.2 });
    });
    for (const x of [0.5, 1.2]) k.cyl(0.022, 0.028, 0.4, x, 0.03, 0.3, C.wood, 5);
    k.cyl(0.018, 0.018, 0.74, 0.85, 0.36 - 0.37, 0.3, C.wood, 5, { rz: Math.PI / 2 });
    for (const x of [0.6, 0.74, 0.88, 1.02, 1.12]) k.cyl(0.011, 0.011, 0.75, x, 0.03, 0.34, C.woodLight, 5, { rx: -0.1 }).cone(0.026, 0.11, x, 0.76, 0.3, C.bronze, 4, { slot: 'metal' });
    for (const x of [0.62, 0.92]) k.at(x, 0.17, 0.62, 0, () => { k.cyl(0.14, 0.14, 0.025, 0, 0, 0, x > 0.8 ? C.red : C.blue, 12, { rx: 1.2 }).ball(0.04, 0, 0.02, 0.02, C.bronze, 1, { slot: 'metal' }); });
    k.cyl(0.018, 0.022, 1.45, 0.14, 0.03, -0.76, C.wood, 6).box(0.36, 0.24, 0.012, 0.33, 1.2, -0.76, C.blue, { tex: 'cloth' }).ball(0.03, 0.14, 1.5, -0.76, C.bronze, 1, { slot: 'metal' });
  },
  olive(k) {
    for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283; k.boulder(0.085, Math.cos(a) * 0.35, 0.02, Math.sin(a) * 0.35, C.stoneLight); }
    k.cyl(0.33, 0.35, 0.05, 0, 0, 0, C.earth, 12);
    k.cyl(0.05, 0.1, 0.34, 0, 0.02, 0, '#7d6a55', 7, { rz: 0.16, tex: 'wood' }).cyl(0.03, 0.05, 0.32, 0.07, 0.3, 0, '#7d6a55', 6, { rz: -0.55, tex: 'wood' }).cyl(0.028, 0.045, 0.32, -0.09, 0.3, 0.02, '#7d6a55', 6, { rz: 0.5, tex: 'wood' });
    bush(k, -0.13, 0.02, 0.24, '#83906a', 0.5); bush(k, 0.18, 0.06, 0.2, '#74835c', 0.44); bush(k, 0.02, -0.12, 0.2, '#929d76', 0.64);
  },
  fountain(k) {
    k.box(1.86, 0.045, 1.86, 0, 0, 0, C.limeDark, { tex: 'paving' });
    k.cyl(0.8, 0.84, 0.2, 0, 0.04, 0, C.marble, 14, { tex: 'ashlar' }).ring(0.77, 0.045, 0, 0.24, 0, C.marble, { tex: 'plain' }).cyl(0.73, 0.73, 0.02, 0, 0.232, 0, C.water, 14, { rough: 0.06 });
    k.cyl(0.12, 0.2, 0.42, 0, 0.2, 0, C.marble, 10, { tex: 'plain' }).cyl(0.42, 0.14, 0.12, 0, 0.58, 0, C.marble, 12, { tex: 'plain' }).ring(0.4, 0.024, 0, 0.7, 0, C.marble, { tex: 'plain' }).cyl(0.38, 0.38, 0.015, 0, 0.695, 0, C.water, 12, { rough: 0.06 });
    k.cyl(0.05, 0.08, 0.3, 0, 0.7, 0, C.marble, 8, { tex: 'plain' }).cyl(0.19, 0.07, 0.07, 0, 0.98, 0, C.bronze, 10, { slot: 'metal' }).cyl(0.03, 0.05, 0.1, 0, 1.04, 0, C.bronze, 8, { slot: 'metal' }).ball(0.07, 0, 1.18, 0, C.bronze, 1, { slot: 'metal' });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; k.cyl(0.008, 0.022, 0.46, Math.cos(a) * 0.42, 0.22, Math.sin(a) * 0.42, '#d4e8ea', 5, { rough: 0.1, rz: -Math.cos(a) * 0.1, rx: Math.sin(a) * 0.1 }); }
    for (const x of [-0.77, 0.77]) for (const z of [-0.77, 0.77]) { k.cyl(0.11, 0.08, 0.14, x, 0.045, z, C.terra, 9, { tex: 'plain' }); bush(k, x, z, 0.13, C.leaf, 0.16, 1); }
  },
  obelisk(k, level) {
    // Each level adds a tier, a taller shaft and more gilding.
    k.box(2.88, 0.08, 2.88, 0, 0, 0, C.limeDark, { tex: 'paving' });
    const tiers = 2 + Math.min(level, 3);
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
  },
  // --- Iron Age ----------------------------------------------------------------
  townhouse(k, _level, v) {
    const wall = [C.plaster, '#dcc69c', '#d9cfc2'][v], roof = [C.slate, '#8f5744', '#6b6459'][v], low = [ '#8f5744', C.slate, '#8f5744'][v], tex = v === 1 ? 'tile' as const : 'slate' as const;
    const shutter = [C.blue, '#6c7c4b', '#8a4636'][v];
    k.box(1.86, 0.045, 1.86, 0, 0, 0, C.flag);
    const timber = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      k.box(w, h, d, x, y, z, wall, { tex: 'plaster' });
      const b = 0.045;
      for (const [side, len, off] of [['z', w, d / 2], ['x', d, w / 2]] as const) for (const s of [-1, 1]) onWall(k, side === 'z' ? x : x + s * off, y, side === 'z' ? z + s * off : z, side, () => {
        const n = Math.max(2, Math.round(len / 0.32));
        for (let i = 0; i <= n; i++) k.box(b, h, b, -len / 2 + b / 2 + ((len - b) * i) / n, 0, 0, C.woodDark);
        for (const yy of [0, h - b]) k.box(len + 0.02, b, b + 0.01, 0, yy, 0, C.woodDark);
        // Braces in the end bays.
        const bay = len / n, a = Math.atan2(bay, h);
        for (const e of [-1, 1]) k.box(0.034, Math.hypot(bay, h) - 0.05, b * 0.8, e * (len / 2 - bay / 2), 0.02, 0, C.wood, { rz: e * a });
      });
      // Joist ends carry the jettied floor above.
      for (let i = 0; i < 5; i++) k.box(0.05, 0.045, 0.1, x - w / 2 + 0.08 + (i * (w - 0.16)) / 4, y - 0.035, z + d / 2 - 0.02, C.woodDark);
    };
    k.box(1.1, 0.52, 1.2, -0.2, 0.045, -0.12, C.stoneLight);
    timber(1.24, 0.46, 1.34, -0.2, 0.565, -0.12);
    timber(1.32, 0.4, 1.42, -0.2, 1.025, -0.12);
    k.gable(1.42, 0.74, 1.34, -0.2, 1.425, -0.12, roof, wall, { ry: Math.PI / 2, over: 0.12, tex });
    timber(0.62, 0.44, 0.8, 0.54, 0.045, 0.32);
    k.gable(0.8, 0.36, 0.66, 0.54, 0.485, 0.32, low, wall, { ry: Math.PI / 2, tex: v === 1 ? 'slate' : 'tile' });
    // Dormer on the street side of the roof.
    k.at(0.22, 1.62, -0.05, 0, () => { k.box(0.26, 0.24, 0.26, 0, 0, 0, wall, { tex: 'plaster' }); k.gable(0.28, 0.14, 0.28, 0, 0.24, 0, roof, wall, { tex, over: 0.04, t: 0.03 }); windowAt(k, 0.13, 0.05, 0, 'x', 0.12, 0.14, { lit: true }); });
    doorAt(k, -0.38, 0.045, 0.48, 'z', 0.24, 0.4, C.stoneLight, shutter);
    k.box(0.38, 0.035, 0.2, -0.38, 0.49, 0.57, roof, { rx: 0.4, tex }).cyl(0.012, 0.012, 0.2, -0.52, 0.36, 0.54, C.woodDark, 5, { rx: 0.7 }).cyl(0.012, 0.012, 0.2, -0.24, 0.36, 0.54, C.woodDark, 5, { rx: 0.7 });
    for (const [x, y, z] of [[0.1, 0.22, 0.485], [-0.5, 0.7, 0.575], [0.1, 0.7, 0.575], [-0.5, 1.13, 0.62], [0.1, 1.13, 0.62]]) windowAt(k, x, y, z, 'z', 0.14, 0.18, { shutter });
    windowAt(k, -0.2, 1.62, 0.6, 'z', 0.13, 0.17, { lit: true });
    windowAt(k, 0.445, 0.72, -0.4, 'x', 0.14, 0.18, { shutter }); windowAt(k, 0.485, 1.13, -0.4, 'x', 0.14, 0.18, { shutter }); windowAt(k, 0.485, 1.13, 0.2, 'x', 0.14, 0.18, { shutter }); windowAt(k, 0.875, 0.2, 0.32, 'x', 0.18, 0.15);
    // Window box, chimney with pots, street clutter.
    k.box(0.24, 0.05, 0.07, 0.1, 0.63, 0.62, C.wood); for (const x of [0.02, 0.1, 0.18]) k.ball(0.034, x, 0.69, 0.62, x > 0.05 && x < 0.15 ? '#c9566a' : C.leafLight, 1, { tex: 'leaf' });
    k.box(0.2, 0.95, 0.2, -0.62, 1.5, -0.5, C.brick).box(0.25, 0.05, 0.25, -0.62, 2.42, -0.5, C.stoneDark); for (const z of [-0.55, -0.45]) k.cyl(0.028, 0.034, 0.1, -0.62, 2.46, z, C.terra, 7, { tex: 'plain' });
    barrel(k, 0.62, -0.55); barrel(k, 0.76, -0.36, 0.8); crate(k, 0.5, 0.84, 0.15); crate(k, 0.7, 0.85, 0.12, 0.7); sack(k, -0.68, 0.7); bush(k, -0.82, 0.82, 0.09, C.leaf, 0.04);
  },
  foundry(k) {
    k.box(2.86, 0.045, 1.86, 0, 0, 0, C.flag);
    k.box(1.7, 0.97, 1.25, -0.42, 0.045, -0.24, C.stoneLight);
    for (const x of [-1.25, -0.42, 0.41]) for (const z of [0.4, -0.88]) k.box(0.14, 0.86, 0.12, x, 0.045, z, C.stoneDark).hip(0.15, 0.13, 0.1, x, 0.905, z, C.stoneDark, 0.3);
    k.gable(1.7, 0.56, 1.35, -0.42, 1.015, -0.24, C.slate, C.stoneLight);
    // Smoke louvre along the ridge.
    k.box(0.7, 0.16, 0.2, -0.42, 1.56, -0.24, C.woodDark, { tex: 'planks' }); k.gable(0.72, 0.1, 0.24, -0.42, 1.72, -0.24, C.slate, C.woodDark, { over: 0.04, t: 0.03 });
    doorAt(k, -0.86, 0.045, 0.39, 'z', 0.5, 0.58, C.stoneDark);
    k.box(0.44, 0.34, 0.05, 0.0, 0.2, 0.39, C.stoneDark).box(0.3, 0.22, 0.02, 0.0, 0.24, 0.42, '#ff7d22', { slot: 'glow' });
    // Twin stacks with iron bands.
    k.cyl(0.18, 0.27, 1.95, 0.88, 0.045, -0.52, C.brick, 12).cyl(0.225, 0.2, 0.1, 0.88, 1.96, -0.52, C.stoneDark, 12); for (const y of [0.7, 1.3]) k.ring(0.262 - y * 0.044, 0.014, 0.88, y, -0.52, C.iron, { slot: 'metal' });
    k.cyl(0.12, 0.17, 1.45, 1.22, 0.045, -0.32, C.brick, 10).cyl(0.155, 0.13, 0.08, 1.22, 1.46, -0.32, C.stoneDark, 10);
    // Water wheel in its race.
    for (const x of [0.76, 1.2]) k.box(0.07, 0.14, 1.5, x, 0.045, 0.34, C.stoneDark);
    k.box(0.38, 0.03, 1.5, 0.98, 0.075, 0.34, C.water, { rough: 0.08 });
    for (const x of [0.88, 1.08]) k.add(wheel(0.42), C.wood, x, 0.52, 0.42, { tex: 'wood' });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; k.box(0.22, 0.12, 0.018, 0.98, 0.46 + Math.sin(a) * 0.42, 0.42 + Math.cos(a) * 0.42, C.woodLight, { rx: -a }); if (i < 5) for (const x of [0.88, 1.08]) k.box(0.022, 0.82, 0.03, x, 0.11, 0.42, C.wood, { rx: a }); }
    k.cyl(0.04, 0.04, 0.56, 0.98, 0.24, 0.42, C.iron, 7, { rz: Math.PI / 2, slot: 'metal' });
    for (let i = 0; i < 9; i++) k.box(0.24, 0.05, 0.07, -0.1 + (i % 3) * 0.02, 0.045 + Math.floor(i / 3) * 0.05, 0.62 + (i % 3) * 0.085, '#7f8792', { slot: 'metal' });
    for (let i = 0; i < 14; i++) k.boulder(0.05 + k.rnd() * 0.05, -1.28 + k.rnd() * 0.34, 0.05 + k.rnd() * 0.04, 0.64 + k.rnd() * 0.18, '#2f2f31');
    barrel(k, 0.36, 0.72); crate(k, 0.5, 0.84, 0.14);
  },
  barracks(k) {
    k.box(2.88, 0.045, 2.88, 0, 0, 0, C.flag);
    const roof = '#8f4a38';
    const teeth = (x0: number, z0: number, x1: number, z1: number, y: number) => {
      const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.24);
      for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; k.box(0.13, 0.13, 0.13, x, y, z, C.stoneLight).box(0.15, 0.025, 0.15, x, y + 0.13, z, C.stoneDark); }
    };
    k.box(2.5, 0.97, 0.85, 0, 0.045, -0.87, C.stoneLight);
    k.gable(2.5, 0.52, 0.95, 0, 1.015, -0.87, roof, C.stoneLight, { tex: 'tile' });
    k.box(0.8, 0.87, 1.5, -0.9, 0.045, 0.32, C.stoneLight);
    k.gable(1.5, 0.44, 0.9, -0.9, 0.915, 0.32, roof, C.stoneLight, { ry: Math.PI / 2, tex: 'tile' });
    for (const x of [-0.2, 1.0]) windowAt(k, x, 0.42, -0.44, 'z', 0.13, 0.24); doorAt(k, 0.4, 0.045, -0.44, 'z', 0.28, 0.5, C.stoneDark);
    windowAt(k, -0.9, 0.42, 1.075, 'z', 0.16, 0.24); for (const z of [0.0, 0.6]) windowAt(k, -0.495, 0.42, z, 'x', 0.13, 0.22);
    for (const x of [0.1, 0.72]) k.cyl(0.01, 0.01, 0.5, x, 0.66, -0.38, C.wood, 5, { rx: 0.5 }).box(0.2, 0.42, 0.012, x, 0.42, -0.38, C.red).box(0.09, 0.09, 0.014, x, 0.6, -0.374, C.gold, { rz: Math.PI / 4 });
    // Watchtower on a battered base.
    k.hip(0.9, 0.9, 0.3, 1.0, 0.045, 0.97, C.stoneDark, 0.82).box(0.72, 1.55, 0.72, 1.0, 0.3, 0.97, C.stone).box(0.88, 0.1, 0.88, 1.0, 1.82, 0.97, C.stoneLight);
    for (let i = 0; i < 4; i++) k.box(0.07, 0.1, 0.05, 0.73 + i * 0.18, 1.72, 1.36, C.stoneDark).box(0.05, 0.1, 0.07, 1.39, 1.72, 0.7 + i * 0.18, C.stoneDark);
    teeth(0.63, 0.6, 1.37, 0.6, 1.92); teeth(0.63, 1.34, 1.37, 1.34, 1.92); teeth(0.63, 0.86, 0.63, 1.08, 1.92); teeth(1.37, 0.86, 1.37, 1.08, 1.92);
    for (const y of [0.75, 1.3]) k.box(0.05, 0.24, 0.02, 1.0, y, 1.332, '#1f1c1a').box(0.02, 0.24, 0.05, 1.362, y, 0.97, '#1f1c1a');
    k.cyl(0.016, 0.02, 0.85, 1.0, 1.92, 0.97, C.wood, 6).box(0.4, 0.24, 0.012, 1.2, 2.48, 0.97, C.red).ball(0.028, 1.0, 2.78, 0.97, C.gold, 1, { slot: 'metal' });
    // Gate wall and drill yard.
    k.box(1.1, 0.56, 0.18, 0.06, 0.045, 1.22, C.stoneLight); teeth(-0.42, 1.22, 0.54, 1.22, 0.605);
    doorAt(k, 0.06, 0.045, 1.32, 'z', 0.4, 0.42, C.stoneDark);
    k.box(0.95, 0.012, 1.2, 0.08, 0.04, 0.4, C.earth);
    for (const x of [-0.06, 0.42]) k.cyl(0.03, 0.04, 0.5, x, 0.045, 0.34, C.wood, 6).cyl(0.016, 0.016, 0.4, x, 0.2, 0.34, C.wood, 5, { rz: Math.PI / 2 }).cyl(0.09, 0.11, 0.26, x, 0.24, 0.34, C.thatch, 9).ball(0.07, x, 0.6, 0.34, C.hide).cyl(0.075, 0.08, 0.05, x, 0.62, 0.34, C.iron, 8, { slot: 'metal' });
    crate(k, 1.24, -0.2, 0.2); crate(k, 1.02, -0.26, 0.17, 0.8); barrel(k, 1.26, 0.14);
  },
  banner(k) {
    k.box(0.6, 0.08, 0.6, 0, 0, 0, C.stone, { tex: 'ashlar' }).box(0.42, 0.1, 0.42, 0, 0.08, 0, C.stoneLight, { tex: 'ashlar' });
    k.cyl(0.026, 0.036, 1.6, 0, 0.18, 0, C.woodDark, 7).ball(0.045, 0, 1.8, 0, C.gold, 1, { slot: 'metal' }).cone(0.03, 0.14, 0, 1.82, 0, C.gold, 6, { slot: 'metal' });
    k.cyl(0.018, 0.018, 0.56, 0, 1.6 - 0.28, 0.045, C.woodDark, 6, { rz: Math.PI / 2 }); for (const s of [-1, 1]) k.ball(0.028, s * 0.29, 1.6, 0.045, C.gold, 1, { slot: 'metal' });
    // Cloth hangs in three slightly turned strips so it reads as fabric.
    for (const [x, r] of [[-0.155, 0.16], [0, -0.1], [0.155, 0.14]]) k.box(0.165, 0.84, 0.012, x, 0.74, 0.06, C.red, { ry: r }).box(0.115, 0.115, 0.012, x, 0.685, 0.06, C.red, { rz: Math.PI / 4, ry: r }).box(0.165, 0.03, 0.014, x, 1.5, 0.062, C.gold, { ry: r });
    k.box(0.19, 0.19, 0.016, 0, 1.08, 0.072, C.gold, { rz: Math.PI / 4 }).box(0.1, 0.1, 0.018, 0, 1.125, 0.076, C.red, { rz: Math.PI / 4 });
  },
  chapel(k) {
    k.box(0.4, 0.05, 1.0, 0.18, 0, 0.45, C.flag);
    k.box(0.94, 0.8, 1.25, 0.18, 0, -0.2, C.stoneLight).box(0.98, 0.1, 1.29, 0.18, 0, -0.2, C.stoneDark);
    for (const z of [-0.72, -0.2, 0.32]) for (const s of [-1, 1]) k.box(0.1, 0.58, 0.1, 0.18 + s * 0.5, 0, z, C.stone).hip(0.11, 0.11, 0.1, 0.18 + s * 0.5, 0.58, z, C.stoneDark, 0.2);
    k.gable(1.25, 0.66, 1.0, 0.18, 0.8, -0.2, C.slate, C.stoneLight, { ry: Math.PI / 2 });
    k.box(0.56, 1.5, 0.56, -0.52, 0, 0.17, C.stoneLight).box(0.62, 0.05, 0.62, -0.52, 0.95, 0.17, C.stoneDark).box(0.66, 0.07, 0.66, -0.52, 1.5, 0.17, C.stoneDark);
    k.hip(0.7, 0.7, 1.05, -0.52, 1.57, 0.17, C.slate).ball(0.04, -0.52, 2.64, 0.17, C.gold, 1, { slot: 'metal' }).box(0.02, 0.2, 0.02, -0.52, 2.66, 0.17, C.gold, { slot: 'metal' }).box(0.11, 0.02, 0.02, -0.52, 2.77, 0.17, C.gold, { slot: 'metal' });
    for (const side of ['z', 'x'] as const) onWall(k, side === 'z' ? -0.52 : -0.24, 1.06, side === 'z' ? 0.45 : 0.17, side, () => { k.box(0.24, 0.32, 0.012, 0, 0, 0.002, '#1c1917'); for (let i = 0; i < 4; i++) k.box(0.24, 0.02, 0.05, 0, 0.04 + i * 0.075, 0.012, C.wood, { rx: 0.5 }); k.cone(0.07, 0.12, 0, 0.12, 0.02, C.bronze, 8, { slot: 'metal' }); });
    doorAt(k, 0.18, 0.0, 0.43, 'z', 0.28, 0.46, C.stoneDark);
    // Rose window and lancets of coloured glass.
    k.cyl(0.18, 0.18, 0.03, 0.18, 0.885, 0.43, C.stoneDark, 14, { rx: Math.PI / 2 }).cyl(0.145, 0.145, 0.035, 0.18, 0.8825, 0.432, '#b8772f', 14, { rx: Math.PI / 2, rough: 0.15 });
    for (let i = 0; i < 6; i++) k.box(0.02, 0.29, 0.012, 0.18, 0.755, 0.452, C.stoneDark, { rz: (i / 6) * Math.PI });
    for (const z of [-0.46, 0.06]) onWall(k, 0.652, 0.26, z, 'x', () => { k.box(0.18, 0.42, 0.02, 0, -0.02, 0, C.stoneDark).box(0.12, 0.34, 0.022, 0, 0.02, 0.004, '#38608a', { rough: 0.12 }).box(0.12, 0.05, 0.024, 0, 0.14, 0.005, '#9c4334', { rough: 0.12 }).box(0.12, 0.05, 0.024, 0, 0.26, 0.005, '#b8892f', { rough: 0.12 }); });
    for (const [x, z] of [[0.8, 0.66], [0.62, 0.82], [0.82, 0.86]]) k.box(0.1, 0.15, 0.03, x, 0, z, C.stone, { tex: 'rock', rx: -0.08, ry: 0.1 });
    bush(k, -0.72, 0.74, 0.12, C.leaf); bush(k, -0.52, 0.8, 0.08, '#a8546a'); cypress(k, -0.74, -0.62, 0.95);
  },
  // --- Premium -----------------------------------------------------------------
  goldvilla(k) {
    k.box(1.86, 0.1, 1.86, 0, 0, 0, C.marble).box(1.88, 0.03, 1.88, 0, 0.08, 0, C.gold, { slot: 'metal' });
    k.box(1.4, 0.7, 1.1, 0, 0.1, -0.22, C.marble).box(1.5, 0.07, 1.2, 0, 0.8, -0.22, C.gold, { slot: 'metal' });
    k.box(0.9, 0.5, 0.75, 0, 0.87, -0.25, C.marble).box(1.0, 0.06, 0.85, 0, 1.36, -0.25, C.gold, { slot: 'metal' });
    k.dome(0.4, 0, 1.42, -0.25, C.gold, 14, { slot: 'metal' }).cone(0.05, 0.26, 0, 1.8, -0.25, C.gold, 6, { slot: 'metal' });
    for (let i = 0; i < 5; i++) k.cyl(0.05, 0.06, 0.62, -0.6 + i * 0.3, 0.1, 0.52, '#ffffff', 8);
    k.box(1.4, 0.08, 0.34, 0, 0.72, 0.46, C.marble).box(1.44, 0.03, 0.38, 0, 0.79, 0.46, C.gold, { slot: 'metal' });
    for (const s of [-1, 1]) { k.hip(0.32, 0.32, 0.3, s * 0.55, 0.87, 0.12, '#2f55a4'); windowAt(k, s * 0.24, 1.0, 0.13, 'z', 0.12, 0.2, { lit: true }); k.box(0.22, 0.1, 0.22, s * 0.72, 0.1, 0.78, C.gold, { slot: 'metal' }); bush(k, s * 0.72, 0.78, 0.12, C.leaf, 0.2, 1); }
    k.box(0.24, 0.4, 0.04, 0, 0.1, 0.34, '#2f55a4');
  },
  goldgarden(k) {
    k.box(1.86, 0.04, 1.86, 0, 0, 0, C.turf).box(0.34, 0.05, 1.86, 0, 0, 0, C.limeDark, { tex: 'paving' }).box(1.86, 0.05, 0.34, 0, 0, 0, C.limeDark, { tex: 'paving' });
    k.cyl(0.42, 0.45, 0.16, 0, 0.04, 0, C.marble, 14).ring(0.4, 0.03, 0, 0.2, 0, C.marble, { tex: 'plain' }).cyl(0.38, 0.38, 0.02, 0, 0.19, 0, C.water, 14, { rough: 0.06 }).cyl(0.05, 0.12, 0.46, 0, 0.16, 0, C.gold, 8, { slot: 'metal' }).cyl(0.2, 0.06, 0.07, 0, 0.6, 0, C.gold, 10, { slot: 'metal' }).ball(0.1, 0, 0.78, 0, C.gold, 1, { slot: 'metal' });
    for (const x of [-0.58, 0.58]) for (const z of [-0.58, 0.58]) {
      for (const s of [-1, 1]) k.box(0.58, 0.14, 0.09, x, 0.03, z + s * 0.245, C.leafDark).box(0.09, 0.14, 0.58, x + s * 0.245, 0.03, z, C.leafDark);
      k.cyl(0.025, 0.035, 0.4, x, 0.03, z, C.wood, 6); bush(k, x, z, 0.21, '#c39a3a', 0.4, 0.95); bush(k, x, z, 0.12, '#d3ae52', 0.74, 0.9);
      for (const [ox, oz, c] of [[0.13, 0.13, '#c9566a'], [-0.13, 0.12, '#efe6da'], [0.12, -0.13, '#c9566a'], [-0.12, -0.12, '#efe6da']] as const) bush(k, x + ox, z + oz, 0.055, c, 0.05, 0.8);
    }
  },
};

function wheel(r: number): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, 0.045, 5, 16);
  g.rotateY(Math.PI / 2);
  return g;
}

const cache = new Map<string, Model>();
/** Homes come in three looks, picked by building number, so a street does not repeat itself. */
const VARIED = new Set(['hut', 'villa', 'townhouse']);
export const variantOf = (def: string, id: number): number => (VARIED.has(def) ? id % 3 : 0);

export function buildingModel(id: string, opts: { era: Era; theme: string; level?: number; variant?: number }): Model {
  const v = VARIED.has(id) ? opts.variant ?? 0 : 0;
  const key = id === 'townhall' ? `${id}:${opts.era}:${opts.theme}` : id === 'obelisk' ? `${id}:${opts.level ?? 1}` : `${id}:${v}`;
  let model = cache.get(key);
  if (!model) {
    if (id === 'townhall') model = townHall(opts.era, opts.theme);
    else {
      const k = new MeshKit(7 + v * 13);
      BUILDERS[id](k, opts.level ?? 1, v);
      model = k.build();
      if (v === 1) mirror(model);
    }
    cache.set(key, model);
  }
  return model;
}

/** Swaps the two street sides of a square building. */
function mirror(model: Model): void {
  for (const g of Object.values(model)) for (const [name, a] of Object.entries(g.attributes)) {
    const d = a.array, n = a.itemSize;
    if (name === 'position' || name === 'normal') for (let i = 0; i < d.length; i += 3) [d[i], d[i + 2]] = [d[i + 2], d[i]];
    // Turning a shape inside out also turns its triangles; swap two corners to face them out again.
    for (let i = 0; i < d.length; i += n * 3) for (let c = 0; c < n; c++) [d[i + n + c], d[i + 2 * n + c]] = [d[i + 2 * n + c], d[i + n + c]];
  }
}

/** Timber scaffolding shown around a footprint while it is under construction. */
export function scaffoldModel(w: number, h: number): Model {
  const key = `scaffold:${w}x${h}`;
  let model = cache.get(key);
  if (model) return model;
  const k = new MeshKit();
  const W = w - 0.16, D = h - 0.16, H = w === 1 && h === 1 ? 0.95 : 1.35;
  k.box(W, 0.04, D, 0, 0, 0, C.earth);
  const posts = (n: number, len: number) => Array.from({ length: n + 1 }, (_, i) => -len / 2 + (len * i) / n);
  for (const x of posts(w, W)) for (const z of [-D / 2, D / 2]) k.cyl(0.03, 0.035, H, x, 0, z, C.woodLight, 5);
  for (const z of posts(h, D)) for (const x of [-W / 2, W / 2]) k.cyl(0.03, 0.035, H, x, 0, z, C.woodLight, 5);
  for (const y of [H * 0.42, H * 0.88]) {
    for (const z of [-D / 2, D / 2]) k.box(W + 0.1, 0.035, 0.05, 0, y, z, C.wood);
    for (const x of [-W / 2, W / 2]) k.box(0.05, 0.035, D + 0.1, x, y, 0, C.wood);
  }
  k.box(W * 0.9, 0.03, 0.2, 0, H * 0.45, D / 2 - 0.08, C.woodLight);
  k.box(0.04, H * 1.05, 0.04, W / 2 - 0.2, 0, D / 2 + 0.05, C.wood, { rx: -0.12 }).box(0.04, H * 1.05, 0.04, W / 2 - 0.36, 0, D / 2 + 0.05, C.wood, { rx: -0.12 });
  if (w > 1) { crate(k, -W / 2 + 0.3, D / 2 - 0.35); k.box(0.5, 0.07, 0.1, 0.1, 0.05, D / 2 - 0.3, C.woodLight, { ry: 0.4 }).box(0.5, 0.07, 0.1, 0.12, 0.12, D / 2 - 0.3, C.woodLight, { ry: 0.1 }); }
  model = k.build();
  cache.set(key, model);
  return model;
}
