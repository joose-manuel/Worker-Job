import { Injectable } from '@angular/core';
import { UiButtonSize, UiButtonVariant } from '../interface/ui-button.interface';

@Injectable({ providedIn: 'root' })
export class UiButtonService {
  getClasses(variant: UiButtonVariant, size: UiButtonSize, fullWidth: boolean): string {
    return `ui-btn variant-${variant} size-${size}${fullWidth ? ' is-full' : ''}`;
  }
}
