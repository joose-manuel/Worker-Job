import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ACADEMIC_AVATARS, ACADEMIC_COLORS } from '@core/academic/const/academic.const';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { UiBadgeComponent } from '@components/ui-badge/ui-badge.component';
import { UiInputComponent } from '@components/ui-input/ui-input.component';
import { UiSelectComponent } from '@components/ui-select/ui-select.component';
import { UiSelectOption } from '@components/ui-select/interface/ui-select.interface';
import { UiSliderComponent } from '@components/ui-slider/ui-slider.component';
import { UiTextareaComponent } from '@components/ui-textarea/ui-textarea.component';
import { UiToastService } from '@components/ui-toast/service/ui-toast.service';
import { MODELOS, PERMISOS_BASE, PERMISOS_INFO, PROVEEDORES, TIPOS, modeloPorId, proveedorDe } from '../../const';
import { Agente, Modelo, Permiso, Permisos, TipoTarea } from '../../interfaces';
import { OrquestadorStoreService } from '../../service';

const NUEVO: Agente = {
  id: '', nombre: '', avatar: 'tutor', color: '#4ade80', modeloId: 'auto', respaldoId: 'big-pickle', tipos: ['logica'],
  instrucciones: '', permisos: PERMISOS_BASE, limiteMin: 30, duenoId: 'yo',
};

/** Editor de agente por pasos, con vista previa. */
@Component({
  selector: 'app-agente-editor',
  standalone: true,
  imports: [
    CommonModule, RouterLink, AgentSpriteComponent, UiBadgeComponent, UiInputComponent, UiSelectComponent, UiSliderComponent, UiTextareaComponent,
  ],
  templateUrl: './agente-editor.component.html',
  styleUrls: ['../../styles/vista.css', './agente-editor.component.css'],
})
export class AgenteEditorComponent {
  readonly store = inject(OrquestadorStoreService);
  private readonly router = inject(Router);
  private readonly toast = inject(UiToastService);

  readonly pasos = ['Identidad', 'Modelo', 'Instrucciones', 'Permisos'];
  readonly avatares = ACADEMIC_AVATARS;
  readonly colores = ACADEMIC_COLORS;
  readonly tipos = TIPOS;
  readonly proveedores = PROVEEDORES;
  readonly permisosInfo = PERMISOS_INFO;
  readonly niveles: { id: Permiso; label: string }[] = [
    { id: 'si', label: 'Permitir' },
    { id: 'preguntar', label: 'Preguntar' },
    { id: 'no', label: 'Bloquear' },
  ];

  paso = 0;
  proveedorId = 'claude';
  existe = false;
  agente: Agente = { ...NUEVO };

  constructor() {
    inject(ActivatedRoute).paramMap.subscribe((p) => {
      const guardado = this.store.agentes().find((a) => a.id === p.get('id'));
      this.existe = !!guardado;
      this.agente = structuredClone(guardado ?? NUEVO);
      this.proveedorId = proveedorDe(this.agente.modeloId).id;
      this.paso = 0;
    });
  }

  get modelos(): Modelo[] {
    return MODELOS.filter((m) => m.proveedorId === this.proveedorId && !this.store.apagados().includes(m.id));
  }

  get respaldos(): UiSelectOption[] {
    return MODELOS.filter((m) => m.coste === 0).map((m) => ({ value: m.id, label: m.nombre }));
  }

  get modeloTexto(): string {
    const m = modeloPorId(this.agente.modeloId);
    return m ? `${proveedorDe(m.id).nombre} · ${m.nombre}` : 'Lo elige el Supremo';
  }

  tipoLabel(t: TipoTarea): string {
    return TIPOS.find((x) => x.id === t)?.label ?? t;
  }

  alternarTipo(t: TipoTarea): void {
    const ts = this.agente.tipos;
    this.agente.tipos = ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t];
  }

  ponerPermiso(id: keyof Permisos, valor: Permiso): void {
    this.agente.permisos = { ...this.agente.permisos, [id]: valor };
  }

  guardar(): void {
    const nombre = this.agente.nombre.trim();
    if (!nombre || !this.agente.tipos.length) {
      this.paso = 0;
      this.toast.show('Falta un dato', 'Ponle nombre y elige al menos una especialidad.', 'amber');
      return;
    }
    this.store.guardarAgente({ ...this.agente, nombre, id: this.agente.id || `a${Date.now()}` });
    this.toast.show('Agente guardado', `${nombre} ya está en tu equipo.`);
    this.router.navigate(['/orquestador/agentes']);
  }

  borrar(): void {
    if (!window.confirm(`¿Borrar a ${this.agente.nombre}?`)) return;
    this.store.borrarAgente(this.agente.id);
    this.router.navigate(['/orquestador/agentes']);
  }
}
