import { isPlatformBrowser, CommonModule } from '@angular/common';
import {
  Component,
  DoCheck,
  Inject,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { UiPixelArenaService } from '@components/ui-pixel-arena/service/ui-pixel-arena.service';
import {
  ACADEMIC_AVATARS,
  ACADEMIC_COLORS,
  SUBJECT_ICONS,
} from '@core/academic/const/academic.const';
import {
  AcademicAvatarId,
  ScalePreset,
} from '@core/academic/interfaces/academic.interfaces';
import { AcademicStoreService } from '@core/academic/service/academic-store.service';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';

interface ScaleOption {
  value: ScalePreset;
  title: string;
  subtitle: string;
  maxScore: number;
  passScore: number;
  unit: string;
}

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
  selector: 'app-nueva-materia',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgentSpriteComponent],
  templateUrl: './nueva-materia.component.html',
  styleUrl: './nueva-materia.component.css',
})
export class NuevaMateriaComponent implements OnInit, DoCheck, OnDestroy {
  readonly academic = inject(AcademicStoreService);
  private readonly arena = inject(UiPixelArenaService);
  private readonly router = inject(Router);
  private readonly isBrowser: boolean;

  ngDoCheck(): void {
    this.arena.setTheme({
      variant: 'aurora',
      surge: this.surgeActive,
      activePalette: this.activePalette,
      secondaryPalette: this.secondaryPalette,
      cellSize: 3,
      gapSize: 4,
      speed: 0.95,
      baseEnergy: 0.34,
      sparksCount: 56,
    });
  }

  readonly avatars = ACADEMIC_AVATARS;
  readonly colors = ACADEMIC_COLORS;
  readonly icons = SUBJECT_ICONS;
  readonly totalSteps = [1, 2, 3, 4] as const;

  readonly scaleOptions: ScaleOption[] = [
    { value: '500', title: 'UNAD', subtitle: '0 – 500 pts · aprueba con 300', maxScore: 500, passScore: 300, unit: 'pts' },
    { value: '5', title: 'Escala 5.0', subtitle: '0 – 5.0 · aprueba con 3.0', maxScore: 5, passScore: 3.0, unit: '/5.0' },
    { value: '100', title: 'Porcentaje', subtitle: '0 – 100% · aprueba con 60', maxScore: 100, passScore: 60, unit: '%' },
    { value: 'custom', title: 'Personalizada', subtitle: 'Define tu nota máxima y mínima', maxScore: 500, passScore: 300, unit: 'pts' },
  ];

  step: 1 | 2 | 3 | 4 = 1;
  mode: 'ideas' | 'study' = 'ideas';

  name = '';
  desc = '';
  preset: ScalePreset = '500';
  maxScore = 500;
  passScore = 300;
  unit = 'pts';
  avatarId: AcademicAvatarId = 'tutor';
  icon = SUBJECT_ICONS[0].icon;
  color = ACADEMIC_COLORS[0];

  // Animated typewriter hints
  readonly nameExamples = [
    'Lluvia de ideas...',
    'Bases de Datos',
    'Arquitectura de Software',
    'Cálculo Integral',
    'Proyecto de Grado',
  ];
  readonly descExamples = [
    'Normalización, SQL y consultas avanzadas...',
    'APIs REST, microservicios y Go...',
    'Derivadas, límites y optimización...',
    'Marco teórico, citas APA 7 y entregables...',
  ];

  typedName = '';
  typedDesc = '';
  private timer?: ReturnType<typeof setTimeout>;
  private nIdx = 0;
  private nChar = 0;
  private nDel = false;
  private dIdx = 0;
  private dChar = 0;
  private dDel = false;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngOnInit(): void {
    const p = this.academic.activeProfile();
    this.maxScore = p.defaultMax;
    this.passScore = p.defaultPass;
    this.unit = p.defaultUnit;
    this.preset =
      this.maxScore === 500 ? '500' : this.maxScore === 5 ? '5' : this.maxScore === 100 ? '100' : 'custom';

    if (this.isBrowser) {
      this.tickTypewriter();
    }
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
    this.arena.setGlobalSurge(false);
  }

