import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiComposerComponent } from '@components/ui-composer/ui-composer.component';
import { UiToastService } from '@components/ui-toast/service/ui-toast.service';
import { PLANTILLAS } from '../../const';
import { Espacio, Nodo } from '../../interfaces';
import { OrquestadorStoreService } from '../../service';

/** Revisión humana de lo que hizo cada agente antes de unir las ramas. */
@Component({
  selector: 'app-cambios',
  standalone: true,
  imports: [CommonModule, UiButtonComponent, UiComposerComponent],
  templateUrl: './cambios.component.html',
  styleUrl: './cambios.component.css',
})
export class CambiosComponent {
  @Input({ required: true }) espacio!: Espacio;
  readonly store = inject(OrquestadorStoreService);
  private readonly toast = inject(UiToastService);
  elegido = '';

  get conCambios(): Nodo[] {
    return this.espacio.nodos.filter((n) => n.estado === 'lista' && n.archivos.length);
  }

  get actual(): Nodo | undefined {
    const ns = this.conCambios;
    return ns.find((n) => n.id === this.elegido) ?? ns.find((n) => n.revision === 'pendiente') ?? ns[0];
  }

  get listo(): boolean {
    return this.espacio.estado === 'lista' && !this.espacio.unida && this.conCambios.every((n) => n.revision === 'aprobado');
  }

  diff(n: Nodo): string[] {
    return PLANTILLAS.find((p) => p.tipo === n.tipo)?.diff ?? [];
  }

  aprobar(n: Nodo): void {
    this.store.editarNodo(this.espacio.id, n.id, { revision: 'aprobado' });
    this.elegido = this.conCambios.find((x) => x.id !== n.id && x.revision === 'pendiente')?.id ?? n.id;
  }

  unir(): void {
    this.store.editarEspacio(this.espacio.id, (m) => ({ ...m, unida: true }));
    this.toast.show('Ramas unidas (simulado)', 'No se tocó ningún repositorio real.');
  }
}
