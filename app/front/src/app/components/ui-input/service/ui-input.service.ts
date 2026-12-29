import { Injectable } from '@angular/core';
import { UiInputType } from '../interface/ui-input.interface';

@Injectable({ providedIn: 'root' })
export class UiInputService {
  resolveNativeType(type: UiInputType, passwordVisible: boolean): string {
    if (type === 'password' && passwordVisible) return 'text';
    return type;
  }
}
