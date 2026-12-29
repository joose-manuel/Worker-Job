import { AcademicAvatarId } from '@core/academic/interfaces/academic.interfaces';

export type TipoTarea = 'arquitectura' | 'interfaz' | 'logica' | 'datos' | 'pruebas' | 'docs' | 'revision';
export type ModoGasto = 'ahorro' | 'equilibrado' | 'maximo';
export type EstadoNodo = 'cola' | 'espera' | 'aprobacion' | 'invitacion' | 'trabajando' | 'lista';
export type EstadoEspacio = 'borrador' | 'activa' | 'pausada' | 'lista' | 'detenida';
export type Permiso = 'si' | 'preguntar' | 'no';
export type Revision = 'pendiente' | 'aprobado';

export interface Proveedor {
  id: string;
  nombre: string;
  color: string;
  avatar: AcademicAvatarId;
  comando: string;
  conexion: string;
  descripcion: string;
  fuente: string;
}

export interface Modelo {
  id: string;
  nombre: string;
  proveedorId: string;
  /** Nivel de gasto relativo: 0 gratis o local, 3 el más alto. */
  coste: 0 | 1 | 2 | 3;
  ideal: string;
  fortalezas: Record<TipoTarea, number>;
}

export interface Permisos {
  leer: Permiso;
  escribir: Permiso;
  terminal: Permiso;
  git: Permiso;
  internet: Permiso;
}

/** Agente reutilizable del equipo. */
export interface Agente {
  id: string;
  nombre: string;
  avatar: AcademicAvatarId;
  color: string;
  /** Id de modelo, o 'auto' para que decida el Supremo. */
  modeloId: string;
  respaldoId: string;
  tipos: TipoTarea[];
  instrucciones: string;
  permisos: Permisos;
  limiteMin: number;
  /** Id del miembro dueño. Sus tareas esperan a que él acepte. */
  duenoId: string;
}

export interface Punto {
  x: number;
  y: number;
  z: number;
}

/** Una tarea delegada, con el agente que la hace. */
export interface Nodo {
  id: string;
  titulo: string;
  tipo: TipoTarea;
  agenteNombre: string;
  avatar: AcademicAvatarId;
  color: string;
  /** Agente guardado del que sale; vacío si lo generó el Supremo. */
  agenteId: string;
  duenoId: string;
  modeloId: string;
  motivo: string;
  instrucciones: string;
  dependeDe: string[];
  archivos: string[];
  tokens: number;
  delicada: boolean;
  estado: EstadoNodo;
  espera: string;
  progreso: number;
  log: string[];
  revision: Revision;
}

export interface Mensaje {
  id: number;
  /** 'supremo' o clave del agente (ver `claveAgente`). */
  canal: string;
  mio: boolean;
  autor: string;
  modelo: string;
  texto: string;
  /** Tareas que se muestran como tarjetas dentro del mensaje. */
  tareas?: string[];
}

/** Espacio de trabajo: un proyecto, su equipo y su conversación con el Supremo. */
export interface Espacio {
  id: string;
  nombre: string;
  objetivo: string;
  color: string;
  /** Carpeta o repositorio donde trabajarán los agentes. */
  proyecto: string;
  /** Agentes elegidos. Vacío = el Supremo decide. */
  equipo: string[];
  /** Sitio de cada agente en la escena, si el usuario lo movió. */
  posiciones: Record<string, Punto>;
  estado: EstadoEspacio;
  modo: ModoGasto;
  creada: string;
  rama: string;
  unida: boolean;
  compartida: boolean;
  nodos: Nodo[];
  mensajes: Mensaje[];
}

export type NuevoEspacio = Pick<Espacio, 'nombre' | 'objetivo' | 'color' | 'proyecto' | 'equipo' | 'modo'>;

export interface Miembro {
  id: string;
  nombre: string;
  rol: 'dueno' | 'colaborador' | 'observador';
  pendiente: boolean;
}

export interface EstadoOrquestador {
  espacios: Espacio[];
  agentes: Agente[];
  /** Ids de modelos apagados por el usuario. */
  modelosApagados: string[];
  miembros: Miembro[];
  repo: string;
}
