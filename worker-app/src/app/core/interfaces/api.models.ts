/**
 * Interfaces de las entidades que devuelve la API.
 *
 * Antes vivían en `core/models/models.ts`, que era un archivo con todos los
 * modelos mezclados. Ahora cada dominio tiene su archivo y `core/interfaces`
 * es el único lugar del front donde se declaran tipos de dominio.
 */

export interface ApiUser {
  id: number;
  name: string;
  email: string;
}

export interface AuthResult {
  token: string;
  user: ApiUser;
}

export interface Profile {
  id?: number;
  phone?: string | null;
  summary?: string | null;
  skills?: string[];
  experience?: string | null;
  education?: string | null;
  location?: string | null;
  desiredRole?: string | null;
  desiredSalary?: number | null;
  modality?: string | null;
  cvFilePath?: string | null;
  cvOriginalName?: string | null;
}

export interface WorkerConfig {
  id?: number;
  keywords: string[];
  portals: string[];
  intervalMinutes: number;
  minSalary?: number | null;
  minMatchPercent?: number;
  modality?: string | null;
  model: string;
  enabled: boolean;
  autoApply: boolean;
  notifyWhatsapp: boolean;
  ntfyTopic?: string;
  lastRunAt?: string | null;
}

export interface Job {
  id: number;
  title: string;
  company?: string | null;
  location?: string | null;
  url?: string | null;
  applyUrl?: string | null;
  description?: string | null;
  matchPercent?: number | null;
  matchReason?: string | null;
  status: string;
  postedAt?: string | null;
  lastSeenAt?: string | null;
  createdAt: string;
}

export type ApplicationStatus = 'applied' | 'interview' | 'rejected' | 'accepted';

export interface Application {
  id: number;
  jobId?: number | null;
  job?: Job | null;
  status: ApplicationStatus;
  interviewAt?: string | null;
  notes?: string | null;
  appliedAt: string;
}
