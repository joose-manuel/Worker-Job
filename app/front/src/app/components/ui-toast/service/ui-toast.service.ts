import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { UiToastState, UiToastTone } from '../interface/ui-toast.interface';
import { UI_TOAST_DEFAULTS } from '../const/ui-toast.const';

@Injectable({ providedIn: 'root' })
export class UiToastService {
  private timer?: ReturnType<typeof setTimeout>;
  readonly state$ = new BehaviorSubject<UiToastState>({
    visible: false,
    title: '',
    message: '',
    tone: UI_TOAST_DEFAULTS.tone,
  });

  show(title: string, message: string, tone: UiToastTone = UI_TOAST_DEFAULTS.tone, durationMs = UI_TOAST_DEFAULTS.durationMs): void {
    this.state$.next({ visible: true, title, message, tone });
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.hide(), durationMs);
  }

  hide(): void {
    this.state$.next({ ...this.state$.value, visible: false });
  }
}
