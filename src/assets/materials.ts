import * as THREE from 'three';
import { foliageTexture } from './foliage';
import type { Model, Slot } from './MeshKit';
import { layerOf, surfaceTexture } from './surfaces';

/** Seconds since the start, shared by everything that sways, drifts or flows. */
export const time = { value: 0 };

interface Patch {
  /** Shaded with its own layer of the surface array, from the `surf` attribute. */
  surface?: boolean;
  /** Leaves and grass lean with the wind, more the higher they are. */
  wind?: number;
  /** Extra vertex code: declarations, then statements after the position is known. */
  vertexHead?: string;
  vertex?: string;
  uniforms?: Record<string, THREE.IUniform>;
  head?: string;
  /** Runs once the base colour is known. */
  color?: string;
  /** Runs once the surface normal is known. */
  normal?: string;
}

const FRAME = `
mat3 surfFrame(vec3 eye, vec3 n, vec2 uv) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye);
  vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, n), b = cross(n, q0);
  vec3 t = a * s0.x + b * s1.x, c = a * s0.y + b * s1.y;
  float d = max(dot(t, t), dot(c, c));
  float k = d == 0.0 ? 0.0 : inversesqrt(d);
  return mat3(t * k, c * k, n);
}`;

/** Adds the game's shared look to a standard material: textures, drifting cloud shade and wind. */
export function finish<T extends THREE.MeshStandardMaterial>(mat: T, p: Patch): T {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uSurf: { value: surfaceTexture }, uTime: time }, p.uniforms);
    s.vertexShader = `varying vec3 vPlace;\n${p.vertexHead ?? ''}\n${p.surface ? 'attribute vec3 surf; varying vec3 vSurf;' : ''}\nuniform float uTime;\n${s.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${p.surface ? 'vSurf = surf;' : ''}
        vec4 place = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          place = instanceMatrix * place;
        #endif
        place = modelMatrix * place;
        ${p.wind ? `float gust = sin(uTime * 1.3 + place.x * 0.7 + place.z * 0.45) + 0.5 * sin(uTime * 2.9 + place.x * 1.9);
        transformed.xz += vec2(0.8, 0.5) * gust * ${p.wind.toFixed(3)} * max(0.0, position.y);` : ''}
        vPlace = place.xyz;
        ${p.vertex ?? ''}`);
    s.fragmentShader = `precision highp sampler2DArray;\nuniform sampler2DArray uSurf;\nuniform float uTime;\nvarying vec3 vPlace;\n${p.surface ? 'varying vec3 vSurf;' : ''}\n${FRAME}\n${p.head ?? ''}\n${s.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${p.surface ? `float layer = floor(vSurf.z);
        vec4 skin = texture(uSurf, vec3(vSurf.xy, layer));
        diffuseColor.rgb *= 0.86 + 0.28 * texture(uSurf, vec3((vPlace.xz + vPlace.yy * vec2(0.9, 0.5)) / 2.7, ${layerOf('cloud')})).r;
        diffuseColor.rgb *= skin.r * 2.0 * mix(vec3(0.94, 0.99, 1.07), vec3(1.07, 1.0, 0.92), skin.a);` : ''}
        ${p.color ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${p.surface ? 'roughnessFactor = clamp((fract(vSurf.z) - 0.05) / 0.9 + (0.5 - skin.r) * 0.25, 0.05, 1.0);' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${p.surface ? `vec2 relief = skin.gb * 2.0 - 1.0;
        normal = normalize(surfFrame(-vViewPosition, normal, vSurf.xy) * vec3(relief, 1.0));` : ''}
        ${p.normal ?? ''}`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
        directLight.color *= mix(0.58, 1.0, smoothstep(0.34, 0.52, texture(uSurf, vec3(vPlace.xz / 52.0 + vec2(uTime * 0.004, uTime * 0.0026), ${layerOf('cloud')})).r));`));
    if (p.wind) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  const key = JSON.stringify([p.surface, p.wind, p.head, p.color, p.normal, p.vertex]);
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** One shared material per slot for every building, prop and unit in the game. */
export const materials: Record<Slot | 'folk' | 'wing', THREE.MeshStandardMaterial> = {
  matte: finish(new THREE.MeshStandardMaterial({ vertexColors: true }), { surface: true }),
  metal: finish(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, envMapIntensity: 2.2 }), { surface: true }),
  glow: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0xffa23a, emissiveIntensity: 0.9 }),
  leaf: finish(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, map: foliageTexture, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide }), { wind: 0.018 }),
  // Legs swing with the distance walked, so feet stop when the walker does.
  folk: finish(new THREE.MeshStandardMaterial({ vertexColors: true }), { surface: true, vertex: `
    float stride = sin((instanceMatrix[3].x + instanceMatrix[3].z) * 24.0) * sign(position.z);
    transformed.x += stride * max(0.0, 0.15 - position.y) * 0.42;
    transformed.y += abs(stride) * -0.006;` }),
  // Wings beat for a while and then glide, each bird in its own time.
  wing: finish(new THREE.MeshStandardMaterial({ vertexColors: true }), { surface: true, vertex: `
    float own = float(gl_InstanceID) * 1.7;
    float beat = sin(uTime * 15.0 + own) * smoothstep(-0.3, 0.5, sin(uTime * 0.7 + own * 2.3)) + 0.25;
    transformed.y += beat * abs(position.z) * (0.35 + abs(position.z) * 2.2);` }),
};

const ghost = (color: number) => new THREE.MeshStandardMaterial({
  color, transparent: true, opacity: 0.62, roughness: 0.8, emissive: color, emissiveIntensity: 0.25, depthWrite: true,
});
export const ghostOk = ghost(0x7fe07a);
export const ghostBad = ghost(0xf0604d);

export function modelToGroup(model: Model, override?: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  for (const [slot, geo] of Object.entries(model) as [Slot, THREE.BufferGeometry][]) {
    const m = new THREE.Mesh(geo, override && slot !== 'leaf' ? override : materials[slot]);
    m.castShadow = !override;
    m.receiveShadow = !override;
    g.add(m);
  }
  return g;
}
