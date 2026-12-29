import * as THREE from 'three';
import { GRID } from '../game/data';
import type { Era } from '../game/types';
import { finish } from './materials';
import { layerOf, surfaceSize, type Surface } from './surfaces';
import { heightAt, WATER_Y, type BiomePalette } from './terrain';

const SPAN = GRID + 4;
const RES = 12;
const N = SPAN * RES;

export interface GroundPlan {
  open: (x: number, y: number) => boolean;
  buildings: { x: number; y: number; w: number; h: number; wear: number }[];
  roads: { x: number; y: number; links: (readonly [number, number])[] }[];
}

/**
 * Paints what the city does to the land into one small texture the ground and road shaders read:
 * R bare earth, G cleared land, B shade at the foot of buildings, A distance to the road's edge.
 */
export class GroundMap {
  readonly texture = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N);

  constructor() {
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
  }

  update(plan: GroundPlan): void {
    const wear = new Float32Array(N * N), open = new Float32Array(N * N), shade = new Float32Array(N * N), road = new Float32Array(N * N).fill(-1);
    const px = (v: number) => Math.round((v + 2) * RES);
    const fill = (into: Float32Array, x0: number, y0: number, x1: number, y1: number, v: number) => {
      for (let y = Math.max(0, px(y0)); y < Math.min(N, px(y1)); y++) for (let x = Math.max(0, px(x0)); x < Math.min(N, px(x1)); x++) into[y * N + x] = Math.max(into[y * N + x], v);
    };
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) if (plan.open(x, y)) fill(open, x, y, x + 1, y + 1, 1);
    for (const b of plan.buildings) {
      fill(wear, b.x + 0.02, b.y + 0.02, b.x + b.w - 0.02, b.y + b.h - 0.02, b.wear);
      fill(shade, b.x + 0.12, b.y + 0.12, b.x + b.w - 0.12, b.y + b.h - 0.12, 1);
    }
    for (const r of plan.roads) {
      fill(wear, r.x + 0.08, r.y + 0.08, r.x + 0.92, r.y + 0.92, 0.72);
      for (const [dx, dy] of [[0, 0], ...r.links]) {
        const x0 = r.x + 0.5 + Math.min(0, dx) - 0.38, x1 = r.x + 0.5 + Math.max(0, dx) + 0.38, y0 = r.y + 0.5 + Math.min(0, dy) - 0.38, y1 = r.y + 0.5 + Math.max(0, dy) + 0.38;
        for (let y = Math.max(0, px(y0 - 0.4)); y < Math.min(N, px(y1 + 0.4)); y++) for (let x = Math.max(0, px(x0 - 0.4)); x < Math.min(N, px(x1 + 0.4)); x++) {
          const u = (x + 0.5) / RES - 2, v = (y + 0.5) / RES - 2, round = 0.16;
          const ox = Math.max(x0 + round - u, u - x1 + round), oy = Math.max(y0 + round - v, v - y1 + round);
          const d = round - Math.hypot(Math.max(ox, 0), Math.max(oy, 0)) - Math.min(Math.max(ox, oy), 0);
          road[y * N + x] = Math.max(road[y * N + x], d);
        }
      }
    }
    blur(wear, 3); blur(open, 4); blur(shade, 2);
    const out = this.texture.image.data as Uint8Array;
    for (let i = 0; i < N * N; i++) {
      out[i * 4] = wear[i] * 255; out[i * 4 + 1] = open[i] * 255; out[i * 4 + 2] = shade[i] * 255;
      out[i * 4 + 3] = Math.max(0, Math.min(255, (road[i] + 0.5) * 255));
    }
    this.texture.needsUpdate = true;
  }
}

function blur(a: Float32Array, r: number): void {
  const t = new Float32Array(N);
  for (let pass = 0; pass < 2; pass++) for (const [step, line] of [[1, N], [N, 1]]) for (let l = 0; l < N; l++) {
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += i < 0 ? 0 : a[l * line + i * step];
    for (let i = 0; i < N; i++) {
      t[i] = sum / (2 * r + 1);
      sum += (i + r + 1 < N ? a[l * line + (i + r + 1) * step] : 0) - (i - r >= 0 ? a[l * line + (i - r) * step] : 0);
    }
    for (let i = 0; i < N; i++) a[l * line + i * step] = t[i];
  }
}

