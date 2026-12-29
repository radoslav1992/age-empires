import type { Era } from '../game/types';
import { bush, cypress } from './foliage';
import { MeshKit, registerSurfaces, type Model } from './MeshKit';
import { limb } from './people';
import { arcade, archAt, C, barrel, crate, doorAt, logs, onWall, pot, sack, thatchRoof, windowAt, type Side } from './parts';

interface HallPalette { stone: string; wall: string; roof: string; trim: string; wood: string; flag: string; royal: boolean; /** The roof is made of the same metal as the trim. */ gilt?: boolean }

/** Looks for diamonds. Each replaces the materials of all four ages. */
const ROYAL: Record<string, HallPalette> = {
  marble: { stone: '#dfe0e2', wall: '#f0ede5', roof: '#34538c', trim: '#dcaa3e', wood: '#b9b2a6', flag: '#6a3a86', royal: true },
  rose: { stone: '#dccbbd', wall: '#e2b4a2', roof: '#74405a', trim: '#c9835a', wood: '#9a776a', flag: '#f1e2cb', royal: true },
  jade: { stone: '#a09a86', wall: '#7a563e', roof: '#2f8468', trim: '#dba83c', wood: '#55392a', flag: '#b5382c', royal: true },
  midnight: { stone: '#565a66', wall: '#666b79', roof: '#262c42', trim: '#d3dae6', wood: '#43444e', flag: '#3d60b4', royal: true },
  gilded: { stone: '#f1e8d4', wall: '#f7f0e2', roof: '#e2ab36', trim: '#e3ad3a', wood: '#b08a4a', flag: '#8f2740', royal: true, gilt: true },
};
const CLASSIC: HallPalette[] = [
  { stone: '#a29b8d', wall: '#a9875f', roof: '#b9975a', trim: '#6b4a30', wood: '#765538', flag: '#a93c31', royal: false },
  { stone: '#c9ba98', wall: '#e2d6bc', roof: '#a8603e', trim: '#bd8740', wood: '#7a5a3e', flag: '#2f667c', royal: false },
  { stone: '#928e87', wall: '#aba69c', roof: '#56637a', trim: '#bd8740', wood: '#5d4430', flag: '#a5362c', royal: false },
  { stone: '#c6b594', wall: '#dcb27c', roof: '#a35540', trim: '#6fa08c', wood: '#6d4a34', flag: '#7d2f45', royal: false },
];
registerSurfaces({
  ashlar: [ROYAL.marble.stone, ROYAL.marble.wall, ROYAL.rose.stone, ROYAL.gilded.stone, ROYAL.gilded.wall, CLASSIC[1].stone, CLASSIC[1].wall, CLASSIC[3].stone], slate: [ROYAL.marble.roof, ROYAL.rose.roof, ROYAL.midnight.roof, CLASSIC[2].roof], masonry: [ROYAL.midnight.stone, ROYAL.midnight.wall, ROYAL.jade.stone, CLASSIC[2].stone, CLASSIC[2].wall], rock: [CLASSIC[0].stone],
  planks: [ROYAL.jade.wall], plaster: [ROYAL.rose.wall, CLASSIC[0].wall, CLASSIC[3].wall], thatch: [CLASSIC[0].roof], tile: [ROYAL.jade.roof, CLASSIC[1].roof, CLASSIC[3].roof], wood: [CLASSIC[0].trim, CLASSIC[0].wood, CLASSIC[2].wood, CLASSIC[3].wood, ...Object.values(ROYAL).map((p) => p.wood)], cloth: [...Object.values(ROYAL).map((p) => p.flag), CLASSIC[1].flag, CLASSIC[2].flag, CLASSIC[3].flag],
});

function flag(k: MeshKit, x: number, y: number, z: number, h: number, color: string): void {
  k.cyl(0.013, 0.02, h, x, y, z, C.woodDark, 6);
  k.ball(0.03, x, y + h, z, C.gold, 1, { slot: 'metal' });
  // Three panels at slight angles: cloth caught by the wind.
  for (let i = 0; i < 3; i++) k.box(0.125, 0.21 - i * 0.012, 0.01, x + 0.07 + i * 0.118, y + h - 0.25 + i * 0.006, z + [0.012, 0.012, -0.01][i], color, { ry: [0.25, -0.22, 0.3][i], tex: 'cloth' });
}

