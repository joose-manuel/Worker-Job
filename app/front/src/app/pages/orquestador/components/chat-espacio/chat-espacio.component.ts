import { AfterViewChecked, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AcademicStoreService } from '@core/academic/service/academic-store.service';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiComposerComponent } from '@components/ui-composer/ui-composer.component';
import { UiPixelArenaService } from '@components/ui-pixel-arena/service/ui-pixel-arena.service';
import { claveAgente } from '../../const';
import { Espacio, Mensaje, Nodo } from '../../interfaces';
import { OrquestadorStoreService } from '../../service';
import { PlanTareasComponent } from '../plan-tareas/plan-tareas.component';
import { SupremoSpriteComponent } from '../supremo-sprite/supremo-sprite.component';

/** Ritmo de escritura del chat principal, con una pausa antes para que se vean los píxeles. */
const LETRA_MS = 22;
const LETRAS = 3;
const PENSAR_MS = 900;
const VOLVER_MS = 280;

interface Paso {
  texto: string;
  boton: string;
  pide?: boolean;
  accion: () => void;
}

/** Conversación principal, con el mismo comportamiento que «Nueva conversación». */
@Component({
  selector: 'app-chat-espacio',
  standalone: true,
  imports: [CommonModule, AgentSpriteComponent, UiButtonComponent, UiComposerComponent, PlanTareasComponent, SupremoSpriteComponent],
  templateUrl: './chat-espacio.component.html',
  styleUrl: './chat-espacio.component.css',
})
export class ChatEspacioComponent implements OnChanges, AfterViewChecked, OnDestroy {
  @Input({ required: true }) espacio!: Espacio;
  @Input() canal = 'supremo';
  /** Los cambios ya están abiertos: no hace falta pedir que se revisen. */
  @Input() revisando = false;
  @Output() canalChange = new EventEmitter<string>();
  @Output() abrirTarea = new EventEmitter<Nodo>();
  @Output() empezar = new EventEmitter<void>();
  @Output() revisar = new EventEmitter<void>();
  @ViewChild('feed') feed?: ElementRef<HTMLDivElement>;
  @ViewChild(UiComposerComponent) cuadro?: UiComposerComponent;

  readonly store = inject(OrquestadorStoreService);
  private readonly arena = inject(UiPixelArenaService);
  private readonly academic = inject(AcademicStoreService);

  /** Mensaje que se está escribiendo. */
  enCurso?: { id: number; letras: number };
  respondiendo = false;
  private timer?: ReturnType<typeof setTimeout>;
  private conversacion = '';
  private ultimo = 0;
  private visto = '';
  private devolverFoco = false;

  get mensajes(): Mensaje[] {
    const tope = this.enCurso?.id ?? Infinity;
    return this.delCanal.filter((m) => m.id <= tope);
  }

  get actual(): Nodo | undefined {
    return this.espacio.nodos.find((n) => claveAgente(n) === this.canal);
  }

  get color(): string {
    return this.actual?.color ?? '#4ade80';
  }

  /** Lo único que se le pide a la persona en cada momento. */
  get paso(): Paso | undefined {
    if (this.canal !== 'supremo') return undefined;
    const e = this.espacio;
    const [n, ...otras] = this.store.pendientes(e);
    if (e.estado === 'borrador') {
      return e.nodos.length ? { texto: 'El plan está listo.', boton: 'Empezar', accion: () => this.empezar.emit() } : undefined;
    }
    if (e.estado === 'pausada' || e.estado === 'detenida') {
      return { texto: 'El trabajo está parado.', boton: 'Reanudar', accion: () => this.empezar.emit() };
    }
    if (n) {
      const mas = otras.length ? ` Hay ${otras.length} más.` : '';
      const accion = () => this.store.autorizar(e.id, n);
      return n.estado === 'aprobacion'
        ? { texto: `¿Apruebas «${n.titulo}»?${mas}`, boton: 'Aprobar', pide: true, accion }
        : { texto: `«${n.titulo}» espera a ${this.store.duenoNombre(n.duenoId)}.${mas}`, boton: 'Simular que acepta', pide: true, accion };
    }
    const porRevisar = e.nodos.some((x) => x.estado === 'lista' && x.archivos.length && x.revision === 'pendiente');
    if (e.estado === 'lista' && porRevisar && !this.revisando) return { texto: 'Hay cambios por revisar.', boton: 'Revisar', accion: () => this.revisar.emit() };
    return undefined;
  }

