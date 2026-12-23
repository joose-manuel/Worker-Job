import { Job } from '@core/interfaces';

/**
 * Interfaces del flujo de escaneo asíncrono, que es lo único que dispara este
 * componente. El back encola el trabajo y el front lo sigue por polling.
 */

export type ScanRunStatus = 'queued' | 'running' | 'done' | 'error';

/** Resultado de un portal dentro de un escaneo. */
export interface PortalStatus {
  name: string;
  ok: boolean;
  count: number;
  error?: string;
}

/** Datos de depuración que devuelve el modelo de IA. */
export interface ScanDebug {
  model: string;
  prompt: string;
  rawResponse: string | null;
  portals?: PortalStatus[];
}

/** Ofertas extraídas más la depuración del escaneo. */
export interface ScanResult {
  jobs: Job[];
  debug: ScanDebug;
}

/** Estado de un escaneo encolado. */
export interface ScanRun {
  id: number;
  status: ScanRunStatus;
  portals: string[];
  jobsFound: number;
  error: string | null;
  debug?: ScanDebug | null;
  jobs?: Job[];
}

/** Respuesta de `POST /jobs/scan` (202 Accepted). */
export interface ScanEnqueueResponse {
  runId: number;
  status: string;
  portals: string[];
}

/** Respuesta de `GET /jobs/:id/check` antes de abrir una oferta. */
export interface OfferCheckResponse {
  ok: boolean;
  status: number;
  url: string | null;
  error?: string;
}

/**
 * Callbacks que recibe el servicio de escaneo para contarle al componente cómo
 * va. Van por callback y no por Observable para no obligar al componente a
 * desuscribirse a mano.
 */
export interface ScanEvents {
  /** El back aceptó el escaneo y devolvió el id del run. */
  onEnqueued: (res: ScanEnqueueResponse) => void;
  /** Cambió el estado legible del escaneo. */
  onStatus: (label: string) => void;
  /** Terminó bien: el run trae las ofertas. */
  onDone: (run: ScanRun) => void;
  /** Terminó mal, con el mensaje y la depuración si el back la mandó. */
  onError: (message: string, debug: ScanDebug | null) => void;
}