export function townHall(era: Era, theme: string, lamps = false): Model {
  const k = new MeshKit(23, { lamps });
  const p = ROYAL[theme] ?? CLASSIC[era];
  const slot = p.royal ? ('metal' as const) : ('matte' as const);
  [stoneHall, bronzeHall, ironHall, palazzo][era](k, p, slot);
  return k.build();
}

const top = (p: HallPalette) => (p.gilt ? { slot: 'metal' as const } : {});
type Hall = (k: MeshKit, p: HallPalette, slot: 'metal' | 'matte') => void;

const stoneHall: Hall = (k, p, slot) => {
  if (p.royal) k.cyl(1.4, 1.44, 0.04, 0, 0, 0, p.stone, 14, { tex: 'paving' });
  // Palisade of sharpened trunks, lashed together, with a gate facing the path.
  const n = 46;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (Math.abs(a - Math.PI / 2) < 0.27) continue;
    const h = 0.58 + k.rnd() * 0.14, r = 0.062 + k.rnd() * 0.014, x = Math.cos(a) * 1.32, z = Math.sin(a) * 1.32;
    k.cyl(r * 0.92, r, h, x, 0, z, p.wood, 7, { rz: (k.rnd() - 0.5) * 0.07, rx: (k.rnd() - 0.5) * 0.07, tex: 'wood' });
    k.cone(r * 0.92, 0.15, x, h, z, p.royal ? p.trim : C.woodLight, 7, { slot, tex: 'wood' });
  }
  for (const y of [0.2, 0.45]) for (let i = 0; i < 26; i++) {
    const a = Math.PI / 2 + 0.33 + (i / 25) * (Math.PI * 2 - 0.66);
    k.box(0.33, 0.03, 0.022, Math.cos(a) * 1.24, y, Math.sin(a) * 1.24, C.woodDark, { ry: Math.PI / 2 - a });
  }
  for (const s of [-1, 1]) {
    k.cyl(0.075, 0.1, 1.18, s * 0.42, 0, 1.28, p.trim, 8, { slot }).ring(0.095, 0.014, s * 0.42, 0.85, 1.28, C.hide, { tex: 'plain' });
    k.ball(0.075, s * 0.42, 1.25, 1.3, '#d9cfb8').box(0.07, 0.11, 0.07, s * 0.42, 1.13, 1.35, '#d9cfb8', { rx: 0.4 }); for (const t of [-1, 1]) k.cone(0.02, 0.24, s * 0.42 + t * 0.14, 1.2, 1.28, '#e6dcc4', 6, { rz: -t * 1.0 }).ball(0.016, s * 0.42 + t * 0.032, 1.25, 1.366, '#2a1d14');
  }
  k.cyl(0.05, 0.06, 1.2, 0, 1.0 - 0.6, 1.28, p.trim, 8, { rz: Math.PI / 2, slot }).box(0.5, 0.16, 0.016, 0, 0.86, 1.33, p.flag, { tex: 'cloth' });
  // Great round hall under a deep thatch.
  k.cyl(0.8, 0.84, 0.62, 0, 0.03, -0.22, p.wall, 14);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.2; if (Math.abs(a - Math.PI / 2) > 0.22) k.cyl(0.035, 0.042, 0.66, Math.cos(a) * 0.83, 0.03, -0.22 + Math.sin(a) * 0.83, p.wood, 6); }
  for (const y of [0.22, 0.42]) k.ring(0.83, 0.016, 0, y, -0.22, C.woodLight, { tex: 'wood' });
  if (p.royal) { k.cone(1.14, 1.15, 0, 0.62, -0.22, p.roof, 20, top(p)).ring(1.12, 0.03, 0, 0.64, -0.22, p.trim, { slot: 'metal' }); }
  else thatchRoof(k, 1.16, 1.12, 0, 0.64, -0.22, p.roof);
  for (let i = 0; i < 6; i++) k.cyl(0.02, 0.026, 0.55, 0, 1.6, -0.22, p.wood, 5, { rz: 0.3, ry: i * 1.047 });
  k.box(0.36, 0.48, 0.14, 0, 0.03, 0.56, '#22170f').box(0.06, 0.54, 0.12, -0.21, 0.03, 0.6, p.trim, { tex: 'wood' }).box(0.06, 0.54, 0.12, 0.21, 0.03, 0.6, p.trim, { tex: 'wood' }).box(0.58, 0.06, 0.14, 0, 0.55, 0.61, p.trim, { tex: 'wood' });
  k.box(0.17, 0.46, 0.014, 0.08, 0.05, 0.645, C.hide, { ry: 0.2 });
  // Fire pit with a spit, seats, stores.
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28; k.boulder(0.055, 0.52 + Math.cos(a) * 0.17, 0.05, 0.9 + Math.sin(a) * 0.17, C.stone); }
  for (let i = 0; i < 4; i++) k.cyl(0.02, 0.02, 0.24, 0.52, 0.06, 0.9, C.woodDark, 5, { rz: 1.2, ry: i * 0.8 });
  k.cone(0.085, 0.27, 0.52, 0.06, 0.9, '#ff9a35', 6, { slot: 'glow' }).cone(0.045, 0.34, 0.54, 0.06, 0.88, '#ffc060', 5, { slot: 'glow' });
  for (const s of [-1, 1]) k.cyl(0.014, 0.018, 0.4, 0.52 + s * 0.2, 0.03, 0.9 - s * 0.05, C.wood, 5); k.cyl(0.01, 0.01, 0.46, 0.52, 0.18, 0.9, C.wood, 5, { rz: Math.PI / 2 });
  k.cyl(0.055, 0.06, 0.42, -0.5, -0.14, 0.92, p.wood, 8, { rx: Math.PI / 2, ry: 0.9 }); logs(k, -0.95, 0.3, 0.5); pot(k, -0.3, 0.72, 1.1, 0.03); pot(k, -0.44, 0.68, 0.8, 0.03); sack(k, 0.93, 0.42, 1, 0.03);
  flag(k, -0.86, 0, 0.78, 1.7, p.flag);
};

