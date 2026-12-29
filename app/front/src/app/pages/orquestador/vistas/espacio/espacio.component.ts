import { Component, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AcademicStoreService } from '@core/academic/service/academic-store.service';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiInputComponent } from '@components/ui-input/ui-input.component';
import { UiModalComponent } from '@components/ui-modal/ui-modal.component';
import { UiPixelArenaService } from '@components/ui-pixel-arena/service/ui-pixel-arena.service';
import { UiToggleComponent } from '@components/ui-toggle/ui-toggle.component';
import { CambiosComponent } from '../../components/cambios/cambios.component';
import { ChatEspacioComponent } from '../../components/chat-espacio/chat-espacio.component';
import { Escena3dComponent } from '../../components/escena-3d/escena-3d.component';
import { PanelNodoComponent } from '../../components/panel-nodo/panel-nodo.component';
import { TerminalesComponent } from '../../components/terminales/terminales.component';
import { ESTADO_ESPACIO, MODOS, PERMISOS_BASE, TEMA_ESPACIO, TEMA_LISTAS, TIPOS, claveAgente } from '../../const';
import { Agente, Espacio, ModoGasto, Nodo, Punto, TipoTarea } from '../../interfaces';
import { OrquestadorStoreService } from '../../service';

type Panel = 'agentes' | 'terminales' | 'cambios';

/**
 * Espacio de trabajo. El chat con el Supremo ocupa la pantalla; a su lado se
 * abre, solo cuando hace falta, lo que ocurre: agentes, terminales o cambios.
 */
@Component({
  selector: 'app-espacio',
  standalone: true,
  imports: [
    CommonModule, RouterLink, AgentSpriteComponent, UiButtonComponent, UiInputComponent, UiModalComponent, UiToggleComponent,
    CambiosComponent, ChatEspacioComponent, Escena3dComponent, PanelNodoComponent, TerminalesComponent,
  ],
  templateUrl: './espacio.component.html',
  styleUrls: ['../../styles/vista.css', './espacio.component.css'],
})
export class EspacioComponent implements OnDestroy {
  readonly store = inject(OrquestadorStoreService);
  readonly academic = inject(AcademicStoreService);
  private readonly router = inject(Router);
  private readonly arena = inject(UiPixelArenaService);

  readonly estados = ESTADO_ESPACIO;
  readonly modos = MODOS;
  readonly tipos = TIPOS;
  readonly paneles: { id: Panel; label: string; icon: string }[] = [
    { id: 'agentes', label: 'Agentes', icon: 'pi pi-users' },
    { id: 'terminales', label: 'Terminales', icon: 'pi pi-desktop' },
    { id: 'cambios', label: 'Cambios', icon: 'pi pi-file-edit' },
  ];

  id = '';
  /** Vacío: solo se ve el chat. En pantallas pequeñas el panel lo sustituye. */
  panel: Panel | '' = '';
  ampliado = false;
  canal = 'supremo';
  /** Clave del agente elegido y su tarea abierta. */
  agente = '';
  tareaId = '';
  agregando = false;
  ajustes = false;
  equipoAbierto = false;

  constructor() {
    this.arena.setTheme(TEMA_ESPACIO);
    inject(ActivatedRoute).paramMap.subscribe((p) => {
      this.id = p.get('id') ?? '';
      this.canal = 'supremo';
      this.cerrarPanel();
      if (this.espacio?.estado === 'activa' && !this.estrecha) this.panel = 'agentes';
    });
  }

  ngOnDestroy(): void {
    this.arena.setTheme(TEMA_LISTAS);
  }

  private get estrecha(): boolean {
    return typeof window !== 'undefined' && window.innerWidth <= 900;
  }

  get espacio(): Espacio | undefined {
    return this.store.espacio(this.id);
  }

  tareasDe(e: Espacio): Nodo[] {
    return e.nodos.filter((n) => claveAgente(n) === this.agente);
  }

  tarea(e: Espacio): Nodo | undefined {
    const ns = this.tareasDe(e);
    return ns.find((n) => n.id === this.tareaId) ?? ns.find((n) => n.estado !== 'lista') ?? ns[0];
  }

  porRevisar(e: Espacio): number {
    return e.nodos.filter((n) => n.estado === 'lista' && n.archivos.length && n.revision === 'pendiente').length;
  }

  mostrar(p: Panel): void {
    this.panel = p;
    this.cerrarAgente();
  }

  alternar(p: Panel): void {
    if (this.panel === p) this.cerrarPanel();
    else this.mostrar(p);
  }

  cerrarPanel(): void {
    this.panel = '';
    this.ampliado = false;
    this.cerrarAgente();
  }

  /** Al empezar se abre la escena para ver cómo se reparte el trabajo. */
  empezar(e: Espacio): void {
    this.store.cambiarEstado(e.id, 'activa');
    if (!this.estrecha) this.mostrar('agentes');
  }

