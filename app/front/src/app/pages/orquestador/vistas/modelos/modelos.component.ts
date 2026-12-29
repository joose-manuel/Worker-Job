import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { UiToggleComponent } from '@components/ui-toggle/ui-toggle.component';
import { MODELOS, MODOS, PROVEEDORES, TIPOS, proveedorDe } from '../../const';
import { Modelo, ModoGasto, TipoTarea } from '../../interfaces';
import { OrquestadorStoreService, PlanificadorService, PuenteProviderStatus, PuenteWsService } from '../../service';

@Component({
  selector: 'app-modelos',
  standalone: true,
  imports: [CommonModule, AgentSpriteComponent, UiToggleComponent],
  templateUrl: './modelos.component.html',
  styleUrls: ['../../styles/vista.css', './modelos.component.css'],
})
export class ModelosComponent {
  readonly store = inject(OrquestadorStoreService);
  readonly puente = inject(PuenteWsService);
  private readonly plan = inject(PlanificadorService);
  readonly proveedores = PROVEEDORES;
  readonly tipos = TIPOS;
  readonly modos = MODOS;
  proveedor = PROVEEDORES[0];
  modo: ModoGasto = 'equilibrado';

  estadoPuente(id: string): PuenteProviderStatus | undefined {
    return this.puente.proveedor(id);
  }

  get modelos(): Modelo[] {
    return MODELOS.filter((m) => m.proveedorId === this.proveedor.id);
  }

  encendido(m: Modelo): boolean {
    return !this.store.apagados().includes(m.id);
  }

  activos(id: string): string {
    const ms = MODELOS.filter((m) => m.proveedorId === id);
    return `${ms.filter((m) => this.encendido(m)).length}/${ms.length}`;
  }

  /** Primera opción del Supremo para esa tarea, sin contar el reparto. */
  preferido(t: TipoTarea): { nombre: string; proveedor: string; color: string } {
    const m = this.plan.elegirModelo(t, this.modo, this.store.apagados());
    const p = proveedorDe(m.id);
    return { nombre: m.nombre, proveedor: p.nombre, color: p.color };
  }
}
