import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class UiToggleService {
  next(current: boolean, disabled: boolean): boolean {
    return disabled ? current : !current;
  }
}
