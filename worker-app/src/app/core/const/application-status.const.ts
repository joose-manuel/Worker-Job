import { ApplicationStatus, StatusBadge } from '../interfaces';

/**
 * Presentación de los estados de postulación.
 *
 * El mismo mapa `{ label, class }` estaba copiado literalmente en
 * `jobs.component.ts`, `applications.component.ts` y `dashboard.component.ts`.
 * Ahora hay una sola fuente de verdad.
 */
const APPLICATION_STATUS_BADGES: Record<ApplicationStatus, StatusBadge> = {
  applied: { label: 'aplicado', class: 'badge-cyan' },
  interview: { label: 'entrevista', class: 'badge-yellow' },
  rejected: { label: 'rechazado', class: 'badge-red' },
  accepted: { label: 'aceptado', class: 'badge-neon' },
};

/** Solo el texto, para donde no hace falta la clase CSS. */
const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  applied: 'postulado',
  interview: 'entrevista',
  rejected: 'rechazado',
  accepted: 'aceptado',
};

/** Solo la clase CSS, para badges sin texto propio. */
const APPLICATION_STATUS_CLASSES: Record<ApplicationStatus, string> = {
  applied: 'badge-cyan',
  interview: 'badge-yellow',
  rejected: 'badge-red',
  accepted: 'badge-neon',
};

/** Clase CSS de un estado que todavía no se ha postulate o no se reconoce. */
const DIM_BADGE_CLASS = 'badge-dim';

/** Estado de una oferta que todavía no se ha postulate. */
export const NO_APPLICATION_BADGE: StatusBadge = { label: 'no aplicado', class: DIM_BADGE_CLASS };

/**
 * Badge de un estado de postulación, con fallback para los estados que el back
 * empiece a mandar y todavía no tenemos en el mapa.
 */
export function badgeForStatus(status: string): StatusBadge {
  return APPLICATION_STATUS_BADGES[status as ApplicationStatus] ?? { label: status, class: DIM_BADGE_CLASS };
}

/** Devuelve la etiqueta de una postulación, con fallback para estados desconocidos. */
export function labelForStatus(status: string): string {
  return APPLICATION_STATUS_LABELS[status as ApplicationStatus] ?? status;
}

/** Devuelve la clase CSS de una postulación, o cadena vacía si no se conoce. */
export function classForStatus(status: string): string {
  return APPLICATION_STATUS_CLASSES[status as ApplicationStatus] ?? '';
}