const bronzeHall: Hall = (k, p, slot) => {
  k.box(2.88, 0.1, 2.88, 0, 0, 0, p.stone, { tex: 'paving' });
  k.box(2.5, 0.14, 2.4, 0, 0.1, -0.1, p.stone).box(2.54, 0.03, 2.44, 0, 0.21, -0.1, p.wall, { tex: 'plain' });
  k.box(2.24, 0.14, 2.06, 0, 0.24, -0.2, p.wall).box(2.28, 0.03, 2.1, 0, 0.37, -0.2, p.stone, { tex: 'plain' });
  for (let i = 0; i < 5; i++) k.box(1.3, 0.06 * (i + 1), 0.09, 0, 0.1, 1.31 - i * 0.085, p.wall, { tex: 'plain' });
  for (const s of [-1, 1]) k.box(0.13, 0.3, 0.46, s * 0.72, 0.1, 1.14, p.stone).box(0.17, 0.03, 0.5, s * 0.72, 0.4, 1.14, p.wall, { tex: 'plain' });
  // Cella with bronze doors and a painted dado.
  k.box(1.7, 0.98, 1.3, 0, 0.4, -0.35, p.wall).box(1.73, 0.18, 1.33, 0, 0.4, -0.35, p.royal ? p.roof : '#8a4631', { tex: 'plaster' });
  k.box(0.56, 0.8, 0.05, 0, 0.4, 0.31, p.stone, { tex: 'plain' }).box(0.42, 0.72, 0.04, 0, 0.4, 0.33, C.bronze, { slot: 'metal' }).box(0.012, 0.72, 0.05, 0, 0.4, 0.335, '#3b2a18');
  for (const s of [-1, 1]) for (const y of [0.5, 0.72, 0.94]) k.box(0.13, 0.13, 0.014, s * 0.105, y, 0.354, C.bronze, { slot: 'metal' });
  const col = (x: number, z: number) => {
    k.box(0.23, 0.04, 0.23, x, 0.4, z, p.stone, { tex: 'plain' }).ring(0.095, 0.024, x, 0.46, z, C.marble, { tex: 'plain' });
    k.cyl(0.068, 0.085, 0.8, x, 0.46, z, C.marble, 14, { tex: 'plain' });
    // Flutes, on the sides a player can see.
    for (let i = 0; i < 6; i++) { const a = -0.55 + i * 0.52; k.cyl(0.006, 0.008, 0.76, x + Math.cos(a) * 0.077, 0.48, z + Math.sin(a) * 0.077, '#b5aa92', 4, { tex: 'plain' }); }
    k.ring(0.075, 0.016, x, 1.26, z, p.trim, { slot, tex: 'plain' }).cyl(0.115, 0.07, 0.05, x, 1.27, z, C.marble, 10, { tex: 'plain' }).box(0.24, 0.05, 0.24, x, 1.32, z, p.stone, { tex: 'plain' });
  };
  for (let i = 0; i < 6; i++) col(-1.0 + i * 0.4, 0.68);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) col(s * 1.0, 0.24 - i * 0.44);
  // Entablature: architrave, painted frieze, dentils, cornice.
  k.box(2.28, 0.07, 2.08, 0, 1.37, -0.25, p.wall, { tex: 'plain' }).box(2.24, 0.09, 2.04, 0, 1.44, -0.25, p.royal ? p.roof : '#3b6c82', { tex: 'plaster' });
  for (let i = 0; i < 14; i++) k.box(0.05, 0.09, 0.02, -1.06 + i * 0.163, 1.44, 0.775, p.trim, { slot, tex: 'plain' }).box(0.02, 0.09, 0.05, 1.125, 1.44, -1.2 + i * 0.146, p.trim, { slot, tex: 'plain' });
  k.box(2.4, 0.045, 2.2, 0, 1.53, -0.25, p.stone, { tex: 'plain' });
  k.gable(2.05, 0.5, 2.25, 0, 1.575, -0.25, p.roof, p.wall, { ry: Math.PI / 2, over: 0.1, ...top(p) });
  // Sun disc and figures in the pediment, acroteria on the roof.
  k.at(0, 1.74, 0.785, 0, () => { k.cyl(0.14, 0.14, 0.03, 0, 0, 0, C.gold, 14, { rx: Math.PI / 2, slot: 'metal' }); for (let i = 0; i < 12; i++) k.box(0.014, 0.42, 0.014, 0, -0.195, 0.0, C.gold, { rz: (i / 12) * Math.PI, slot: 'metal' }); });
  for (const s of [-1, 1]) for (const [x, h] of [[0.34, 0.2], [0.52, 0.14], [0.68, 0.09]]) k.cyl(0.018, 0.034, h, s * x, 1.6, 0.8, C.marble, 6, { tex: 'plain' }).ball(0.026, s * x, 1.62 + h, 0.8, C.marble);
  k.cone(0.06, 0.24, 0, 2.12, 0.8, C.gold, 6, { slot: 'metal' }); for (const s of [-1, 1]) k.cone(0.045, 0.17, s * 1.12, 1.62, 0.84, C.gold, 6, { slot: 'metal' });
  for (const s of [-1, 1]) {
    k.cyl(0.07, 0.1, 0.42, s * 1.08, 0.1, 1.2, p.stone, 9, { tex: 'plain' }).cyl(0.15, 0.06, 0.09, s * 1.08, 0.52, 1.2, C.bronze, 10, { slot: 'metal' }).cone(0.08, 0.22, s * 1.08, 0.6, 1.2, '#ffa83b', 6, { slot: 'glow' });
    cypress(k, s * 1.33, 0.55, 0.85, 0.08); bush(k, s * 1.32, 0.98, 0.1, C.leaf, 0.09); cypress(k, s * 1.33, -0.2, 0.75, 0.08);
  }
  flag(k, -1.3, 0.1, -1.3, 1.95, p.flag); flag(k, 1.28, 0.1, -1.3, 1.95, p.flag);
};

