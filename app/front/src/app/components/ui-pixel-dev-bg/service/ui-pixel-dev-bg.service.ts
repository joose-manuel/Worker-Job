import { Injectable } from '@angular/core';
import { PixelDevItem } from '../interface/ui-pixel-dev-bg.interface';

@Injectable({ providedIn: 'root' })
export class UiPixelDevBgService {
  colorFor(tone: PixelDevItem['tone']): string {
    switch (tone) {
      case 'green':
        return '#4ade80';
      case 'violet':
        return '#c084fc';
      case 'cyan':
        return '#22d3ee';
      default:
        return '#94a3b8';
    }
  }
}
