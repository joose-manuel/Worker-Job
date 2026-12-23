/**
 * Filtros del listado de empleos.
 *
 * `dateAge` y `match` son números porque 0 significa "sin filtro".
 */
export interface JobFilters {
  text: string;
  status: string;
  match: number;
  source: string;
  dateAge: number;
  hasLink: string;
  sortBy: string;
}
