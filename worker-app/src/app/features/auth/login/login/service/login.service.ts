import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { AuthService } from '@core/services/auth.service';
import { ROUTE_AFTER_LOGIN } from '../const';
import { LoginForm } from '../interfaces';

/**
 * Inicia sesión y deja al usuario en su panel.
 *
 * El componente solo se ocupa del formulario; hablar con el back y navegar
 * es cosa de este servicio.
 */
@Injectable({ providedIn: 'root' })
export class LoginService {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  submit(form: LoginForm) {
    return this.auth.login(form.email, form.password).pipe(tap(() => this.router.navigateByUrl(ROUTE_AFTER_LOGIN)));
  }
}
