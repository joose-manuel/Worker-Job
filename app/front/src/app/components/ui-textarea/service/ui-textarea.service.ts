import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class UiTextareaService {
  countLabel(value: string, maxLength?: number): string {
    return maxLength ? `${value.length} / ${maxLength} caracteres` : `${value.length} caracteres`;
  }
}
