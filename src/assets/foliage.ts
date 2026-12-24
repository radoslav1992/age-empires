import * as THREE from 'three';
import type { MeshKit } from './MeshKit';

const S = 256;
/** Cells of the foliage sheet, counted from the bottom left. */
const BROAD = 0, NEEDLE = 1, GRASS = 2, SMALL = 3;

const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Leaf sprays, pine boughs and grass on one sheet. Greys only: the vertex colour supplies the hue. */
function sheet(): THREE.DataTexture {
  const c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const rnd = mulberry(17);
  const cell = (n: number, draw: () => void) => {
    g.save();
    g.beginPath();
    // The texture is read bottom up, so cell 0 sits at the bottom of the canvas.
    g.translate((n % 2) * S, n < 2 ? S : 0);
    g.rect(2, 2, S - 4, S - 4); g.clip();
    draw();
    g.restore();
  };
  const leaf = (x: number, y: number, l: number, w: number, a: number, v: number) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -w, l, 0); g.quadraticCurveTo(l * 0.5, w, 0, 0); g.fill();
    g.strokeStyle = `rgba(${v * 0.7},${v * 0.7},${v * 0.7},.6)`; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l, 0); g.stroke();
    g.restore();
  };
  const spray = (count: number, len: number, reach: number) => {
    for (let i = 0; i < count; i++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * reach;
      leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, len * (0.7 + rnd() * 0.6), len * 0.36, a + (rnd() - 0.5) * 1.9, 118 + (i / count) * 90 + rnd() * 45);
    }
  };
  cell(BROAD, () => spray(74, 56, S * 0.33));
  cell(SMALL, () => spray(120, 36, S * 0.37));
  cell(NEEDLE, () => {
    // One drooping bough: stem from the top centre down, needles to both sides.
    for (let k = 0; k < 9; k++) {
      const side = k % 2 ? 1 : -1, y0 = 14 + k * 22, tip = S * 0.46 * (1 - k * 0.055);
      for (let i = 0; i < 46; i++) {
        const t = i / 46, x = S / 2 + side * t * tip, y = y0 + t * 46;
        const v = 110 + rnd() * 100 + t * 40;
        g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 2.6;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + side * (4 + rnd() * 7), y + 12 + rnd() * 14); g.stroke();
      }
    }
    for (let i = 0; i < 60; i++) { const v = 130 + rnd() * 110; g.strokeStyle = `rgb(${v},${v},${v})`; const y = 6 + rnd() * 220, x = S / 2 + (rnd() - 0.5) * 34; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 16, y + 22); g.stroke(); }
  });
  cell(GRASS, () => {
    for (let i = 0; i < 70; i++) {
      const x = S * 0.18 + rnd() * S * 0.64, h = S * (0.42 + rnd() * 0.5), bend = (x / S - 0.5) * 110 + (rnd() - 0.5) * 60, v = 130 + rnd() * 110;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath(); g.moveTo(x - 4, S); g.quadraticCurveTo(x, S - h * 0.6, x + bend, S - h); g.quadraticCurveTo(x + 5, S - h * 0.6, x + 4, S); g.fill();
    }
  });
  const px = g.getImageData(0, 0, S * 2, S * 2);
  const W = S * 2;
  const out = new Uint8Array(W * W * 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const a = ((W - 1 - y) * W + x) * 4, b = (y * W + x) * 4;
    // Empty texels keep a mid tone, or distant leaves would pick up a dark rim.
    const v = px.data[a + 3] > 8 ? px.data[a] : 170;
    out[b] = out[b + 1] = out[b + 2] = v;
    out[b + 3] = px.data[a + 3];
  }
  const t = new THREE.DataTexture(out, W, W);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export const foliageTexture = sheet();

const UP = new THREE.Vector3(0, 1, 0);

