import { Injectable, inject } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { AuthService } from '@core/services/auth.service';
import { PortalInfo, WorkerConfig } from '@core/interfaces';

/**
 * Configuración del worker automático y catálogo de portales.
 */
@Injectable({ providedIn: 'root' })
export class AiWorkerService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  loadConfig() {
    return this.api.get<WorkerConfig>('/worker-config/me', this.auth.token);
  }

  saveConfig(config: WorkerConfig) {
    return this.api.put<WorkerConfig>('/worker-config/me', config, this.auth.token);
  }

  loadPortals() {
    return this.api.get<PortalInfo[]>('/jobs/portals', this.auth.token);
  }
}
