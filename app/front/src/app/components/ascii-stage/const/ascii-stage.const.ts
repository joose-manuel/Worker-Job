import { AsciiSceneMeta } from '../interface/ascii-stage.interface';

/**
 * Rampa auténtica de densidad ASCII estilo `curl ascii.live` / Command Prompt.
 * Ordenada de menor a mayor luminosidad visual.
 */
export const ASCII_DENSITY_RAMP = " .',:;clodxkO0KXNWM";

export const ASCII_SCENES: AsciiSceneMeta[] = [
  {
    id: 'torus',
    command: 'curl ascii.live/neural-torus',
    label: 'neural.c',
    caption: 'Núcleo IA · Loop 3D',
  },
  {
    id: 'atom',
    command: 'curl ascii.live/universidad',
    label: 'campus.edu',
    caption: 'Ciencia & Ingeniería',
  },
  {
    id: 'cube',
    command: 'curl ascii.live/code-cube',
    label: 'stack.ts',
    caption: 'Arquitectura & Código',
  },
  {
    id: 'helix',
    command: 'curl ascii.live/rag-helix',
    label: 'rag.py',
    caption: 'Síntesis & Conocimiento',
  },
];
