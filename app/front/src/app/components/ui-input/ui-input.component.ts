import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { UiInputState, UiInputType } from './interface/ui-input.interface';
import { UI_INPUT_DEFAULTS } from './const/ui-input.const';
import { UiInputService } from './service/ui-input.service';

@Component({
  selector: 'ui-input',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ui-input.component.html',
  styleUrl: './ui-input.component.css',
})
export class UiInputComponent {
  private readonly inputService = inject(UiInputService);

  @Input() type: UiInputType = UI_INPUT_DEFAULTS.type;
  @Input() label?: string;
  @Input() placeholder: string = UI_INPUT_DEFAULTS.placeholder;
  @Input() value = '';
  @Input() prefix?: string;
  @Input() suffix?: string;
  @Input() shortcut?: string;
  @Input() state: UiInputState = UI_INPUT_DEFAULTS.state;
  @Input() helperText?: string;
  @Input() disabled = false;
  @Input() readonly = false;
  @Input() showPasswordToggle = false;
  @Input() autocomplete = 'off';

  @Output() valueChange = new EventEmitter<string>();
  @Output() enterPress = new EventEmitter<void>();

  passwordVisible = false;
  readonly defaults = UI_INPUT_DEFAULTS;

  get nativeType(): string {
    return this.inputService.resolveNativeType(this.type, this.passwordVisible);
  }

  onInput(val: string): void {
    this.value = val;
    this.valueChange.emit(val);
  }

  togglePassword(): void {
    this.passwordVisible = !this.passwordVisible;
  }
}
