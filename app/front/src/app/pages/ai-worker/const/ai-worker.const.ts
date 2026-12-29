import { SelectOption } from '@core/interfaces';

/**
 * Opciones de modalidad laboral para la configuración del worker.
 *
 * `value` es el código que viaja al backend y `label` lo que ve el usuario.
 * Ojo: el value NO puede ser la etiqueta en mayúsculas, el back espera
 * `remote` / `hybrid` / `onsite` / `any`.
 */
export const MODALITY_OPTIONS: SelectOption[] = [
  { value: 'remote', label: 'Remoto' },
  { value: 'hybrid', label: 'Híbrido' },
  { value: 'onsite', label: 'Presencial' },
  { value: 'any', label: 'Cualquiera' },
];

/**
 * Modelos de IA disponibles en Groq.
 *
 * Antes aquí estaban `llama-3.3-70b-versatile` y `llama-3.1-8b-instant`, que
 * Groq apagó el 16/08/2026 para los planes free y developer. Elegirlos en el
 * desplegable no daba error visible: el back los traducía al default y
 * ejecutaba el modelo equivocado en silencio, así que el usuario creía estar
 * usando otro modelo.
 *
 * Precios por 1M de tokens (entrada/salida), según la documentación de Groq:
 *   gpt-oss-120b → $0.15 / $0.60  ·  500 tps
 *   gpt-oss-20b  → $0.075 / $0.30 · 1000 tps  (4x más barato)
 */
export const AI_MODELS: SelectOption[] = [
  { value: 'openai/gpt-oss-120b', label: 'gpt-oss-120b (mejor calidad)' },
  { value: 'openai/gpt-oss-20b', label: 'gpt-oss-20b (más rápido y barato)' },
];

/** Máximo de portales que se pueden pedir en un solo escaneo. */
export const MAX_PORTALS_PER_SCAN = 4;
