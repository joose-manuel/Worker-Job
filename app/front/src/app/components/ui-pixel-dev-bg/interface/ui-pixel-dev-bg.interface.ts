import { AsciiSceneId, AsciiStageMode } from '@components/ascii-stage/interface/ascii-stage.interface';

export type PixelDevTone = 'phosphor' | 'violet' | 'cyan' | 'mono';

export interface PixelDev3DItem {
  mode: AsciiStageMode;
  text?: string;
  scene?: AsciiSceneId;
  cols: number;
  rows: number;
  speed: number;
  phaseOffset: number;
  x: number;
  y: number;
  opacity: number;
  scale: number;
  tone: PixelDevTone;
}
