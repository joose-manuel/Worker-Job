import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { T } from '@core/const';
import { LoginService } from './login/service';
import { MIN_PASSWORD_LENGTH } from './login/const';
import { LoginForm } from './login/interfaces';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './login/login.component.html',
  styleUrl: './login/login.component.css',
})
export class LoginComponent implements OnInit {
  private readonly loginService = inject(LoginService);
  private readonly route = inject(ActivatedRoute);

  form: LoginForm = { email: '', password: '' };
  loading = false;
  error = '';
  showPassword = false;

  /**
   * El interceptor de 401 manda aquí con `?expired=1`. Se muestra un aviso
   * para que quede claro que no fue un fallo del usuario, sino que la sesión
   * venció y hay que entrar otra vez.
   */
  sessionExpired = false;

  /** Textos de la pantalla, para no repetir cadenas en la plantilla. */
  readonly t = T.auth.login;
  readonly legal = T.auth.legal;
  readonly common = T.common;
  readonly minPasswordLength = MIN_PASSWORD_LENGTH;

  ngOnInit(): void {
    this.sessionExpired = this.route.snapshot.queryParamMap.get('expired') === '1';
  }

  get email() {
    return this.form.email;
  }

  get password() {
    return this.form.password;
  }

  set email(value: string) {
    this.form.email = value;
  }

  set password(value: string) {
    this.form.password = value;
  }

  submit() {
    this.loading = true;
    this.error = '';
    this.loginService.submit(this.form).subscribe({
      error: (err) => {
        this.error = err?.error?.message ?? T.errors.login;
        this.loading = false;
      },
    });
  }
}
