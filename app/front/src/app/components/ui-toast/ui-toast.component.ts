import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiToastTone } from './interface/ui-toast.interface';
import { UI_TOAST_DEFAULTS } from './const/ui-toast.const';

@Component({
  selector: 'ui-toast',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-toast.component.html',
  styleUrl: './ui-toast.component.css',
})
export class UiToastComponent {
  @Input() title = '';
  @Input() message = '';
  @Input() tone: UiToastTone = UI_TOAST_DEFAULTS.tone;
  @Input() visible = false;

  @Output() dismissed = new EventEmitter<void>();
}
