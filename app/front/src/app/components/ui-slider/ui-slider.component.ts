import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { UiSliderAccent } from './interface/ui-slider.interface';
import { UI_SLIDER_DEFAULTS } from './const/ui-slider.const';
import { UiSliderService } from './service/ui-slider.service';

@Component({
  selector: 'ui-slider',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ui-slider.component.html',
  styleUrl: './ui-slider.component.css',
})
export class UiSliderComponent {
  private readonly sliderService = inject(UiSliderService);

  @Input() label = '';
  @Input() min = UI_SLIDER_DEFAULTS.min;
  @Input() max = UI_SLIDER_DEFAULTS.max;
  @Input() step = UI_SLIDER_DEFAULTS.step;
  @Input() value = 0;
  @Input() decimals = UI_SLIDER_DEFAULTS.decimals;
  @Input() unit = '';
  @Input() accent: UiSliderAccent = UI_SLIDER_DEFAULTS.accent;
  @Input() disabled = false;

  @Output() valueChange = new EventEmitter<number>();

  get displayValue(): string {
    return this.sliderService.format(Number(this.value), this.decimals, this.unit);
  }

  onChange(raw: string | number): void {
    const num = Number(raw);
    this.value = num;
    this.valueChange.emit(num);
  }
}
