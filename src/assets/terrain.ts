import * as THREE from 'three';
import { GRID } from '../game/data';
import { broadTree, grassTuft, pineTree } from './foliage';
import { MeshKit, type Model } from './MeshKit';

export interface BiomePalette {
  /** Cleared city land, sun-dried patches, uncut meadow. */
  lawn: string; dry: string; wild: string;
  dirt: string; sand: string; rock: string; snow: string;
  leaves: string[];
  pine: string;
  sky: string;
}

export const BIOMES: Record<string, BiomePalette> = {
  valley: {
    lawn: '#76893f', dry: '#9a9250', wild: '#566f35', dirt: '#987950', sand: '#d9c594', rock: '#8f887d', snow: '#eef2f5',
    leaves: ['#6d8a3e', '#7f9a45', '#5b7a3a'], pine: '#3f5f3d', sky: '#bcd3da',
  },
  autumn: {
    lawn: '#a3924a', dry: '#b58a45', wild: '#8d7a3c', dirt: '#8f6b45', sand: '#d8bd8c', rock: '#8c8177', snow: '#f3efe8',
    leaves: ['#c06a2c', '#cf8f34', '#a5442a'], pine: '#5f6238', sky: '#e0d0ba',
  },
};

const hash = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise(x: number, z: number): number {
  const xi = Math.floor(x), zi = Math.floor(z);
  const u = THREE.MathUtils.smoothstep(x - xi, 0, 1), v = THREE.MathUtils.smoothstep(z - zi, 0, 1);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export const WATER_Y = -0.55;
const riverX = (z: number) => 14.6 + Math.sin(z * 0.16) * 1.7 + Math.sin(z * 0.43) * 0.5;

/** Height of the valley around the flat city: hills behind, river to the east, sea to the south. */
export function heightAt(x: number, z: number): number {
  const half = GRID / 2;
  const out = Math.max(Math.abs(x), Math.abs(z)) - half;
  const flat = THREE.MathUtils.smoothstep(out, 0.8, 5);
  let h = -0.02 + flat * noise(x * 0.17 + 9, z * 0.17) * 1.1;
  // Rolling hills, then a mountain wall along the far edges.
  const back = Math.max(-x - half, -z - half);
  const hills = THREE.MathUtils.smoothstep(back, 1.5, 7);
  h += hills * (0.6 + noise(x * 0.13, z * 0.13 + 4) * 2.4);
  const range = THREE.MathUtils.smoothstep(back, 5, 14);
  const ridge = 1 - Math.abs(noise(x * 0.11 + 2, z * 0.11 + 7) * 2 - 1);
  h += range * (2 + ridge * ridge * 9 + noise(x * 0.4, z * 0.4) * 1.5);
  // Sea to the south.
  const shore = z - (15.2 + Math.sin(x * 0.21) * 1.5 + noise(x * 0.3, 3) * 1.4);
  h = THREE.MathUtils.lerp(h, -2.2, THREE.MathUtils.smoothstep(shore, -1.4, 3.4));
  // River cut.
  const d = Math.abs(x - riverX(z));
  h = Math.min(h, THREE.MathUtils.lerp(-1.4, h, THREE.MathUtils.smoothstep(d, 0.7, 2.6)));
  return h;
}

export function terrainGeometry(size: number): THREE.BufferGeometry {
  const seg = 120;
  const g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  // The city's own tiles cover the middle; drop the triangles hidden beneath them.
  const index = g.getIndex()!.array, keep: number[] = [];
  const half = GRID / 2 - 0.01;
  const under = (i: number) => Math.max(Math.abs(pos.getX(i)), Math.abs(pos.getZ(i))) < half;
  for (let i = 0; i < index.length; i += 3) if (!(under(index[i]) && under(index[i + 1]) && under(index[i + 2]))) keep.push(index[i], index[i + 1], index[i + 2]);
  g.setIndex(keep);
  return g;
}

export function treeModels(p: BiomePalette): Model[] {
  const round = p.leaves.map((leaf, i) => {
    const k = new MeshKit(31 + i);
    broadTree(k, leaf, i);
    return k.build();
  });
  const pine = new MeshKit(41);
  pineTree(pine, p.pine);
  return [...round, pine.build()];
}

export function tuftModel(p: BiomePalette): Model {
  const k = new MeshKit(51);
  grassTuft(k, p.wild);
  return k.build();
}

export function rockModel(p: BiomePalette): Model {
  const k = new MeshKit(61);
  k.boulder(0.26, 0, 0.08, 0, p.rock, { ry: 0.4 }).boulder(0.15, 0.25, 0.04, 0.12, p.rock).boulder(0.08, -0.2, 0.02, 0.22, p.rock);
  return k.build();
}

/** Survey marker placed on every plot that can be unlocked. */
export function signModel(): Model {
  const k = new MeshKit();
  k.cyl(0.04, 0.05, 0.72, 0, 0, 0, '#6f543c', 6, { tex: 'wood' }).box(0.56, 0.32, 0.045, 0, 0.48, 0.05, '#a9824f', { tex: 'planks' });
  k.box(0.22, 0.05, 0.02, 0, 0.615, 0.08, '#f3e6c4').box(0.05, 0.22, 0.02, 0, 0.53, 0.08, '#f3e6c4');
  k.boulder(0.09, 0.07, 0.02, 0.05, '#8f887d').boulder(0.07, -0.08, 0.02, 0.02, '#8f887d');
  return k.build();
}

export { hash as terrainHash };
