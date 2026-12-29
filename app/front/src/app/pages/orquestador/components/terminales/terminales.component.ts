import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { UiPaginationComponent } from '@components/ui-pagination/ui-pagination.component';
import { ESTADO_NODO } from '../../const';
import { Espacio, Nodo } from '../../interfaces';
import { OrquestadorStoreService } from '../../service';

/** Terminales de los agentes: una a la vez junto al chat, cuatro al ampliar. */
@Component({
  selector: 'app-terminales',
  standalone: true,
  imports: [CommonModule, AgentSpriteComponent, UiPaginationComponent],
  templateUrl: './terminales.component.html',
  styleUrl: './terminales.component.css',
})
export class TerminalesComponent {
  @Input({ required: true }) espacio!: Espacio;
  readonly store = inject(OrquestadorStoreService);
  readonly estados = ESTADO_NODO;
  readonly porPagina = 4;
  pagina = 1;
  elegida = '';

  /** La elegida o, si no hay, la de quien trabaja o trabajó el último. */
  get actual(): Nodo | undefined {
    const ns = this.espacio.nodos;
    return ns.find((n) => n.id === this.elegida) ?? ns.find((n) => n.estado === 'trabajando') ?? ns.filter((n) => n.log.length).at(-1) ?? ns[0];
  }

  enPagina(i: number): boolean {
    return Math.floor(i / this.porPagina) === this.pagina - 1;
  }

  trackId(_i: number, n: Nodo): string {
    return n.id;
  }
}
