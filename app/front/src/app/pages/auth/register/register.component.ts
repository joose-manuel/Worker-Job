import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { T } from '@core/const';
import { ACADEMIC_AVATARS, ACADEMIC_COLORS } from '@core/academic/const/academic.const';
import { AcademicAvatarId, ScalePreset } from '@core/academic/interfaces/academic.interfaces';
import { UiPixelArenaComponent } from '@components/ui-pixel-arena/ui-pixel-arena.component';
import { UiInputComponent } from '@components/ui-input/ui-input.component';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiSelectComponent } from '@components/ui-select/ui-select.component';
import { UiToggleComponent } from '@components/ui-toggle/ui-toggle.component';
import { UiToastComponent } from '@components/ui-toast/ui-toast.component';
import { UiToastService } from '@components/ui-toast/service/ui-toast.service';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { AuthShowcaseComponent } from '../components/auth-showcase/auth-showcase.component';
import { RegisterService } from './service';
import { MIN_PASSWORD_LENGTH } from './const';
import { RegisterForm, RegisterUseMode } from './interfaces';

const PALETTE_BY_COLOR: Record<string, { active: string[]; secondary: string[] }> = {
  '#4ade80': {
    active: ['#052e16', '#065f46', '#10b981', '#34d399', '#6ee7b7'],
    secondary: ['#083344', '#0e7490', '#06b6d4', '#22d3ee', '#67e8f9'],
  },
  '#22d3ee': {
    active: ['#082f49', '#0369a1', '#0ea5e9', '#38bdf8', '#7dd3fc'],
    secondary: ['#1e1b4b', '#4338ca', '#6366f1', '#818cf8', '#a5b4fc'],
  },
  '#c084fc': {
    active: ['#2e1065', '#6d28d9', '#8b5cf6', '#a78bfa', '#d8b4fe'],
    secondary: ['#500724', '#9d174d', '#db2777', '#f472b6', '#f9a8d4'],
  },
  '#fbbf24': {
    active: ['#451a03', '#92400e', '#d97706', '#f59e0b', '#fcd34d'],
    secondary: ['#4c0519', '#9f1239', '#e11d48', '#fb7185', '#fda4af'],
  },
  '#fb7185': {
    active: ['#4c0519', '#9f1239', '#e11d48', '#fb7185', '#fecdd3'],
    secondary: ['#2e1065', '#6d28d9', '#8b5cf6', '#c084fc', '#e9d5ff'],
  },
};

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    UiPixelArenaComponent,
    UiInputComponent,
    UiButtonComponent,
    UiSelectComponent,
    UiToggleComponent,
    UiToastComponent,
    AgentSpriteComponent,
    AuthShowcaseComponent,
  ],
  templateUrl: './register.component.html',
  styleUrl: './register.component.css',
})
export class RegisterComponent {
  private readonly registerService = inject(RegisterService);
  readonly toast = inject(UiToastService);

  readonly totalSteps = [1, 2, 3, 4] as const;
  readonly avatars = ACADEMIC_AVATARS;
  readonly colors = ACADEMIC_COLORS;
  readonly legal = T.auth.legal;
  readonly minPasswordLength = MIN_PASSWORD_LENGTH;

  readonly useModes: Array<{ value: RegisterUseMode; icon: string; title: string; desc: string }> = [
    { value: 'study', icon: 'pi pi-graduation-cap', title: 'Solo Universidad', desc: 'Materias, PDFs RAG, notas y tutor IA.' },
    { value: 'both', icon: 'pi pi-sparkles', title: 'Universidad + Empleo', desc: 'Todo el ecosistema académico y laboral.' },
    { value: 'jobs', icon: 'pi pi-briefcase', title: 'Búsqueda de Empleo', desc: 'Vacantes, CV, alertas y postulaciones.' },
  ];

  readonly scaleOptions: Array<{ value: ScalePreset; title: string; desc: string }> = [
    { value: '500', title: 'UNAD', desc: '0 – 500 pts · aprueba con 300' },
    { value: '5', title: 'Escala 5.0', desc: '0 – 5.0 · aprueba con 3.0' },
    { value: '100', title: 'Porcentaje', desc: '0 – 100% · aprueba con 60' },
  ];

  readonly modalityOptions = [
    { label: 'Remoto', value: 'remote' },
    { label: 'Híbrido', value: 'hybrid' },
    { label: 'Presencial', value: 'onsite' },
    { label: 'Cualquiera', value: 'any' },
  ];

