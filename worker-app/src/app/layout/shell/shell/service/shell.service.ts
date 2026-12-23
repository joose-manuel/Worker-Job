import { Injectable, inject } from '@angular/core';
import { AuthService } from '@core/services/auth.service';

/**
 * Cierre de sesión del layout.
 *
 * Hace falta recargar la página entera porque el estado del usuario vive en el
 * token guardado: si solo navegamos, el guard todavía lo ve como conectado.
 */
@Injectable({ providedIn: 'root' })
export class ShellService {
  private readonly auth = inject(AuthService);

  logout(): void {
    this.auth.logout();
    window.location.href = '/login';
  }
}
