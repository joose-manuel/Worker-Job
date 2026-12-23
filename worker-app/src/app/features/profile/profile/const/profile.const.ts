import { SelectOption } from '@core/interfaces';

/**
 * Opciones de modalidad tal y como las ve el usuario en su perfil.
 *
 * Se expanden aquí en vez de importar las del worker para que, si algún día el
 * perfil admite una modalidad que la config del worker no, no haya que tocar
 * este archivo.
 */
export const PROFILE_MODALITY_OPTIONS: SelectOption[] = [
  { value: '', label: '— elegir —' },
  { value: 'remote', label: 'Remoto' },
  { value: 'hybrid', label: 'Híbrido' },
  { value: 'onsite', label: 'Presencial' },
  { value: 'any', label: 'Cualquiera' },
];

/** Campos del perfil que la IA necesita para buscar bien. */
export const REQUIRED_PROFILE_FIELDS = [
  'summary',
  'skills',
  'desiredRole',
  'location',
  'desiredSalary',
  'modality',
] as const;

/** Cuánto dura el cartel de "guardado" antes de desaparecer. */
export const SAVED_FEEDBACK_MS = 2000;
