import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { UiBadgeComponent } from '@components/ui-badge/ui-badge.component';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiCardComponent } from '@components/ui-card/ui-card.component';
import { UiInputComponent } from '@components/ui-input/ui-input.component';
import { UiSelectComponent } from '@components/ui-select/ui-select.component';
import { UiToastService } from '@components/ui-toast/service/ui-toast.service';
import { ESTADO_ESPACIO } from '../../const';
import { Miembro, Espacio } from '../../interfaces';
import { OrquestadorStoreService } from '../../service';

@Component({
  selector: 'app-equipo',
  standalone: true,
  imports: [CommonModule, RouterLink, UiBadgeComponent, UiButtonComponent, UiCardComponent, UiInputComponent, UiSelectComponent],
  templateUrl: './equipo.component.html',
  styleUrls: ['../../styles/vista.css', './equipo.component.css'],
})
export class EquipoComponent {
  readonly store = inject(OrquestadorStoreService);
  private readonly toast = inject(UiToastService);
  readonly estados = ESTADO_ESPACIO;
  readonly roles = [
    { value: 'colaborador', label: 'Colaborador: usa sus agentes' },
    { value: 'observador', label: 'Observador: solo mira' },
  ];
  readonly reglas = [
    'Cada persona manda solo en sus agentes, con sus propias cuentas.',
    'Cada tarea trabaja en su rama y nadie edita un archivo reservado.',
    'Nada llega a la rama principal sin que alguien lo apruebe.',
  ];

  correo = '';
  rol = 'colaborador';
  repo = this.store.repo();

  get compartidas(): Espacio[] {
    return this.store.espacios().filter((m) => m.compartida);
  }

  agentesDe(id: string): string {
    const n = this.store.agentes().filter((a) => a.duenoId === id).length;
    return `${n} ${n === 1 ? 'agente' : 'agentes'}`;
  }

  invitar(): void {
    const nombre = this.correo.trim();
    if (!/^\S+@\S+\.\S+$/.test(nombre)) {
      this.toast.show('Correo no válido', 'Escribe el correo de la persona que quieres invitar.', 'amber');
      return;
    }
    if (this.store.miembros().some((m) => m.nombre === nombre)) return;
    this.store.guardarMiembros([...this.store.miembros(), { id: `p${Date.now()}`, nombre, rol: this.rol as Miembro['rol'], pendiente: true }]);
    this.correo = '';
    this.toast.show('Invitación anotada', 'Es una simulación: no se envió ningún correo.', 'cyan');
  }

  quitar(m: Miembro): void {
    this.store.guardarMiembros(this.store.miembros().filter((x) => x.id !== m.id));
  }

  guardarRepo(): void {
    this.store.guardarRepo(this.repo.trim());
    this.toast.show('Repositorio guardado', 'Se usará cuando el puente esté conectado.');
  }
}
