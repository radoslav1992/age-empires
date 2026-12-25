/** Paints the campaign maps as lit relief: coasts, hills, ranges, woods, rivers and small towns, all computed. */

export interface AtlasRegion { id: string; path: string; label: [number, number] }
type RGB = [number, number, number];
interface Ground { a: RGB; b: RGB; rough: number; leaf?: RGB }

/** The part of the map drawing that is shown, in its own units. */
export const VIEW = { x: 60, y: 35, w: 710, h: 445 };
const SCALE = 1.5;
const W = VIEW.w * SCALE, H = Math.round(VIEW.h * SCALE);

const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as RGB;
const g = (a: string, b: string, rough = 1, leaf?: string): Ground => ({ a: hex(a), b: hex(b), rough, leaf: leaf ? hex(leaf) : undefined });
const GROUND: Record<string, Ground> = {
  home: g('#7f9a45', '#a5a552', 0.7), reed: g('#6c9444', '#8cab52', 0.35), flint: g('#a4976a', '#8b8a5c', 1.5), copper: g('#b1935a', '#93994f', 1.1),
  cedar: g('#5f8440', '#789247', 0.9), march: g('#99895f', '#7f7b55', 1.6), citadel: g('#8d9270', '#a2977a', 1.2),
  gull: g('#a9a058', '#8b9d50', 0.8), salt: g('#bdb385', '#a9a06c', 0.5), amber: g('#b08a40', '#96893e', 0.9, '#c07a2a'), storm: g('#7f8f76', '#939b84', 1.6),
  ember: g('#6e5b4d', '#86694f', 1.4), crown: g('#7d9e55', '#a3ad62', 0.8), raiders: g('#8a8264', '#6f7a50', 1.5),
  compass: g('#8fa656', '#b8b06c', 0.7), mist: g('#587a55', '#7d9470', 1.5, '#3f6650'), thunder: g('#5f9048', '#86a452', 1), glass: g('#d8bd84', '#c9a268', 0.6), painted: g('#b9694a', '#a08a55', 1.3), cloud: g('#86a35a', '#a9ad72', 1.7), horizon: g('#7fa04c', '#b4b264', 0.7),
};
export type Page = 'land' | 'sea' | 'new';
/** x, y, radius, height, kind. */
const PEAKS: Record<Page, [number, number, number, number, ('snow' | 'fire')?][]> = {
  land: [
    [258, 312, 32, 14], [290, 336, 30, 12], [342, 424, 36, 16], [316, 408, 28, 11], [352, 396, 26, 10],
    [650, 206, 46, 25, 'snow'], [686, 222, 38, 19, 'snow'], [618, 196, 36, 16], [545, 184, 32, 12], [586, 214, 28, 10],
    [500, 404, 44, 21, 'snow'], [536, 392, 36, 16], [468, 420, 28, 11], [662, 320, 48, 26, 'snow'], [692, 344, 34, 16], [632, 350, 32, 13], [700, 300, 28, 11],
  ],
  sea: [[560, 212, 42, 22, 'snow'], [534, 124, 38, 18, 'snow'], [505, 220, 30, 13], [586, 186, 30, 12], [548, 158, 26, 10], [490, 366, 52, 28, 'fire'], [534, 384, 30, 11], [462, 396, 28, 9], [128, 90, 28, 10], [700, 218, 32, 12]],
  new: [
    [310, 178, 34, 14], [352, 118, 32, 13], [388, 162, 28, 11], [470, 128, 30, 12], [452, 268, 26, 10], [526, 268, 36, 16],
    [600, 118, 42, 22, 'snow'], [650, 104, 40, 23, 'snow'], [690, 160, 38, 20, 'snow'], [640, 184, 32, 14], [566, 150, 28, 12],
    [470, 400, 34, 15], [540, 408, 32, 14], [576, 372, 28, 12], [450, 356, 26, 10], [140, 220, 20, 8], [196, 306, 18, 7],
  ],
};
/** x, y, spread, trees. */
const WOODS: Record<Page, [number, number, number, number][]> = {
  land: [[372, 262, 44, 130], [458, 250, 46, 140], [430, 325, 40, 120], [395, 300, 30, 60], [200, 392, 30, 40], [140, 285, 24, 28], [250, 228, 26, 30], [560, 280, 30, 36], [600, 404, 30, 34], [480, 132, 26, 28], [610, 150, 22, 20]],
  sea: [[308, 372, 44, 120], [426, 300, 36, 90], [408, 388, 34, 80], [350, 304, 28, 44], [205, 332, 22, 24], [250, 380, 16, 14], [700, 240, 28, 40], [690, 322, 24, 28], [160, 122, 15, 14], [300, 150, 24, 16]],
  new: [[332, 212, 40, 120], [380, 112, 34, 90], [490, 180, 40, 120], [470, 300, 30, 60], [676, 254, 40, 80], [630, 372, 36, 70], [700, 350, 24, 34], [118, 230, 18, 16], [108, 316, 16, 16], [196, 318, 16, 12], [590, 214, 22, 24]],
};
const RIVERS = {
  land: 'M642 224C600 218 566 246 522 226S436 214 384 234 292 206 240 214 150 246 84 230M640 340C606 356 598 402 574 446M330 396C310 380 262 372 236 392S196 430 176 452',
  new: 'M590 160C566 190 512 196 486 246S430 300 402 262 330 250 292 262M656 214C640 256 612 280 626 330S668 380 690 392',
  sea: 'M470 316C436 340 402 334 372 362S338 412 334 440M420 176C404 140 380 128 372 66',
};
const PONDS = { land: [[172, 196, 8], [262, 172, 6], [286, 218, 5], [205, 236, 5], [505, 116, 9], [372, 118, 7]], sea: [[395, 176, 7], [246, 320, 5]], new: [[486, 250, 9], [336, 352, 5], [664, 340, 7]] } as const;
const TOWNS: Record<string, number> = { home: 9, reed: 4, flint: 4, copper: 5, cedar: 3, march: 4, citadel: 11, gull: 7, salt: 3, amber: 5, storm: 4, ember: 3, crown: 10, raiders: 4, compass: 4, mist: 3, thunder: 5, glass: 4, painted: 6, cloud: 6, horizon: 12 };

