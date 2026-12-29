import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { AGENTES_BASE, ESPACIOS_EJEMPLO, MIEMBROS_BASE, ORQ_STORAGE_KEY, ORQ_STORAGE_VIEJO, PLANTILLAS, SUPREMO_MODELO, claveAgente, modeloPorId } from '../const';
import { Agente, EstadoEspacio, EstadoOrquestador, Mensaje, Miembro, Espacio, ModoGasto, Nodo, NuevoEspacio, TipoTarea } from '../interfaces';
import { PlanificadorService } from './planificador.service';

const TICK_MS = 500;
/** Avisos que antes llenaban el chat; ahora el plan y el paso siguiente ya lo dicen. */
const AVISO_VIEJO = /, encárgate de «|es una acción delicada\. ¿|Espero a que acepte\.$|^Seguimos donde lo dejamos\.$/;

/**
 * Estado del orquestador, guardado en este navegador.
 * SIMULADO: avanza las tareas con un temporizador; ningún agente real trabaja.
 */
@Injectable({ providedIn: 'root' })
export class OrquestadorStoreService {
  private readonly plan = inject(PlanificadorService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly state = signal<EstadoOrquestador>(this.cargar());
  /** Ventana de descarga del puente, accesible desde cualquier vista. */
  readonly puenteAbierto = signal(false);
  private timer?: ReturnType<typeof setInterval>;

  readonly espacios = computed(() => this.state().espacios);
  readonly agentes = computed(() => this.state().agentes);
  readonly apagados = computed(() => this.state().modelosApagados);
  readonly miembros = computed(() => this.state().miembros);
  readonly repo = computed(() => this.state().repo);
  readonly activas = computed(() => this.espacios().filter((m) => m.estado === 'activa').length);

  espacio(id: string): Espacio | undefined {
    return this.espacios().find((m) => m.id === id);
  }

  avance(m: Espacio): number {
    return m.nodos.length ? Math.round(m.nodos.reduce((s, n) => s + n.progreso, 0) / m.nodos.length) : 0;
  }

  /** Cosas que esperan a una persona. */
  pendientes(m: Espacio): Nodo[] {
    return m.nodos.filter((n) => n.estado === 'aprobacion' || n.estado === 'invitacion');
  }

  duenoNombre(id: string): string {
    return this.miembros().find((x) => x.id === id)?.nombre ?? 'Tú';
  }

  // ==================== ESPACIOS ====================
  crearEspacio(datos: NuevoEspacio): string {
    const id = `e${Date.now()}`;
    const espacio = this.nuevoEspacio(id, datos, new Date().toISOString(), this.agentes(), this.apagados());
    this.patch({ espacios: [espacio, ...this.espacios()] });
    return id;
  }

  borrarEspacio(id: string): void {
    this.patch({ espacios: this.espacios().filter((m) => m.id !== id) });
  }

  cambiarEstado(id: string, estado: EstadoEspacio): void {
    const textos: Partial<Record<EstadoEspacio, string>> = {
      activa: 'Empiezo a repartir el trabajo. Cada agente usa su propia rama.',
      pausada: 'Trabajo en pausa.',
      detenida: 'Trabajo detenido. Las ramas se conservan.',
    };
    this.editarEspacio(id, (m) => {
      const sigue = estado === 'activa' && m.estado !== 'borrador';
      return sigue ? { ...m, estado } : this.decir({ ...m, estado }, 'supremo', textos[estado] ?? '');
    });
    this.arrancar();
  }

  /** Rehace el plan con otro modo de gasto. Solo tiene sentido en borrador. */
  replanear(id: string, modo: ModoGasto): void {
    this.editarEspacio(id, (m) => this.conPlan({ ...m, modo, mensajes: [] }, this.agentes(), this.apagados()));
  }

  editarEspacio(id: string, fn: (m: Espacio) => Espacio): void {
    this.patch({ espacios: this.espacios().map((m) => (m.id === id ? fn(m) : m)) });
  }

  // ==================== TAREAS ====================
  editarNodo(espacioId: string, nodoId: string, cambio: Partial<Nodo>): void {
    this.editarEspacio(espacioId, (m) => ({ ...m, nodos: m.nodos.map((n) => (n.id === nodoId ? { ...n, ...cambio } : n)) }));
  }

  cambiarModelo(espacioId: string, nodo: Nodo, modeloId: string): void {
    this.editarNodo(espacioId, nodo.id, { modeloId, motivo: 'Elegido por ti' });
  }

  agregarNodo(espacioId: string, tipo: TipoTarea, agente?: Agente): string {
    const id = `n${Date.now()}`;
    this.editarEspacio(espacioId, (m) => {
      const nodo = this.plan.nodoSuelto(tipo, id, m.modo, this.apagados(), agente);
      const base = m.nodos.find((n) => !n.dependeDe.length);
      nodo.dependeDe = base ? [base.id] : [];
      const ampliado = this.reabrir({ ...m, nodos: [...m.nodos, nodo] });
      return this.decir(ampliado, 'supremo', `Añadí a ${nodo.agenteNombre} al equipo.`, undefined, [id]);
    });
    this.arrancar();
    return id;
  }

  /** Enlaza al agente guardado las tareas, los mensajes y el sitio del que se generó. */
  adoptarAgente(espacioId: string, clave: string, agenteId: string): void {
    this.editarEspacio(espacioId, (m) => {
      const { [clave]: pos, ...posiciones } = m.posiciones;
      return {
        ...m,
        nodos: m.nodos.map((n) => (claveAgente(n) === clave ? { ...n, agenteId } : n)),
        mensajes: m.mensajes.map((x) => (x.canal === clave ? { ...x, canal: agenteId } : x)),
        posiciones: pos ? { ...posiciones, [agenteId]: pos } : posiciones,
      };
    });
  }

  quitarNodo(espacioId: string, nodoId: string): void {
    this.editarEspacio(espacioId, (m) => ({
      ...m,
      nodos: m.nodos.filter((n) => n.id !== nodoId).map((n) => ({ ...n, dependeDe: n.dependeDe.filter((d) => d !== nodoId) })),
    }));
  }

  /** Conecta o desconecta. Devuelve false si crearía un ciclo. */
  conectar(espacioId: string, desde: string, hasta: string): boolean {
    const m = this.espacio(espacioId);
    const destino = m?.nodos.find((n) => n.id === hasta);
    if (!m || !destino || desde === hasta) return false;
    if (destino.dependeDe.includes(desde)) {
      this.editarNodo(espacioId, hasta, { dependeDe: destino.dependeDe.filter((d) => d !== desde) });
      return true;
    }
    const alcanza = (id: string): boolean => {
      const n = m.nodos.find((x) => x.id === id);
      return !!n && (n.id === hasta || n.dependeDe.some(alcanza));
    };
    if (alcanza(desde)) return false;
    this.editarNodo(espacioId, hasta, { dependeDe: [...destino.dependeDe, desde] });
    return true;
  }

  /** Aprueba una acción delicada o simula que el invitado acepta. */
  autorizar(espacioId: string, nodo: Nodo): void {
    const m = this.espacio(espacioId);
    if (!m) return;
    const aceptada: Partial<Nodo> = { estado: 'trabajando', log: [...nodo.log, this.abrirRama(m, nodo)] };
    this.editarNodo(espacioId, nodo.id, nodo.estado === 'aprobacion' ? { delicada: false, estado: 'cola' } : aceptada);
    this.arrancar();
  }

  pedirCambios(espacioId: string, nodoId: string, nota: string): void {
    this.editarEspacio(espacioId, (m) => {
      const nodos = m.nodos.map((n) =>
        n.id === nodoId ? { ...n, estado: 'cola' as const, progreso: 0, revision: 'pendiente' as const, log: [...n.log, `Cambios pedidos: ${nota}`] } : n,
      );
      return this.reabrir({ ...m, nodos });
    });
    this.arrancar();
  }

  /** Lo que se pide al Supremo se convierte en tareas nuevas. */
  escribir(espacioId: string, canal: string, texto: string): void {
    this.editarEspacio(espacioId, (previo) => {
      const m = this.anotar(previo, { canal, mio: true, autor: 'Tú', modelo: '', texto });
      if (canal !== 'supremo') {
        const nodo = m.nodos.find((n) => claveAgente(n) === canal);
        return this.decir(m, canal, 'Respuesta simulada: todavía no hay un agente conectado.', nodo);
      }
      if (/\?|c[oó]mo va|estado|avance/i.test(texto)) {
        const listas = m.nodos.filter((n) => n.estado === 'lista').length;
        const faltan = this.pendientes(m).length;
        return this.decir(m, 'supremo', `Van ${listas} de ${m.nodos.length} tareas (${this.avance(m)}%).${faltan ? ` Esperan tu respuesta: ${faltan}.` : ''}`);
      }
      const ultimo = Math.max(0, ...m.nodos.map((n) => Number(n.id.slice(1)) || 0));
      const nuevos = this.plan.planear(texto, m.modo, this.equipoDe(m, this.agentes()), this.apagados(), ultimo || 1);
      if (nuevos.length === 1) nuevos[0].titulo = texto.length > 60 ? `${texto.slice(0, 57)}...` : texto;
      const ampliado = this.reabrir({ ...m, nodos: [...m.nodos, ...nuevos] });
      const frase = nuevos.length === 1 ? 'Añado una tarea' : `Lo divido en ${nuevos.length} tareas`;
      return this.decir(ampliado, 'supremo', `${frase}.`, undefined, nuevos.map((n) => n.id));
    });
    this.arrancar();
  }

  // ==================== AGENTES, MODELOS Y EQUIPO ====================
  guardarAgente(a: Agente): void {
    const existe = this.agentes().some((x) => x.id === a.id);
    this.patch({ agentes: existe ? this.agentes().map((x) => (x.id === a.id ? a : x)) : [...this.agentes(), a] });
  }

  borrarAgente(id: string): void {
    this.patch({ agentes: this.agentes().filter((a) => a.id !== id) });
  }

  alternarModelo(id: string): void {
    const off = this.apagados();
    this.patch({ modelosApagados: off.includes(id) ? off.filter((x) => x !== id) : [...off, id] });
  }

  guardarMiembros(miembros: Miembro[]): void {
    this.patch({ miembros });
  }

  guardarRepo(repo: string): void {
    this.patch({ repo });
  }

  // ==================== SIMULACIÓN ====================
  private arrancar(): void {
    if (this.timer || !this.isBrowser || !this.activas()) return;
    this.timer = setInterval(() => {
      if (!this.activas()) {
        clearInterval(this.timer);
        this.timer = undefined;
        return;
      }
      this.patch({ espacios: this.espacios().map((m) => (m.estado === 'activa' ? this.avanzar(m) : m)) });
    }, TICK_MS);
  }

  private avanzar(previa: Espacio): Espacio {
    let m: Espacio = { ...previa, nodos: previa.nodos.map((n) => ({ ...n })) };

    for (const n of m.nodos.filter((x) => x.estado === 'trabajando')) {
      const pasos = PLANTILLAS.find((p) => p.tipo === n.tipo)?.log ?? [];
      const antes = Math.floor((n.progreso / 100) * pasos.length);
      n.progreso = Math.min(100, n.progreso + 5 + (3 - (modeloPorId(n.modeloId)?.coste ?? 0)));
      const ahora = Math.floor((n.progreso / 100) * pasos.length);
      if (ahora > antes) n.log = [...n.log, ...pasos.slice(antes, ahora)];
      if (n.progreso >= 100) {
        n.estado = 'lista';
        n.log = [...n.log, '✓ Terminado'];
        m = this.decir(m, claveAgente(n), `Terminé «${n.titulo}». Los cambios están en ${this.rama(m, n)}.`, n);
      }
    }

    const enMarcha = (): Nodo[] => m.nodos.filter((x) => ['trabajando', 'invitacion', 'aprobacion'].includes(x.estado));
    for (const n of m.nodos.filter((x) => x.estado === 'cola' || x.estado === 'espera')) {
      const falta = m.nodos.find((x) => n.dependeDe.includes(x.id) && x.estado !== 'lista');
      const choque = enMarcha().find((x) => x.archivos.some((f) => n.archivos.includes(f)));
      if (falta || choque) {
        n.estado = 'espera';
        n.espera = falta ? `Espera a ${falta.agenteNombre}` : `Archivo en uso por ${choque?.agenteNombre}`;
        continue;
      }
      n.espera = '';
      if (n.delicada) {
        n.estado = 'aprobacion';
      } else if (n.duenoId !== 'yo') {
        n.estado = 'invitacion';
      } else {
        n.estado = 'trabajando';
        n.log = [...n.log, this.abrirRama(m, n)];
        m = this.decir(m, claveAgente(n), `Recibido. Empiezo «${n.titulo}».`, n);
      }
    }

    if (m.nodos.length && m.nodos.every((n) => n.estado === 'lista')) {
      m = this.decir({ ...m, estado: 'lista' }, 'supremo', 'Todo listo. Revisa los cambios antes de unir las ramas, o pídeme algo más.');
    }
    return m;
  }

  rama(m: Espacio, n: Nodo): string {
    return `${m.rama}/${n.tipo}-${n.id}`;
  }

  private abrirRama(m: Espacio, n: Nodo): string {
    return `$ git worktree add ../wt/${n.id} -b ${this.rama(m, n)}`;
  }

  private reabrir(m: Espacio): Espacio {
    return m.estado === 'lista' ? { ...m, estado: 'activa', unida: false } : m;
  }

  private anotar(m: Espacio, msg: Omit<Mensaje, 'id'>): Espacio {
    return { ...m, mensajes: [...m.mensajes, { ...msg, id: m.mensajes.length + 1 }] };
  }

  private decir(m: Espacio, canal: string, texto: string, n?: Nodo, tareas?: string[]): Espacio {
    return this.anotar(m, {
      canal, mio: false, texto, tareas,
      autor: n?.agenteNombre ?? 'Supremo',
      modelo: n ? (modeloPorId(n.modeloId)?.nombre ?? '') : SUPREMO_MODELO,
    });
  }

  private equipoDe(m: Espacio, agentes: Agente[]): Agente[] {
    return m.equipo.length ? agentes.filter((a) => m.equipo.includes(a.id)) : agentes;
  }

  /** Abre la conversación: el objetivo y el plan que propone el Supremo. */
  private conPlan(m: Espacio, agentes: Agente[], apagados: string[]): Espacio {
    const nodos = this.plan.planear(m.objetivo, m.modo, this.equipoDe(m, agentes), apagados);
    const pedido = this.anotar({ ...m, nodos }, { canal: 'supremo', mio: true, autor: 'Tú', modelo: '', texto: m.objetivo });
    return this.decir(pedido, 'supremo', `Lo dividí en ${nodos.length} tareas. Puedes abrir el plan y tocar una para cambiar su modelo o sus instrucciones.`, undefined, nodos.map((n) => n.id));
  }

  private nuevoEspacio(id: string, d: NuevoEspacio, creada: string, agentes: Agente[], apagados: string[]): Espacio {
    const slug = d.nombre.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 3).join('-');
    const base: Espacio = {
      ...d, id, creada, estado: 'borrador', rama: `espacio/${slug || id}`, unida: false, compartida: false, posiciones: {}, nodos: [], mensajes: [],
    };
    return this.conPlan(base, agentes, apagados);
  }