const ironHall: Hall = (k, p, slot) => {
  k.box(2.9, 0.06, 2.9, 0, 0, 0, p.royal ? p.stone : C.flag, { tex: 'paving' });
  const crenel = (x: number, z: number, len: number, y: number, along: 'x' | 'z') => {
    const n = Math.round(len / 0.22);
    for (let i = 0; i < n; i += 2) {
      const o = -len / 2 + (i + 0.5) * (len / n), px = x + (along === 'x' ? o : 0), pz = z + (along === 'z' ? o : 0);
      k.box(0.13, 0.13, 0.13, px, y, pz, p.wall).box(0.15, 0.022, 0.15, px, y + 0.13, pz, p.stone, { tex: 'plain' });
    }
  };
  const slit = (x: number, y: number, z: number, side: 'z' | 'x', h = 0.2) => onWall(k, x, y, z, side, () => { k.box(0.035, h, 0.016, 0, 0, 0, '#1d1a18').box(0.1, 0.03, 0.016, 0, h * 0.5, 0, '#1d1a18'); });
  // Curtain wall with a sloping foot and a string course.
  for (const s of [-1, 1]) {
    k.box(2.3, 0.74, 0.2, 0, 0.05, s * 1.2, p.wall).box(2.3, 0.14, 0.27, 0, 0.05, s * 1.2, p.stone).box(2.3, 0.035, 0.26, 0, 0.73, s * 1.2, p.stone, { tex: 'plain' }); crenel(0, s * 1.26, 2.2, 0.79, 'x');
    k.box(0.2, 0.74, 2.3, s * 1.2, 0.05, 0, p.wall).box(0.27, 0.14, 2.3, s * 1.2, 0.05, 0, p.stone).box(0.26, 0.035, 2.3, s * 1.2, 0.73, 0, p.stone, { tex: 'plain' }); crenel(s * 1.26, 0, 2.2, 0.79, 'z');
  }
  for (const z of [-0.6, 0, 0.6]) slit(1.304, 0.34, z, 'x'); for (const x of [-0.7, 0.7]) slit(x, 0.34, 1.304, 'z');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 1.17, z = sz * 1.17;
    k.cyl(0.3, 0.37, 0.22, x, 0.04, z, p.stone, 14).cyl(0.27, 0.29, 0.98, x, 0.24, z, p.wall, 14);
    for (let i = 0; i < 12; i++) { const a = i * 0.5236; k.box(0.05, 0.08, 0.05, x + Math.cos(a) * 0.29, 1.16, z + Math.sin(a) * 0.29, p.stone, { ry: -a, tex: 'plain' }); }
    k.cyl(0.33, 0.33, 0.13, x, 1.23, z, p.wall, 14).cone(0.4, 0.66, x, 1.36, z, p.roof, 14, top(p)).ball(0.032, x, 2.02, z, C.gold, 1, { slot: 'metal' });
    slit(x + 0.28, 0.68, z, 'x', 0.18); slit(x, 0.68, z + 0.28, 'z', 0.18);
  }
  // Gatehouse with a raised portcullis.
  k.box(0.86, 1.02, 0.4, 0, 0.05, 1.22, p.wall).box(0.94, 0.05, 0.48, 0, 1.04, 1.22, p.stone, { tex: 'plain' }); crenel(0, 1.4, 0.86, 1.09, 'x'); for (const s of [-1, 1]) k.box(0.13, 0.13, 0.13, s * 0.39, 1.09, 1.14, p.wall);
  k.box(0.46, 0.62, 0.02, 0, 0.05, 1.425, '#1a1512').cyl(0.23, 0.23, 0.02, 0, 0.66, 1.425, '#1a1512', 14, { rx: Math.PI / 2 });
  for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; k.box(0.09, 0.075, 0.04, Math.cos(a) * 0.265, 0.63 + Math.sin(a) * 0.265, 1.43, p.stone, { rz: a + Math.PI / 2, tex: 'rock' }); }
  for (const x of [-0.17, -0.085, 0, 0.085, 0.17]) k.box(0.02, 0.42, 0.02, x, 0.42, 1.44, C.iron, { slot: 'metal' }).cone(0.014, 0.05, x, 0.38, 1.44, C.iron, 4, { slot: 'metal', rx: Math.PI });
  for (const y of [0.5, 0.64, 0.78]) k.box(0.4, 0.018, 0.02, 0, y, 1.44, C.iron, { slot: 'metal' });
  for (const s of [-1, 1]) k.box(0.13, 0.36, 0.012, s * 0.34, 0.5, 1.43, p.flag).cyl(0.012, 0.016, 0.16, s * 0.34, 0.3, 1.45, C.iron, 5, { slot: 'metal' }).cone(0.028, 0.08, s * 0.34, 0.44, 1.45, '#ffa83b', 5, { slot: 'glow' });
  // Keep.
  k.hip(1.5, 1.4, 0.24, 0, 0.05, -0.2, p.stone, 0.9).box(1.3, 1.5, 1.2, 0, 0.22, -0.2, p.wall);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.15, 1.5, 0.15, sx * 0.61, 0.2, -0.2 + sz * 0.56, p.stone);
  k.box(1.36, 0.035, 1.26, 0, 0.92, -0.2, p.stone, { tex: 'plain' });
  for (let i = 0; i < 9; i++) k.box(0.06, 0.09, 0.07, -0.6 + i * 0.15, 1.6, 0.44, p.stone, { tex: 'plain' }).box(0.07, 0.09, 0.06, 0.69, 1.6, -0.74 + i * 0.137, p.stone, { tex: 'plain' });
  k.box(1.46, 0.1, 1.36, 0, 1.68, -0.2, p.wall);
  for (const s of [-1, 1]) { crenel(0, -0.2 + s * 0.65, 1.42, 1.78, 'x'); crenel(s * 0.7, -0.2, 1.3, 1.78, 'z'); }
  k.hip(1.14, 1.04, 0.78, 0, 1.76, -0.2, p.roof, 0.1, top(p));
  for (const x of [-0.34, 0.34]) for (const y of [0.98, 1.32]) windowAt(k, x, y, 0.402, 'z', 0.11, 0.2, { sill: p.stone });
  for (const z of [-0.5, 0.1]) { windowAt(k, 0.652, 1.24, z, 'x', 0.11, 0.2, { sill: p.stone, lit: true }); slit(0.652, 0.6, z, 'x'); }
  k.cyl(0.014, 0.014, 0.44, 0, 1.52 - 0.22, 0.43, C.woodDark, 5, { rz: Math.PI / 2 });
  k.box(0.32, 0.66, 0.012, 0, 0.84, 0.43, p.flag).box(0.22, 0.22, 0.012, 0, 0.73, 0.429, p.flag, { rz: Math.PI / 4 }).box(0.32, 0.03, 0.016, 0, 1.44, 0.431, C.gold).box(0.15, 0.15, 0.014, 0, 1.12, 0.433, C.gold, { rz: Math.PI / 4 });
  k.box(0.2, 0.62, 0.2, -0.36, 1.9, -0.5, C.brick).box(0.24, 0.05, 0.24, -0.36, 2.5, -0.5, p.stone, { tex: 'plain' });
  if (p.royal) k.box(1.49, 0.04, 1.39, 0, 1.655, -0.2, p.trim, { slot });
  // Life in the courtyard.
  doorAt(k, 0.65, 0.05, -0.15, 'x', 0.2, 0.36, p.stone); barrel(k, 0.92, 0.7); barrel(k, 0.9, 0.86, 0.85); crate(k, -0.9, 0.8, 0.17, 0.4, 0.05);
  flag(k, 0, 2.5, -0.2, 0.75, p.flag);
};

