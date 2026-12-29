import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Compositor tipo terminal, el mismo de Chat y Materia. Se vacía al enviar.
 * El botón no se desactiva sin texto: el navegador ignoraría un Enter rápido.
 */
@Component({
  selector: 'ui-composer',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-composer.component.html',
  styleUrl: './ui-composer.component.css',
})
export class UiComposerComponent {
  @Input() placeholder = '';
  @Input() color = '#4ade80';
  @Input() value = '';
  @Input() disabled = false;
  @ViewChild('campo', { static: true }) campo!: ElementRef<HTMLInputElement>;
  @Output() valueChange = new EventEmitter<string>();
  @Output() submitted = new EventEmitter<string>();

  cambiar(v: string): void {
    this.value = v;
    this.valueChange.emit(v);
  }

  enviar(): void {
    const texto = this.value.trim();
    if (!texto || this.disabled) return;
    this.cambiar('');
    // A mano: con un Enter muy rápido la vista no llega a notar el cambio.
    this.campo.nativeElement.value = '';
    this.submitted.emit(texto);
  }
}
