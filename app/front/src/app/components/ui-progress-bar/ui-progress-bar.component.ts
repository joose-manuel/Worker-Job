import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiProgressHeight, UiProgressTone } from './interface/ui-progress-bar.interface';
import { UI_PROGRESS_DEFAULTS } from './const/ui-progress-bar.const';
import { UiProgressBarService } from './service/ui-progress-bar.service';

@Component({
  selector: 'ui-progress-bar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-progress-bar.component.html',
  styleUrl: './ui-progress-bar.component.css',
})
export class UiProgressBarComponent {
  private readonly progressService = inject(UiProgressBarService);

  @Input() label?: string;
  @Input() value = 0;
  @Input() max = UI_PROGRESS_DEFAULTS.max;
  @Input() tone: UiProgressTone = UI_PROGRESS_DEFAULTS.tone;
  @Input() height: UiProgressHeight = UI_PROGRESS_DEFAULTS.height;
  @Input() showValue = true;

  get pct(): number {
    return this.progressService.percent(this.value, this.max);
  }
}
