import type { Era } from '../game/types';
import { MeshKit, type Model } from './MeshKit';

interface HallPalette { stone: string; wall: string; roof: string; trim: string; wood: string; flag: string; royal: boolean }

const ROYAL: HallPalette = { stone: '#e9ecf2', wall: '#f8f7f4', roof: '#2f55a4', trim: '#f0b93a', wood: '#c9ccd6', flag: '#7a3fa0', royal: true };
const CLASSIC: HallPalette[] = [
  { stone: '#a9a293', wall: '#a9784a', roof: '#d8a545', trim: '#7b4e2c', wood: '#8b5c36', flag: '#d2503f', royal: false },
  { stone: '#e2d3b2', wall: '#f3e7cb', roof: '#cf6a3d', trim: '#c98b3e', wood: '#8b5c36', flag: '#2e7c9e', royal: false },
  { stone: '#9ba1a8', wall: '#b9bdc1', roof: '#4d617f', trim: '#c98b3e', wood: '#6b4629', flag: '#d2503f', royal: false },
];

function flag(k: MeshKit, x: number, y: number, z: number, h: number, color: string): void {
  k.cyl(0.02, 0.02, h, x, y, z, '#6b4629', 5);
  k.box(0.34, 0.2, 0.02, x + 0.18, y + h - 0.22, z, color);
  k.ball(0.035, x, y + h, z, '#f0b93a', 0, { slot: 'metal' });
}

