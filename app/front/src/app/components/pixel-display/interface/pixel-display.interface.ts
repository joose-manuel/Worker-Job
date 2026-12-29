export type PixelShape =
  | 'square'
  | 'line'
  | 'circle'
  | 'grid'
  | 'triangle'
  | 'cross'
  | 'outline';

export type PixelGlyphStyle = 'mixed' | PixelShape;

export interface PixelCell {
  /** Columna dentro de la cuadrícula global del texto */
  x: number;
  /** Fila dentro de la cuadrícula global del texto */
  y: number;
  /** Índice de carácter (para asignar estilos distintos por letra) */
  charIndex: number;
  /** Índice de línea */
  lineIndex: number;
  /** Forma base asignada */
  shape: PixelShape;
  /** Si el carácter es símbolo de acento (/, <, >, {, }) */
  accent: boolean;
}

export type MosaicPatternKind =
  | 'hline'
  | 'dots'
  | 'grid'
  | 'diag'
  | 'tri'
  | 'circles'
  | 'cross';

export interface MosaicTile {
  color: string;
  pattern: MosaicPatternKind;
  alpha: number;
}
