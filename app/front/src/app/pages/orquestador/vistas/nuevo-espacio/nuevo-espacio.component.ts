import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ACADEMIC_COLORS } from '@core/academic/const/academic.const';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { UiInputComponent } from '@components/ui-input/ui-input.component';
import { UiTextareaComponent } from '@components/ui-textarea/ui-textarea.component';
import { EJEMPLOS, MODOS } from '../../const';
import { NuevoEspacio } from '../../interfaces';
import { OrquestadorStoreService } from '../../service';

/** Crear un espacio de trabajo en tres pasos, como «Nueva materia». */
@Component({
  selector: 'app-nuevo-espacio',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgentSpriteComponent, UiInputComponent, UiTextareaComponent],
  templateUrl: './nuevo-espacio.component.html',
  styleUrls: ['../../../nueva-materia/nueva-materia.component.css', './nuevo-espacio.component.css'],
})
export class NuevoEspacioComponent {
  readonly store = inject(OrquestadorStoreService);
  private readonly router = inject(Router);
  readonly pasos = [1, 2, 3];
  readonly modos = MODOS;
  readonly ejemplos = EJEMPLOS;
  readonly colores = ACADEMIC_COLORS;
  paso = 1;
  datos: NuevoEspacio = { nombre: '', objetivo: '', color: '#4ade80', proyecto: '', equipo: [], modo: 'equilibrado' };

  /** Hasta qué paso se puede llegar con lo que ya está escrito. */
  get alcance(): number {
    if (!this.datos.nombre.trim()) return 1;
    return this.datos.objetivo.trim() ? 3 : 2;
  }

  ir(n: number): void {
    if (n <= this.alcance) this.paso = n;
  }

  alternarAgente(id: string): void {
    const eq = this.datos.equipo;
    this.datos.equipo = eq.includes(id) ? eq.filter((x) => x !== id) : [...eq, id];
  }

  crear(): void {
    const { nombre, objetivo, proyecto } = this.datos;
    const id = this.store.crearEspacio({ ...this.datos, nombre: nombre.trim(), objetivo: objetivo.trim(), proyecto: proyecto.trim() });
    this.router.navigate(['/orquestador/espacio', id]);
  }
}
