export type UiToastTone = 'green' | 'cyan' | 'amber' | 'red';

export interface UiToastState {
  visible: boolean;
  title: string;
  message: string;
  tone: UiToastTone;
}
