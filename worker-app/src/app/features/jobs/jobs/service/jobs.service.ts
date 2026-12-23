import { Injectable, inject } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { AuthService } from '@core/services/auth.service';
import { Application, Job, WorkerConfig } from '@core/interfaces';
import { OfferCheckResponse, ScanEnqueueResponse, ScanRun } from '../interfaces';


/**
 * Todas las llamadas HTTP del listado de empleos.
 *
 * El componente no habla con la API directamente: así el token, las rutas y los
 * tipos de respuesta quedan en un solo archivo.
 */
@Injectable({ providedIn: 'root' })
export class JobsService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  loadJobs() {
    return this.api.get<Job[]>('/jobs', this.auth.token);
  }

  loadApplications() {
    return this.api.get<Application[]>('/applications', this.auth.token);
  }

  loadWorkerConfig() {
    return this.api.get<WorkerConfig>('/worker-config/me', this.auth.token);
  }

  removeJob(id: number) {
    return this.api.delete(`/jobs/${id}`, this.auth.token);
  }

  checkOffer(id: number) {
    return this.api.get<OfferCheckResponse>(`/jobs/${id}/check`, this.auth.token);
  }

  saveApplication(jobId: number) {
    return this.api.post<Application>('/applications', { jobId }, this.auth.token);
  }

  deleteApplication(id: number) {
    return this.api.delete(`/applications/${id}`, this.auth.token);
  }

  enqueueScan() {
    return this.api.post<ScanEnqueueResponse>('/jobs/scan', {}, this.auth.token);
  }

  getScanRun(runId: number) {
    return this.api.get<ScanRun>(`/jobs/scan/${runId}`, this.auth.token);
  }
}
