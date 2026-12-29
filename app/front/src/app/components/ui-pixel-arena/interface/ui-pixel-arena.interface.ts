export interface PixelSpark {
  x: number;
  y: number;
  speed: number;
  bright: boolean;
}

export type PixelArenaVariant = 'wave' | 'aurora' | 'cli';

export interface PixelArenaTheme {
  variant: PixelArenaVariant;
  surge: boolean;
  activePalette: string[];
  secondaryPalette: string[];
  cellSize: number;
  gapSize: number;
  speed: number;
  baseEnergy: number;
  sparksCount: number;
}

export interface PixelArenaConfig {
  cellSize: number;
  gapSize: number;
  speed: number;
  baseEnergy: number;
  sparksCount: number;
  idlePalette: string[];
  activePalette: string[];
  secondaryPalette: string[];
  variant?: PixelArenaVariant;
}