const read = (uv: string, s: Surface) => `texture(uSurf, vec3(${uv}, ${layerOf(s)}))`;
const cityAt = (at: string) => `texture2D(uCity, (${at}) / ${SPAN.toFixed(1)} + 0.5)`;
const CITY = cityAt('vPlace.xz');
/** Tilts the normal of level ground by a slope given in world directions. */
const LEAN = 'normal = normalize(normal + (viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz * lean.x + (viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz * lean.y);';

/** Grass, trodden earth, beach, cliff and snow, blended per pixel from height, slope and the city plan. */
export function groundMaterial(p: BiomePalette, city: THREE.Texture): THREE.MeshStandardMaterial {
  const c = (v: string) => ({ value: new THREE.Color(v) });
  return finish(new THREE.MeshStandardMaterial({ roughness: 1 }), {
    uniforms: { uCity: { value: city }, uLawn: c(p.lawn), uDry: c(p.dry), uWild: c(p.wild), uDirt: c(p.dirt), uSand: c(p.sand), uRock: c(p.rock), uSnow: c(p.snow) },
    head: 'uniform sampler2D uCity; uniform vec3 uLawn, uDry, uWild, uDirt, uSand, uRock, uSnow;',
    color: `
      vec2 at = vPlace.xz;
      vec4 broad = ${read('at / 27.0', 'cloud')};
      vec4 patches = ${read('at / 9.0 + 0.37', 'cloud')};
      vec4 city = ${CITY};
      vec4 near = ${read('at / 2.6', 'grass')};
      vec4 far = ${read('mat2(0.8, -0.6, 0.6, 0.8) * at / 6.1', 'grass')};
      vec4 soil = ${read('at / 1.7', 'earth')};
      float blade = near.r + far.r;
      vec3 face = inverseTransformDirection(normalize(vNormal), viewMatrix);
      float up = face.y;
      // Cleared land ends in an uneven edge instead of along the plots.
      float open = ${cityAt('at + (vec2(patches.r + near.r * 0.5, broad.a + far.r * 0.5) - 0.75) * 2.2')}.g;
      vec3 meadow = mix(uWild, uDry, smoothstep(0.42, 0.66, patches.r) * 0.75);
      meadow = mix(meadow, mix(uLawn, uDry, smoothstep(0.45, 0.7, patches.r) * 0.35), smoothstep(0.1, 0.9, open));
      vec3 land = meadow * pow(blade, 1.5) * (0.84 + broad.r * 0.34);
      vec2 lean = (near.gb + far.gb - 1.0) * 0.55;
      float bare = smoothstep(0.34, 0.6, city.r + (blade - 1.0) * 0.45 + (patches.a - 0.5) * 0.3);
      bare = max(bare, smoothstep(0.7, 0.78, patches.a + (blade - 1.0) * 0.12) * 0.55);
      land = mix(land, uDirt * soil.r * 2.0, bare);
      lean = mix(lean, soil.gb - 0.5, bare);
      float beach = smoothstep(-0.12, -0.3, vPlace.y + (broad.a - 0.5) * 0.35 + (blade - 1.0) * 0.1);
      land = mix(land, uSand * (0.72 + soil.r * 0.56) * mix(1.0, 0.58, smoothstep(-0.44, -0.58, vPlace.y)), beach);
      vec4 crag = mix(${read('vec2(at.y, vPlace.y) / 3.4', 'crag')}, ${read('vec2(at.x, vPlace.y) / 3.4', 'crag')}, smoothstep(0.38, 0.62, abs(face.z) / (abs(face.x) + abs(face.z) + 0.001)));
      float cliff = smoothstep(0.82, 0.7, up + (blade - 1.0) * 0.16 + (broad.r - 0.5) * 0.12) * smoothstep(0.1, 0.5, vPlace.y);
      cliff = max(cliff, smoothstep(5.2, 6.4, vPlace.y + (patches.r - 0.5) * 2.4));
      // Moss in the cracks lower down, bare weathered stone higher up.
      vec3 stone = uRock * crag.r * 2.1 * mix(vec3(0.9, 0.97, 1.06), vec3(1.12, 1.0, 0.86), crag.a);
      stone = mix(stone, meadow * 0.8, smoothstep(0.4, 0.24, crag.r) * smoothstep(5.0, 1.0, vPlace.y) * 0.55);
      land = mix(land, stone, cliff);
      lean = mix(lean, crag.gb * 1.9 - 0.95, cliff);
      float cap = smoothstep(6.6, 8.0, vPlace.y + (patches.r - 0.5) * 3.0) * smoothstep(0.5, 0.74, up + (crag.r - 0.5) * 0.5);
      land = mix(land, uSnow, cap);
      lean *= 1.0 - cap * 0.8;
      diffuseColor.rgb = land * (1.0 - city.b * 0.55);`,
    normal: LEAN,
  });
}

