import { T } from '@core/const';

/**
 * Constantes del ciclo de escaneo que maneja este componente.
 */

/** Cada cuánto se pregunta al back por el estado del escaneo. */
export const SCAN_POLL_MS = 3000;

/** Si el escaneo no termina en este tiempo se muestra como colgado. */
export const SCAN_TIMEOUT_MS = 20 * 60_000;

/** Enfriamiento tras abrir una oferta, para no disparar el anti-bot. */
export const OPEN_COOLDOWN_MS = 10_000;

/** Máximo de portales que se pueden pedir en un solo escaneo. */
export const MAX_PORTALS_PER_SCAN = 4;

/** Textos del escaneo: los que dependen de datos variables van aquí. */
export const ScanText = {
  enqueuing: T.scanStatus.enqueuing,
  queued: T.scanStatus.queued,
  running: (portals: string) => `Escaneando ${portals}.`,
  offerBlocked: T.errors.offerBlocked,
  offerFailed: (status: number | string) => `No se pudo abrir la oferta (${status ?? 'error'}). Puedes copiar el link.`,
} as const;
