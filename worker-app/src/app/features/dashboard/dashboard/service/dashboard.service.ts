import { Injectable, inject } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { AuthService } from '@core/services/auth.service';
import { Application, Job, WorkerConfig } from '@core/interfaces';

/**
 * Datos que necesita el panel de inicio.
 *
 * Va en un servicio porque son tres llamadas independientes que el componente
 * dispara a la vez; agruparlas deja claro qué falta por llegar.
 */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  loadJobs() {
    return this.api.get<Job[]>('/jobs', this.auth.token);
  }

  loadApplications() {
    return this.api.get<Application[]>('/applications', this.auth.token);
  }

  loadConfig() {
    return this.api.get<WorkerConfig>('/worker-config/me', this.auth.token);
  }

  removeJob(id: number) {
    return this.api.delete(`/jobs/${id}`, this.auth.token);
  }
}
