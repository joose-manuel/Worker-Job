import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AsciiStageComponent } from '@components/ascii-stage/ascii-stage.component';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { AcademicAvatarId } from '@core/academic/interfaces/academic.interfaces';

interface ShowcaseFeature {
  avatar: AcademicAvatarId;
  color: string;
  title: string;
  desc: string;
}

@Component({
  selector: 'app-auth-showcase',
  standalone: true,
  imports: [CommonModule, AsciiStageComponent, AgentSpriteComponent],
  templateUrl: './auth-showcase.component.html',
  styleUrl: './auth-showcase.component.css',
})
export class AuthShowcaseComponent {
  @Input() active = false;
  @Input() headline = 'NEXO';
  @Input() tagline = 'RAG - AGENTES - EMPLEO';

  readonly features: ShowcaseFeature[] = [
    {
      avatar: 'tutor',
      color: '#4ade80',
      title: 'Tutor RAG por materia',
      desc: 'Sube tus PDFs y apuntes. Respuestas claras con citas exactas de cada página.',
    },
    {
      avatar: 'research',
      color: '#22d3ee',
      title: 'Arnés multiagente en Go',
      desc: 'Herramientas, memoria por sesión y aprobaciones humanas en tiempo real.',
    },
    {
      avatar: 'architect',
      color: '#a78bfa',
      title: 'Buscador de empleo IA',
      desc: 'Escaneo automático de vacantes, score de match y seguimiento en un solo lugar.',
    },
  ];
}
