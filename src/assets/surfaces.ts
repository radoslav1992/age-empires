import * as THREE from 'three';

/**
 * Every surface in the game is one layer of a single texture array, so walls, roofs, ground and
 * props share a sampler and cost one lookup each. Per texel: R brightness (0.5 is neutral),
 * G and B the slope of the relief, A how warm this stone, tile or board is next to its neighbours.
 */
export type Surface = 'plain' | 'plaster' | 'wood' | 'planks' | 'masonry' | 'ashlar' | 'brick' | 'thatch' | 'tile' | 'slate' | 'rock' | 'earth'
  | 'cloth' | 'leaf' | 'metal' | 'grass' | 'cobble' | 'paving' | 'cloud' | 'ripple' | 'crag';

const S = 256;
type Texel = [height: number, light: number, warm: number];
interface Layer { size: number; rough: number; relief: number; paint: (x: number, y: number) => Texel }

const { floor, min, max, sin, PI, hypot } = Math;
const wrap = (v: number, n: number) => ((v % n) + n) % n;
const step = (a: number, b: number, v: number) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const rand = (a: number, b: number, seed = 0) => { const s = sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453; return s - floor(s); };

/** Tileable value noise on a `cols` by `rows` lattice, baked once and then read by every layer. */
function field(cols: number, rows: number, octaves: number, seed: number): (x: number, y: number) => number {
  const data = new Float32Array(S * S);
  let total = 0;
  for (let o = 0, amp = 1, n = cols, m = rows; o < octaves; o++, amp *= 0.5, n *= 2, m *= 2) {
    total += amp;
    const lattice = Float32Array.from({ length: n * m }, (_, i) => rand(i % n, floor(i / n), seed + o));
    const ease = (v: number) => v * v * (3 - 2 * v);
    for (let y = 0; y < S; y++) {
      const fy = (y / S) * m, yi = floor(fy) * n, y1 = ((floor(fy) + 1) % m) * n, v = ease(fy - floor(fy));
      for (let x = 0; x < S; x++) {
        const fx = (x / S) * n, xi = floor(fx), x1 = (xi + 1) % n, u = ease(fx - xi);
        const a = lattice[yi + xi], b = lattice[yi + x1], c = lattice[y1 + xi], d = lattice[y1 + x1];
        data[y * S + x] += (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * amp;
      }
    }
  }
  for (let i = 0; i < data.length; i++) data[i] /= total;
  return (x, y) => data[(floor(y * S) & (S - 1)) * S + (floor(x * S) & (S - 1))];
}

/** Thousands of short strokes piled on top of each other: blades of grass, straw or leaves. */
function strokes(count: number, seed: number, draw: (g: CanvasRenderingContext2D, r: (i: number) => number) => void): (x: number, y: number) => number {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#383838';
  g.fillRect(0, 0, S, S);
  g.lineCap = 'round';
  for (let n = 0; n < count; n++) {
    const r = (i: number) => rand(n, i, seed);
    const x = r(0) * S, y = r(1) * S, v = 40 + (n / count) * 130 + r(2) * 60;
    g.fillStyle = g.strokeStyle = `rgb(${v},${v},${v})`;
    for (const ox of x < 24 ? [0, S] : x > S - 24 ? [0, -S] : [0]) for (const oy of y < 24 ? [0, S] : y > S - 24 ? [0, -S] : [0]) {
      g.setTransform(1, 0, 0, 1, x + ox, y + oy);
      draw(g, r);
    }
  }
  const px = g.getImageData(0, 0, S, S).data;
  return (x, y) => px[((floor(y * S) & (S - 1)) * S + (floor(x * S) & (S - 1))) * 4] / 255;
}

/** Courses of blocks with uneven widths. Returns distance to the nearest joint and a value per block. */
function courses(rows: number, columns: number, uneven: number, seed: number) {
  const cuts = Array.from({ length: rows }, (_, r) => {
    const w = Array.from({ length: columns }, (_, c) => 1 + (rand(r, c, seed) - 0.5) * uneven);
    const sum = w.reduce((a, b) => a + b, 0);
    let at = 0;
    return w.map((v) => (at += v / sum));
  });
  return (x: number, y: number): [edge: number, id: number] => {
    const r = floor(wrap(y, 1) * rows);
    const u = wrap(x + (r % 2) / (columns * 2), 1);
    let c = 0;
    while (c < columns - 1 && u > cuts[r][c]) c++;
    const left = c ? cuts[r][c - 1] : 0;
    const fy = wrap(y, 1) * rows - r;
    return [min(u - left, cuts[r][c] - u, min(fy, 1 - fy) / rows), rand(r, c, seed + 9)];
  };
}

/** Rounded stones scattered on a jittered lattice: distance to the gap between stones, and a value per stone. */
function pebbles(n: number, seed: number) {
  const pts = Array.from({ length: n * n }, (_, i) => [0, 1, 2].map((k) => rand(i % n, floor(i / n), seed + k)));
  return (x: number, y: number): [gap: number, id: number, near: number] => {
    const fx = wrap(x, 1) * n, fy = wrap(y, 1) * n;
    const xi = floor(fx), yi = floor(fy);
    let near = 9, next = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = pts[wrap(yi + j, n) * n + wrap(xi + i, n)];
      const dx = xi + i + 0.5 + (p[0] - 0.5) * 0.7 - fx, dy = yi + j + 0.5 + (p[1] - 0.5) * 0.7 - fy;
      const d = dx * dx + dy * dy;
      if (d < near) { next = near; near = d; id = p[2]; } else if (d < next) next = d;
    }
    near = Math.sqrt(near);
    return [Math.sqrt(next) - near, id, near];
  };
}

