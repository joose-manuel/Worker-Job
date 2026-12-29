import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { claveAgente } from '../../const';
import { Nodo } from '../../interfaces';

/**
 * Reparto de tareas dentro del chat. Cerrado solo enseña lo que está pasando
 * ahora; abierto, el plan completo.
 */
@Component({
  selector: 'app-plan-tareas',
  standalone: true,
  imports: [CommonModule, AgentSpriteComponent],
  templateUrl: './plan-tareas.component.html',
  styleUrl: './plan-tareas.component.css',
})
export class PlanTareasComponent {
  @Input({ required: true }) nodos: Nodo[] = [];
  @Output() elegir = new EventEmitter<Nodo>();
  abierto = false;

  get agentes(): Nodo[] {
    return this.nodos.filter((n, i) => this.nodos.findIndex((x) => claveAgente(x) === claveAgente(n)) === i);
  }

  get listas(): number {
    return this.nodos.filter((n) => n.estado === 'lista').length;
  }

  get visibles(): Nodo[] {
    if (this.abierto || this.nodos.length === 1) return this.nodos;
    return this.nodos.filter((n) => n.estado === 'trabajando');
  }

  estado(n: Nodo): string {
    if (n.estado === 'trabajando') return `${n.progreso}%`;
    return { cola: '', espera: 'En espera', aprobacion: 'Por aprobar', invitacion: 'Invitado', lista: '✓' }[n.estado];
  }

  trackNodo(_i: number, n: Nodo): string {
    return n.id;
  }
}
