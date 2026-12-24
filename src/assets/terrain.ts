import * as THREE from 'three';
import { GRID } from '../game/data';
import { MeshKit, type Model } from './MeshKit';

export interface BiomePalette {
  tile: [string, string];
  wild: string;
  grass: string[];
  sand: string;
  rock: string;
  snow: string;
  leaves: string[];
  pine: string;
  sky: string;
}

export const BIOMES: Record<string, BiomePalette> = {
  valley: {
    tile: ['#8cc447', '#81ba41'], wild: '#6b9f3f', grass: ['#7db145', '#70a540', '#5f943c'], sand: '#ecd9a4', rock: '#a59c92', snow: '#f7fafc',
    leaves: ['#7fb246', '#93c050', '#6a9f40'], pine: '#3f7d4c', sky: '#c9e6ee',
  },
  autumn: {
    tile: ['#d3b85a', '#cbae52'], wild: '#b7964a', grass: ['#cba850', '#bf974a', '#a98444'], sand: '#ecd3a0', rock: '#a3968c', snow: '#fbf6ef',
    leaves: ['#d9772f', '#e39a35', '#c0492d'], pine: '#7d7a3c', sky: '#f0dfc6',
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
  let h = -0.12 + flat * noise(x * 0.17 + 9, z * 0.17) * 1.1;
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

export function terrainGeometry(p: BiomePalette): THREE.BufferGeometry {
  const size = 132, seg = 96;
  let g: THREE.BufferGeometry = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + (hash(i, 1) - 0.5) * 0.5;
    const z = pos.getZ(i) + (hash(i, 2) - 0.5) * 0.5;
    pos.setXYZ(i, x, heightAt(x, z), z);
  }
  g = g.toNonIndexed();
  g.computeVertexNormals();
  const p2 = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const colors = new Float32Array(p2.count * 3);
  const grass = p.grass.map((c) => new THREE.Color(c));
  const wild = new THREE.Color(p.wild), sand = new THREE.Color(p.sand), rock = new THREE.Color(p.rock), snow = new THREE.Color(p.snow);
  const c = new THREE.Color();
  for (let i = 0; i < p2.count; i += 3) {
    const y = (p2.getY(i) + p2.getY(i + 1) + p2.getY(i + 2)) / 3;
    const x = p2.getX(i), z = p2.getZ(i);
    const v = noise(x * 0.35, z * 0.35);
    if (y < -0.22) c.copy(sand);
    else if (y > 7.2 - v * 1.5) c.copy(snow);
    else if (n.getY(i) < 0.74 || y > 5) c.copy(rock);
    else c.copy(y < 0.15 ? wild : grass[Math.floor(v * 2.99)]);
    c.multiplyScalar(0.95 + hash(i, 5) * 0.09);
    for (let j = 0; j < 3; j++) c.toArray(colors, (i + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  return g;
}

export function waterGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(132, 132, 88, 88).rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const shallow = new THREE.Color('#8fe0d2'), deep = new THREE.Color('#2f8fb5');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const depth = WATER_Y - heightAt(pos.getX(i), pos.getZ(i));
    c.copy(shallow).lerp(deep, THREE.MathUtils.smoothstep(depth, 0.1, 1.5)).toArray(colors, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

export function treeModels(p: BiomePalette): Model[] {
  const round = p.leaves.map((leaf, i) => {
    const k = new MeshKit();
    const light = new THREE.Color(leaf).offsetHSL(0.01, 0, 0.07);
    k.cyl(0.05, 0.08, 0.36, 0, 0, 0, '#7a5232', 6);
    k.ball(0.32, 0, 0.62, 0, leaf, 1).ball(0.23, 0.16, 0.82, 0.05, light, 1).ball(0.2, -0.17, 0.76 + i * 0.04, 0.08, leaf, 1);
    return k.build();
  });
  const pine = new MeshKit();
  pine.cyl(0.05, 0.07, 0.25, 0, 0, 0, '#6b4629', 6);
  const top = new THREE.Color(p.pine).offsetHSL(0, 0, 0.06);
  pine.cone(0.36, 0.52, 0, 0.2, 0, p.pine, 7).cone(0.28, 0.46, 0, 0.5, 0, p.pine, 7, { ry: 0.4 }).cone(0.19, 0.42, 0, 0.8, 0, top, 7);
  return [...round, pine.build()];
}

export function rockModel(p: BiomePalette): Model {
  const k = new MeshKit();
  k.ball(0.26, 0, 0.1, 0, p.rock, 0, { ry: 0.4 }).ball(0.15, 0.24, 0.06, 0.1, p.rock, 0);
  return k.build();
}

/** Survey marker placed on every plot that can be unlocked. */
export function signModel(): Model {
  const k = new MeshKit();
  k.cyl(0.045, 0.055, 0.7, 0, 0, 0, '#7a5232', 6).box(0.62, 0.34, 0.06, 0, 0.5, 0.05, '#d6ab74').box(0.5, 0.22, 0.02, 0, 0.56, 0.085, '#f7ead0');
  k.box(0.2, 0.05, 0.02, 0, 0.645, 0.1, '#4f8a3a').box(0.05, 0.17, 0.02, 0, 0.585, 0.1, '#4f8a3a');
  return k.build();
}

export { hash as terrainHash };
