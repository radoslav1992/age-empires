import * as THREE from 'three';
import { GroundMap, groundMaterial, LAND, waterMaterial } from '../assets/ground';
import { materials } from '../assets/materials';
import type { Model, Slot } from '../assets/MeshKit';
import { atCove, BIOMES, bushModel, heightAt, inSight, plantModels, rockModel, signModel, slopeAt, terrainGeometry, terrainHash as hash, terrainNoise as noise, treeModels, WATER_Y } from '../assets/terrain';
import { GRID, PLOT } from './data';
import type { Game } from './Game';
import { plotKey } from './GameState';

interface Spot { x: number; z: number; y: number; s: number; r: number; kind: number; plot: string | null }
interface Plant { x: number; z: number; y: number; s: number; r: number; kind: number }

const HALF = GRID / 2;
/** Positions in the list of models: the trees come first. */
const PINE = 3, BIRCH = 4, BUSH = 5, ROCK = 6;
const GRASS = 0, FERN = 1, REED = 2, FLOWER = 3;
/** The most plants of one kind that fit on the city's own land. */
const CITY_PLANTS = 1400;

const outside = (x: number, z: number, by: number) => Math.max(Math.abs(x), Math.abs(z)) > HALF + by;
/** How thick the woods are, from 0 for open meadow to 1. */
const woods = (x: number, z: number) => THREE.MathUtils.smoothstep(noise(x * 0.16 + 40, z * 0.16 + 11), 0.36, 0.64);

/** The valley around the city: land, water, woods, meadows and the signs on land for sale. */
export class Landscape {
  readonly group = new THREE.Group();
  readonly ground = new GroundMap();
  /** Marks land for sale, which only means something to the city's owner. */
  readonly signs = new THREE.Group();
  private land = new THREE.Mesh(terrainGeometry(LAND));
  private tiles = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), undefined, GRID * GRID);
  private woods = new THREE.Group();
  private meadow = new THREE.Group();
  private cityPlants: THREE.InstancedMesh[] = [];
  private spots = [...cityWoods(), ...wildWoods(), ...rubble()];
  private biome = '';

  constructor(private game: Game) {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(LAND, LAND).rotateX(-Math.PI / 2), waterMaterial());
    water.position.y = WATER_Y;
    // Ground tiles share the landscape's shader, which draws in world space, so no seams show.
    const m = new THREE.Matrix4();
    for (let i = 0; i < GRID * GRID; i++) this.tiles.setMatrixAt(i, m.makeTranslation((i % GRID) - HALF + 0.5, 0, Math.floor(i / GRID) - HALF + 0.5));
    for (const mesh of [this.land, this.tiles, water]) mesh.receiveShadow = true;
    this.group.add(this.land, this.tiles, water, this.woods, this.meadow, this.signs);
  }

  get palette() { return BIOMES[this.game.state.themes.biome] ?? BIOMES.valley; }

  /** Call when land is bought or the season changes. */
  rebuild(): void {
    const p = this.palette, { state, grid } = this.game;
    if (this.biome !== state.themes.biome) {
      this.biome = state.themes.biome;
      (this.land.material as THREE.Material).dispose();
      this.land.material = this.tiles.material = groundMaterial(p, this.ground.texture);
      clear(this.meadow);
      const kinds = plantModels(p), wild = wildPlants();
      kinds.forEach((geo, kind) => {
        const mine = wild.filter((w) => w.kind === kind);
        if (mine.length) this.meadow.add(plantMesh(geo, mine.length, mine));
      });
      this.cityPlants = kinds.map((geo) => plantMesh(geo.clone(), CITY_PLANTS, []));
      this.meadow.add(...this.cityPlants);
    }
    clear(this.woods);
    const standing = this.spots.filter((s) => !s.plot || !state.plots.includes(s.plot));
    [...treeModels(p), bushModel(p), rockModel(p)].forEach((model, kind) => place(model, standing.filter((s) => s.kind === kind), this.woods));
    clear(this.signs);
    place(signModel(), grid.expandable().map(([px, py]) => ({ x: (px + 0.5) * PLOT - HALF, z: (py + 0.5) * PLOT - HALF, y: 0, s: 1.15, r: Math.PI / 4, kind: 0, plot: null })), this.signs);
  }

  /** Lets grass and flowers grow on the city's land wherever nothing is built. */
  grow(): void {
    const { grid } = this.game;
    const plants: Plant[] = [];
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
      if (grid.at(x, y)) continue;
      const clump = hash(x + 31, y + 7), open = grid.isUnlocked(x, y);
      const bloom = open ? clump > 0.6 && clump < 0.72 : clump > 0.7;
      const count = open ? (clump > 0.6 ? 3 : 0) : 3 + Math.floor(clump * 7);
      for (let i = 0; i < count; i++) {
        const kind = bloom && i % 2 === 0 ? FLOWER + Math.floor(hash(x, y + 3) * 3) : !open && hash(i, x * y) > 0.8 ? FERN : GRASS;
        plants.push({ x: x - HALF + hash(x * 7 + i, y), z: y - HALF + hash(x, y * 7 + i), y: 0, s: open ? 0.62 : 0.8 + hash(i, x + y) * 0.5, r: x * 20 + y + i * 3, kind });
      }
    }
    this.cityPlants.forEach((mesh, kind) => plant(mesh, plants.filter((p) => p.kind === kind)));
  }
}

