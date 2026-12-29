import * as THREE from 'three';
import type { Era, UnitId } from '../game/types';
import { buildingModel } from './buildings';
import { modelToGroup } from './materials';
import { MeshKit, type Model } from './MeshKit';
import { shipModel } from './ships';
import { treasureModel } from './treasures';
import { unitModel } from './units';

const SIZE = 192;
const cache = new Map<string, string>();
let studio: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera } | null = null;

function getStudio() {
  if (studio) return studio;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdbe8f5, 0xb09468, 1.7));
  const sun = new THREE.DirectionalLight(0xffdba6, 3.9);
  sun.position.set(-4, 7, 5);
  scene.add(sun);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  return (studio = { renderer, scene, camera });
}

function snap(key: string, make: () => THREE.Object3D, dir: THREE.Vector3): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const { renderer, scene, camera } = getStudio();
  const obj = make();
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
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(obj);
  cache.set(key, url);
  return url;
}

const ISO = new THREE.Vector3(1, 0.95, 1).normalize();

/** Renders the real 3D model to an image, so menus always match the city. */
export function buildingThumb(id: string, era: Era, theme = 'classic', level = 3): string {
  if (id === 'road') {
    return snap(`road:${era}`, () => modelToGroup(new MeshKit().box(1.4, 0.14, 1.4, 0, 0, 0, ['#b08e60', '#b3a68c', '#a3a39f', '#b28a6c'][era], { tex: (['earth', 'cobble', 'paving', 'brick'] as const)[era] }).build()), ISO);
  }
  const key = id === 'townhall' ? `${id}:${era}:${theme}` : `${id}:${level}`;
  return snap(key, () => modelToGroup(buildingModel(id, { era, theme, level })), ISO);
}

export function unitThumb(id: UnitId, side: 'player' | 'enemy' = 'player'): string {
  return snap(`unit:${id}:${side}`, () => modelToGroup(unitModel(id, side)), new THREE.Vector3(1, 0.5, 0.75).normalize());
}

export const treasureThumb = (id: string): string => snap(`treasure:${id}`, () => modelToGroup(treasureModel(id)), ISO);

/** A ship of the age, under sail or in port. */
export const shipThumb = (era: Era, sailing: boolean): string => snap(`ship:${era}:${sailing}`, () => modelToGroup(shipModel(era, sailing)), ISO);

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
