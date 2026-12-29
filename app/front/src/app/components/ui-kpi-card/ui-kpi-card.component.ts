import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiProgressBarComponent } from '@components/ui-progress-bar/ui-progress-bar.component';
import { UiKpiTone } from './interface/ui-kpi-card.interface';
import { UI_KPI_DEFAULTS } from './const/ui-kpi-card.const';
import { UiKpiCardService } from './service/ui-kpi-card.service';

@Component({
  selector: 'ui-kpi-card',
  standalone: true,
  imports: [CommonModule, UiProgressBarComponent],
  templateUrl: './ui-kpi-card.component.html',
  styleUrl: './ui-kpi-card.component.css',
})
export class UiKpiCardComponent {
  private readonly kpiService = inject(UiKpiCardService);

  @Input() label = '';
  @Input() value: string | number = '';
  @Input() tag?: string;
  @Input() sublabel?: string;
  @Input() tone: UiKpiTone = UI_KPI_DEFAULTS.tone;
  @Input() progressPct?: number;

  get toneClass(): string {
    return this.kpiService.toneClass(this.tone);
  }
}
