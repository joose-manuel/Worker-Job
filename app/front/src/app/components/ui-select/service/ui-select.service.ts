import { Injectable } from '@angular/core';
import { UiSelectOption } from '../interface/ui-select.interface';

@Injectable({ providedIn: 'root' })
export class UiSelectService {
  findLabel(options: UiSelectOption[], value: string): string {
    return options.find((o) => o.value === value)?.label ?? value;
  }
}
