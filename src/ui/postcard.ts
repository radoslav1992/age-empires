import { t } from '../i18n';
import { ERAS } from '../game/data';
import type { Engine } from '../game/Engine';
import type { Era } from '../game/types';

const LONG_SIDE = 1600;

/** The city as it is framed on screen, on a slab that names it. Drawn at once, because WebGL forgets its picture after the frame. */
export function postcard(engine: Engine, title: string, era: Era): HTMLCanvasElement {
  const shot = engine.snapshot();
  const k = Math.min(1, LONG_SIDE / Math.max(shot.width, shot.height));
  const c = document.createElement('canvas');
  const w = (c.width = Math.round(shot.width * k)), h = (c.height = Math.round(shot.height * k));
  const g = c.getContext('2d')!;
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
  g.drawImage(shot, 0, 0, w, h);

  const band = Math.round(Math.min(w, h) * 0.12), pad = band * 0.42;
  g.fillStyle = color('lagoon');
  g.fillRect(0, h - band, w, band);
  g.fillStyle = color('gilt');
  g.fillRect(0, h - band, w, Math.max(2, band * 0.05));
  g.textBaseline = 'middle';
  const y = h - band * 0.47;
  const write = (text: string, x: number, size: number, fill: string, font: string, align: CanvasTextAlign, room: number) => {
    g.fillStyle = fill;
    g.textAlign = align;
    g.font = `${size}px ${font}`;
    g.fillText(text, x, y, room);
  };
  write(title, pad, band * 0.46, color('lime'), css.getPropertyValue('--font-display'), 'left', w * 0.5);
  write(t('{0} in Mud to Marble', t(ERAS[era].name)), w - pad, band * 0.27, color('mist'), css.getPropertyValue('--font-sans'), 'right', w * 0.39);
  return c;
}

export const toJpeg = (c: HTMLCanvasElement): Promise<Blob> => new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error('No picture'))), 'image/jpeg', 0.9));
