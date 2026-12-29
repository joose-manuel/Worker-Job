import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { UiTextareaResize } from './interface/ui-textarea.interface';
import { UI_TEXTAREA_DEFAULTS } from './const/ui-textarea.const';
import { UiTextareaService } from './service/ui-textarea.service';

@Component({
  selector: 'ui-textarea',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ui-textarea.component.html',
  styleUrl: './ui-textarea.component.css',
})
export class UiTextareaComponent {
  private readonly textareaService = inject(UiTextareaService);

  @Input() label?: string;
  @Input() placeholder = '';
  @Input() rows = UI_TEXTAREA_DEFAULTS.rows;
  @Input() value = '';
  @Input() maxLength?: number;
  @Input() showCounter = UI_TEXTAREA_DEFAULTS.showCounter;
  @Input() resize: UiTextareaResize = UI_TEXTAREA_DEFAULTS.resize;
  @Input() disabled = false;

  @Output() valueChange = new EventEmitter<string>();

  get counter(): string {
    return this.textareaService.countLabel(this.value, this.maxLength);
  }

  onInput(val: string): void {
    this.value = val;
    this.valueChange.emit(val);
  }
}
