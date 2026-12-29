import * as THREE from 'three';
import type { Era } from '../game/types';

function canvas(size: number, h = size): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size; c.height = h;
  return [c, c.getContext('2d')!];
}

function finish(c: HTMLCanvasElement, repeat = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

/** Foam a ship leaves on the water. The bow is at the right edge, and two lines of broken crests spread out from it. */
export function wakeTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(384, 208), mid = 104;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dab = (t: number, y: number, long: number, thick: number, tilt: number, alpha: number) => {
    g.save();
    g.translate(372 - t * 360, mid + y);
    g.rotate(tilt);
    g.fillStyle = `rgba(232,246,244,${alpha})`;
    g.beginPath();
    g.ellipse(0, 0, long, thick, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  for (const s of [-1, 1]) for (let i = 0; i < 210; i++) {
    const t = rnd() ** 1.25, off = (rnd() - 0.5) * (4 + t * 20);
    dab(t, s * (10 + t * 66 + off), 3 + rnd() * 8, 0.8 + rnd() * 1.6, -s * (0.17 + rnd() * 0.35), (0.25 + rnd() * 0.55) * (1 - t) ** 1.15);
  }
  // Water stirred up along the hull and behind the rudder.
  for (let i = 0; i < 260; i++) {
    const t = 0.24 + rnd() * 0.72;
    dab(t, (rnd() - 0.5) * (18 + t * 26), 2 + rnd() * 6, 0.8 + rnd() * 2, (rnd() - 0.5) * 0.7, (0.12 + rnd() * 0.45) * (1 - t) ** 1.1);
  }
  return finish(c);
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
 * cave-painting chevrons, a bronze-age meander, iron-age battlements, then an interlaced band.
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
  } else if (era === 3) {
    g.lineWidth = 2.6;
    for (const o of [0, 1]) { g.beginPath(); for (let x = -2; x <= 50; x += 2) g.lineTo(x, 10 + Math.sin((x / 24) * Math.PI + o * Math.PI) * 6); g.stroke(); }
    for (const x of [12, 36]) { g.beginPath(); g.arc(x, 10, 2, 0, 7); g.fill(); }
  } else {
    g.fillRect(0, 13, 48, 4);
    for (const o of [0, 24]) { g.fillRect(o + 2, 4, 12, 10); g.clearRect(o + 7, 7, 2, 5); }
  }
  return c.toDataURL();
}

/** Light that fades out evenly on all sides. */
export function puddleTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(64);
  const glow = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 8; i++) glow.addColorStop(i / 8, `rgba(255,255,255,${(1 - i / 8) ** 1.8})`);
  g.fillStyle = glow;
  g.fillRect(0, 0, 64, 64);
  return finish(c);
}