const palazzo: Hall = (k, p, slot) => {
  const W = 2.36, D = 1.56, z0 = -0.5, base = 0.08, pale = p.royal ? '#ffffff' : C.marble, dome = p.royal ? { ...{ slot } } : { tex: 'plain' as const, rough: 0.5 };
  k.box(2.9, 0.08, 2.9, 0, 0, 0, p.royal ? p.stone : C.limeDark, { tex: 'paving' });
  const band = (y: number, h: number, out: number, color = pale) => k.box(W + out, h, D + out, 0, y, z0, color, { tex: 'plain' });
  // Rough stone below, painted walls above, a deep cornice under the roof.
  k.box(W, 0.68, D, 0, base, z0, p.stone, { tex: 'masonry' }).box(W - 0.05, 0.64, D - 0.05, 0, base + 0.68, z0, p.wall, { tex: 'plaster' }).box(W - 0.05, 0.36, D - 0.05, 0, base + 1.32, z0, p.wall, { tex: 'plaster' });
  band(base, 0.07, 0.06, p.stone); band(base + 0.66, 0.055, 0.07); band(base + 1.29, 0.045, 0.05); band(base + 1.66, 0.05, 0.08); band(base + 1.74, 0.05, 0.22, p.stone);
  for (const s of [-1, 1]) for (const t of [-1, 1]) for (let i = 0; i < 8; i++) k.box(i % 2 ? 0.12 : 0.17, 0.1, i % 2 ? 0.17 : 0.12, s * (W / 2 - 0.075), base + 0.73 + i * 0.118, z0 + t * (D / 2 - 0.075), pale, { tex: 'plain' });
  for (let i = 0; i < 15; i++) for (const t of [-1, 1]) k.box(0.05, 0.05, 0.08, -W / 2 + 0.09 + (i * (W - 0.18)) / 14, base + 1.7, z0 + t * (D / 2 + 0.03), pale, { tex: 'plain' });
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) k.box(0.08, 0.05, 0.05, s * (W / 2 + 0.03), base + 1.7, z0 - D / 2 + 0.09 + (i * (D - 0.18)) / 9, pale, { tex: 'plain' });
  k.hip(W + 0.26, D + 0.26, 0.36, 0, base + 1.79, z0, p.roof, 0.42, { tex: p.royal ? 'slate' : 'tile', ...top(p) });
  const row = (side: Side, at: number, off: number, n: number, span: number) => {
    for (let i = 0; i < n; i++) {
      const o = -span / 2 + (i * span) / (n - 1), [x, z] = side === 'z' || side === '-z' ? [o, at] : [at, z0 + o];
      const push = (d: number): [number, number] => (side === 'z' ? [x, z + d] : side === '-z' ? [x, z - d] : side === 'x' ? [x + d, z] : [x - d, z]);
      const [ax, az] = push(-0.022);
      archAt(k, ax, base + 0.8, az, side, 0.17, 0.4, { lit: (i + off) % 3 === 0, frame: pale, bars: true });
      onWall(k, ax, base + 1.23, az, side, () => k.box(0.3, 0.03, 0.07, 0, 0, 0.02, pale, { tex: 'plain' }));
      windowAt(k, ax, base + 1.4, az, side, 0.13, 0.17, { sill: pale });
      if (side !== 'z') windowAt(k, x, base + 0.24, z, side, 0.16, 0.24, { sill: p.stone });
    }
  };
  row('z', z0 + D / 2, 0, 5, 1.84); row('-z', z0 - D / 2, 1, 5, 1.84); row('x', W / 2, 1, 3, 1.04); row('-x', -W / 2, 2, 3, 1.04);
  // Loggia along the square, with a terrace on it.
  const lz = z0 + D / 2 + 0.3;
  k.box(2.1, 0.02, 0.34, 0, base, z0 + D / 2 + 0.17, p.stone, { tex: 'paving' }).box(2.1, 0.58, 0.012, 0, base, z0 + D / 2 + 0.006, '#4a3a2c', { tex: 'plaster' });
  arcade(k, 0, base, lz, 'z', 2.14, 0.6, 5, pale, 0.08, 0.76); arcade(k, 1.03, base, lz - 0.17, 'x', 0.3, 0.6, 1, pale, 0.08, 0.8); arcade(k, -1.03, base, lz - 0.17, 'x', 0.3, 0.6, 1, pale, 0.08, 0.8);
  k.box(2.24, 0.05, 0.42, 0, base + 0.6, lz - 0.14, pale, { tex: 'plain' }).box(2.2, 0.03, 0.045, 0, base + 0.79, lz + 0.03, pale, { tex: 'plain' }); for (let i = 0; i < 21; i++) k.cyl(0.014, 0.022, 0.14, -1.07 + i * 0.107, base + 0.65, lz + 0.03, pale, 6, { tex: 'plain' });
  for (const s of [-1, 1]) k.box(0.045, 0.03, 0.34, s * 1.08, base + 0.79, lz - 0.13, pale, { tex: 'plain' });
  doorAt(k, 0, base, z0 + D / 2 + 0.012, 'z', 0.26, 0.46, pale, p.wood); for (const s of [-1, 1]) windowAt(k, s * 0.86, base + 0.16, z0 + D / 2 + 0.012, 'z', 0.18, 0.26, { lit: true });
  // Clock tower.
  const ty = base + 1.98;
  k.box(0.6, 0.66, 0.6, 0, ty, z0, p.wall, { tex: 'plaster' }).box(0.7, 0.05, 0.7, 0, ty + 0.64, z0, pale, { tex: 'plain' }); for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(0.09, 0.66, 0.09, s * 0.275, ty, z0 + t * 0.275, pale, { tex: 'plain' });
  for (const [side, x, z] of [['z', 0, 0.302], ['x', 0.302, 0], ['-z', 0, -0.302], ['-x', -0.302, 0]] as [Side, number, number][]) onWall(k, x, ty + 0.36, z0 + z, side, () => {
    k.cyl(0.19, 0.19, 0.03, 0, -0.015, 0, C.gold, 20, { rx: Math.PI / 2, slot: 'metal' }).cyl(0.165, 0.165, 0.036, 0, -0.018, 0.003, '#f3ead6', 20, { rx: Math.PI / 2, tex: 'plain' });
    for (let i = 0; i < 12; i++) k.box(0.012, 0.03, 0.01, Math.sin(i * 0.5236) * 0.137, Math.cos(i * 0.5236) * 0.137 - 0.015, 0.022, '#2b2119', { rz: -i * 0.5236, tex: 'plain' });
    k.box(0.016, 0.1, 0.012, 0.028, -0.012, 0.024, '#2b2119', { rz: -0.9, tex: 'plain' }).box(0.012, 0.135, 0.012, -0.012, 0, 0.026, '#2b2119', { rz: 0.18, tex: 'plain' });
  });
  const by = ty + 0.69;
  for (const [side, x, z] of [['z', 0, 0.22], ['x', 0.22, 0], ['-z', 0, -0.22], ['-x', -0.22, 0]] as [Side, number, number][]) arcade(k, x, by, z0 + z, side, 0.5, 0.4, 1, pale, 0.06, 0.66);
  k.cone(0.12, 0.17, 0, by + 0.16, z0, C.bronze, 10, { slot: 'metal' }).box(0.6, 0.045, 0.6, 0, by + 0.4, z0, pale, { tex: 'plain' }).cyl(0.26, 0.27, 0.08, 0, by + 0.445, z0, pale, 14, { tex: 'plain' }).dome(0.27, 0, by + 0.52, z0, p.trim, 16, dome);
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; for (let j = 0; j < 5; j++) { const b = (j * Math.PI) / 11, c = ((j + 1) * Math.PI) / 11, at = (t: number): [number, number, number] => [Math.sin(a) * 0.272 * Math.cos(t), by + 0.52 + 0.272 * Math.sin(t), z0 + Math.cos(a) * 0.272 * Math.cos(t)]; limb(k, at(b), at(c), 0.013, 0.013, p.royal ? pale : C.copperDark); } }
  k.cyl(0.045, 0.06, 0.1, 0, by + 0.77, z0, pale, 8, { tex: 'plain' }).ball(0.05, 0, by + 0.92, z0, C.gold, 1, { slot: 'metal' }); flag(k, 0, by + 0.94, z0, 0.55, p.flag);
  // The square: clipped hedges, a small fountain on either side of the way in.
  for (const s of [-1, 1]) k.at(s * 0.92, 0.08, 1.02, 0, () => {
    k.box(0.84, 0.02, 0.62, 0, 0, 0, C.turf, { tex: 'grass' }); for (const t of [-1, 1]) k.box(0.84, 0.1, 0.07, 0, 0, t * 0.28, C.leafDark).box(0.07, 0.1, 0.62, t * 0.385, 0, 0, C.leafDark);
    k.cyl(0.17, 0.19, 0.09, 0, 0.01, 0, pale, 14, { tex: 'plain' }).cyl(0.145, 0.145, 0.02, 0, 0.085, 0, C.water, 14, { rough: 0.06 }).cyl(0.02, 0.035, 0.2, 0, 0.09, 0, pale, 8, { tex: 'plain' }).cyl(0.075, 0.03, 0.03, 0, 0.28, 0, C.bronze, 10, { slot: 'metal' }).ball(0.028, 0, 0.33, 0, C.gold, 1, { slot: 'metal' });
    for (const x of [-0.27, 0.27]) for (const z of [-0.17, 0.17]) bush(k, x, z, 0.062, x * z * s > 0 ? '#b5485c' : '#e6c25a', 0.02);
  });
  for (const s of [-1, 1]) { cypress(k, s * 1.33, 0.52, 0.72, 0.08); k.cyl(0.018, 0.028, 0.5, s * 0.36, 0.08, 1.3, C.iron, 6, { slot: 'metal' }).hip(0.06, 0.06, 0.1, s * 0.36, 0.58, 1.3, C.window, 1.5, { slot: 'glow' }).hip(0.12, 0.12, 0.05, s * 0.36, 0.68, 1.3, C.iron, 0, { slot: 'metal' }); }
};
