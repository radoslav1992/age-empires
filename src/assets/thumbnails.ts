import * as THREE from 'three';
import type { ThemeDef } from '../game/data';
import type { Era, Looks, UnitId } from '../game/types';
import { buildingGroup } from './buildings';
import { roadMaterial } from './ground';
import { materials, modelToGroup } from './materials';
import { MeshKit, type Model } from './MeshKit';
import { shipModel } from './ships';
import { SKIES, type Sky } from './skies';
import { BIOMES, bushModel, plantModels, rockModel, treeModels } from './terrain';
import { treasureModel } from './treasures';
import { unitModel } from './units';

const SIZE = 256;
const cache = new Map<string, string>();
let studio: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera; light: (sky: Sky | null) => void } | null = null;

function getStudio() {
  if (studio) return studio;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const scene = new THREE.Scene();
  const air = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
  scene.add(air, sun);
  /** Every picture is taken in the same light, except those that sell another one. */
  const light = (sky: Sky | null) => {
    air.color.set(sky?.above ?? '#dbe8f5'); air.groundColor.set(sky?.below ?? '#b09468'); air.intensity = sky ? sky.ambient * 1.5 : 1.7;
    sun.color.set(sky?.sun ?? '#ffdba6'); sun.intensity = sky?.power ?? 3.9; sun.position.set(...(sky?.from ?? [-4, 7, 5] as const));
    scene.background = sky && new THREE.Color(sky.air ?? BIOMES.valley.sky);
    materials.glow.emissiveIntensity = sky?.glow ?? SKIES.day.glow;
  };
  light(null);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  return (studio = { renderer, scene, camera, light });
}

function snap(key: string, make: () => THREE.Object3D, dir: THREE.Vector3, sky: Sky | null = null): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const { renderer, scene, camera, light } = getStudio();
  const glow = materials.glow.emissiveIntensity, obj = make();
  scene.add(obj);
  const sphere = new THREE.Box3().setFromObject(obj).getBoundingSphere(new THREE.Sphere());
  camera.position.copy(sphere.center).addScaledVector(dir, 20);
  camera.lookAt(sphere.center);
  camera.updateMatrixWorld();
  // Frame what is really drawn, so small and tall things both fill their picture.
  const box = new THREE.Box2(), v = new THREE.Vector3(), p = new THREE.Vector2();
  obj.updateMatrixWorld(true);
  obj.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const at = (o.geometry as THREE.BufferGeometry).getAttribute('position');
    for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse); box.expandByPoint(p.set(v.x, v.y)); }
  });
  const mid = box.getCenter(new THREE.Vector2()), size = box.getSize(new THREE.Vector2()), r = Math.max(size.x, size.y) * 0.52;
  Object.assign(camera, { left: mid.x - r, right: mid.x + r, top: mid.y + r, bottom: mid.y - r });
  camera.updateProjectionMatrix();
  light(sky);
  renderer.render(scene, camera);
  materials.glow.emissiveIntensity = glow;
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(obj);
  cache.set(key, url);
  return url;
}

const ISO = new THREE.Vector3(1, 0.95, 1).normalize();

/** Renders the real 3D model to an image, so menus always match the city. */
export function buildingThumb(id: string, era: Era, look?: Pick<Looks, 'townhall' | 'roofs'>, level = 3): string {
  if (id === 'road') {
    return snap(`road:${era}`, () => modelToGroup(new MeshKit().box(1.4, 0.14, 1.4, 0, 0, 0, ['#b08e60', '#b3a68c', '#a3a39f', '#b28a6c'][era], { tex: (['earth', 'cobble', 'paving', 'brick'] as const)[era] }).build()), ISO);
  }
  const key = id === 'townhall' ? `${id}:${era}:${look?.townhall ?? ''}` : `${id}:${level}:${look?.roofs ?? ''}`;
  return snap(key, () => buildingGroup(id, { era, look: look && { ...look, sky: 'day' }, level }).group, ISO);
}

export function unitThumb(id: UnitId, side: 'player' | 'enemy' = 'player'): string {
  return snap(`unit:${id}:${side}`, () => modelToGroup(unitModel(id, side)), new THREE.Vector3(1, 0.5, 0.75).normalize());
}

export const treasureThumb = (id: string): string => snap(`treasure:${id}`, () => modelToGroup(treasureModel(id)), ISO);