interface Paving { layer: Surface; color: string; roughness?: number; metalness?: number; extra?: string }
/** Roads for diamonds, the same in every age. */
export const LAID: Record<string, Paving> = {
  gravel: { layer: 'earth', color: '#e2ddd0' },
  // Small tiles set in waves of three blues. The joints fade before they get too fine to draw.
  mosaic: { layer: 'plain', color: '#ece6d6', roughness: 0.5, extra: `
      vec2 tile = at / 0.085, middle = (floor(tile) + 0.5) * 0.085, off = abs(fract(tile) - 0.5);
      float wave = fract((middle.y + sin(middle.x * 6.2832) * 0.11) * 2.0 + 0.1);
      float speck = fract(sin(dot(floor(tile), vec2(12.99, 78.23))) * 43758.5);
      vec3 glaze = wave < 0.3 ? vec3(0.035, 0.16, 0.36) : wave < 0.52 ? vec3(0.1, 0.42, 0.56) : wave < 0.62 ? vec3(0.75, 0.5, 0.13) : vec3(0.82, 0.8, 0.73);
      float joint = smoothstep(0.4, 0.47, max(off.x, off.y)) * smoothstep(0.5, 0.15, fwidth(tile.x) + fwidth(tile.y));
      diffuseColor.rgb = mix(glaze * (0.78 + speck * 0.4), vec3(0.32, 0.3, 0.27), joint * 0.75);` },
  golden: { layer: 'brick', color: '#eab23c', roughness: 0.42, metalness: 0.45 },
};
const PAVED: Paving[] = [{ layer: 'earth', color: '#a58760' }, { layer: 'cobble', color: '#b3a68c' }, { layer: 'paving', color: '#a3a39f' }, { layer: 'brick', color: '#b28a6c' }];

/** Stone: a trodden path. Bronze: cobbles. Iron: dressed paving. Renaissance: brick. All but the first are held by a kerb. */
export function roadMaterial(era: Era, look: string, city: THREE.Texture): THREE.MeshStandardMaterial {
  const { layer, color, extra = '', ...skin } = LAID[look] ?? PAVED[era], path = !LAID[look] && era === 0;
  return finish(new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...skin, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), {
    uniforms: { uCity: { value: city } },
    head: 'uniform sampler2D uCity;',
    color: `
      vec2 at = vPlace.xz;
      vec4 city = ${CITY};
      vec4 top = ${read(`at / ${surfaceSize(layer).toFixed(2)}`, layer)};
      vec4 worn = ${read('at / 7.0', 'cloud')};
      float inside = city.a - 0.5;
      vec2 lean = top.gb * 2.0 - 1.0;
      diffuseColor.rgb *= top.r * 2.0 * mix(vec3(0.95, 0.99, 1.05), vec3(1.06, 1.0, 0.93), top.a) * (0.8 + worn.r * 0.42);
      ${extra}
      ${path ? `
      float blade = ${read('at / 2.6', 'grass')}.r - 0.5;
      diffuseColor.rgb *= 0.9 + smoothstep(0.12, 0.3, inside) * 0.2;
      diffuseColor.a = smoothstep(-0.03, 0.13, inside + blade * 0.34);` : `
      float kerb = smoothstep(0.1, 0.085, inside);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * (0.86 + top.r * 0.4), kerb) * (1.0 - smoothstep(0.02, 0.0, abs(inside - 0.095)) * 0.45);
      lean *= 1.0 - kerb * 0.7;
      diffuseColor.a = smoothstep(0.0, 0.03, inside);`}
      diffuseColor.rgb *= 1.0 - city.b * 0.45;`,
    normal: LEAN,
  });
}

