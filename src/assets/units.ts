import type { UnitId } from '../game/types';
import { MeshKit, type Model } from './MeshKit';

const cache = new Map<string, Model>();

/** One toy-soldier figure facing +x, about 0.75 units tall. */
export function unitModel(type: UnitId, side: 'player' | 'enemy'): Model {
  const key = `${type}:${side}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const k = new MeshKit();
  const team = side === 'player' ? '#2e7fb8' : '#c8402f';
  const dark = side === 'player' ? '#1d567f' : '#8c2a1e';
  const skin = '#e2ab7c';
  const steel = '#aab3bf';
  const bronze = '#d3923f';
  const wood = '#8b5c36';

  const legs = (c: string) => { for (const z of [-0.07, 0.07]) k.box(0.1, 0.2, 0.09, 0, 0, z, c); };
  const head = (y: number) => { k.ball(0.11, 0, y, 0, skin, 1, { smooth: true }); };

  if (type === 'club') {
    legs(skin);
    k.cyl(0.11, 0.17, 0.3, 0, 0.17, 0, '#b98a5e', 7).box(0.24, 0.07, 0.3, 0, 0.38, 0, team);
    head(0.57);
    k.ball(0.12, -0.03, 0.62, 0, '#4a2e1b', 1);
    k.cyl(0.035, 0.035, 0.26, 0.08, 0.26, 0.2, skin, 5, { rz: -0.9 });
    k.cyl(0.075, 0.03, 0.42, 0.2, 0.34, 0.22, wood, 6, { rz: -0.5 });
    k.cyl(0.035, 0.035, 0.24, 0, 0.18, -0.19, skin, 5);
  } else if (type === 'spear') {
    legs('#8b5c36');
    k.cyl(0.12, 0.17, 0.32, 0, 0.17, 0, team, 7).cyl(0.13, 0.13, 0.12, 0, 0.34, 0, bronze, 7, { slot: 'metal' });
    head(0.59);
    k.dome(0.125, 0, 0.6, 0, bronze, 8, { slot: 'metal' }).box(0.2, 0.08, 0.04, 0, 0.71, 0, team);
    k.cyl(0.018, 0.018, 0.95, 0.12, 0.06, 0.2, wood, 5, { rz: -0.12 }).cone(0.045, 0.16, 0.18, 0.98, 0.2, bronze, 4, { rz: -0.12, slot: 'metal' });
    k.cyl(0.19, 0.19, 0.04, 0.16, 0.26, -0.08, team, 10, { rz: Math.PI / 2 }).ball(0.05, 0.19, 0.28, -0.08, bronze, 0, { slot: 'metal' });
  } else if (type === 'archer') {
    legs('#6f5a3c');
    k.cyl(0.1, 0.16, 0.34, 0, 0.16, 0, dark, 7).box(0.21, 0.05, 0.24, 0, 0.27, 0, wood);
    head(0.58);
    k.cone(0.15, 0.24, -0.03, 0.58, 0, team, 7);
    k.cyl(0.05, 0.05, 0.28, -0.14, 0.26, 0.05, wood, 6, { rz: 0.25 }).box(0.03, 0.08, 0.06, -0.18, 0.54, 0.05, '#fff3dc');
    for (const s of [-1, 1]) k.cyl(0.018, 0.022, 0.34, 0.19, s > 0 ? 0.36 : 0.08, 0.1, '#c08a4c', 5, { rz: s * 0.35 });
    k.cyl(0.006, 0.006, 0.6, 0.13, 0.09, 0.1, '#fff3dc', 3);
    k.cyl(0.035, 0.035, 0.22, 0.1, 0.28, 0.1, skin, 5, { rz: -1.45 });
  } else {
    legs('#5a616b');
    k.cyl(0.15, 0.2, 0.34, 0, 0.17, 0, steel, 8, { slot: 'metal' }).box(0.31, 0.2, 0.2, 0.02, 0.2, 0, team);
    for (const z of [-0.18, 0.18]) k.ball(0.09, 0, 0.47, z, steel, 1, { slot: 'metal' });
    k.cyl(0.115, 0.125, 0.22, 0, 0.5, 0, steel, 8, { slot: 'metal' }).cone(0.12, 0.08, 0, 0.72, 0, steel, 8, { slot: 'metal' }).box(0.03, 0.03, 0.17, 0.115, 0.6, 0, '#20242a');
    k.box(0.05, 0.42, 0.27, 0.19, 0.12, -0.13, team).box(0.06, 0.34, 0.05, 0.2, 0.16, -0.13, '#f2b73a').box(0.06, 0.05, 0.2, 0.2, 0.32, -0.13, '#f2b73a');
    k.box(0.04, 0.5, 0.06, 0.15, 0.36, 0.24, '#dfe5ec', { rz: -0.3, slot: 'metal' }).box(0.05, 0.04, 0.18, 0.1, 0.33, 0.24, '#f2b73a', { slot: 'metal' });
  }
  k.cyl(0.21, 0.23, 0.035, 0, -0.03, 0, dark, 12);
  const model = k.build();
  cache.set(key, model);
  return model;
}
