import {
  AcademicAvatarId,
  AcademicState,
  AppSettings,
} from '../interfaces/academic.interfaces';
import notebooksMock from '../data/notebooks.mock.json';

export const ACADEMIC_STORAGE_KEY = 'workerjob_chatrag_academic_v3';
export const SETTINGS_STORAGE_KEY = 'workerjob_chatrag_settings_v1';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  animationsEnabled: true,
  streamingEnabled: true,
  agentName: 'Tutora IA',
  agentTone: 'academico',
};

export interface SubjectIconOption {
  icon: string;
  label: string;
}

export const SUBJECT_ICONS: SubjectIconOption[] = [
  { icon: 'pi pi-database', label: 'Datos / SQL' },
  { icon: 'pi pi-code', label: 'Software / Código' },
  { icon: 'pi pi-calculator', label: 'Matemáticas' },
  { icon: 'pi pi-sparkles', label: 'IA / Redes' },
  { icon: 'pi pi-chart-line', label: 'Finanzas / Estadística' },
  { icon: 'pi pi-file-edit', label: 'Proyecto / Tesis' },
  { icon: 'pi pi-globe', label: 'Web / Idiomas' },
  { icon: 'pi pi-compass', label: 'Ingeniería / Física' },
  { icon: 'pi pi-shield', label: 'Seguridad' },
  { icon: 'pi pi-book', label: 'General' },
];

export const ACADEMIC_AVATARS: {
  id: AcademicAvatarId;
  label: string;
  role: string;
  emoji: string;
}[] = [
  { id: 'tutor', label: 'Tutora IA', role: 'Guía general y repaso paso a paso', emoji: '🤖' },
  { id: 'research', label: 'Investigador', role: 'Análisis de papers y fuentes', emoji: '🔬' },
  { id: 'writer', label: 'Redactor APA', role: 'Ensayos, rúbricas y normas APA 7', emoji: '📝' },
  { id: 'architect', label: 'Arquitecto', role: 'Código, SQL y diagramas técnicos', emoji: '⚡' },
  { id: 'scientist', label: 'Científico', role: 'Fórmulas, cálculo y modelado', emoji: '🧪' },
  { id: 'mentor', label: 'Mentor Laboral', role: 'Conecta materias con vacantes', emoji: '🧭' },
];

export const ACADEMIC_COLORS = ['#4ade80', '#22d3ee', '#c084fc', '#fbbf24', '#fb7185'];

export function createAcademicSeed(): AcademicState {
  // Deep clone extracted from data/notebooks.mock.json so mutations never alter the imported JSON
  return JSON.parse(JSON.stringify(notebooksMock)) as AcademicState;
}