  get surgeActive(): boolean {
    return this.step === 4 || (this.step === 1 && this.name.trim().length > 0) || (this.step === 2 && this.desc.trim().length > 0);
  }

  get activePalette(): string[] {
    if (this.step === 4) {
      return (PALETTE_BY_COLOR[this.color] ?? PALETTE_BY_COLOR['#4ade80']).active;
    }
    if (this.mode === 'study') {
      return ['#082f49', '#0369a1', '#0ea5e9', '#38bdf8', '#7dd3fc'];
    }
    return ['#052e16', '#065f46', '#10b981', '#34d399', '#6ee7b7'];
  }

  get secondaryPalette(): string[] {
    if (this.step === 4) {
      return (PALETTE_BY_COLOR[this.color] ?? PALETTE_BY_COLOR['#4ade80']).secondary;
    }
    if (this.mode === 'study') {
      return ['#2e1065', '#6d28d9', '#8b5cf6', '#a78bfa', '#d8b4fe'];
    }
    return ['#1e1b4b', '#4338ca', '#6366f1', '#818cf8', '#a5b4fc'];
  }

  private tickTypewriter(): void {
    if (this.step === 1) {
      const target = this.nameExamples[this.nIdx];
      if (!this.nDel) {
        this.nChar += 1;
        this.typedName = target.slice(0, this.nChar);
        if (this.nChar >= target.length) {
          this.nDel = true;
          this.timer = setTimeout(() => this.tickTypewriter(), 1400);
          return;
        }
        this.timer = setTimeout(() => this.tickTypewriter(), 76);
      } else {
        this.nChar -= 1;
        this.typedName = target.slice(0, Math.max(0, this.nChar));
        if (this.nChar <= 0) {
          this.nDel = false;
          this.nIdx = (this.nIdx + 1) % this.nameExamples.length;
          this.timer = setTimeout(() => this.tickTypewriter(), 300);
          return;
        }
        this.timer = setTimeout(() => this.tickTypewriter(), 40);
      }
      return;
    }

    if (this.step === 2) {
      const target = this.descExamples[this.dIdx];
      if (!this.dDel) {
        this.dChar += 1;
        this.typedDesc = target.slice(0, this.dChar);
        if (this.dChar >= target.length) {
          this.dDel = true;
          this.timer = setTimeout(() => this.tickTypewriter(), 1500);
          return;
        }
        this.timer = setTimeout(() => this.tickTypewriter(), 62);
      } else {
        this.dChar -= 1;
        this.typedDesc = target.slice(0, Math.max(0, this.dChar));
        if (this.dChar <= 0) {
          this.dDel = false;
          this.dIdx = (this.dIdx + 1) % this.descExamples.length;
          this.timer = setTimeout(() => this.tickTypewriter(), 260);
          return;
        }
        this.timer = setTimeout(() => this.tickTypewriter(), 30);
      }
      return;
    }

    this.timer = setTimeout(() => this.tickTypewriter(), 400);
  }

  pickScale(opt: ScaleOption): void {
    this.preset = opt.value;
    if (opt.value !== 'custom') {
      this.maxScore = opt.maxScore;
      this.passScore = opt.passScore;
      this.unit = opt.unit;
    }
  }

  goToStep(next: 1 | 2 | 3 | 4): void {
    if (next > 1 && !this.name.trim()) return;
    this.step = next;
  }

  next(): void {
    if (this.step === 1 && !this.name.trim()) return;
    if (this.step < 4) this.step = (this.step + 1) as 1 | 2 | 3 | 4;
  }

  prev(): void {
    if (this.step > 1) this.step = (this.step - 1) as 1 | 2 | 3 | 4;
  }

  create(): void {
    const clean = this.name.trim();
    if (!clean) return;
    const subj = this.academic.addSubject({
      name: clean,
      desc: this.desc.trim(),
      avatarId: this.avatarId,
      icon: this.icon,
      color: this.color,
      maxScore: Number(this.maxScore) || 500,
      passScore: Number(this.passScore) || 0,
      unit: this.unit.trim() || 'pts',
    });
    this.router.navigate(['/materias', subj.id]);
  }
}