export function townHall(era: Era, theme: string): Model {
  const k = new MeshKit();
  const p = theme === 'marble' ? ROYAL : CLASSIC[era];
  const trimSlot = p.royal ? 'metal' : 'matte';

  if (era === 0) {
    k.cyl(1.42, 1.46, 0.1, 0, 0, 0, p.royal ? p.stone : '#c7a26c', 14);
    // Palisade with a gate facing the path.
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      if (Math.abs(a - Math.PI / 2) < 0.27) continue;
      const h = 0.62 + (i % 3) * 0.05;
      const x = Math.cos(a) * 1.32, z = Math.sin(a) * 1.32;
      k.cyl(0.075, 0.09, h, x, 0.02, z, p.wood, 6);
      k.cone(0.08, 0.16, x, h, z, p.royal ? p.trim : '#d9b27c', 6, { slot: trimSlot });
    }
    for (const s of [-1, 1]) {
      k.cyl(0.09, 0.11, 1.15, s * 0.42, 0, 1.28, p.trim, 7, { slot: trimSlot });
      k.ball(0.12, s * 0.42, 1.2, 1.28, '#eee3cc', 0);
    }
    k.box(1.05, 0.12, 0.14, 0, 0.98, 1.28, p.trim, { slot: trimSlot });
    // Great round hall.
    k.cyl(0.78, 0.82, 0.55, 0, 0.08, -0.22, p.wall, 12);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.13;
      k.cyl(0.05, 0.05, 0.6, Math.cos(a) * 0.82, 0.08, -0.22 + Math.sin(a) * 0.82, p.wood, 5);
    }
    k.cone(1.12, 0.62, 0, 0.6, -0.22, p.roof, 12);
    k.cone(0.86, 0.62, 0, 0.9, -0.22, p.royal ? p.roof : '#e3b558', 12);
    k.cone(0.52, 0.58, 0, 1.24, -0.22, p.roof, 12);
    for (let i = 0; i < 4; i++) k.cyl(0.03, 0.03, 0.55, (i - 1.5) * 0.06, 1.62, -0.22, p.wood, 4, { rz: (i - 1.5) * 0.35 });
    k.box(0.36, 0.46, 0.1, 0, 0.08, 0.58, '#4a2e1b');
    // Campfire plaza.
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; k.ball(0.07, 0.5 + Math.cos(a) * 0.2, 0.12, 0.88 + Math.sin(a) * 0.2, '#9d978c', 0); }
    k.cone(0.12, 0.34, 0.5, 0.1, 0.88, '#ffb03b', 5, { slot: 'glow' });
    k.cone(0.07, 0.42, 0.52, 0.1, 0.86, '#ff7a2a', 5, { slot: 'glow' });
    k.cyl(0.06, 0.06, 0.4, -0.55, 0.12, 0.85, p.wood, 6, { rz: Math.PI / 2, ry: 0.5 });
    flag(k, -0.95, 0.2, 0.55, 1.5, p.flag);
  } else if (era === 1) {
    k.box(2.86, 0.14, 2.86, 0, 0, 0, p.stone);
    k.box(2.5, 0.14, 2.4, 0, 0.14, -0.1, p.stone);
    k.box(2.2, 0.12, 2.0, 0, 0.28, -0.2, p.wall);
    // Steps.
    for (let i = 0; i < 3; i++) k.box(1.3, 0.1, 0.18, 0, 0.06 + i * 0.1, 1.28 - i * 0.14, p.wall);
    k.box(1.7, 1.0, 1.3, 0, 0.4, -0.35, p.wall);
    k.box(0.4, 0.7, 0.08, 0, 0.4, 0.31, '#6b3f24');
    const col = (x: number, z: number) => {
      k.cyl(0.115, 0.115, 0.07, x, 0.4, z, p.stone, 8);
      k.cyl(0.08, 0.095, 0.9, x, 0.46, z, '#fff6e2', 10);
      k.box(0.24, 0.07, 0.24, x, 1.34, z, p.trim, { slot: p.royal ? 'metal' : 'matte' });
    };
    for (let i = 0; i < 6; i++) col(-1.0 + i * 0.4, 0.68);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) col(s * 1.0, 0.24 - i * 0.44);
    k.box(2.3, 0.14, 2.1, 0, 1.4, -0.25, p.wall);
    k.box(2.34, 0.05, 2.14, 0, 1.42, -0.25, p.trim, { slot: trimSlot });
    k.gable(2.05, 0.52, 2.25, 0, 1.54, -0.25, p.roof, p.wall, { ry: Math.PI / 2, over: 0.1 });
    k.ring(0.14, 0.035, 0, 1.75, 0.82, '#e0a13c', { rx: 0, slot: 'metal' });
    k.cone(0.09, 0.28, 0, 2.08, 0.75, '#e0a13c', 5, { slot: 'metal' });
    // Braziers flanking the steps.
    for (const s of [-1, 1]) {
      k.cyl(0.1, 0.13, 0.42, s * 1.05, 0.14, 1.2, p.stone, 8);
      k.cyl(0.16, 0.08, 0.1, s * 1.05, 0.56, 1.2, '#c98b3e', 8, { slot: 'metal' });
      k.cone(0.09, 0.24, s * 1.05, 0.64, 1.2, '#ffb03b', 5, { slot: 'glow' });
    }
    flag(k, -1.25, 0.1, -1.25, 1.9, p.flag);
    flag(k, 1.2, 0.1, -1.25, 1.9, p.flag);
  } else {
    k.box(2.9, 0.12, 2.9, 0, 0, 0, p.stone);
    const crenel = (x: number, z: number, len: number, y: number, along: 'x' | 'z') => {
      const n = Math.round(len / 0.24);
      for (let i = 0; i < n; i += 2) {
        const o = -len / 2 + (i + 0.5) * (len / n);
        k.box(0.13, 0.13, 0.13, x + (along === 'x' ? o : 0), y, z + (along === 'z' ? o : 0), p.wall);
      }
    };
    // Curtain wall.
    for (const s of [-1, 1]) {
      k.box(2.3, 0.72, 0.2, 0, 0.1, s * 1.2, p.wall); crenel(0, s * 1.2, 2.2, 0.82, 'x');
      k.box(0.2, 0.72, 2.3, s * 1.2, 0.1, 0, p.wall); crenel(s * 1.2, 0, 2.2, 0.82, 'z');
    }
    // Corner towers.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      k.cyl(0.27, 0.31, 1.15, sx * 1.17, 0.06, sz * 1.17, p.stone, 10);
      k.cyl(0.33, 0.27, 0.14, sx * 1.17, 1.2, sz * 1.17, p.wall, 10);
      k.cone(0.37, 0.56, sx * 1.17, 1.33, sz * 1.17, p.roof, 10);
      k.ball(0.04, sx * 1.17, 1.9, sz * 1.17, '#f0b93a', 0, { slot: 'metal' });
    }
    // Gatehouse.
    k.box(0.82, 0.95, 0.36, 0, 0.08, 1.24, p.stone); crenel(0, 1.34, 0.8, 1.03, 'x');
    k.box(0.42, 0.6, 0.06, 0, 0.08, 1.42, p.wood);
    for (const x of [-0.1, 0.1]) k.box(0.03, 0.56, 0.08, x, 0.08, 1.43, '#3b3f45', { slot: 'metal' });
    // Keep.
    k.box(1.3, 1.6, 1.2, 0, 0.1, -0.2, p.wall);
    k.box(1.42, 0.1, 1.32, 0, 1.66, -0.2, p.stone);
    for (const s of [-1, 1]) { crenel(0, -0.2 + s * 0.62, 1.3, 1.76, 'x'); crenel(s * 0.67, -0.2, 1.2, 1.76, 'z'); }
    k.hip(1.1, 1.0, 0.72, 0, 1.74, -0.2, p.roof, 0.12);
    for (const x of [-0.36, 0, 0.36]) for (const y of [0.98, 1.34]) k.box(0.13, 0.2, 0.04, x, y, 0.41, '#ffd27a', { slot: 'glow' });
    for (const z of [-0.5, 0.1]) k.box(0.04, 0.22, 0.13, 0.66, 1.2, z, '#ffd27a', { slot: 'glow' });
    k.box(0.3, 0.62, 0.03, -0.72 + 0.72, 0.35, 0.42, p.flag);
    if (p.royal) k.box(1.46, 0.05, 1.36, 0, 1.6, -0.2, p.trim, { slot: 'metal' });
    flag(k, 0, 2.4, -0.2, 0.75, p.flag);
  }
  return k.build();
}
