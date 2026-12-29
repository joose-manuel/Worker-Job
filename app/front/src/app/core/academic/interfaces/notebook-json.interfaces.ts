import {
  AcademicAvatarId,
  AcademicMessage,
  SubjectFile,
  SubjectGrade,
} from './academic.interfaces';

/**
 * Interfaces provisionales de contrato JSON (listas para conectar con backend TypeORM en el futuro).
 * Separación Summary (listado ligero) vs Detail (carga bajo demanda al abrir el cuaderno)
 * para ahorrar rendimiento y evitar traer chats completos en el sidebar/dashboard.
 */

export interface NotebookSummaryJson {
  id: string;
  profileId: string;
  name: string;
  desc: string;
  avatarId: AcademicAvatarId;
  icon: string;
  color: string;
  maxScore: number;
  passScore: number;
  unit: string;
  fileCount: number;
  gradeCount: number;
  taskCount: number;
  currentScore: number;
  percent: number;
  passing: boolean;
  pinned?: boolean;
  updatedAt: string;
}

export interface NotebookTaskSummaryJson {
  id: string;
  title: string;
  dateLabel: string;
  fileCount: number;
}

export interface NotebookTaskDetailJson {
  id: string;
  notebookId: string;
  title: string;
  dateLabel: string;
  files: SubjectFile[];
  chat: AcademicMessage[];
}

export interface NotebookDetailJson {
  id: string;
  profileId: string;
  files: SubjectFile[];
  grades: SubjectGrade[];
  tasks: NotebookTaskSummaryJson[];
}

export interface NotebookListResponseJson {
  profileId: string;
  items: NotebookSummaryJson[];
  total: number;
  /** Nota futura: en TypeORM usar ROW_NUMBER() OVER(...) / paginación por ventana + señales. */
  source: 'mock-json' | 'typeorm-api';
}
