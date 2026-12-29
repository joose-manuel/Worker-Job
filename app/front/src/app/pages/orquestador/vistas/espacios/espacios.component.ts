import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { UiBadgeComponent } from '@components/ui-badge/ui-badge.component';
import { UiInputComponent } from '@components/ui-input/ui-input.component';
import { UiPaginationComponent } from '@components/ui-pagination/ui-pagination.component';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { SupremoSpriteComponent } from '../../components/supremo-sprite/supremo-sprite.component';
import { ESTADO_ESPACIO, claveAgente } from '../../const';
import { Espacio, EstadoEspacio, Nodo } from '../../interfaces';
import { OrquestadorStoreService } from '../../service';

type Filtro = EstadoEspacio | 'todos';

/** Portada: todos los espacios de trabajo. */
@Component({
  selector: 'app-espacios',
  standalone: true,
  imports: [CommonModule, RouterLink, AgentSpriteComponent, UiBadgeComponent, UiInputComponent, UiPaginationComponent, SupremoSpriteComponent],
  templateUrl: './espacios.component.html',
  styleUrls: ['../../styles/vista.css', './espacios.component.css'],
})
export class EspaciosComponent {
  readonly store = inject(OrquestadorStoreService);
  private readonly router = inject(Router);
  readonly estados = ESTADO_ESPACIO;
  readonly porPagina = 6;
  readonly filtros: { id: Filtro; label: string }[] = [
    { id: 'todos', label: 'Todos' },
    { id: 'activa', label: 'En marcha' },
    { id: 'borrador', label: 'Sin empezar' },
    { id: 'pausada', label: 'En pausa' },
    { id: 'lista', label: 'Terminados' },
    { id: 'detenida', label: 'Detenidos' },
  ];
  /** Los estados sin espacios no se ofrecen. */
  get filtrosUtiles(): { id: Filtro; label: string }[] {
    return this.filtros.filter((f) => f.id === 'todos' || f.id === this.filtro || this.cuenta(f.id));
  }

  filtro: Filtro = 'todos';
  busqueda = '';
  pagina = 1;

  get filtrados(): Espacio[] {
    const q = this.busqueda.trim().toLowerCase();
    return this.store.espacios().filter((e) => (this.filtro === 'todos' || e.estado === this.filtro) && `${e.nombre} ${e.objetivo}`.toLowerCase().includes(q));
  }

  get visibles(): Espacio[] {
    const i = (this.pagina - 1) * this.porPagina;
    return this.filtrados.slice(i, i + this.porPagina);
  }

  cuenta(id: Filtro): number {
    const es = this.store.espacios();
    return id === 'todos' ? es.length : es.filter((e) => e.estado === id).length;
  }

  filtrar(id: Filtro): void {
    this.filtro = id;
    this.pagina = 1;
  }

  /** Un agente por figura, aunque tenga varias tareas. */
  equipo(e: Espacio): Nodo[] {
    return e.nodos.filter((n, i) => e.nodos.findIndex((x) => claveAgente(x) === claveAgente(n)) === i);
  }

  abrir(id: string): void {
    this.router.navigate(['/orquestador/espacio', id]);
  }
}
