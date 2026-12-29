import { AcademicAvatarId } from '@core/academic/interfaces/academic.interfaces';
import { TipoTarea } from '../interfaces';

export interface PlantillaNodo {
  tipo: TipoTarea;
  titulo: string;
  agente: string;
  avatar: AcademicAvatarId;
  /** Palabras de la misión que hacen necesaria esta tarea. Vacío = siempre. */
  pistas: RegExp | null;
  dependeDe: TipoTarea[];
  archivos: string[];
  tokens: number;
  delicada?: boolean;
  instrucciones: string;
  /** Líneas que se van mostrando en su terminal (simuladas). */
  log: string[];
  diff: string[];
}

const TEXTOS = 'app/front/src/app/core/const/app-text.const.ts';

export const PLANTILLAS: PlantillaNodo[] = [
  {
    tipo: 'arquitectura', titulo: 'Definir el diseño y el contrato', agente: 'Arquitecto', avatar: 'architect', pistas: null, dependeDe: [],
    archivos: ['docs/contrato.md'], tokens: 12000,
    instrucciones: 'Lee el proyecto, define el contrato entre frontend y backend y reparte los archivos para que nadie se pise.',
    log: ['Leyendo la estructura del proyecto', 'Identificando módulos afectados', 'Escribiendo docs/contrato.md', 'Repartiendo archivos por agente'],
    diff: ['+ ## Contrato', '+ POST /api/recurso  -> 201', '+ GET  /api/recurso  -> lista paginada'],
  },
  {
    tipo: 'interfaz', titulo: 'Construir la pantalla', agente: 'Diseñador de interfaz', avatar: 'research',
    pistas: /pantalla|interfaz|dise|vista|front|angular|p[aá]gina|bot[oó]n|formulario|\bui\b|men[uú]|m[oó]dulo|app/i, dependeDe: ['arquitectura'],
    archivos: ['app/front/src/app/pages/nuevo', TEXTOS], tokens: 30000,
    instrucciones: 'Construye la pantalla con los componentes ui-* existentes y comprueba la vista móvil.',
    log: ['Revisando componentes ui-*', 'Creando la página', 'Conectando estilos con tokens.css', 'Comprobando la vista móvil'],
    diff: ['+ <ui-card title="Nuevo">', '+   <ui-button (clicked)="guardar()">Guardar</ui-button>', '- <div class="card">'],
  },
  {
    tipo: 'logica', titulo: 'Implementar el servicio', agente: 'Ingeniero de lógica', avatar: 'scientist', pistas: null, dependeDe: ['arquitectura'],
    archivos: ['app/back/src/modules/nuevo', TEXTOS], tokens: 34000,
    instrucciones: 'Implementa el servicio y su controlador siguiendo los módulos de NestJS que ya existen.',
    log: ['Leyendo docs/contrato.md', 'Creando módulo, servicio y controlador', 'Validando DTOs', 'Compilando el backend'],
    diff: ['+ @Post()', '+ crear(@Body() dto: CrearDto) {', '+   return this.servicio.crear(dto);', '+ }'],
  },
  {
    tipo: 'datos', titulo: 'Ajustar la base de datos', agente: 'Guardián de datos', avatar: 'tutor',
    pistas: /base de datos|tabla|db|sql|guardar|historial|usuario|registro|m[oó]dulo|migraci/i, dependeDe: ['arquitectura'],
    archivos: ['app/back/src/database/migrations/20260929000000-InitialSchema.ts'], tokens: 9000, delicada: true,
    instrucciones: 'Edita la única migración con sentencias idempotentes. No ejecutes nada contra producción.',
    log: ['Leyendo la migración única', 'Añadiendo CREATE TABLE IF NOT EXISTS', 'Alineando la entidad', 'Sin ejecutar: requiere a una persona'],
    diff: ['+ CREATE TABLE IF NOT EXISTS nuevo (', '+   id SERIAL PRIMARY KEY', '+ );'],
  },
  {
    tipo: 'pruebas', titulo: 'Escribir y pasar las pruebas', agente: 'Probador', avatar: 'mentor', pistas: null, dependeDe: ['logica'],
    archivos: ['app/back/src/modules/nuevo/__tests__'], tokens: 18000,
    instrucciones: 'Cubre los casos de error y el caso normal del servicio.',
    log: ['Preparando casos de prueba', 'Escribiendo pruebas del servicio', 'Ejecutando npm run test:back', 'Revisando resultados'],
    diff: ["+ it('rechaza datos vacíos', () => {", '+   expect(() => crear({})).toThrow();', '+ });'],
  },
  {
    tipo: 'docs', titulo: 'Documentar el cambio', agente: 'Documentador', avatar: 'writer', pistas: null, dependeDe: ['arquitectura'],
    archivos: ['docs/guia.md'], tokens: 8000,
    instrucciones: 'Resume qué cambió, cómo se usa y qué falta.',
    log: ['Leyendo los cambios', 'Redactando la guía', 'Añadiendo ejemplos de uso'],
    diff: ['+ ## Cómo usarlo', '+ 1. Abre la pantalla nueva', '+ 2. Completa el formulario'],
  },
  {
    tipo: 'revision', titulo: 'Revisión cruzada final', agente: 'Revisor', avatar: 'architect', pistas: null,
    dependeDe: ['interfaz', 'datos', 'pruebas', 'docs'], archivos: [], tokens: 16000,
    instrucciones: 'Revisa los cambios de los demás con ojos nuevos. Busca errores, no estilo.',
    log: ['Reuniendo las ramas', 'Comparando con el contrato', 'Buscando errores y choques', 'Preparando el informe'],
    diff: [],
  },
];

export const EJEMPLOS = [
  'Crear el módulo de notificaciones con su pantalla',
  'Corregir el error al subir la hoja de vida',
  'Guardar el historial de chats en la base de datos',
];

/** Palabras que activan cada tipo de tarea al pedir algo nuevo en el chat. */
export const PISTAS_ENCARGO: Record<TipoTarea, RegExp> = {
  arquitectura: /arquitect|contrato|estructura|planifica/i,
  interfaz: /pantalla|interfaz|vista|bot[oó]n|formulario|color|men[uú]|dise[ñn]/i,
  logica: /servicio|api|backend|endpoint|l[oó]gica|error|corrig|arregl/i,
  datos: /base de datos|tabla|sql|migraci|columna/i,
  pruebas: /prueba|test/i,
  docs: /document|readme|gu[ií]a|manual/i,
  revision: /revis|audita/i,
};
