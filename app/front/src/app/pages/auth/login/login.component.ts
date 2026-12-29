import { Component, NgZone, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { T } from '@core/const';
import { UiPixelArenaComponent } from '@components/ui-pixel-arena/ui-pixel-arena.component';
import { UiInputComponent } from '@components/ui-input/ui-input.component';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiBadgeComponent } from '@components/ui-badge/ui-badge.component';
import { UiToastComponent } from '@components/ui-toast/ui-toast.component';
import { UiToastService } from '@components/ui-toast/service/ui-toast.service';
import { AuthShowcaseComponent } from '../components/auth-showcase/auth-showcase.component';
import { LoginService } from './service';
import { MIN_PASSWORD_LENGTH } from './const';
import { LoginForm } from './interfaces';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    UiPixelArenaComponent,
    UiInputComponent,
    UiButtonComponent,
    UiBadgeComponent,
    UiToastComponent,
    AuthShowcaseComponent,
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent implements OnInit, OnDestroy {
  private readonly loginService = inject(LoginService);
  private readonly route = inject(ActivatedRoute);
  private readonly zone = inject(NgZone);
  readonly toast = inject(UiToastService);

  form: LoginForm = { email: '', password: '' };
  loading = false;
  boostActive = false;
  error = '';
  sessionExpired = false;
  private boostTimer?: ReturnType<typeof setTimeout>;
  private rgbTimer?: ReturnType<typeof setInterval>;
  private rgbPhase = 0;

  /**
   * Ciclo suave RGB que arranca en el rojo carmesí actual y transiciona por
   * morado → cyan/azul → verde esmeralda → ámbar → rojo.
   */
  private readonly rgbKeyframes: ReadonlyArray<{ primary: string[]; secondary: string[] }> = [
    {
      primary: ['#2a0a0f', '#450a0a', '#991b1b', '#ef4444', '#fca5a5'],
      secondary: ['#1f0c14', '#4c0519', '#be123c', '#f43f5e', '#fda4af'],
    },
    {
      primary: ['#1e1b4b', '#3b0764', '#7c3aed', '#a855f7', '#d8b4fe'],
      secondary: ['#2e1065', '#4c1d95', '#9333ea', '#c084fc', '#e879f9'],
    },
    {
      primary: ['#082f49', '#0c4a6e', '#0284c7', '#22d3ee', '#a5f3fc'],
      secondary: ['#172554', '#1e40af', '#3b82f6', '#60a5fa', '#bfdbfe'],
    },
    {
      primary: ['#052e16', '#14532d', '#16a34a', '#22c55e', '#86efac'],
      secondary: ['#042f2e', '#115e59', '#0d9488', '#2dd4bf', '#99f6e4'],
    },
    {
      primary: ['#451a03', '#78350f', '#d97706', '#f59e0b', '#fcd34d'],
      secondary: ['#431407', '#7c2d12', '#ea580c', '#fb923c', '#fdba74'],
    },
  ];

  // Se mutan en el sitio para que el canvas de ui-pixel-arena los lea a 60fps sin re-renders.
  primaryPalette = [...this.rgbKeyframes[0].primary];
  secondaryPalette = [...this.rgbKeyframes[0].secondary];

  readonly t = T.auth.login;
  readonly legal = T.auth.legal;
  readonly minPasswordLength = MIN_PASSWORD_LENGTH;

  ngOnInit(): void {
    this.sessionExpired = this.route.snapshot.queryParamMap.get('expired') === '1';
    if (typeof window !== 'undefined') {
      this.zone.runOutsideAngular(() => {
        this.rgbTimer = setInterval(() => this.stepRgb(), 90);
      });
    }
  }

  ngOnDestroy(): void {
    if (this.rgbTimer) clearInterval(this.rgbTimer);
    if (this.boostTimer) clearTimeout(this.boostTimer);
  }

  private stepRgb(): void {
    const count = this.rgbKeyframes.length;
    this.rgbPhase = (this.rgbPhase + 0.008) % count;
    const idxA = Math.floor(this.rgbPhase);
    const idxB = (idxA + 1) % count;
    const t = this.rgbPhase - idxA;
    const a = this.rgbKeyframes[idxA];
    const b = this.rgbKeyframes[idxB];

    for (let i = 0; i < 5; i++) {
      this.primaryPalette[i] = this.lerpHex(a.primary[i], b.primary[i], t);
      this.secondaryPalette[i] = this.lerpHex(a.secondary[i], b.secondary[i], t);
    }
  }

  private lerpHex(hexA: string, hexB: string, t: number): string {
    const a = parseInt(hexA.slice(1), 16);
    const b = parseInt(hexB.slice(1), 16);
    const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t);
    const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t);
    const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * t);
    return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
  }

  get particleSpeed(): number {
    return this.loading || this.boostActive ? 1.25 : 0.52;
  }

  get particleEnergy(): number {
    return this.loading || this.boostActive ? 0.54 : 0.34;
  }

  get particleSparks(): number {
    return this.loading || this.boostActive ? 96 : 52;
  }

  triggerBurst(ms = 1400): void {
    this.boostActive = true;
    if (this.boostTimer) clearTimeout(this.boostTimer);
    this.boostTimer = setTimeout(() => {
      this.boostActive = false;
    }, ms);
  }

  submit(): void {
    this.triggerBurst(1800);
    if (!this.form.email.trim() || !this.form.password.trim()) {
      this.error = 'Ingresa tu correo y contraseña para continuar.';
      return;
    }

    this.loading = true;
    this.error = '';
    this.loginService.submit(this.form).subscribe({
      error: (err) => {
        this.error = err?.error?.message ?? T.errors.login;
        this.loading = false;
      },
    });
  }

  loginWithGoogle(): void {
    this.triggerBurst(2000);
    this.toast.show(
      'Google OAuth pendiente',
      'Conecta el endpoint /api/auth/google en app/back para activar el inicio con Google.',
      'cyan',
      4000,
    );
  }
}
