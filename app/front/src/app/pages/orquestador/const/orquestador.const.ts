import { PixelArenaTheme } from '@components/ui-pixel-arena/interface/ui-pixel-arena.interface';
import { UiBadgeTone } from '@components/ui-badge/interface/ui-badge.interface';
import { Agente, EstadoEspacio, EstadoNodo, Miembro, ModoGasto, Nodo, Permisos, TipoTarea } from '../interfaces';

/** Fondo de píxeles: aurora tranquila en las listas y la onda del chat en el espacio. */
export const TEMA_LISTAS: Partial<PixelArenaTheme> = { variant: 'aurora', surge: false, cellSize: 3, gapSize: 4, speed: 0.6, baseEnergy: 0.22, sparksCount: 32 };
export const TEMA_ESPACIO: Partial<PixelArenaTheme> = { variant: 'wave', cellSize: 3, gapSize: 3, speed: 1, baseEnergy: 0.28, sparksCount: 42 };

export const ORQ_STORAGE_KEY = 'nexo_orquestador_v3';
/** Versión anterior: se convierte al abrir. */
export const ORQ_STORAGE_VIEJO = 'nexo_orquestador_v2';

/** Un mismo agente puede tener varias tareas; esta clave lo identifica. */
export const claveAgente = (n: Nodo): string => n.agenteId || n.agenteNombre;

export const TIPOS: { id: TipoTarea; label: string; icon: string }[] = [
  { id: 'arquitectura', label: 'Arquitectura', icon: 'pi pi-compass' },
  { id: 'interfaz', label: 'Interfaz', icon: 'pi pi-palette' },
  { id: 'logica', label: 'Lógica', icon: 'pi pi-code' },
  { id: 'datos', label: 'Base de datos', icon: 'pi pi-database' },
  { id: 'pruebas', label: 'Pruebas', icon: 'pi pi-check-square' },
  { id: 'docs', label: 'Documentación', icon: 'pi pi-file-edit' },
  { id: 'revision', label: 'Revisión', icon: 'pi pi-shield' },
];

export const MODOS: { id: ModoGasto; label: string; ayuda: string; icon: string }[] = [
  { id: 'ahorro', label: 'Ahorro', ayuda: 'Gratis y locales primero', icon: 'pi pi-wallet' },
  { id: 'equilibrado', label: 'Equilibrado', ayuda: 'Calidad sin gastar de más', icon: 'pi pi-sliders-h' },
  { id: 'maximo', label: 'Máximo', ayuda: 'El mejor modelo para cada tarea', icon: 'pi pi-bolt' },
];

export const ESTADO_NODO: Record<EstadoNodo, { label: string; tone: UiBadgeTone }> = {
  cola: { label: 'En cola', tone: 'neutral' },
  espera: { label: 'En espera', tone: 'neutral' },
  aprobacion: { label: 'Por aprobar', tone: 'amber' },
  invitacion: { label: 'Espera al invitado', tone: 'violet' },
  trabajando: { label: 'Trabajando', tone: 'cyan' },
  lista: { label: 'Lista', tone: 'green' },
};

export const ESTADO_ESPACIO: Record<EstadoEspacio, { label: string; tone: UiBadgeTone }> = {
  borrador: { label: 'Sin empezar', tone: 'neutral' },
  activa: { label: 'En marcha', tone: 'cyan' },
  pausada: { label: 'En pausa', tone: 'amber' },
  lista: { label: 'Terminado', tone: 'green' },
  detenida: { label: 'Detenido', tone: 'red' },
};

export const PERMISOS_BASE: Permisos = { leer: 'si', escribir: 'si', terminal: 'preguntar', git: 'preguntar', internet: 'no' };

export const PERMISOS_INFO: { id: keyof Permisos; label: string; ayuda: string }[] = [
  { id: 'leer', label: 'Leer archivos', ayuda: 'Solo en la carpeta autorizada' },
  { id: 'escribir', label: 'Editar archivos', ayuda: 'En su propio worktree' },
  { id: 'terminal', label: 'Ejecutar comandos', ayuda: 'Compilar, probar, instalar' },
  { id: 'git', label: 'Usar git', ayuda: 'Commits y subir su rama' },
  { id: 'internet', label: 'Acceder a internet', ayuda: 'Consultar documentación' },
];

export const MIEMBROS_BASE: Miembro[] = [
  { id: 'yo', nombre: 'Tú', rol: 'dueno', pendiente: false },
  { id: 'companero', nombre: 'Compañero', rol: 'colaborador', pendiente: false },
];

export const AGENTES_BASE: Agente[] = [
  {
    id: 'a-front', nombre: 'Maquetador', avatar: 'research', color: '#c084fc', modeloId: 'auto', respaldoId: 'big-pickle', tipos: ['interfaz'],
    instrucciones: 'Usa los componentes ui-* del proyecto. Respeta los tokens de color y la fuente pixel. Revisa siempre la vista móvil.',
    permisos: { ...PERMISOS_BASE }, limiteMin: 30, duenoId: 'yo',
  },
  {
    id: 'a-back', nombre: 'Backend Nest', avatar: 'scientist', color: '#22d3ee', modeloId: 'gpt-6.2-sol', respaldoId: 'deepseek-v4.1-flash-free', tipos: ['logica', 'datos'],
    instrucciones: 'Sigue la estructura de módulos de NestJS. Solo existe una migración: edítala, nunca crees otra.',
    permisos: { ...PERMISOS_BASE }, limiteMin: 45, duenoId: 'yo',
  },
  {
    id: 'a-docs', nombre: 'Escriba', avatar: 'writer', color: '#4ade80', modeloId: 'nemotron-3.5-lightning-free', respaldoId: 'ollama-local', tipos: ['docs'],
    instrucciones: 'Escribe en español claro. Documenta solo lo que cambió.',
    permisos: { ...PERMISOS_BASE, terminal: 'no' }, limiteMin: 15, duenoId: 'yo',
  },
  {
    id: 'a-tester', nombre: 'Tester invitado', avatar: 'mentor', color: '#fb7185', modeloId: 'gpt-6.2-sol', respaldoId: 'big-pickle', tipos: ['pruebas'],
    instrucciones: 'Escribe pruebas para los casos de error antes que para el caso feliz.',
    permisos: { ...PERMISOS_BASE }, limiteMin: 30, duenoId: 'companero',
  },
];
