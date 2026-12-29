import { PixelDev3DItem } from '../interface/ui-pixel-dev-bg.interface';

/** Textos y figuras 3D ASCII (estilo NEXO) flotando sutilmente en el fondo. */
export const DEFAULT_DEV_3D_ITEMS: PixelDev3DItem[] = [
  // Figuras 3D ASCII (torus, cube, helix, atom)
  { mode: 'scene', scene: 'cube', cols: 44, rows: 16, speed: 0.42, phaseOffset: 0, x: 84, y: 18, opacity: 0.22, scale: 0.9, tone: 'phosphor' },
  { mode: 'scene', scene: 'torus', cols: 46, rows: 16, speed: 0.36, phaseOffset: 1.5, x: 10, y: 74, opacity: 0.2, scale: 0.92, tone: 'violet' },
  { mode: 'scene', scene: 'helix', cols: 42, rows: 18, speed: 0.38, phaseOffset: 2.8, x: 86, y: 74, opacity: 0.18, scale: 0.85, tone: 'cyan' },
  { mode: 'scene', scene: 'atom', cols: 42, rows: 16, speed: 0.34, phaseOffset: 4.1, x: 12, y: 18, opacity: 0.18, scale: 0.82, tone: 'mono' },

  // Palabras de lenguajes, stack e IA en 3D ASCII
  { mode: 'text3d', text: 'GO', cols: 30, rows: 11, speed: 0.4, phaseOffset: 0.4, x: 48, y: 12, opacity: 0.16, scale: 0.82, tone: 'cyan' },
  { mode: 'text3d', text: 'TS', cols: 30, rows: 11, speed: 0.38, phaseOffset: 1.9, x: 26, y: 46, opacity: 0.14, scale: 0.78, tone: 'violet' },
  { mode: 'text3d', text: 'RAG', cols: 40, rows: 11, speed: 0.34, phaseOffset: 3.2, x: 72, y: 46, opacity: 0.14, scale: 0.78, tone: 'phosphor' },
  { mode: 'text3d', text: 'SQL', cols: 40, rows: 11, speed: 0.35, phaseOffset: 2.4, x: 48, y: 86, opacity: 0.13, scale: 0.75, tone: 'mono' },
  { mode: 'text3d', text: 'AI', cols: 28, rows: 11, speed: 0.39, phaseOffset: 1.1, x: 30, y: 20, opacity: 0.14, scale: 0.72, tone: 'phosphor' },
  { mode: 'text3d', text: 'API', cols: 38, rows: 11, speed: 0.36, phaseOffset: 3.9, x: 68, y: 18, opacity: 0.13, scale: 0.72, tone: 'violet' },
  { mode: 'text3d', text: 'PY', cols: 30, rows: 11, speed: 0.37, phaseOffset: 4.6, x: 24, y: 82, opacity: 0.12, scale: 0.7, tone: 'cyan' },
  { mode: 'text3d', text: 'CLI', cols: 36, rows: 11, speed: 0.33, phaseOffset: 0.8, x: 72, y: 82, opacity: 0.12, scale: 0.7, tone: 'mono' },
];