function clear(group: THREE.Group): void {
  for (const child of [...group.children] as THREE.InstancedMesh[]) { child.geometry.dispose(); child.dispose(); group.remove(child); }
}

const UP = new THREE.Vector3(0, 1, 0), at = new THREE.Matrix4(), turn = new THREE.Quaternion();

function place(model: Model, spots: Spot[], parent: THREE.Group): void {
  if (!spots.length) return;
  for (const [slot, geo] of Object.entries(model) as [Slot, THREE.BufferGeometry][]) {
    const mesh = new THREE.InstancedMesh(geo, materials[slot], spots.length);
    mesh.castShadow = mesh.receiveShadow = true;
    spots.forEach((s, i) => mesh.setMatrixAt(i, at.compose(new THREE.Vector3(s.x, s.y, s.z), turn.setFromAxisAngle(UP, s.r), new THREE.Vector3(s.s, s.s, s.s))));
    mesh.computeBoundingSphere();
    parent.add(mesh);
  }
}

function plantMesh(geo: THREE.BufferGeometry, room: number, plants: Plant[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, materials.leaf, room);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  plant(mesh, plants);
  return mesh;
}

function plant(mesh: THREE.InstancedMesh, plants: Plant[]): void {
  mesh.count = Math.min(plants.length, mesh.instanceMatrix.count);
  for (let i = 0; i < mesh.count; i++) {
    const p = plants[i];
    mesh.setMatrixAt(i, at.compose(new THREE.Vector3(p.x, p.y, p.z), turn.setFromAxisAngle(UP, p.r), new THREE.Vector3(p.s, p.s * (0.8 + hash(i, 9) * 0.5), p.s)));
  }
  mesh.instanceMatrix.needsUpdate = true;
}

/** Woods on unclaimed plots, kept clear of the sign in the middle. */
function cityWoods(): Spot[] {
  const out: Spot[] = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const px = Math.floor(x / PLOT), py = Math.floor(y / PLOT);
    if (px >= 1 && px <= 3 && py >= 1 && py <= 3) continue;
    const roll = hash(x + 3, y + 17);
    if (roll > 0.7 || Math.hypot((x % PLOT) - 1.5, (y % PLOT) - 1.5) < 1) continue;
    const kind = roll < 0.07 ? ROCK : roll > 0.52 ? BUSH : Math.floor(hash(y, x) * 4.99);
    out.push({ x: x - HALF + 0.3 + hash(x, y + 50) * 0.4, z: y - HALF + 0.3 + hash(x + 50, y) * 0.4, y: 0, s: 0.75 + hash(x, y) * 0.5, r: roll * 30, kind, plot: plotKey(px, py) });
  }
  return out;
}