const COS = new Float32Array(65536), SIN = new Float32Array(65536);
for (let i = 0; i < 65536; i++) { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453, a = (s - Math.floor(s)) * Math.PI * 2; COS[i] = Math.cos(a); SIN[i] = Math.sin(a); }
const rnd = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Gradient noise from 0 to 1: no lattice showing through, unlike plain value noise. */
function noise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const at = (i: number, j: number) => { const k = (((yi + j) & 255) << 8) | ((xi + i) & 255); return COS[k] * (fx - i) + SIN[k] * (fy - j); };
  const a = at(0, 0), b = at(1, 0), c = at(0, 1), d = at(1, 1);
  return Math.min(1, Math.max(0, 0.5 + 0.8 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v)));
}
const fbm = (x: number, y: number) => noise(x, y) * 0.5 + noise(x * 2.1 + 7, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3 + 3) * 0.15 + noise(x * 8.7, y * 8.7) * 0.08;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ramp = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

function layer(draw: (c: CanvasRenderingContext2D) => void): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.setTransform(SCALE, 0, 0, SCALE, -VIEW.x * SCALE, -VIEW.y * SCALE);
  draw(ctx);
  return ctx.getImageData(0, 0, W, H).data;
}

/** Distance in pixels to the nearest cell where `inside` is false. */
function distance(inside: (i: number) => boolean): Float32Array {
  const d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = inside(i) ? 1e4 : 0;
  const pass = (y: number, x: number, s: number) => {
    const i = y * W + x;
    if (!d[i]) return;
    const up = y - s >= 0 && y - s < H, side = x - s >= 0 && x - s < W, far = x + s >= 0 && x + s < W;
    if (side) d[i] = Math.min(d[i], d[i - s] + 1);
    if (up) d[i] = Math.min(d[i], d[i - s * W] + 1);
    if (up && side) d[i] = Math.min(d[i], d[i - s * W - s] + 1.414);
    if (up && far) d[i] = Math.min(d[i], d[i - s * W + s] + 1.414);
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) pass(y, x, 1);
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) pass(y, x, -1);
  return d;
}

