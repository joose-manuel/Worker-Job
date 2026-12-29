export const BAYER_4X4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Paleta sutil en gris oscuro cuando el chat está en reposo (IDLE). */
export const DEFAULT_IDLE_PALETTE: string[] = [
  '#151817',
  '#202523',
  '#2e3532',
  '#3e4743',
  '#525d58',
];

/** Paleta verde fósforo brillante cuando el agente está respondiendo (SURGE). */
export const DEFAULT_ACTIVE_PALETTE: string[] = [
  '#14532d',
  '#16a34a',
  '#22c55e',
  '#4ade80',
  '#86efac',
];

/** Paleta morada/magenta vibrante para mezclar con el verde durante el SURGE. */
export const DEFAULT_VIOLET_PALETTE: string[] = [
  '#4c1d95',
  '#7c3aed',
  '#a855f7',
  '#c084fc',
  '#e879f9',
];

export const UI_PIXEL_ARENA_DEFAULTS = {
  cellSize: 3,
  gapSize: 3,
  speed: 1,
  baseEnergy: 0.28,
  sparksCount: 40,
};
