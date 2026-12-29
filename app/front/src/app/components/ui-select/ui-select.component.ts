import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { UiSelectOption } from './interface/ui-select.interface';
import { UI_SELECT_DEFAULTS } from './const/ui-select.const';

@Component({
  selector: 'ui-select',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ui-select.component.html',
  styleUrl: './ui-select.component.css',
})
export class UiSelectComponent {
  @Input() label?: string;
  @Input() options: UiSelectOption[] = [];
  @Input() value = '';
  @Input() placeholder = UI_SELECT_DEFAULTS.placeholder;
  @Input() disabled = false;

  @Output() valueChange = new EventEmitter<string>();

  onChange(val: string): void {
    this.value = val;
    this.valueChange.emit(val);
  }
}
