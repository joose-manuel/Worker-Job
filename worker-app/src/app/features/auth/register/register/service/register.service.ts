import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { AuthService } from '@core/services/auth.service';
import { ROUTE_AFTER_REGISTER } from '../const';
import { RegisterForm } from '../interfaces';

/**
 * Crea la cuenta y deja al usuario en su panel.
 */
@Injectable({ providedIn: 'root' })
export class RegisterService {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  submit(form: RegisterForm) {
    return this.auth
      .register(form.name, form.email, form.password)
      .pipe(tap(() => this.router.navigateByUrl(ROUTE_AFTER_REGISTER)));
  }
}
