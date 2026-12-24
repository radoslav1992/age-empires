import * as THREE from 'three';
import type { Model, Slot } from './MeshKit';

/** One shared material per slot for every building, prop and unit in the game. */
export const materials: Record<Slot, THREE.MeshStandardMaterial> = {
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.75 }),
  glow: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0xffa23a, emissiveIntensity: 0.9 }),
};

const ghost = (color: number) => new THREE.MeshStandardMaterial({
  color, transparent: true, opacity: 0.62, roughness: 0.8, emissive: color, emissiveIntensity: 0.25, depthWrite: true,
});
export const ghostOk = ghost(0x7fe07a);
export const ghostBad = ghost(0xf0604d);

export function modelToGroup(model: Model, override?: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  for (const [slot, geo] of Object.entries(model) as [Slot, THREE.BufferGeometry][]) {
    const m = new THREE.Mesh(geo, override ?? materials[slot]);
    m.castShadow = !override;
    m.receiveShadow = !override;
    g.add(m);
  }
  return g;
}
