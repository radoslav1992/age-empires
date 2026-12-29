import * as THREE from 'three';
import { GRID } from '../game/data';
import { birch, broadTree, bush, fern, flowers, grassTuft, pineTree, reeds } from './foliage';
import { MeshKit, type Model } from './MeshKit';

export interface BiomePalette {
  /** Cleared city land, sun-dried patches, uncut meadow. */
  lawn: string; dry: string; wild: string;
  dirt: string; sand: string; rock: string; snow: string;
  leaves: string[];
  pine: string; birch: string; reed: string;
  petals: string[];
  sky: string;
}

export const BIOMES: Record<string, BiomePalette> = {
  valley: {
    lawn: '#76893f', dry: '#9a9250', wild: '#566f35', dirt: '#987950', sand: '#d9c594', rock: '#8f887d', snow: '#eef2f5',
    leaves: ['#6d8a3e', '#7f9a45', '#5b7a3a'], pine: '#4a6b43', birch: '#94a850', reed: '#8a9a52', petals: ['#f4efe2', '#f0c548', '#c9688f'], sky: '#bcd3da',
  },
  autumn: {
    lawn: '#a3924a', dry: '#b58a45', wild: '#8d7a3c', dirt: '#8f6b45', sand: '#d8bd8c', rock: '#8c8177', snow: '#f3efe8',
    leaves: ['#c06a2c', '#cf8f34', '#a5442a'], pine: '#66693c', birch: '#d8a83c', reed: '#b39a55', petals: ['#efe2c4', '#d98a35', '#a5527a'], sky: '#e0d0ba',
  },
  south: {
    lawn: '#a3984f', dry: '#c4a55a', wild: '#928a48', dirt: '#b0714a', sand: '#e4cf9c', rock: '#ab957c', snow: '#f0eadd',
    leaves: ['#8b9a68', '#9dab7c', '#75895a'], pine: '#56713f', birch: '#a5ab6c', reed: '#b9a55c', petals: ['#f3ead6', '#efc443', '#d8492f'], sky: '#cfdfe0',
  },
  lavender: {
    lawn: '#7f8f58', dry: '#93879c', wild: '#7b6b95', dirt: '#96795a', sand: '#dccaa2', rock: '#95909a', snow: '#f1eff6',
    leaves: ['#768f50', '#88a05e', '#658048'], pine: '#4f7052', birch: '#9db068', reed: '#97a062', petals: ['#c9b2ec', '#8f6fd0', '#a983dc'], sky: '#d2cde4',
  },
  spring: {
    lawn: '#83a04c', dry: '#a5a75c', wild: '#6c8f42', dirt: '#9a7c56', sand: '#e0cfa2', rock: '#969089', snow: '#f4f4f6',
    leaves: ['#eaa9bd', '#f3cdd6', '#df8dab'], pine: '#5b8450', birch: '#f1e2e2', reed: '#94a85a', petals: ['#ffffff', '#f5d35a', '#f0a3be'], sky: '#cde2ee',
  },
  winter: {
    lawn: '#e3e9ee', dry: '#d2dae0', wild: '#dce4ea', dirt: '#a39587', sand: '#dcd8cc', rock: '#8f959c', snow: '#ffffff',
    leaves: ['#c3d0d8', '#d9e2e8', '#b2c1ca'], pine: '#66867c', birch: '#d3dce2', reed: '#bdb193', petals: ['#f4f7fa', '#c7d4de', '#e6edf2'], sky: '#c8d6e3',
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
export const riverX = (z: number) => 14.6 + Math.sin(z * 0.16) * 1.7 + Math.sin(z * 0.43) * 0.5;

/** The bay below the city where the harbour lies: its middle, and the line of the beach there. */
export const COVE = { x: 1.5, z: 14 };
/** Whether a spot has to stay clear of trees and plants for the harbour and the lane to it. */
export const atCove = (x: number, z: number): boolean => Math.abs(x - COVE.x) < 6.2 && z > 10 && z < COVE.z + 4;

/** Height of the valley around the flat city: hills behind, river to the east, sea to the south. */
export function heightAt(x: number, z: number): number {
  const { smoothstep, lerp } = THREE.MathUtils;
  const half = GRID / 2;
  const out = Math.max(Math.abs(x), Math.abs(z)) - half;
  const flat = smoothstep(out, 0.8, 5);
  const river = Math.abs(x - riverX(z));
  let h = -0.02 + flat * noise(x * 0.17 + 9, z * 0.17) * 1.1;
  // Rolling hills, then a mountain wall along the far edges. Both keep clear of the river.
  const back = Math.max(-x - half, -z - half), gorge = smoothstep(river, 1.5, 9);
  h += smoothstep(back, 1.5, 7) * (0.6 + noise(x * 0.13, z * 0.13 + 4) * 2.4) * gorge;
  const ridge = 1 - Math.abs(noise(x * 0.11 + 2, z * 0.11 + 7) * 2 - 1), spur = 1 - Math.abs(noise(x * 0.31, z * 0.31 + 30) * 2 - 1);
  h += smoothstep(back, 5, 14) * (2 + ridge * ridge * 8 + spur * spur * 2.6 + noise(x * 0.8, z * 0.8) * 0.7) * gorge;
  // Hard rock breaks some of the slopes into ledges with grass on top.
  const hard = smoothstep(back, 2.2, 5) * smoothstep(noise(x * 0.1 + 20, z * 0.1 + 3), 0.38, 0.6);
  if (hard > 0) {
    const bed = h / LEDGE + noise(x * 0.42 + 5, z * 0.42) * 0.8, on = Math.floor(bed);
    h = lerp(h, h + (on + smoothstep(bed - on, 0.5, 0.95) - bed) * LEDGE, hard);
  }
  // Sea to the south.
  const cove = 1 - smoothstep(Math.abs(x - COVE.x), 5.4, 9);
  h = lerp(h, -0.03, cove * smoothstep(z, 10, 11.4));
  const shore = z - lerp(15.2 + Math.sin(x * 0.21) * 1.5 + noise(x * 0.3, 3) * 1.4, COVE.z + 0.1, cove);
  h = lerp(h, -2.2, smoothstep(shore, -1.4, 3.4));
  // River cut.
  return Math.min(h, lerp(-1.4, h, smoothstep(river, 0.7, 2.6)));
}
const LEDGE = 1.25;

/** How steep the land is: rise over run. */
export function slopeAt(x: number, z: number): number {
  return Math.hypot(heightAt(x + 0.3, z) - heightAt(x - 0.3, z), heightAt(x, z + 0.3) - heightAt(x, z - 0.3)) / 0.6;
}

/** The land around the city, with finer triangles near it than far away. */
export function terrainGeometry(size: number): THREE.BufferGeometry {
  const seg = 180;
  const g = new THREE.PlaneGeometry(2, 2, seg, seg).rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  const spread = (v: number) => (size / 2) * (v * 0.5 + v ** 3 * 0.5);
  for (let i = 0; i < pos.count; i++) {
    const x = spread(pos.getX(i)), z = spread(pos.getZ(i));
    pos.setXYZ(i, x, heightAt(x, z), z);
  }
  g.computeVertexNormals();
  // The city's own tiles cover the middle; drop the triangles hidden beneath them, and the corners no view reaches.
  const index = g.getIndex()!.array, keep: number[] = [];
  const half = GRID / 2 - 0.01;
  const under = (i: number) => Math.max(Math.abs(pos.getX(i)), Math.abs(pos.getZ(i))) < half;
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i], index[i + 1], index[i + 2]];
    if (!t.every(under) && t.some((j) => inSight(pos.getX(j), pos.getZ(j), 8))) keep.push(...t);
  }
  g.setIndex(keep);
  return g;
}

