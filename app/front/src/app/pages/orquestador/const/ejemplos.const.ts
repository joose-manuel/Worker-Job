import { EstadoEspacio, NuevoEspacio } from '../interfaces';

type Ejemplo = NuevoEspacio & { estado: EstadoEspacio; creada: string };

const base = { proyecto: '', equipo: [] as string[] };

export const ESPACIOS_EJEMPLO: Ejemplo[] = [
  { ...base, nombre: 'Ejemplo: Favoritos', objetivo: 'Crear la pantalla de vacantes favoritas', color: '#4ade80', modo: 'equilibrado', creada: '2026-12-27T15:00:00Z', estado: 'borrador' },
  { ...base, nombre: 'Ejemplo: Buscador', objetivo: 'Guardar el historial de búsquedas', color: '#22d3ee', modo: 'ahorro', creada: '2026-12-26T10:00:00Z', estado: 'lista' },
  { ...base, nombre: 'Ejemplo: Contacto', objetivo: 'Añadir un formulario de contacto', color: '#c084fc', modo: 'maximo', creada: '2026-12-22T09:00:00Z', estado: 'detenida' },
  { ...base, nombre: 'Ejemplo: Notas en PDF', objetivo: 'Exportar las notas a PDF', color: '#fbbf24', modo: 'equilibrado', creada: '2026-12-20T12:00:00Z', estado: 'lista' },
];
