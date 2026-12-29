import { Component, ElementRef, EventEmitter, HostListener, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PuenteProviderStatus, PuenteTaskInfo, PuenteWsService } from '../../service';
import { SupremoSpriteComponent } from '../supremo-sprite/supremo-sprite.component';

/**
 * Píldora / isla de estado del Puente en el header: muestra "Simulación · PC sin conectar"
 * cuando está offline y los datos en vivo por WebSocket (IAs, clientes, modelos, tokens y
 * pruebas reales) cuando el puente de escritorio está encendido.
 */
@Component({
  selector: 'app-estado-puente',
  standalone: true,
  imports: [CommonModule, FormsModule, SupremoSpriteComponent],
  templateUrl: './estado-puente.component.html',
  styleUrl: './estado-puente.component.css',
})
export class EstadoPuenteComponent {
  readonly puente = inject(PuenteWsService);
  private readonly host = inject(ElementRef<HTMLElement>);
  @Output() abrirDescarga = new EventEmitter<void>();

  readonly abierta = signal(false);
  promptPrueba = 'Responde en una frase corta confirmando conexión con NEXO y qué modelo eres.';
  modeloElegido: Record<string, string> = {};

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.abierta()) return;
    const target = event.target as Node | null;
    if (target && !this.host.nativeElement.contains(target)) {
      this.abierta.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.abierta()) this.abierta.set(false);
  }

  toggle(event: MouseEvent): void {
    event.stopPropagation();
    this.abierta.update((v) => !v);
  }

  cerrar(): void {
    this.abierta.set(false);
  }

  probar(p: PuenteProviderStatus): void {
    const model = this.modeloElegido[p.id] ?? (p.modelsLive && p.models.length ? p.models[0] : '');
    this.puente.probarProveedor(p.id, model, this.promptPrueba);
  }

  ultimaTarea(): PuenteTaskInfo | undefined {
    return this.puente.tareasActivas()[0] ?? this.puente.tareasRecientes()[0];
  }

  modeloDefault(p: PuenteProviderStatus): string {
    return this.modeloElegido[p.id] ?? (p.modelsLive && p.models.length ? p.models[0] : '');
  }

  cambiarModelo(providerId: string, model: string): void {
    this.modeloElegido[providerId] = model;
  }
}