/** Leaf sprays over a dark core. Light and shade follow the whole crown rather than each card. */
function crown(k: MeshKit, x: number, y: number, z: number, rx: number, ry: number, color: string, count: number, size: number, cell = BROAD): void {
  const base = new THREE.Color(color);
  k.at(x, y, z, 0, () => {
    const core = new THREE.IcosahedronGeometry(1, 1).scale(rx * 0.72, ry * 0.72, rx * 0.72);
    k.add(core, base.clone().multiplyScalar(0.42), 0, 0, 0, { tex: 'leaf' }, 'ball', true);
    for (let i = 0; i < count; i++) {
      const t = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996 + k.rnd() * 0.5;
      const r = Math.sqrt(1 - t * t);
      const dir = new THREE.Vector3(Math.cos(a) * r, t, Math.sin(a) * r);
      const depth = 0.8 + k.rnd() * 0.24;
      const pos = new THREE.Vector3(dir.x * rx * depth, dir.y * ry * depth, dir.z * rx * depth);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((k.rnd() - 0.5) * 1.1, (k.rnd() - 0.5) * 1.1, k.rnd() * 6.283)));
      const light = 0.66 + 0.44 * (t * 0.5 + 0.5) * (0.6 + depth * 0.4) + (k.rnd() - 0.5) * 0.16;
      const s = size * (0.8 + k.rnd() * 0.45);
      k.card(cell, s, s, pos, new THREE.Euler().setFromQuaternion(q), dir.clone().multiplyScalar(0.75).add(UP.clone().multiplyScalar(0.45)).normalize(), base.clone().offsetHSL((k.rnd() - 0.5) * 0.02, 0, 0).multiplyScalar(light * 1.5));
    }
  });
}

export function broadTree(k: MeshKit, color: string, form: number): void {
  const bark = ['#8a6d50', '#97806a', '#79614a'][form % 3];
  k.cyl(0.036, 0.066, 0.5, 0, 0, 0, bark, 7, { tex: 'wood', rz: (form - 1) * 0.05 });
  for (const [a, l] of [[0.5, 0.3], [2.6, 0.26], [4.6, 0.28]]) k.cyl(0.018, 0.032, l, Math.cos(a) * 0.07, 0.38, Math.sin(a) * 0.07, bark, 5, { tex: 'wood', rz: -Math.cos(a) * 0.6, rx: Math.sin(a) * 0.6 });
  if (form === 0) { crown(k, 0, 0.82, 0, 0.36, 0.33, color, 34, 0.34); crown(k, 0.2, 0.68, 0.16, 0.22, 0.2, color, 16, 0.28); }
  else if (form === 1) { crown(k, 0, 0.95, 0, 0.29, 0.44, color, 36, 0.32); crown(k, -0.16, 0.66, 0.1, 0.2, 0.18, color, 14, 0.26); }
  else { crown(k, -0.12, 0.72, 0.04, 0.3, 0.25, color, 26, 0.32); crown(k, 0.2, 0.86, -0.02, 0.27, 0.24, color, 24, 0.3); }
}

export function pineTree(k: MeshKit, color: string): void {
  const base = new THREE.Color(color);
  k.cyl(0.02, 0.07, 1.25, 0, 0, 0, '#5c4531', 7, { tex: 'wood' });
  k.cone(0.24, 0.95, 0, 0.32, 0, base.clone().multiplyScalar(0.4), 9, { tex: 'leaf' });
  const tiers = 7;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1), y = 0.34 + f * 0.92, len = 0.46 - f * 0.29, n = Math.round(8 - f * 3);
    for (let i = 0; i < n; i++) {
      const a = ((i + (t % 2) / 2) / n) * 6.283 + k.rnd() * 0.3;
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const droop = 0.62 + (1 - f) * 0.34 + k.rnd() * 0.12;
      const pos = out.clone().multiplyScalar(len * 0.42).setY(y - len * 0.2);
      k.card(NEEDLE, len * 1.15, len * 1.2, pos, new THREE.Euler(-droop, Math.PI / 2 - a, 0, 'YXZ'), out.clone().multiplyScalar(0.7).setY(0.7), base.clone().multiplyScalar(1.05 + f * 0.75 + (k.rnd() - 0.5) * 0.2));
    }
  }
}

/** Clipped or wild bush. `size` is its radius. */
export function bush(k: MeshKit, x: number, z: number, size: number, color: string, y = 0, tall = 0.85): void {
  crown(k, x, y + size * tall * 0.8, z, size, size * tall, color, Math.round(12 + size * 50), size * 1.15, SMALL);
}

export function cypress(k: MeshKit, x: number, z: number, h: number, y = 0): void {
  k.cyl(0.02, 0.03, h * 0.2, x, y, z, '#6f543c', 6, { tex: 'wood' });
  crown(k, x, y + h * 0.56, z, h * 0.15, h * 0.46, '#4c6e3a', 26, h * 0.26, SMALL);
}

export function grassTuft(k: MeshKit, color: string): void {
  const c = new THREE.Color(color);
  for (let i = 0; i < 3; i++) k.card(GRASS, 0.3, 0.17 + i * 0.02, new THREE.Vector3(0, 0.08 + i * 0.01, 0), new THREE.Euler(0, i * 1.05 + 0.3, 0), UP, c.clone().multiplyScalar(1.25 + i * 0.1));
}
