import * as THREE from 'three';
import type { Era } from '../game/types';

function canvas(size: number, h = size): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size; c.height = h;
  return [c, c.getContext('2d')!];
}

function mulberry(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finish(c: HTMLCanvasElement, repeat = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

/** Near-white grass blades; instance colours supply the hue. */
export function grassTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(128);
  const rnd = mulberry(11);
  g.fillStyle = '#f4f4f4';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    const v = 205 + rnd() * 50;
    g.strokeStyle = `rgba(${v},${v},${v * 0.94},.7)`;
    g.lineWidth = 1.5;
    const x = rnd() * 128, y = rnd() * 128;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 5 - 2.5, y - 4 - rnd() * 4); g.stroke();
  }
  return finish(c);
}

const roads: THREE.CanvasTexture[] = [];

/** Stone: packed dirt. Bronze: cobbles. Iron: dressed paving. */
export function roadTexture(era: Era): THREE.CanvasTexture {
  if (roads[era]) return roads[era];
  const S = 256;
  const [c, g] = canvas(S);
  const rnd = mulberry(29 + era);
  if (era === 0) {
    g.fillStyle = '#c9a067'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 320; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(150,108,62,.35)' : 'rgba(235,205,150,.4)';
      g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 3 + rnd() * 12, 2 + rnd() * 6, rnd() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 26; i++) {
      g.fillStyle = '#a89c88';
      g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 4 + rnd() * 4, 3 + rnd() * 3, rnd() * 3, 0, 7); g.fill();
    }
  } else if (era === 1) {
    g.fillStyle = '#8f806b'; g.fillRect(0, 0, S, S);
    const n = 8, s = S / n;
    for (let y = 0; y < n; y++) for (let x = -1; x < n; x++) {
      const v = rnd() * 34;
      g.fillStyle = `rgb(${196 + v},${182 + v},${156 + v})`;
      g.beginPath();
      g.roundRect((x + (y % 2) / 2) * s + 3, y * s + 3, s - 6 - rnd() * 3, s - 6 - rnd() * 3, 11);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.18)';
      g.fillRect((x + (y % 2) / 2) * s + 9, y * s + 6, s - 20, 4);
    }
  } else {
    g.fillStyle = '#6f747b'; g.fillRect(0, 0, S, S);
    const rows = 4, s = S / rows;
    for (let y = 0; y < rows; y++) for (let x = -1; x < 3; x++) {
      const v = rnd() * 26;
      g.fillStyle = `rgb(${166 + v},${170 + v},${176 + v})`;
      g.fillRect((x + (y % 2) * 0.5) * (S / 2) + 3, y * s + 3, S / 2 - 6, s - 6);
      g.fillStyle = 'rgba(255,255,255,.2)';
      g.fillRect((x + (y % 2) * 0.5) * (S / 2) + 3, y * s + 3, S / 2 - 6, 5);
    }
  }
  return (roads[era] = finish(c));
}

export function waterTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = canvas(S);
  const rnd = mulberry(5);
  g.fillStyle = '#e4f1f2'; g.fillRect(0, 0, S, S);
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const x = rnd() * S, y = rnd() * S, w = 14 + rnd() * 30;
    g.strokeStyle = rnd() > 0.35 ? 'rgba(255,255,255,.95)' : 'rgba(170,212,220,.8)';
    g.lineWidth = 2 + rnd() * 2;
    for (const ox of [0, -S]) {
      g.beginPath(); g.moveTo(x + ox, y); g.quadraticCurveTo(x + ox + w / 2, y - 5, x + ox + w, y); g.stroke();
    }
  }
  return finish(c, 14);
}

/** Selection and footprint tile: a rounded frame with a light fill. */
export function frameTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(64);
  g.fillStyle = 'rgba(255,255,255,.38)';
  g.beginPath(); g.roundRect(3, 3, 58, 58, 8); g.fill();
  g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 4; g.stroke();
  return finish(c);
}

/**
 * Carved border strip used across the HUD. The motif follows the era:
 * cave-painting chevrons, a bronze-age meander, then iron-age battlements.
 */
export function eraFrieze(era: Era): string {
  const [c, g] = canvas(48, 20);
  g.strokeStyle = '#f4b73b'; g.fillStyle = '#f4b73b';
  g.lineWidth = 3;
  if (era === 0) {
    g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-12, 16); for (let x = 0; x <= 60; x += 12) g.lineTo(x, (x / 12) % 2 ? 16 : 5); g.stroke();
    for (const x of [12, 36]) { g.beginPath(); g.arc(x, 6, 2, 0, 7); g.fill(); }
  } else if (era === 1) {
    for (const o of [0, 24]) {
      g.beginPath();
      g.moveTo(o, 17); g.lineTo(o + 3, 17); g.lineTo(o + 3, 3.5); g.lineTo(o + 19, 3.5); g.lineTo(o + 19, 12); g.lineTo(o + 10, 12); g.lineTo(o + 10, 8.5);
      g.moveTo(o + 3, 17); g.lineTo(o + 24, 17);
      g.stroke();
    }
  } else {
    g.fillRect(0, 13, 48, 4);
    for (const o of [0, 24]) { g.fillRect(o + 2, 4, 12, 10); g.clearRect(o + 7, 7, 2, 5); }
  }
  return c.toDataURL();
}
