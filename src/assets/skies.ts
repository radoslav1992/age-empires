/** The light a city lies in. Only the picture changes: the clock of the game knows nothing of it. */
export interface Sky {
  sun: string; power: number;
  /** Where the light comes from. Shadows fall away from it. */
  from: readonly [number, number, number];
  above: string; below: string; ambient: number;
  /** How strongly metal and water mirror the sky. */
  mirror: number;
  /** The colour of the distance, or null for the one that goes with the valley. */
  air: string | null;
  /** How brightly fires and windows burn, and whether every house has lit its lamps. */
  glow: number; lamps: boolean;
}

export const SKIES: Record<string, Sky> = {
  day: { sun: '#ffd296', power: 4.1, from: [-22, 24, 12], above: '#b9d3ec', below: '#9c8a62', ambient: 0.95, mirror: 0.3, air: null, glow: 0.85, lamps: false },
  dawn: { sun: '#ff9f95', power: 3.7, from: [-25, 10.5, 16], above: '#dcb6f0', below: '#ad7480', ambient: 1.25, mirror: 0.3, air: '#f0c3c9', glow: 1.05, lamps: false },
  dusk: { sun: '#ff9848', power: 4.6, from: [-25, 11, 13], above: '#b7a2d8', below: '#8d5f42', ambient: 0.78, mirror: 0.32, air: '#e6a673', glow: 1.3, lamps: true },
  night: { sun: '#8fb4ff', power: 1.75, from: [-17, 25, 11], above: '#5674b8', below: '#262c44', ambient: 0.72, mirror: 0.12, air: '#1a2745', glow: 2.1, lamps: true },
};

/** Where a painted shadow falls for every unit of height, away from the light. */
export function castOf(sky: string): [number, number] {
  const [x, y, z] = (SKIES[sky] ?? SKIES.day).from;
  return [-x / y, -z / y];
}