  // ==================== PERSISTENCIA ====================
  private patch(cambio: Partial<EstadoOrquestador>): void {
    this.state.update((s) => ({ ...s, ...cambio }));
    if (!this.isBrowser) return;
    try {
      localStorage.setItem(ORQ_STORAGE_KEY, JSON.stringify(this.state()));
    } catch {
      // Sin espacio o bloqueado: sigue funcionando en memoria.
    }
  }

  private cargar(): EstadoOrquestador {
    if (this.isBrowser) {
      try {
        const raw = localStorage.getItem(ORQ_STORAGE_KEY);
        if (raw) {
          const s = JSON.parse(raw) as EstadoOrquestador;
          // Al recargar no queda nada corriendo.
          return { ...s, espacios: s.espacios.map((m) => ({ ...m, estado: m.estado === 'activa' ? ('pausada' as const) : m.estado, mensajes: m.mensajes.filter((x) => !AVISO_VIEJO.test(x.texto)) })) };
        }
        const viejo = localStorage.getItem(ORQ_STORAGE_VIEJO);
        if (viejo) return this.convertir(JSON.parse(viejo));
      } catch {
        // Datos dañados: se empieza de cero.
      }
    }
    return { espacios: this.ejemplos(), agentes: AGENTES_BASE, modelosApagados: [], miembros: MIEMBROS_BASE, repo: '' };
  }

