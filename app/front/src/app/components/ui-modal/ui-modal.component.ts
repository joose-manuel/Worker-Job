import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UI_MODAL_DEFAULTS } from './const/ui-modal.const';

/** Ventana flotante. Usa <dialog>: queda sobre toda la app y retiene el foco. */
@Component({
  selector: 'ui-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-modal.component.html',
  styleUrl: './ui-modal.component.css',
})
export class UiModalComponent {
  @Input() title = '';
  @Input() subtitle = '';
  @Input() open = false;
  @Input() width = UI_MODAL_DEFAULTS.width;
  @Output() closed = new EventEmitter<void>();

  /** Angular lo llama cuando *ngIf crea la ventana. */
  @ViewChild('dialogo')
  set dialogo(ref: ElementRef<HTMLDialogElement> | undefined) {
    const el = ref?.nativeElement;
    if (el?.showModal && !el.open) el.showModal();
  }

  /** Esc: el estado lo decide el padre, no el navegador. */
  onCancel(e: Event): void {
    e.preventDefault();
    this.closed.emit();
  }
}
