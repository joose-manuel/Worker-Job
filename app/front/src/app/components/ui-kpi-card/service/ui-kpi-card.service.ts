import { Injectable } from '@angular/core';
import { UiKpiTone } from '../interface/ui-kpi-card.interface';

@Injectable({ providedIn: 'root' })
export class UiKpiCardService {
  toneClass(tone: UiKpiTone): string {
    return `tone-${tone}`;
  }
}
