import { SelectOption } from '../interfaces';

/**
 * Constantes compartidas por más de un componente.
 *
 * Lo que usa un solo componente vive en su propia carpeta `const`: si solo lo
 * usa `jobs`, va en `features/jobs/jobs/const/`.
 */

/** Umbrales de mínimo de match, en porcentaje. 0 = sin filtro. */
export const MATCH_OPTIONS: SelectOption<number>[] = [
  { value: 0, label: 'match: cualquiera' },
  { value: 60, label: 'match ≥ 60%' },
  { value: 75, label: 'match ≥ 75%' },
  { value: 90, label: 'match ≥ 90%' },
];

/** Cuánto dura el cartel de "copiado" tras copiar un link de postulación. */
export const COPY_FEEDBACK_MS = 1500;