  /** Clic en la escena: '' es el fondo. */
  elegir(clave: string): void {
    this.tareaId = '';
    this.agente = clave === 'supremo' ? '' : clave;
    if (clave === 'supremo') this.hablar('supremo');
  }

  abrirTarea(n: Nodo): void {
    this.mostrar('agentes');
    this.agente = claveAgente(n);
    this.tareaId = n.id;
  }

  cerrarAgente(): void {
    this.agente = '';
    this.tareaId = '';
  }

  hablar(canal: string): void {
    this.canal = canal;
    this.ampliado = false;
    if (this.estrecha) this.cerrarPanel();
  }

  mover(e: Espacio, clave: string, pos: Punto): void {
    this.store.editarEspacio(e.id, (x) => ({ ...x, posiciones: { ...x.posiciones, [clave]: pos } }));
  }

  restablecer(e: Espacio, escena: Escena3dComponent): void {
    this.store.editarEspacio(e.id, (x) => ({ ...x, posiciones: {} }));
    // La escena recibe las posiciones nuevas en el siguiente ciclo.
    setTimeout(() => escena.restablecer());
  }

  agregar(e: Espacio, tipo: TipoTarea, agente?: Agente): void {
    this.store.agregarNodo(e.id, tipo, agente);
    this.agregando = false;
  }

  renombrar(e: Espacio, nombre: string): void {
    if (nombre.trim()) this.store.editarEspacio(e.id, (x) => ({ ...x, nombre }));
  }

  cambiarModo(e: Espacio, modo: ModoGasto): void {
    if (e.estado === 'borrador') this.store.replanear(e.id, modo);
    else this.store.editarEspacio(e.id, (x) => ({ ...x, modo }));
  }

  compartir(e: Espacio, compartida: boolean): void {
    this.store.editarEspacio(e.id, (x) => ({ ...x, compartida }));
  }

  borrar(e: Espacio): void {
    if (!window.confirm(`¿Borrar el espacio «${e.nombre}»?`)) return;
    this.router.navigate(['/orquestador']).then(() => this.store.borrarEspacio(e.id));
  }

  /** Guarda en el equipo el agente que generó el Supremo y abre su editor. */
  guardarAgente(e: Espacio, n: Nodo): void {
    const id = n.agenteId || `a${Date.now()}`;
    if (!n.agenteId) {
      this.store.guardarAgente({
        id, nombre: n.agenteNombre, avatar: n.avatar, color: n.color, modeloId: n.modeloId, respaldoId: 'big-pickle', tipos: [n.tipo],
        instrucciones: n.instrucciones, permisos: { ...PERMISOS_BASE }, limiteMin: 30, duenoId: 'yo',
      });
      this.store.adoptarAgente(e.id, claveAgente(n), id);
    }
    this.router.navigate(['/orquestador/agentes', id]);
  }

  // ==================== EQUIPO DEL ESPACIO ====================
  enEquipo(e: Espacio, agenteId: string): boolean {
    return e.equipo.length === 0 || e.equipo.includes(agenteId);
  }

  tareasDeAgente(e: Espacio, agenteId: string): Nodo[] {
    return e.nodos.filter((n) => n.agenteId === agenteId);
  }

  trabajandoDeAgente(e: Espacio, agenteId: string): boolean {
    return this.tareasDeAgente(e, agenteId).some((n) => n.estado === 'trabajando');
  }

  esUltimoEnEquipo(e: Espacio, agenteId: string): boolean {
    return e.equipo.length === 1 && e.equipo[0] === agenteId;
  }

  alternarEquipoAuto(e: Espacio, auto: boolean): void {
    if (auto) {
      this.store.editarEspacio(e.id, (x) => ({ ...x, equipo: [] }));
      return;
    }
    const usados = [...new Set(e.nodos.map((n) => n.agenteId).filter(Boolean))];
    const todos = this.store.agentes().map((a) => a.id);
    const inicial = usados.length ? usados : todos;
    this.store.editarEspacio(e.id, (x) => ({ ...x, equipo: inicial }));
  }

  alternarAgenteEnEquipo(e: Espacio, agente: Agente): void {
    const todos = this.store.agentes().map((a) => a.id);
    const base = e.equipo.length ? [...e.equipo] : [...todos];
    const activo = base.includes(agente.id);

    if (activo) {
      if (base.length <= 1) return;
      if (this.trabajandoDeAgente(e, agente.id)) {
        const ok = window.confirm(
          `${agente.nombre} tiene una tarea en marcha. Si lo sacas del equipo, no recibirá tareas nuevas. ¿Continuar?`,
        );
        if (!ok) return;
      }
      const next = base.filter((id) => id !== agente.id);
      this.store.editarEspacio(e.id, (x) => ({ ...x, equipo: next }));
    } else {
      this.store.editarEspacio(e.id, (x) => ({ ...x, equipo: [...base, agente.id] }));
    }
  }

  abrirEquipoDesdeAjustes(): void {
    this.ajustes = false;
    this.equipoAbierto = true;
  }
}