/** Forests across the hills and river banks, thinning out into bushes at their edges. */
function wildWoods(): Spot[] {
  const out: Spot[] = [];
  for (let i = 0; i < 4200; i++) {
    const x = hash(i, 101) * 82 - 45, z = hash(i, 202) * 82 - 45;
    if (!outside(x, z, 0.7) || !inSight(x, z) || atCove(x, z)) continue;
    const y = heightAt(x, z), thick = woods(x, z), roll = hash(i, 303);
    if (y < -0.08 || y > 5.4 || roll > 0.03 + thick ** 1.5 * 0.85 || slopeAt(x, z) > 0.95) continue;
    const dice = hash(i, 505), high = y > 1.8;
    const kind = thick < 0.4 ? (dice < 0.7 ? BUSH : dice < 0.82 ? ROCK : BIRCH) : dice < 0.04 ? ROCK : dice < 0.18 ? BUSH : high ? (dice < 0.86 ? PINE : BIRCH) : dice < 0.36 ? PINE : dice < 0.5 ? BIRCH : i % 3;
    out.push({ x, z, y: y - 0.06, s: 0.8 + hash(i, 404) * 0.75, r: roll * 90, kind, plot: null });
  }
  return out;
}

/** Boulders that have come to rest at the foot of cliffs. */
function rubble(): Spot[] {
  const out: Spot[] = [];
  for (let i = 0; i < 1600 && out.length < 60; i++) {
    const x = hash(i, 611) * 60 - 40, z = hash(i, 612) * 60 - 40;
    if (!outside(x, z, 1) || !inSight(x, z) || slopeAt(x, z) > 0.6) continue;
    const y = heightAt(x, z), a = i * 2.4;
    if (y < 0.2 || ![0, 1.57, 3.14, 4.71].some((t) => slopeAt(x + Math.cos(a + t) * 0.9, z + Math.sin(a + t) * 0.9) > 1.1)) continue;
    out.push({ x, z, y: y - 0.08, s: 0.8 + hash(i, 613) ** 2 * 1.6, r: a, kind: ROCK, plot: null });
  }
  return out;
}

/** Undergrowth in the woods, flowers in patches on the meadows and reeds along the river. */
function wildPlants(): Plant[] {
  const out: Plant[] = [];
  for (let i = 0; i < 9000; i++) {
    const x = hash(i, 61) * 66 - 36, z = hash(i, 62) * 66 - 36;
    if (!outside(x, z, 0) || !inSight(x, z) || atCove(x, z)) continue;
    const y = heightAt(x, z), s = 0.85 + hash(i, 63) * 0.5, r = i, dice = hash(i, 64);
    if (y > -0.6 && y < -0.42 && z < 11 && noise(x * 0.5, z * 0.5) > 0.52) { out.push({ x, z, y, s, r, kind: REED }); continue; }
    if (y < -0.06 || y > 4 || slopeAt(x, z) > 0.9) continue;
    const patch = noise(x * 0.55 + 70, z * 0.55), thick = woods(x, z);
    if (patch > 0.68 && thick < 0.7) out.push({ x, z, y, s, r, kind: FLOWER + Math.floor(noise(x * 0.2, z * 0.2 + 60) * 2.99) });
    else if (thick > 0.45 && dice < 0.5) out.push({ x, z, y, s, r, kind: FERN });
    else if (dice < 0.42) out.push({ x, z, y, s, r, kind: GRASS });
  }
  // Banks are narrow, so reeds are looked for along them.
  for (let i = 0; i < 1400; i++) {
    const z = hash(i, 71) * 40 - 28, x = 11.5 + hash(i, 72) * 7, y = heightAt(x, z);
    if (y > -0.72 && y < -0.5 && z < 11 && noise(x * 0.35, z * 0.35 + 20) > 0.5) out.push({ x, z, y: y - 0.02, s: 0.8 + hash(i, 73) * 0.6, r: i, kind: REED });
  }
  return out;
}
