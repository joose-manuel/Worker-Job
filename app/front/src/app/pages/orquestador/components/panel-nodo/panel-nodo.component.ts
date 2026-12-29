import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { UiBadgeComponent } from '@components/ui-badge/ui-badge.component';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiSelectComponent } from '@components/ui-select/ui-select.component';
import { UiSelectOption } from '@components/ui-select/interface/ui-select.interface';
import { UiTextareaComponent } from '@components/ui-textarea/ui-textarea.component';
import { ESTADO_NODO, MODELOS, PROVEEDORES, modeloPorId, proveedorDe } from '../../const';
import { Espacio, Nodo } from '../../interfaces';
import { OrquestadorStoreService } from '../../service';

/** Ajustes rápidos del agente elegido en la escena. */
@Component({
  selector: 'app-panel-nodo',
  standalone: true,
  imports: [CommonModule, AgentSpriteComponent, UiBadgeComponent, UiButtonComponent, UiSelectComponent, UiTextareaComponent],
  templateUrl: './panel-nodo.component.html',
  styleUrl: './panel-nodo.component.css',
})
export class PanelNodoComponent {
  @Input({ required: true }) espacio!: Espacio;
  @Input({ required: true }) nodo!: Nodo;
  @Output() cerrar = new EventEmitter<void>();
  @Output() hablar = new EventEmitter<void>();
  @Output() guardar = new EventEmitter<void>();

  readonly store = inject(OrquestadorStoreService);
  readonly estados = ESTADO_NODO;

  /** No se cambia un agente que ya está trabajando o terminó. */
  get editable(): boolean {
    return this.nodo.estado !== 'trabajando' && this.nodo.estado !== 'lista';
  }

  get proveedor() {
    return proveedorDe(this.nodo.modeloId);
  }

  get ideal(): string {
    return modeloPorId(this.nodo.modeloId)?.ideal ?? '';
  }

  get opciones(): UiSelectOption[] {
    const off = this.store.apagados();
    return PROVEEDORES.flatMap((p) =>
      MODELOS.filter((m) => m.proveedorId === p.id && (!off.includes(m.id) || m.id === this.nodo.modeloId)).map((m) => ({
        value: m.id,
        label: `${p.nombre} · ${m.nombre} · ${m.coste ? '$'.repeat(m.coste) : 'gratis'}`,
      })),
    );
  }

  get otros(): Nodo[] {
    return this.espacio.nodos.filter((n) => n.id !== this.nodo.id);
  }

  alternarDependencia(id: string): void {
    this.store.conectar(this.espacio.id, id, this.nodo.id);
  }

  /** Conectar aquí crearía un ciclo. */
  imposible(otro: Nodo): boolean {
    const depende = (n: Nodo): boolean =>
      n.dependeDe.includes(this.nodo.id) || this.espacio.nodos.some((x) => n.dependeDe.includes(x.id) && depende(x));
    return depende(otro);
  }
}