/** Whether any position of the camera shows this spot. */
export const inSight = (x: number, z: number, margin = 0): boolean => Math.abs(x - z) < 52 + margin && x + z < 52 + margin && x + z > -66 - margin;

const model = (seed: number, draw: (k: MeshKit) => void): Model => { const k = new MeshKit(seed); draw(k); return k.build(); };

/** Three broad trees, a pine and a birch. */
export function treeModels(p: BiomePalette): Model[] {
  return [...p.leaves.map((leaf, i) => model(31 + i, (k) => broadTree(k, leaf, i))), model(41, (k) => pineTree(k, p.pine)), model(43, (k) => birch(k, p.birch))];
}

export const bushModel = (p: BiomePalette): Model => model(47, (k) => { bush(k, 0, 0, 0.2, p.leaves[1], -0.03); bush(k, 0.2, 0.1, 0.14, p.leaves[2], -0.02); });

/** Small plants that cast no shadow: grass, ferns, reeds and three kinds of flowers. */
export const plantModels = (p: BiomePalette): THREE.BufferGeometry[] => [
  model(51, (k) => grassTuft(k, p.lawn)), model(52, (k) => fern(k, p.wild)), model(53, (k) => reeds(k, p.reed)), ...p.petals.map((c, i) => model(54 + i, (k) => flowers(k, p.lawn, c))),
].map((m) => m.leaf!);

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

export { hash as terrainHash, noise as terrainNoise };