/** A ship of the age, under sail or in port. */
export const shipThumb = (era: Era, sailing: boolean, sails: string): string => snap(`ship:${era}:${sailing}:${sails}`, () => modelToGroup(shipModel(era, sailing, sails)), ISO);

/** A corner of the valley in one of its seasons. */
function glade(biome: string): THREE.Group {
  const p = BIOMES[biome], g = new THREE.Group(), k = new MeshKit(5);
  k.cyl(1.3, 1.2, 0.16, 0, -0.17, 0, p.dirt, 28, { tex: 'earth' }).cyl(1.32, 1.3, 0.05, 0, -0.05, 0, biome === 'lavender' ? p.wild : p.lawn, 28, { tex: 'grass' });
  const put = (o: THREE.Object3D, x: number, z: number, s: number) => { o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = x * 5; g.add(o); };
  put(modelToGroup(k.build()), 0, 0, 1);
  const trees = treeModels(p).map((m) => modelToGroup(m));
  ([[-0.62, -0.55, 1.15], [0.45, -0.72, 1.05], [-0.72, 0.42, 0.95], [-0.05, -0.95, 1.05], [0.88, 0.02, 0.9]] as const).forEach(([x, z, s], i) => put(trees[i], x, z, s));
  put(modelToGroup(bushModel(p)), 0.3, 0.12, 1.1); put(modelToGroup(rockModel(p)), -0.2, 0.75, 0.8);
  const plants = plantModels(p);
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.3 + 0.85 * Math.sqrt((i + 0.5) / 26); put(new THREE.Mesh(plants[i % 3 ? 3 + (i % 3) : 0], materials.leaf), Math.cos(a) * r, Math.sin(a) * r, 0.95); }
  return g;
}

/** Paving seen from above, laid with the material of the real roads. */
function pavement(era: Era, look: string): THREE.Group {
  // Open ground everywhere and no edge in sight.
  const city = new THREE.DataTexture(new Uint8Array([0, 255, 0, 255]), 1, 1);
  city.needsUpdate = true;
  const g = modelToGroup(new MeshKit().box(1.7, 0.16, 1.7, 0, -0.17, 0, '#8a7458', { tex: 'earth' }).build());
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(1.66, 1.66).rotateX(-Math.PI / 2), roadMaterial(era, look, city)));
  return g;
}

/** What a look for diamonds does, shown on the age's own buildings. */
export function lookThumb(t: ThemeDef, era: Era): string {
  const home = ['hut', 'villa', 'townhouse', 'merchant'][era], look = { townhall: 'classic', roofs: 'plain', sky: 'day', [t.slot]: t.id };
  switch (t.slot) {
    case 'townhall': return buildingThumb('townhall', era, look);
    case 'roofs': return buildingThumb(home, era, look);
    case 'sails': return shipThumb(era, true, t.id);
    case 'biome': return snap(`look:${t.id}`, () => glade(t.id), ISO);
    case 'roads': return snap(`look:${t.id}:${t.id === 'town' ? era : ''}`, () => pavement(era, t.id), ISO);
    case 'sky': return snap(`look:${t.id}`, () => buildingGroup('villa', { era: 1, look }).group, ISO, SKIES[t.id]);
  }
}

function gems(size: number): Model {
  const k = new MeshKit();
  const spots = [[0, 0, 1.1], [0.42, 0.2, 0.8], [-0.4, 0.24, 0.85], [0.16, 0.5, 0.7], [-0.16, -0.42, 0.7], [0.5, -0.24, 0.65], [-0.52, -0.16, 0.6]].slice(0, size);
  if (size > 1) {
    k.box(1.7, 0.6, 1.3, 0, -0.55, 0, '#8b5c36').box(1.76, 0.12, 1.36, 0, -0.06, 0, '#f2b73a', { slot: 'metal' });
    for (const x of [-0.6, 0.6]) k.box(0.14, 0.62, 1.36, x, -0.55, 0, '#f2b73a', { slot: 'metal' });
  }
  for (const [x, z, s] of spots) {
    const c = ['#1f9fd0', '#38b6e0', '#157fb0'][Math.abs(Math.round(x * 10)) % 3];
    k.cone(0.34 * s, 0.4 * s, x, 0.12, z, c, 6, { rz: Math.PI }).cyl(0.2 * s, 0.34 * s, 0.16 * s, x, 0.12 + 0.4 * s, z, '#7fd8f2', 6);
  }
  return k.build();
}
export const packThumb = (tier: number): string => snap(`pack:${tier}`, () => modelToGroup(gems([1, 4, 7][tier])), ISO);
