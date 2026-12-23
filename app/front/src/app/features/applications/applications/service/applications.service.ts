import { Injectable, inject } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { AuthService } from '@core/services/auth.service';
import { Application } from '@core/interfaces';

/**
 * Llamadas HTTP del listado de postulaciones.
 */
@Injectable({ providedIn: 'root' })
export class ApplicationsService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  list() {
    return this.api.get<Application[]>('/applications', this.auth.token);
  }

  update(id: number, dto: Record<string, unknown>) {
    return this.api.patch(`/applications/${id}`, dto, this.auth.token);
  }

  remove(id: number) {
    return this.api.delete(`/applications/${id}`, this.auth.token);
  }
}
