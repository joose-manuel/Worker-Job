export type AsciiSceneId = 'auto' | 'torus' | 'atom' | 'cube' | 'helix';

export type AsciiConcreteScene = Exclude<AsciiSceneId, 'auto'>;

export type AsciiStageMode = 'text3d' | 'scene';

export interface AsciiSceneMeta {
  id: AsciiConcreteScene;
  command: string;
  label: string;
  caption: string;
}

export interface Text3dSurfacePoint {
  /** Coordenadas locales centradas en su propia letra */
  lx: number;
  ly: number;
  lz: number;
  /** Normal de superficie para iluminación 3D real */
  nx: number;
  ny: number;
  nz: number;
  /** Índice de la letra (0..N-1) para animar cada letra por separado */
  letterIndex: number;
  /** Desplazamiento horizontal del centro de la letra */
  centerX: number;
  /** Si es borde/cara frontal para mayor nitidez */
  isFront: boolean;
}
