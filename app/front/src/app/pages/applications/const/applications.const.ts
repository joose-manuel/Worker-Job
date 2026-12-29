import { SelectOption } from '@core/interfaces';

/** Estados que puede tener el filtro de postulaciones. */
export const APPLICATION_STATUS_OPTIONS: SelectOption[] = [
  { value: '', label: 'estado: todos' },
  { value: 'found', label: 'no aplicado' },
  { value: 'applied', label: 'aplicado' },
  { value: 'interview', label: 'entrevista' },
  { value: 'rejected', label: 'rechazado' },
  { value: 'accepted', label: 'aceptado' },
];

/**
 * Opciones del selector con el que el usuario cambia el estado de una
 * postulación ya guardada. Sin la opción "no aplicado", porque quitar una
 * postulación es borrarla, no cambiarle el estado.
 */
export const APPLICATION_STATUS_UPDATE_OPTIONS: SelectOption[] = [
  { value: 'applied', label: 'postulado' },
  { value: 'interview', label: 'entrevista' },
  { value: 'rejected', label: 'rechazado' },
  { value: 'accepted', label: 'aceptado' },
];