function layers(): Record<Surface, Layer> {
  const soft = field(3, 3, 5, 1), fine = field(16, 16, 4, 2), grain = field(64, 64, 2, 3), broad = field(4, 4, 3, 4), fibre = field(40, 3, 3, 5), beds = field(3, 11, 4, 6), splits = field(9, 2, 4, 7);
  const straw = strokes(5200, 41, (g, r) => { g.lineWidth = 1 + r(3); g.beginPath(); g.moveTo(0, -11); g.lineTo((r(4) - 0.5) * 5, 11); g.stroke(); });
  const blades = strokes(7000, 42, (g, r) => { g.lineWidth = 1 + r(3) * 1.4; const a = r(4) * 6.283; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * (4 + r(5) * 6), sin(a) * (4 + r(5) * 6)); g.stroke(); });
  const leaves = strokes(2600, 43, (g, r) => { g.beginPath(); g.ellipse(0, 0, 4 + r(3) * 5, 2 + r(4) * 2.2, r(5) * 6.283, 0, 7); g.fill(); });
  const stone = courses(8, 5, 1.1, 11), block = courses(5, 3, 0.5, 12), brick = courses(12, 5, 0.12, 13), slab = courses(5, 3, 0.7, 14);
  const cobble = pebbles(9, 21), gravel = pebbles(22, 22), clump = pebbles(7, 23), flake = pebbles(5, 24);
  const joint = (edge: number, mortar: number, bevel: number) => step(mortar, bevel, edge);

  const blocks = (at: (x: number, y: number) => [number, number], mortar: number, bevel: number, contrast: number) => (x: number, y: number): Texel => {
    const wx = x + (fine(x, y) - 0.5) * 0.012, wy = y + (fine(y + 0.3, x) - 0.5) * 0.012;
    const [edge, id] = at(wx, wy);
    const j = joint(edge, mortar, bevel);
    return [j * (0.75 + id * 0.25) + (fine(x, y) - 0.5) * 0.22, 0.5 * (0.62 + 0.4 * j) * (1 + (id - 0.5) * contrast + (soft(x, y) - 0.5) * 0.3 + (grain(x, y) - 0.5) * 0.12), id];
  };
  /** Rows of roof covering, each lapped over the next; v runs down the slope. */
  const lapped = (rows: number, y: number) => { const f = wrap(y, 1) * rows; return [f - floor(f), floor(f)]; };

  return {
    plain: { size: 1.6, rough: 0.85, relief: 1, paint: (x, y) => [fine(x, y) * 0.3, 0.5 + (soft(x, y) - 0.5) * 0.1, 0.5] },
    plaster: { size: 1.9, rough: 0.94, relief: 1.6, paint: (x, y) => [fine(x, y) * 0.5 + soft(x, y) * 0.4, 0.5 * (0.88 + soft(x, y) * 0.24) + (grain(x, y) - 0.5) * 0.05, 0.35 + soft(y, x) * 0.5] },
    wood: { size: 0.9, rough: 0.82, relief: 2, paint: (x, y) => {
      const g = fibre(x + (soft(x, y) - 0.5) * 0.05, y);
      return [g * 1.1, 0.5 * (0.52 + g * 0.96), 0.3 + broad(x, y) * 0.4];
    } },
    planks: { size: 0.9, rough: 0.84, relief: 2.6, paint: (x, y) => {
      const f = x * 6, i = floor(f), e = min(f - i, 1 - f + i);
      const g = fibre(x + (soft(x, y) - 0.5) * 0.04, y + i * 0.17);
      const j = step(0.02, 0.1, e);
      return [j + g * 0.35, 0.5 * (0.45 + 0.55 * j) * (0.68 + g * 0.5 + rand(i, 4) * 0.26), rand(i, 7)];
    } },
    masonry: { size: 1.15, rough: 0.92, relief: 3, paint: blocks(stone, 0.006, 0.026, 0.42) },
    ashlar: { size: 1.5, rough: 0.86, relief: 2, paint: blocks(block, 0.002, 0.012, 0.16) },
    brick: { size: 0.9, rough: 0.92, relief: 2.4, paint: blocks(brick, 0.004, 0.014, 0.5) },
    thatch: { size: 1.1, rough: 1, relief: 3.4, paint: (x, y) => {
      const [f] = lapped(4, y + (straw(x, 0.4) - 0.5) * 0.07);
      const g = straw(x, y);
      return [f * 0.45 + g * 0.8, 0.5 * (0.46 + g * 0.86 + f * 0.2 - step(0.2, 0, f) * 0.22), 0.2 + broad(x, y) * 0.7];
    } },
    tile: { size: 1, rough: 0.8, relief: 4.2, paint: (x, y) => {
      const [f, r] = lapped(7, y);
      const c = floor(x * 9), u = x * 9 - c, id = rand(c, r, 31);
      const barrel = sin(u * PI);
      return [barrel * 0.85 + f * 0.4, 0.5 * (0.52 + 0.52 * barrel ** 0.6) * (0.86 + id * 0.34) * (1 - step(0.2, 0, f) * 0.4) * (0.9 + soft(x, y) * 0.22), id];
    } },
    slate: { size: 1, rough: 0.62, relief: 3, paint: (x, y) => {
      const [f, r] = lapped(9, y);
      const u = x * 8 + (r % 2) / 2, c = wrap(floor(u), 8), e = min(u - floor(u), 1 - u + floor(u)), id = rand(c, r, 33);
      const j = step(0.02, 0.08, e);
      return [f * 0.5 + j * 0.3 + id * 0.16 + fine(x, y) * 0.15, 0.5 * (0.72 + id * 0.5) * (0.55 + 0.45 * j) * (1 - step(0.16, 0, f) * 0.38) * (0.88 + fine(x, y) * 0.24), id];
    } },
    rock: { size: 1.8, rough: 0.95, relief: 4.5, paint: (x, y) => {
      const [gap, id] = flake(x + (soft(x, y) - 0.5) * 0.3, y + (soft(y, x) - 0.5) * 0.3);
      const h = soft(x, y) * 0.9 + fine(x, y) * 0.35 + step(0, 0.12, gap) * 0.25;
      return [h, 0.5 * (0.56 + h * 0.5) * (0.92 + id * 0.16), 0.3 + broad(y, x) * 0.5];
    } },
    earth: { size: 1.7, rough: 1, relief: 2.6, paint: (x, y) => {
      const [, id, near] = gravel(x, y);
      const pebble = id > 0.8 ? step(0.42, 0.16, near) : 0;
      const h = soft(x, y) * 0.8 + fine(x, y) * 0.4;
      return [h + pebble * 0.5, 0.5 * (0.7 + h * 0.46 + pebble * 0.3), 0.7 - pebble * 0.6];
    } },
    cloth: { size: 0.8, rough: 0.96, relief: 1.6, paint: (x, y) => {
      const weave = (sin(x * PI * 96) + sin(y * PI * 96)) * 0.02;
      const fold = sin((x + (soft(x, y) - 0.5) * 0.2) * PI * 6) * 0.5 + 0.5;
      return [fold * 0.8 + weave, 0.5 * (0.84 + fold * 0.24 + weave) , 0.5];
    } },
    leaf: { size: 0.8, rough: 0.95, relief: 2.6, paint: (x, y) => {
      const h = leaves(x, y);
      return [h * 1.2, 0.5 * (0.3 + h * 1.25), 0.2 + h * 0.6];
    } },
    metal: { size: 0.7, rough: 0.36, relief: 1.2, paint: (x, y) => { const [gap] = cobble(x, y); return [step(0, 0.7, gap) * 0.5 + fine(x, y) * 0.2, 0.5 * (0.84 + soft(x, y) * 0.34), 0.5 + (soft(x, y) - 0.5) * 0.4]; } },
    grass: { size: 2.6, rough: 1, relief: 2.4, paint: (x, y) => {
      const [gap, id] = clump(x + (soft(x, y) - 0.5) * 0.2, y + (soft(y, x) - 0.5) * 0.2);
      const h = blades(x, y);
      return [h, 0.5 * (0.5 + h * 0.9 + (id - 0.5) * 0.14 * step(0, 0.3, gap)), broad(x, y)];
    } },
    cobble: { size: 1.5, rough: 0.85, relief: 3.6, paint: (x, y) => {
      const [gap, id, near] = cobble(x, y);
      const j = step(0.02, 0.3, gap) * (1 - near * near * 0.7);
      return [j * 1.1 + fine(x, y) * 0.12, 0.5 * (0.46 + 0.54 * step(0, 0.2, gap)) * (0.86 + id * 0.36), id];
    } },
    paving: { size: 2, rough: 0.82, relief: 2.6, paint: blocks(slab, 0.004, 0.014, 0.3) },
    cloud: { size: 1, rough: 1, relief: 0, paint: (x, y) => [0, broad(x, y) * 0.8 + soft(x, y) * 0.2, soft(y, x)] },
    crag: { size: 3.4, rough: 0.96, relief: 6, paint: (x, y) => {
      // Beds of stone, bent a little and split by upright cracks.
      const bend = (soft(x, y) - 0.5) * 0.14, bed = beds(x, y + bend), split = splits(x + bend, y);
      const crack = step(0.05, 0, Math.abs(split - 0.5)) * step(0.35, 0.6, soft(y, x));
      const h = bed * 1.3 + split * 0.6 + fine(x, y) * 0.3 - crack * 0.45;
      return [h, 0.5 * (0.44 + h * 0.5) * (1 - crack * 0.3), 0.15 + beds(x, y + bend + 0.03) * 0.7];
    } },
    ripple: { size: 1, rough: 0.1, relief: 3, paint: (x, y) => { const h = soft(x, y) * 1.4 + broad(y, x) + fine(x, y) * 0.3; return [h, soft(y, x), fine(x, y)]; } },
  };
}

