import { surfaceImage, type Surface } from '../assets/surfaces';
import { eraFrieze } from '../assets/textures';
import type { Era } from '../game/types';

interface Look { panel: [Surface, string, number]; knob: [Surface, number]; colors: Record<'abyss' | 'lagoon' | 'tile' | 'seam' | 'lime' | 'mist', string> }

/** The interface is built from what the city is built from: smoked timber, painted plaster, then dark ironstone, then velvet. */
const LOOKS: Record<Era, Look> = {
  0: { panel: ['planks', '#3b2b20', 0.5], knob: ['wood', 0.5], colors: { abyss: '#1f150e', lagoon: '#3b2b20', tile: '#5a432f', seam: '#8f6f4d', lime: '#f7ecd8', mist: '#d6c3a4' } },
  1: { panel: ['plaster', '#17363f', 1.3], knob: ['plaster', 1], colors: { abyss: '#0e262d', lagoon: '#17363f', tile: '#23505a', seam: '#3d7077', lime: '#eef3ea', mist: '#b0ccc5' } },
  2: { panel: ['rock', '#2a3039', 0.5], knob: ['metal', 0.5], colors: { abyss: '#12161c', lagoon: '#2a3039', tile: '#414b59', seam: '#707c8c', lime: '#eff2f3', mist: '#bcc6cf' } },
  3: { panel: ['cloth', '#47212f', 0.6], knob: ['cloth', 0.6], colors: { abyss: '#230f17', lagoon: '#47212f', tile: '#663347', seam: '#96607a', lime: '#faf0e4', mist: '#e0c6c2' } },
};
let brass = '';

export function applyTheme(era: Era): void {
  const { panel, knob, colors } = LOOKS[era];
  const root = document.documentElement.style;
  for (const [name, value] of Object.entries(colors)) root.setProperty(`--color-${name}`, value);
  root.setProperty('--panel', `url(${surfaceImage(...panel)})`);
  root.setProperty('--knob', `url(${surfaceImage(knob[0], colors.tile, knob[1])})`);
  root.setProperty('--brass', (brass ||= `url(${surfaceImage('metal', '#e9ab3c', 0.45)})`));
  root.setProperty('--frieze', `url(${eraFrieze(era)})`);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', colors.lagoon);
}