  readonly modelOptions = [
    { label: 'gemini-2.5-flash (Google)', value: 'gemini-2.5-flash' },
    { label: 'openai/gpt-oss-120b (Groq)', value: 'openai/gpt-oss-120b' },
    { label: 'claude-3.7-sonnet (Anthropic)', value: 'claude-3.7-sonnet' },
    { label: 'ollama/llama3.2 (Local)', value: 'ollama/llama3.2' },
  ];

  step: 1 | 2 | 3 | 4 = 1;
  loading = false;
  boostActive = false;
  error = '';
  private boostTimer?: ReturnType<typeof setTimeout>;

  form: RegisterForm = {
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    useMode: 'both',
    university: '',
    program: '',
    semester: '',
    scalePreset: '500',
    desiredRole: '',
    modality: 'remote',
    location: '',
    avatarId: 'tutor',
    accentColor: '#22d3ee',
    preferredModel: 'gemini-2.5-flash',
    useByok: false,
    acceptPrivacy: true,
  };

  get activePalette(): string[] {
    return PALETTE_BY_COLOR[this.form.accentColor ?? '#22d3ee']?.active ?? PALETTE_BY_COLOR['#22d3ee'].active;
  }

  get secondaryPalette(): string[] {
    return PALETTE_BY_COLOR[this.form.accentColor ?? '#22d3ee']?.secondary ?? PALETTE_BY_COLOR['#22d3ee'].secondary;
  }

  get particleSpeed(): number {
    return this.loading || this.boostActive ? 2.8 : 1.1;
  }

  get particleEnergy(): number {
    return this.loading || this.boostActive ? 0.54 : 0.34;
  }

  get particleSparks(): number {
    return this.loading || this.boostActive ? 96 : 52;
  }

  get step1Valid(): boolean {
    return (
      this.form.name.trim().length >= 2 &&
      this.form.email.trim().includes('@') &&
      this.form.password.length >= this.minPasswordLength &&
      this.form.password === (this.form.confirmPassword ?? '')
    );
  }

  triggerBurst(ms = 900): void {
    this.boostActive = true;
    if (this.boostTimer) clearTimeout(this.boostTimer);
    this.boostTimer = setTimeout(() => {
      this.boostActive = false;
    }, ms);
  }

  goToStep(n: 1 | 2 | 3 | 4): void {
    if (n > 1 && !this.step1Valid) {
      this.error = 'Completa tu nombre, correo válido y contraseñas iguales (mín. ' + this.minPasswordLength + ' caracteres).';
      return;
    }
    this.error = '';
    this.step = n;
    this.triggerBurst(650);
  }

  next(): void {
    if (this.step === 1 && !this.step1Valid) {
      this.error = 'Completa tu nombre, correo válido y verifica que ambas contraseñas coincidan.';
      return;
    }
    this.error = '';
    if (this.step < 4) {
      this.step = (this.step + 1) as 1 | 2 | 3 | 4;
      this.triggerBurst(700);
    }
  }

  prev(): void {
    this.error = '';
    if (this.step > 1) {
      this.step = (this.step - 1) as 1 | 2 | 3 | 4;
    }
  }

  selectAvatar(id: AcademicAvatarId): void {
    this.form.avatarId = id;
    this.triggerBurst(500);
  }

  selectColor(color: string): void {
    this.form.accentColor = color;
    this.triggerBurst(650);
  }

  registerWithGoogle(): void {
    this.triggerBurst(1800);
    this.toast.show(
      'Google OAuth pendiente',
      'Conecta el endpoint /api/auth/google en app/back para registrarte con Google.',
      'cyan',
      4000,
    );
  }

  submit(): void {
    if (!this.form.acceptPrivacy) {
      this.error = 'Debes aceptar la política de privacidad para crear la cuenta.';
      return;
    }
    this.triggerBurst(1800);
    this.loading = true;
    this.error = '';

    // Guarda preferencias de onboarding en localStorage para precargar el workspace.
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('nexo_onboarding', JSON.stringify({
          useMode: this.form.useMode,
          university: this.form.university,
          program: this.form.program,
          semester: this.form.semester,
          scalePreset: this.form.scalePreset,
          desiredRole: this.form.desiredRole,
          modality: this.form.modality,
          location: this.form.location,
          avatarId: this.form.avatarId,
          accentColor: this.form.accentColor,
          preferredModel: this.form.preferredModel,
          useByok: this.form.useByok,
        }));
      } catch {
        // Ignorar si el almacenamiento está bloqueado.
      }
    }

    this.registerService.submit(this.form).subscribe({
      error: (err) => {
        this.error = err?.error?.message ?? T.errors.register;
        this.loading = false;
      },
    });
  }
}