  ngOnChanges(): void {
    const conversacion = `${this.espacio.id}:${this.canal}`;
    const fin = this.delCanal.at(-1)?.id ?? 0;
    if (conversacion !== this.conversacion || fin < this.ultimo) {
      const primera = !this.conversacion;
      this.conversacion = conversacion;
      this.parar();
      this.ultimo = fin;
      // Un espacio recién creado se abre viendo cómo responde el Supremo.
      if (primera && this.espacio.estado === 'borrador' && Date.now() - Date.parse(this.espacio.creada) < 5000) this.ultimo = 0;
    }
    if (!this.respondiendo) this.siguiente();
  }

  ngOnDestroy(): void {
    this.parar();
  }

  enviar(texto: string): void {
    this.devolverFoco = window.innerWidth > 900;
    this.store.escribir(this.espacio.id, this.canal, texto);
  }

  texto(m: Mensaje): string {
    return m.id === this.enCurso?.id ? m.texto.slice(0, this.enCurso.letras) : m.texto;
  }

  tareas(m: Mensaje): Nodo[] {
    return this.espacio.nodos.filter((n) => m.tareas?.includes(n.id));
  }

  trackMsg(_i: number, m: Mensaje): number {
    return m.id;
  }

  /** Baja al último mensaje al llegar uno nuevo, al escribirse o al cambiar de conversación. */
  ngAfterViewChecked(): void {
    const el = this.feed?.nativeElement;
    const clave = `${this.canal}:${this.mensajes.length}:${this.enCurso?.letras ?? 'fin'}`;
    // Oculto en móvil no se puede desplazar: se hará al volver a mostrarse.
    if (!el?.clientHeight || clave === this.visto) return;
    this.visto = clave;
    el.scrollTop = el.scrollHeight;
  }

  private get delCanal(): Mensaje[] {
    return this.espacio.mensajes.filter((m) => m.canal === this.canal);
  }

  /** Escribe la próxima respuesta pendiente; si no queda ninguna, devuelve el cuadro. */
  private siguiente(): void {
    const m = this.delCanal.find((x) => x.id > this.ultimo && !x.mio);
    if (!m || !this.academic.settings().animationsEnabled) {
      this.ultimo = this.delCanal.at(-1)?.id ?? 0;
      this.enCurso = undefined;
      if (this.respondiendo) this.timer = setTimeout(() => this.terminar(), VOLVER_MS);
      return;
    }
    this.ultimo = m.id;
    this.enCurso = { id: m.id, letras: 0 };
    this.respondiendo = true;
    this.arena.setGlobalSurge(true);
    this.timer = setTimeout(() => this.escribir(m.texto.length), PENSAR_MS);
  }

  private escribir(total: number): void {
    if (!this.enCurso) return;
    this.enCurso.letras += LETRAS;
    if (this.enCurso.letras >= total) this.siguiente();
    else this.timer = setTimeout(() => this.escribir(total), LETRA_MS);
  }

  private terminar(): void {
    this.parar();
    // Pudo llegar otro mensaje durante la pausa.
    this.siguiente();
    if (this.respondiendo || !this.devolverFoco) return;
    this.devolverFoco = false;
    setTimeout(() => this.cuadro?.campo.nativeElement.focus());
  }

  private parar(): void {
    clearTimeout(this.timer);
    this.enCurso = undefined;
    this.respondiendo = false;
    this.arena.setGlobalSurge(false);
  }
}
