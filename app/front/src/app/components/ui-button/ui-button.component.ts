import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiButtonSize, UiButtonType, UiButtonVariant } from './interface/ui-button.interface';
import { UI_BUTTON_DEFAULTS } from './const/ui-button.const';
import { UiButtonService } from './service/ui-button.service';

@Component({
  selector: 'ui-button',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-button.component.html',
  styleUrl: './ui-button.component.css',
})
export class UiButtonComponent {
  private readonly buttonService = inject(UiButtonService);

  @Input() variant: UiButtonVariant = UI_BUTTON_DEFAULTS.variant;
  @Input() size: UiButtonSize = UI_BUTTON_DEFAULTS.size;
  @Input() type: UiButtonType = UI_BUTTON_DEFAULTS.type;
  @Input() disabled = false;
  @Input() loading = false;
  @Input() fullWidth = false;

  @Output() clicked = new EventEmitter<MouseEvent>();

  get buttonClasses(): string {
    return this.buttonService.getClasses(this.variant, this.size, this.fullWidth);
  }
}
