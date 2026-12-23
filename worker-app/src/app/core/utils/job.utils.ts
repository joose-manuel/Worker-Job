import { Job } from '../interfaces';
import { PORTAL_SOURCES, SOURCE_LABELS } from '../const/portal.const';

/**
 * Utilidades compartidas de ofertas de empleo.
 *
 * `jobSource`, `sourceLabel`, `jobDateValue`, `jobDateLabel` y `daysSince`
 * estaban copiados en `jobs`, `applications` y `dashboard`, y `copyApplyLink`
 * en los dos primeros. Aquí hay una sola implementación.
 */

/** Milisegundos en un día, para calcular antigüedad. */
export const MS_PER_DAY = 86_400_000;

/**
 * Devuelve la etiqueta del portal de una oferta, según su URL.
 * Devuelve la clave `other` (en minúsculas) cuando no reconoce el portal, para
 * que sirva tanto como etiqueta a mostrar como de valor de filtro.
 */
export function jobSourceKey(job: Job): string {
  const url = (job.applyUrl || job.url || '').toLowerCase();
  if (!url) return SOURCE_LABELS.none;
  const found = PORTAL_SOURCES.find((portal) => url.includes(portal.match));
  return found ? found.label : SOURCE_LABELS.otherKey;
}

/** Etiqueta legible del portal, con "Otra web" en lugar de la clave interna. */
export function jobSourceLabel(job: Job): string {
  const source = jobSourceKey(job).toLowerCase();
  return source === SOURCE_LABELS.otherKey ? SOURCE_LABELS.other : source;
}

/** Fecha a usar para ordenar o mostrar: la de publicación si existe. */
export function jobDateValue(job: Job): string {
  return job.postedAt || job.createdAt;
}

/** Connector del texto de fecha, según si la oferta fue publicada o registrada. */
export function jobDateLabel(job: Job): string {
  return job.postedAt ? 'publicada el' : 'registrada el';
}

/** Fecha de última vez que el worker vio la oferta. */
export function jobSeenAt(job: Job): string {
  return job.lastSeenAt || job.createdAt;
}

/** Días transcurridos desde una fecha ISO, nunca negativo. */
export function daysSince(date: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / MS_PER_DAY));
}

/** Corta un ISO a `YYYY-MM-DDTHH:mm` para los `datetime-local`. */
export function toLocalInput(iso?: string | null): string {
  return iso ? iso.slice(0, 16) : '';
}

/** Texto del enlace que se abre al ofertar: el de postulación si existe. */
export function applyLinkOf(job: Job): string | null {
  return job.applyUrl || job.url || null;
}
