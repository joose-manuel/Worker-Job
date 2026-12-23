/**
 * Tipos de presentación compartidos.
 *
 * Lo que devuelve un componente a su plantilla y lo que consumen varios
 * componentes a la vez. Los filtros de cada pantalla viven en la carpeta
 * `interfaces` de su componente.
 */

/** Etiqueta + clase CSS de un badge. */
export interface StatusBadge {
  label: string;
  class: string;
}

/** Opción genérica de un `<select>`. */
export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
}