export function paintAtlas(page: Page, regions: AtlasRegion[]): string {
  const ids = layer((c) => regions.forEach((r, i) => {
    const p = new Path2D(r.path);
    c.fillStyle = c.strokeStyle = `rgb(${(i + 1) * 20},0,0)`;
    c.fill(p); c.lineWidth = 1; c.stroke(p);
  }));
  const wet = layer((c) => {
    c.strokeStyle = c.fillStyle = '#fff'; c.lineWidth = 3.6; c.lineCap = c.lineJoin = 'round';
    c.stroke(new Path2D(RIVERS[page]));
    for (const [x, y, r] of PONDS[page]) { c.beginPath(); c.ellipse(x, y, r * 1.5, r, 0.3, 0, 7); c.fill(); }
  });
  const isLand = (i: number) => ids[i * 4 + 3] > 120;
  const inland = distance(isLand), offshore = distance((i) => !isLand(i));
  const region = (i: number) => regions[Math.min(regions.length, Math.max(1, Math.round(ids[i * 4] / 20))) - 1].id;

  const height = new Float32Array(W * H), range = new Float32Array(W * H), wood = new Uint8Array(W * H);
  const fire = new Float32Array(W * H);
  const px = (x: number) => (x - VIEW.x) * SCALE, py = (y: number) => (y - VIEW.y) * SCALE;
  const around = (cx: number, cy: number, r: number, fn: (i: number, d: number, x: number, y: number) => void) => {
    for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(H, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, cx + r); x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      if (d < 1) fn(y * W + x, d, x, y);
    }
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (isLand(i)) height[i] = Math.min(1, inland[i] / 20) * 3 + (fbm(x / 62, y / 62) - 0.3) * 13 * GROUND[region(i)].rough * Math.min(1, inland[i] / 40);
  }
  for (const [x, y, r, h, kind] of PEAKS[page]) around(px(x), py(y), r * SCALE, (i, d, sx, sy) => {
    if (!isLand(i)) return;
    // Ridged noise folds the slopes into spurs and gullies, sharper towards the summit.
    const fold = 1 - Math.abs(noise(sx / 15 + x, sy / 15 + y) * 2 - 1), fine = 1 - Math.abs(noise(sx / 6.5 + y, sy / 6.5) * 2 - 1);
    const rise = (1 - d * d) ** 1.6 * h * (0.45 + fold * 0.75 + fine * 0.28);
    const gully = 1 - fold;
    const crater = kind === 'fire' ? Math.max(0, 1 - d / 0.17) : 0;
    if (kind === 'fire') fire[i] = Math.max(crater, gully > 0.82 && d < 0.62 ? (gully - 0.82) * 4.5 * (1 - d) : 0);
    height[i] += rise - crater * 16;
    range[i] = Math.max(range[i], (1 - d) * (kind === 'snow' ? 0.8 + fold * 0.3 : 0.6) * Math.min(1, h / 14));
  });
  WOODS[page].forEach(([x, y, r, n], w) => {
    for (let t = 0; t < n; t++) {
      const a = rnd(t, w) * Math.PI * 2, far = rnd(t + 0.5, w + 9) ** 0.6 * r * (0.75 + noise(Math.cos(a) * 1.7 + w * 5, Math.sin(a) * 1.7) * 0.5);
      const cx = px(x + Math.cos(a) * far), cy = py(y + Math.sin(a) * far * 0.8), at = Math.round(cy) * W + Math.round(cx);
      if (!isLand(at) || inland[at] < 12 || wet[at * 4 + 3] || range[at] > 0.3) continue;
      around(cx, cy, 4.2 + rnd(t, w + 40) * 2, (i, d) => { height[i] += (1 - d * d) * 5 * (wood[i] ? 0.35 : 1); wood[i] = 1 + (t % 3); });
    }
  });

  const out = new ImageData(W, H);
  const roof = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    let c: RGB;
    if (isLand(i)) {
      const n = fbm(x / 34 + 40, y / 34), fine = noise(x / 2.2, y / 2.2);
      // Look a little to the side for the ground, so one country's fields wander into the next.
      const jx = Math.min(W - 1, Math.max(0, Math.round(x + (fbm(x / 22, y / 22 + 9) - 0.5) * 34))), jy = Math.min(H - 1, Math.max(0, Math.round(y + (fbm(x / 22 + 5, y / 22) - 0.5) * 34)));
      const near = jy * W + jx, id = region(isLand(near) ? near : i), ground = GROUND[id];
      c = mix(ground.a, ground.b, ramp(0.35, 0.65, n));
      const dx = height[Math.min(i + 1, W * H - 1)] - height[Math.max(0, i - 1)], dy = height[Math.min(i + W, W * H - 1)] - height[Math.max(0, i - W)];
      const steep = Math.hypot(dx, dy);
      if (id === 'salt') c = mix(c, [236, 230, 214], ramp(0.52, 0.6, fbm(x / 40, y / 24 + 70)) * 0.8);
      c = mix(c, id === 'ember' ? [72, 60, 56] : [138, 128, 114], Math.max(ramp(0.16, 0.42, range[i]), ramp(2.6, 4.4, steep) * 0.6));
      // Bands of coloured rock, and sheets of glass in the sand.
      if (id === 'painted') c = mix(c, [196, 112, 74], ramp(0.35, 0.8, Math.abs(Math.sin(height[i] * 0.85))) * 0.55);
      if (id === 'glass') c = mix(c, [150, 196, 186], ramp(0.6, 0.66, fbm(x / 30, y / 18 + 30)) * 0.75);
      if (range[i]) c = mix(c, [240, 243, 246], ramp(0.62, 0.72, range[i] + (fine - 0.5) * 0.1));
      if (wood[i]) c = mix(ground.leaf ?? [66, 98, 44], ground.leaf ? [168, 116, 44] : [92, 120, 54], (wood[i] - 1) / 2);
      if (wet[i * 4 + 3] > 90) c = [70, 142, 152];
      else c = mix([222, 200, 148], c, ramp(3, 8, inland[i] + (n - 0.5) * 8));
      const lit = 0.98 + (dx + dy) * 0.11 * (wet[i * 4 + 3] > 90 ? 0 : 1);
      // Shadows sweep away from the light, one step down for every step across.
      const back = x && y ? roof[i - W - 1] - 1.15 : 0;
      roof[i] = Math.max(back, height[i]);
      const shade = Math.min(1.5, Math.max(0.42, lit)) * (back > height[i] + 0.4 ? 0.66 : 1) * (0.93 + fine * 0.14);
      c = [c[0] * shade * 1.03, c[1] * shade, c[2] * shade * (0.9 + shade * 0.08)];
      if (fire[i]) c = mix(c, [255, 122 + fire[i] * 90, 40], Math.min(1, fire[i] * 1.8));
    } else {
      const d = offshore[i], n = fbm(x / 70, y / 70 + 20), swell = noise(x / 13 + noise(x / 40, y / 40) * 3, y / 3.6);
      c = mix([112, 188, 180], [43, 124, 146], ramp(0, 42, d + (n - 0.5) * 26));
      c = mix(c, [24, 82, 112], ramp(30, 170, d + (n - 0.5) * 90));
      const light = 0.94 + swell * 0.12;
      c = [c[0] * light, c[1] * light, c[2] * light];
      const foam = Math.max(1 - Math.abs(d - 2.2) / 1.6, (1 - Math.abs(d - 10 - n * 8) / 1.3) * 0.4);
      if (foam > 0) c = mix(c, [240, 248, 244], foam * 0.75);
    }
    out.data.set([c[0], c[1], c[2], 255], i * 4);
  }

  const sheet = document.createElement('canvas');
  sheet.width = W; sheet.height = H;
  const ctx = sheet.getContext('2d')!;
  ctx.putImageData(out, 0, 0);
  for (const r of regions) town(ctx, px(r.label[0]), py(r.label[1] + 17), TOWNS[r.id], r.id === 'citadel' || r.id === 'crown' || r.id === 'horizon');
  return sheet.toDataURL('image/webp', 0.9);
}

