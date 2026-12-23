import { PortalInfo, PortalSource } from '../interfaces';

/**
 * Catálogo y mapeo de portales.
 *
 * La detección de portal a partir de la URL estaba escrita como una cadena de
 * `if (url.includes(...))` en `jobs`, `applications` y `ai-worker`, y cada copia
 * tenía una lista distinta (solo `jobs` conocía `elempleo` y `trabajo.org`).
 * Aquí vive una sola tabla.
 */

/**
 * Se ordena de más específico a menos genérico: `elempleo` y `trabajo.org` van
 * antes que cualquier coincidencia más amplia.
 */
export const PORTAL_SOURCES: PortalSource[] = [
  { match: 'computrabajo', label: 'Computrabajo' },
  { match: 'elempleo', label: 'El Empleo' },
  { match: 'trabajo.org', label: 'Trabajo.org' },
  { match: 'linkedin.com', label: 'LinkedIn' },
  // Indeed ya no se scrapea, pero ofertas viejas guardadas en la base pueden
  // seguir teniendo la URL. Se conserva solo para poder etiquetarlas.
  { match: 'indeed', label: 'Indeed' },
  { match: 'bumeran', label: 'Bumeran' },
  { match: 'occ', label: 'OCC' },
];

/** Etiquetas reservadas para portales que no se pueden detectar por URL. */
export const SOURCE_LABELS = {
  none: 'Sin link',
  other: 'Otra web',
  /** Valor interno que se usa como clave de filtro. */
  otherKey: 'other',
} as const;

/**
 * Catálogo por defecto. `GET /jobs/portals` es la fuente de verdad, pero si el
 * back está caído esta lista permite mostrar la interfaz igual.
 */
export const FALLBACK_PORTAL_CATALOG: PortalInfo[] = [
  { key: 'computrabajo', label: 'Computrabajo', enabled: true },
  { key: 'elempleo', label: 'El Empleo', enabled: true },
  { key: 'trabajo.org', label: 'Trabajo.org', enabled: true },
  { key: 'linkedin', label: 'LinkedIn', enabled: true },
];

/**
 * El backend acepta alias antiguos (espacios, mayúsculas). La config guardada
 * puede venir con "el empleo", así que se normaliza a la clave canónica.
 *
 * No se exporta: solo lo necesita `toPortalKey`.
 */
const PORTAL_ALIASES: Record<string, string> = {
  computrabajo: 'computrabajo',
  elempleo: 'elempleo',
  'el empleo': 'elempleo',
  'trabajo.org': 'trabajo.org',
  'trabajoorg': 'trabajo.org',
  linkedin: 'linkedin',
};

/** Normaliza el nombre de un portal a su clave canónica. */
export function toPortalKey(value: string): string {
  const key = value.toLowerCase().trim();
  return PORTAL_ALIASES[key] ?? key;
}