/** Hexes of the battlefield: turf in the tile's own tone, trodden towards bare earth, with a thin worn line between them. */
export function hexMaterial(): THREE.MeshStandardMaterial {
  return finish(new THREE.MeshStandardMaterial({ roughness: 1 }), {
    vertexHead: 'attribute float rim; varying float vRim;',
    vertex: 'vRim = rim;',
    head: 'varying float vRim;',
    color: `
      vec2 at = vPlace.xz;
      vec4 near = ${read('at / 2.6', 'grass')};
      vec4 far = ${read('mat2(0.8, -0.6, 0.6, 0.8) * at / 6.1', 'grass')};
      vec4 soil = ${read('at / 1.7', 'earth')};
      vec4 patches = ${read('at / 9.0 + 0.37', 'cloud')};
      float blade = near.r + far.r;
      float bare = smoothstep(0.56, 0.72, patches.a + (blade - 1.0) * 0.2) * 0.8;
      vec3 dirt = vec3(0.31, 0.19, 0.08) * soil.r * 2.0;
      vec3 land = mix(diffuseColor.rgb * pow(blade, 1.4), dirt, bare);
      float line = smoothstep(0.93, 0.975, vRim + (near.r - 0.5) * 0.05) * step(vRim, 1.5);
      diffuseColor.rgb = mix(land, land * 0.42, line);
      if (vRim > 1.5) diffuseColor.rgb = dirt * 0.8;
      vec2 lean = mix((near.gb + far.gb - 1.0) * 0.55, soil.gb - 0.5, bare) * step(vRim, 1.5);`,
    normal: LEAN,
  });
}

function depthTexture(): THREE.DataTexture {
  const n = 256, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = WATER_Y - heightAt(((x + 0.5) / n - 0.5) * LAND, ((y + 0.5) / n - 0.5) * LAND);
    data[(y * n + x) * 4] = Math.max(0, Math.min(255, (d + 0.4) * 127));
  }
  const t = new THREE.DataTexture(data, n, n);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export const LAND = 120;
let depth: THREE.DataTexture | null = null;

/** Clear shallows over sand with light playing on the bottom, deeper colour offshore, waves that roll in and glints. */
export function waterMaterial(): THREE.MeshStandardMaterial {
  depth ??= depthTexture();
  return finish(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.16, transparent: true, envMapIntensity: 2.4 }), {
    uniforms: { uDepth: { value: depth } },
    head: 'uniform sampler2D uDepth;',
    color: `
      vec2 at = vPlace.xz;
      vec4 r1 = ${read('at / 3.1 + vec2(uTime * 0.016, uTime * 0.011)', 'ripple')};
      vec4 r2 = ${read('mat2(0.6, -0.8, 0.8, 0.6) * at / 5.3 + vec2(-uTime * 0.012, uTime * 0.009)', 'ripple')};
      vec2 lean = (r1.gb + r2.gb - 1.0) * 0.62;
      float deep = texture2D(uDepth, at / ${LAND.toFixed(1)} + 0.5 + lean * 0.002).r * 2.0 - 0.4;
      vec4 broad = ${read('at / 34.0 + uTime * 0.002', 'cloud')};
      diffuseColor.rgb = mix(vec3(0.12, 0.43, 0.4), vec3(0.01, 0.125, 0.215), smoothstep(0.0, 1.25, deep + (broad.r - 0.5) * 0.9)) * (0.72 + (r1.r + r2.r) * 0.28);
      float net = pow(1.0 - min(1.0, abs(r1.r - r2.r) * 3.4), 5.0);
      diffuseColor.rgb += vec3(0.2, 0.3, 0.24) * net * smoothstep(0.75, 0.15, deep) * smoothstep(0.04, 0.16, deep);
      float swash = deep + (r1.r - 0.5) * 0.2 + sin(uTime * 0.9 + at.x * 0.6 + at.y * 0.4) * 0.035;
      float foam = smoothstep(0.1, 0.02, swash) + smoothstep(0.05, 0.0, abs(swash - 0.21)) * 0.42 * step(0.5, r2.a + 0.16);
      // Swell from the open sea steepens into broken crests near the beach.
      float sea = smoothstep(11.0, 16.0, at.y), roll = fract(deep * 1.9 + uTime * 0.09 + (broad.a - 0.5) * 1.4);
      foam += sea * smoothstep(0.86, 0.97, roll) * smoothstep(1.0, 0.985, roll) * smoothstep(1.35, 0.5, deep) * smoothstep(0.42, 0.62, r1.a * 0.6 + r2.r * 0.5) * 0.75;
      foam += smoothstep(0.965, 0.995, r1.a * 0.5 + r2.a * 0.5 + net * 0.22) * smoothstep(0.3, 0.8, deep) * 0.8;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.88), clamp(foam, 0.0, 1.0));
      diffuseColor.a = clamp(max(mix(0.34, 0.95, smoothstep(0.0, 0.85, deep)), foam), 0.0, 1.0) * smoothstep(-0.05, 0.03, swash);`,
    normal: LEAN,
  });
}