/** A handful of lit roofs, the nearest drawn last. */
function town(c: CanvasRenderingContext2D, cx: number, cy: number, n: number, walled: boolean): void {
  const houses = Array.from({ length: n }, (_, i) => ({ x: cx + (rnd(i, n) - 0.5) * (18 + n * 5), y: cy + (rnd(i, n + 80) - 0.5) * (8 + n * 1.6), s: 4 + rnd(i, n + 160) * 2 })).sort((a, b) => a.y - b.y);
  const block = (x: number, y: number, w: number, h: number, wall: string, side: string) => {
    c.fillStyle = 'rgb(20 26 16 / .4)'; c.beginPath(); c.moveTo(x - w, y); c.lineTo(x + w, y); c.lineTo(x + w + h, y + h * 0.6); c.lineTo(x + h * 0.4, y + h * 0.6); c.fill();
    c.fillStyle = wall; c.fillRect(x - w, y - h, w, h);
    c.fillStyle = side; c.fillRect(x, y - h, w, h);
  };
  for (const { x, y, s } of houses) {
    block(x, y, s, s, '#efe3c6', '#b3a181');
    c.fillStyle = '#b5553a'; c.beginPath(); c.moveTo(x - s - 1, y - s); c.lineTo(x - s * 0.4, y - s * 1.9); c.lineTo(x + s * 0.6, y - s * 1.9); c.lineTo(x, y - s); c.fill();
    c.fillStyle = '#7f3828'; c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s * 0.6, y - s * 1.9); c.lineTo(x + s + 1, y - s); c.fill();
  }
  if (walled) { block(cx, cy + 1, 6, 17, '#d5d0c4', '#8f8a80'); c.fillStyle = '#46587a'; c.beginPath(); c.moveTo(cx - 8, cy - 16); c.lineTo(cx, cy - 30); c.lineTo(cx + 8, cy - 16); c.fill(); }
}
