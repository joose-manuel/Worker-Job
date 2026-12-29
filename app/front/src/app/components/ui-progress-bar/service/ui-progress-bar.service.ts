import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class UiProgressBarService {
  percent(value: number, max: number): number {
    if (max <= 0) return 0;
    return Math.max(0, Math.min(100, (value / max) * 100));
  }
}
