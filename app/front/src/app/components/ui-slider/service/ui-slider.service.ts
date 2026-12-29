import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class UiSliderService {
  format(value: number, decimals: number, unit: string): string {
    return `${value.toFixed(decimals)}${unit}`;
  }
}