  /** Pasa las misiones de la versión anterior a espacios de trabajo. */
  private convertir(v: Omit<EstadoOrquestador, 'espacios'> & { misiones: { id: string; titulo: string; creada: string; modo: ModoGasto }[] }): EstadoOrquestador {
    const { misiones, ...resto } = v;
    const propias = misiones.filter((m) => !m.titulo.startsWith('Ejemplo:'));
    const espacios = propias.map((m) =>
      this.nuevoEspacio(m.id, { nombre: m.titulo, objetivo: m.titulo, modo: m.modo, color: '#4ade80', proyecto: '', equipo: [] }, m.creada, v.agentes, v.modelosApagados),
    );
    return { ...resto, espacios: [...espacios, ...this.ejemplos()] };
  }

  /** Espacios de ejemplo para la primera visita. */
  private ejemplos(): Espacio[] {
    return ESPACIOS_EJEMPLO.map(({ estado, creada, ...datos }, i) => {
      const m = this.nuevoEspacio(`ej${i + 1}`, datos, creada, AGENTES_BASE, []);
      const hechos = estado === 'lista' ? m.nodos.length : estado === 'detenida' ? 2 : 0;
      const nodos = m.nodos.map((n, j) =>
        j < hechos
          ? { ...n, estado: 'lista' as const, progreso: 100, delicada: false, log: [...(PLANTILLAS.find((p) => p.tipo === n.tipo)?.log ?? []), '✓ Terminado'] }
          : n,
      );
      return { ...m, estado, nodos };
    });
  }
}
