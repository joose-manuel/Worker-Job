import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiInputComponent } from '@components/ui-input/ui-input.component';
import { UiTextareaComponent } from '@components/ui-textarea/ui-textarea.component';
import { UiSelectComponent } from '@components/ui-select/ui-select.component';
import { UiSliderComponent } from '@components/ui-slider/ui-slider.component';
import { UiToggleComponent } from '@components/ui-toggle/ui-toggle.component';
import { UiDropzoneComponent } from '@components/ui-dropzone/ui-dropzone.component';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiBadgeComponent } from '@components/ui-badge/ui-badge.component';
import { UiCardComponent } from '@components/ui-card/ui-card.component';
import { UiProgressBarComponent } from '@components/ui-progress-bar/ui-progress-bar.component';
import { UiKpiCardComponent } from '@components/ui-kpi-card/ui-kpi-card.component';
import { UiToastComponent } from '@components/ui-toast/ui-toast.component';
import { UiToastService } from '@components/ui-toast/service/ui-toast.service';
import { UiAgentCardComponent } from '@components/ui-agent-card/ui-agent-card.component';
import { UiChatMessageComponent } from '@components/ui-chat-message/ui-chat-message.component';
import { UiToolCallCardComponent } from '@components/ui-tool-call-card/ui-tool-call-card.component';
import { UiSwarmTimelineComponent } from '@components/ui-swarm-timeline/ui-swarm-timeline.component';
import { UiPixelArenaComponent } from '@components/ui-pixel-arena/ui-pixel-arena.component';
import { SwarmStep } from '@components/ui-swarm-timeline/interface/ui-swarm-timeline.interface';

@Component({
  selector: 'app-ui-kit-page',
  standalone: true,
  imports: [
    CommonModule,
    UiInputComponent,
    UiTextareaComponent,
    UiSelectComponent,
    UiSliderComponent,
    UiToggleComponent,
    UiDropzoneComponent,
    UiButtonComponent,
    UiBadgeComponent,
    UiCardComponent,
    UiProgressBarComponent,
    UiKpiCardComponent,
    UiToastComponent,
    UiAgentCardComponent,
    UiChatMessageComponent,
    UiToolCallCardComponent,
    UiSwarmTimelineComponent,
    UiPixelArenaComponent,
  ],
  templateUrl: './ui-kit.component.html',
  styleUrl: './ui-kit.component.css',
})
export class UiKitComponent {
  readonly toast = inject(UiToastService);

  searchText = '';
  apiKey = 'AIzaSyD9-chatrag-byok-demo-9f4a';
  userEmail = 'estudiante@universidad.edu';
  accentColor = '#4ade80';
  maxTokens = '4096';
  dueDate = '2026-12-30';
  provider = 'gemini';
  systemPrompt = 'Eres mi tutora universitaria. Responde en español técnico citando únicamente los PDFs.';
  temperature = 0.3;
  topK = 5;
  guardrails = true;
  streaming = true;
  miniSurge = false;

  readonly providers = [
    { label: 'Gemini 2.5 Flash', value: 'gemini' },
    { label: 'Claude 3.7 Sonnet', value: 'claude' },
    { label: 'Ollama Local (Llama 3)', value: 'ollama' },
  ];

  readonly sampleToolPayload = {
    namespace: 'Bases de Datos',
    tenant_id: 'jose',
    top_k: 5,
    embedding: 'all-minilm:l6-v2',
  };

  readonly sampleSteps: SwarmStep[] = [
    { agent: 'Investigador', desc: 'Consultando 6 chunks relevantes en pgvector...', status: 'done' },
    { agent: 'Redactor APA', desc: 'Estructurando síntesis académica con citas APA 7...', status: 'active' },
    { agent: 'Arquitecto Go', desc: 'Validando arquitectura multi-tenant BYOK...', status: 'pending' },
  ];

  onFiles(files: File[]): void {
    const names = files.map((f) => f.name).join(', ');
    this.toast.show('Archivo en cola', `${names} enviado al worker de chunking.`);
  }

  triggerToast(title: string, msg: string, tone: 'green' | 'cyan' | 'amber' | 'red' = 'green'): void {
    this.toast.show(title, msg, tone);
  }
}