const built = layers();
export const SURFACE_NAMES = Object.keys(built) as Surface[];

/** Shader-side code of a surface: the layer number plus its roughness in the fraction. */
export const surfaceCode = (s: Surface, rough = built[s].rough): number => SURFACE_NAMES.indexOf(s) + 0.05 + min(1, max(0, rough)) * 0.9;
export const surfaceSize = (s: Surface): number => built[s].size;
export const layerOf = (s: Surface): string => SURFACE_NAMES.indexOf(s).toFixed(1);

function bake(): THREE.DataArrayTexture {
  const data = new Uint8Array(S * S * 4 * SURFACE_NAMES.length);
  const h = new Float32Array(S * S);
  SURFACE_NAMES.forEach((name, n) => {
    const { paint, relief } = built[name];
    const base = n * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const [height, light, warm] = paint((x + 0.5) / S, (y + 0.5) / S);
      const i = y * S + x;
      h[i] = height;
      data[base + i * 4] = min(255, max(0, light * 255));
      data[base + i * 4 + 3] = min(255, max(0, warm * 255));
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = h[y * S + wrap(x - 1, S)] - h[y * S + wrap(x + 1, S)];
      const dy = h[wrap(y - 1, S) * S + x] - h[wrap(y + 1, S) * S + x];
      const k = relief / hypot(1, dx * relief, dy * relief);
      const i = base + (y * S + x) * 4;
      data[i + 1] = 127.5 + max(-1, min(1, dx * k)) * 127.5;
      data[i + 2] = 127.5 + max(-1, min(1, dy * k)) * 127.5;
    }
  });
  const t = new THREE.DataArrayTexture(data, S, S, SURFACE_NAMES.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export const surfaceTexture = bake();

/** One layer as a tinted image, for panels and maps in the interface. */
export function surfaceImage(name: Surface, tint: THREE.ColorRepresentation, depth = 1): string {
  const base = SURFACE_NAMES.indexOf(name) * S * S * 4;
  const src = surfaceTexture.image.data as Uint8Array;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const img = g.createImageData(S, S);
  const rgb = new THREE.Color(tint).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  for (let i = 0; i < S * S * 4; i += 4) {
    const lit = 1 + ((src[base + i] / 127.5 - 1) + (127.5 - src[base + i + 1] + src[base + i + 2] - 127.5) / 255 * 0.8) * depth;
    img.data[i] = rgb.r * 255 * lit; img.data[i + 1] = rgb.g * 255 * lit; img.data[i + 2] = rgb.b * 255 * lit; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/webp', 0.86);
}
