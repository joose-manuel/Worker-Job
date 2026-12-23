/**
 * Interfaces de portales de empleo.
 *
 * `PortalInfo` estaba exportada desde dentro de `ai-worker.component.ts`, lo
 * que obligaba a cualquier consumidor a importar un componente para tener el
 * tipo.
 */

/** Portal que expone el backend en `GET /jobs/portals`. */
export interface PortalInfo {
  key: string;
  label: string;
  enabled: boolean;
  reason?: string;
}

/** Cómo reconocer un portal a partir de la URL de la oferta. */
export interface PortalSource {
  /** Texto que se busca dentro de la URL, en minúsculas. */
  match: string;
  /** Etiqueta que se muestra al usuario. */
  label: string;
}
