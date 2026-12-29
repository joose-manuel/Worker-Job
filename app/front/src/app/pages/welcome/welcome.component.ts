import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AcademicStoreService } from '@core/academic/service/academic-store.service';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { UiBadgeComponent } from '@components/ui-badge/ui-badge.component';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiPixelDevBgComponent } from '@components/ui-pixel-dev-bg/ui-pixel-dev-bg.component';

@Component({
  selector: 'app-welcome',
  standalone: true,
  imports: [CommonModule, RouterLink, AgentSpriteComponent, UiBadgeComponent, UiButtonComponent, UiPixelDevBgComponent],
  templateUrl: './welcome.component.html',
  styleUrl: './welcome.component.css',
})
export class WelcomeComponent {
  readonly academic = inject(AcademicStoreService);
  private readonly router = inject(Router);

  readonly pillars = [
    {
      num: '01',
      icon: 'pi pi-book',
      title: 'RAG Académico',
      desc: 'Sube tus PDFs y apuntes por materia. Obtén respuestas verificables con citas exactas de cada página.',
      accent: 'green',
      route: '/chat',
    },
    {
      num: '02',
      icon: 'pi pi-sitemap',
      title: 'Orquestador Go',
      desc: 'Flujos multiagente con herramientas, memoria por sesión y aprobaciones humanas antes de ejecutar acciones.',
      accent: 'violet',
      route: '/orquestador',
    },
    {
      num: '03',
      icon: 'pi pi-briefcase',
      title: 'Empleo Inteligente',
      desc: 'Escaneo automático de vacantes, score de afinidad con tu CV y seguimiento de postulaciones en un panel.',
      accent: 'cyan',
      route: '/jobs',
    },
  ];

  readonly quickPrompts = [
    'Resume los puntos clave del próximo entregable',
    'Explícame 3FN con ejemplos de mis apuntes',
    '¿Qué vacantes hacen mejor match con mi perfil?',
  ];

  readonly previewSubjects = computed(() => this.academic.subjects().slice(0, 4));

  selectProfile(id: string): void {
    this.academic.switchProfile(id);
  }

  openAddSubject(): void {
    this.router.navigate(['/materias/nueva']);
  }

  openSubject(id: string): void {
    this.router.navigate(['/materias', id]);
  }

  resetDemo(): void {
    this.academic.resetDemo();
  }
}
