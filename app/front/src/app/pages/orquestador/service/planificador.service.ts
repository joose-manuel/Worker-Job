import { Injectable } from '@angular/core';
import { MODELOS, PISTAS_ENCARGO, PLANTILLAS, PlantillaNodo, TIPOS, modeloPorId, proveedorDe } from '../const';
import { Agente, ModoGasto, Modelo, Nodo, TipoTarea } from '../interfaces';

/**
 * Reglas del Supremo: qué tareas salen de una misión y qué modelo hace cada una.
 * SIMULADO: las tareas se deducen por palabras clave, no por un modelo de IA.
 */
@Injectable({ providedIn: 'root' })
export class PlanificadorService {
  /** `desde` > 0 cuando se amplía un espacio que ya tiene tareas. */
  planear(texto: string, modo: ModoGasto, agentes: Agente[], apagados: string[], desde = 0): Nodo[] {
    const elegidas = desde ? this.detectar(texto) : PLANTILLAS.filter((p) => !p.pistas || p.pistas.test(texto));
    const uso = new Map<string, number>();
    const nodos: Nodo[] = [];
    for (const p of elegidas) {
      const guardado = agentes.find((a) => a.tipos.includes(p.tipo));
      const evitar = p.tipo === 'revision' ? nodos.find((n) => n.tipo === 'logica')?.modeloId : undefined;
      nodos.push(this.crearNodo(p, `n${desde + nodos.length + 1}`, modo, apagados, uso, guardado, evitar));
    }
    const presentes = new Map(nodos.map((n) => [n.tipo, n.id]));
    nodos.forEach((n, i) => {
      n.dependeDe = elegidas[i].dependeDe.map((t) => presentes.get(t)).filter((id): id is string => !!id);
    });
    return nodos;
  }

  /** En un encargo posterior solo entran las tareas que se mencionan. */
  private detectar(texto: string): PlantillaNodo[] {
    const halladas = PLANTILLAS.filter((p) => PISTAS_ENCARGO[p.tipo].test(texto));
    return halladas.length ? halladas : PLANTILLAS.filter((p) => p.tipo === 'logica');
  }

  nodoSuelto(tipo: TipoTarea, id: string, modo: ModoGasto, apagados: string[], agente?: Agente): Nodo {
    const p = PLANTILLAS.find((x) => x.tipo === tipo) ?? PLANTILLAS[0];
    return this.crearNodo(p, id, modo, apagados, new Map(), agente);
  }

  elegirModelo(tipo: TipoTarea, modo: ModoGasto, apagados: string[], uso = new Map<string, number>(), evitar?: string): Modelo {
    let opciones = MODELOS.filter((m) => !apagados.includes(m.id) && m.id !== evitar);
    if (!opciones.length) opciones = MODELOS;
    if (modo === 'ahorro') {
      const bastan = opciones.filter((m) => m.fortalezas[tipo] >= 7);
      if (bastan.length) opciones = bastan;
    }
    const nota = (m: Modelo): number => {
      // Repartir entre proveedores para aprovechar todos los planes.
      const reparto = (uso.get(m.proveedorId) ?? 0) * 0.7;
      const peso = modo === 'ahorro' ? 10 : modo === 'maximo' ? 0 : 0.9;
      return m.fortalezas[tipo] - m.coste * peso - reparto;
    };
    const mejor = opciones.reduce((a, b) => (nota(b) > nota(a) ? b : a));
    uso.set(mejor.proveedorId, (uso.get(mejor.proveedorId) ?? 0) + 1);
    return mejor;
  }

  motivo(modelo: Modelo, tipo: TipoTarea): string {
    const label = TIPOS.find((t) => t.id === tipo)?.label ?? tipo;
    return `${label} ${modelo.fortalezas[tipo]}/10 · ${modelo.coste ? 'coste ' + '$'.repeat(modelo.coste) : 'gratis'}`;
  }

  private crearNodo(
    p: PlantillaNodo, id: string, modo: ModoGasto, apagados: string[], uso: Map<string, number>, agente?: Agente, evitar?: string,
  ): Nodo {
    const fijo = agente && agente.modeloId !== 'auto' && !apagados.includes(agente.modeloId) ? modeloPorId(agente.modeloId) : undefined;
    const modelo = fijo ?? this.elegirModelo(p.tipo, modo, apagados, uso, evitar);
    if (fijo) uso.set(fijo.proveedorId, (uso.get(fijo.proveedorId) ?? 0) + 1);
    return {
      id,
      titulo: p.titulo,
      tipo: p.tipo,
      agenteNombre: agente?.nombre ?? p.agente,
      avatar: agente?.avatar ?? p.avatar,
      color: agente?.color ?? proveedorDe(modelo.id).color,
      agenteId: agente?.id ?? '',
      duenoId: agente?.duenoId ?? 'yo',
      modeloId: modelo.id,
      motivo: fijo ? `Fijado en el agente ${agente?.nombre}` : this.motivo(modelo, p.tipo),
      instrucciones: agente?.instrucciones || p.instrucciones,
      dependeDe: [],
      archivos: [...p.archivos],
      tokens: p.tokens,
      delicada: !!p.delicada,
      estado: 'cola',
      espera: '',
      progreso: 0,
      log: [],
      revision: 'pendiente',
    };
  }
}
