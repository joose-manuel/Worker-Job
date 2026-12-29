import { Injectable } from '@angular/core';
import { UiCardAccent, UiCardPadding } from '../interface/ui-card.interface';

@Injectable({ providedIn: 'root' })
export class UiCardService {
  getClasses(accent: UiCardAccent, padding: UiCardPadding, hoverable: boolean): string {
    return `ui-card accent-${accent} pad-${padding}${hoverable ? ' is-hoverable' : ''}`;
  }
}
