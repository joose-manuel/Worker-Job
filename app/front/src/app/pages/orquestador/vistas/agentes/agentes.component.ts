import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { UiBadgeComponent } from '@components/ui-badge/ui-badge.component';
import { UiPaginationComponent } from '@components/ui-pagination/ui-pagination.component';
import { TIPOS, modeloPorId, proveedorDe } from '../../const';
import { Agente, TipoTarea } from '../../interfaces';
import { OrquestadorStoreService } from '../../service';

@Component({
  selector: 'app-agentes',
  standalone: true,
  imports: [CommonModule, RouterLink, AgentSpriteComponent, UiBadgeComponent, UiPaginationComponent],
  templateUrl: './agentes.component.html',
  styleUrls: ['../../styles/vista.css', './agentes.component.css'],
})
export class AgentesComponent {
  readonly store = inject(OrquestadorStoreService);
  readonly porPagina = 6;
  pagina = 1;

  get visibles(): Agente[] {
    const i = (this.pagina - 1) * this.porPagina;
    return this.store.agentes().slice(i, i + this.porPagina);
  }

  modelo(a: Agente): string {
    if (a.modeloId === 'auto') return 'Lo elige el Supremo';
    return `${proveedorDe(a.modeloId).nombre} · ${modeloPorId(a.modeloId)?.nombre}`;
  }

  tipo(t: TipoTarea): string {
    return TIPOS.find((x) => x.id === t)?.label ?? t;
  }
}
