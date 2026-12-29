import { SelectOption } from '@core/interfaces';
import { JobFilters } from '../interfaces';

/**
 * Constantes del listado de empleos: paginación, filtros y umbrales de match.
 */

/** Opciones de "por página". */
export const PAGE_SIZE_OPTIONS: SelectOption<number>[] = [
  { value: 6, label: '6 por página' },
  { value: 12, label: '12 por página' },
  { value: 24, label: '24 por página' },
];

export const DEFAULT_PAGE_SIZE = 6;

/** Filtros vacíos: es el estado inicial del formulario de filtros. */
export const EMPTY_JOB_FILTERS: JobFilters = {
  text: '',
  status: '',
  match: 0,
  source: '',
  dateAge: 0,
  hasLink: '',
  sortBy: 'smart',
};

/** Opciones de antigüedad de la oferta, en días. 0 = sin filtro. */
export const DATE_AGE_OPTIONS: SelectOption<number>[] = [
  { value: 0, label: 'fecha: cualquiera' },
  { value: 7, label: 'últimos 7 días' },
  { value: 14, label: 'últimos 14 días' },
  { value: 30, label: 'últimos 30 días' },
  { value: 60, label: 'últimos 60 días' },
];

/** Opciones de orden del listado. */
export const SORT_OPTIONS: SelectOption[] = [
  { value: 'smart', label: 'ordenar: recientes + mejor match' },
  { value: 'newest', label: 'ordenar: más recientes' },
  { value: 'oldest', label: 'ordenar: más antiguas' },
  { value: 'match', label: 'ordenar: mejor match' },
];

/** Clases CSS del badge de match según el porcentaje. */
export const MATCH_CLASSES = {
  high: 'score-high',
  mid: 'score-mid',
  low: 'score-low',
} as const;

/** Umbrales de las clases de match. */
export const MATCH_THRESHOLDS = {
  high: 75,
  mid: 50,
} as const;

/** Opciones del filtro de portal del listado de empleos. */
export const JOB_SOURCE_OPTIONS: SelectOption[] = [
  { value: '', label: 'portal: todos' },
  { value: 'computrabajo', label: 'Computrabajo' },
  { value: 'el empleo', label: 'El Empleo' },
  { value: 'trabajo.org', label: 'Trabajo.org' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'other', label: 'Otra web' },
];

/** Estados que puede tener una oferta en el listado, para el filtro. */
export const JOB_STATUS_OPTIONS: SelectOption[] = [
  { value: '', label: 'estado: todos' },
  { value: 'found', label: 'no aplicado' },
  { value: 'applied', label: 'aplicado' },
  { value: 'interview', label: 'entrevista' },
  { value: 'rejected', label: 'rechazado' },
  { value: 'accepted', label: 'aceptado' },
];
