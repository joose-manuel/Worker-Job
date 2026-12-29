import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiToggleAccent } from './interface/ui-toggle.interface';
import { UI_TOGGLE_DEFAULTS } from './const/ui-toggle.const';
import { UiToggleService } from './service/ui-toggle.service';

@Component({
  selector: 'ui-toggle',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-toggle.component.html',
  styleUrl: './ui-toggle.component.css',
})
export class UiToggleComponent {
  private readonly toggleService = inject(UiToggleService);

  @Input() label = '';
  @Input() checked = false;
  @Input() disabled = false;
  @Input() accent: UiToggleAccent = UI_TOGGLE_DEFAULTS.accent;

  @Output() checkedChange = new EventEmitter<boolean>();

  toggle(): void {
    const next = this.toggleService.next(this.checked, this.disabled);
    if (next === this.checked) return;
    this.checked = next;
    this.checkedChange.emit(next);
  }
}
