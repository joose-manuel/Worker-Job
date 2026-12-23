import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { T } from '@core/const';
import { RegisterService } from './register/service';
import { MIN_PASSWORD_LENGTH } from './register/const';
import { RegisterForm } from './register/interfaces';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './register/register.component.html',
  styleUrl: './register/register.component.css',
})
export class RegisterComponent {
  private readonly registerService = inject(RegisterService);

  form: RegisterForm = { name: '', email: '', password: '' };
  loading = false;
  error = '';
  showPassword = false;

  /** Textos de la pantalla, para no repetir cadenas en la plantilla. */
  readonly t = T.auth.register;
  readonly legal = T.auth.legal;
  readonly common = T.common;
  readonly minPasswordLength = MIN_PASSWORD_LENGTH;

  get name() {
    return this.form.name;
  }

  get email() {
    return this.form.email;
  }

  get password() {
    return this.form.password;
  }

  set name(value: string) {
    this.form.name = value;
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
    this.registerService.submit(this.form).subscribe({
      error: (err) => {
        this.error = err?.error?.message ?? T.errors.register;
        this.loading = false;
      },
    });
  }
}
