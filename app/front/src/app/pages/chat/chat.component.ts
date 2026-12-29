import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { UiPixelArenaService } from '@components/ui-pixel-arena/service/ui-pixel-arena.service';
import {
  DEFAULT_ACTIVE_PALETTE,
  DEFAULT_VIOLET_PALETTE,
} from '@components/ui-pixel-arena/const/ui-pixel-arena.const';
import { UiToolCallCardComponent } from '@components/ui-tool-call-card/ui-tool-call-card.component';
import { UiSliderComponent } from '@components/ui-slider/ui-slider.component';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiToastComponent } from '@components/ui-toast/ui-toast.component';
import { UiToastService } from '@components/ui-toast/service/ui-toast.service';
import { AcademicStoreService } from '@core/academic/service/academic-store.service';

interface ChatTurn {
  question: string;
  answer: string;
  streaming: boolean;
  meta: string;
  citations: string[];
  tool?: {
    name: string;
    status: 'running' | 'done' | 'error';
    duration?: number;
    payload: Record<string, unknown>;
  };
}

@Component({
  selector: 'app-chat-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    UiToolCallCardComponent,
    UiSliderComponent,
    UiButtonComponent,
    UiToastComponent,
  ],
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.css',
})
export class ChatComponent implements OnInit, OnDestroy {
  readonly toast = inject(UiToastService);
  readonly academic = inject(AcademicStoreService);
  private readonly arena = inject(UiPixelArenaService);
  @ViewChild('feedRef') feedRef?: ElementRef<HTMLDivElement>;

  ngOnInit(): void {
    this.syncTheme();
  }

  ngOnDestroy(): void {
    this.arena.setGlobalSurge(false);
  }

  syncTheme(): void {
    this.arena.setTheme({
      variant: 'wave',
      surge: this.surgeActive,
      activePalette: DEFAULT_ACTIVE_PALETTE,
      secondaryPalette: DEFAULT_VIOLET_PALETTE,
      cellSize: this.cellSize,
      gapSize: this.gapSize,
      speed: this.speed,
      baseEnergy: this.baseEnergy,
      sparksCount: this.sparksCount,
    });
  }

  toggleManualSurge(): void {
    this.manualSurge = !this.manualSurge;
    this.syncTheme();
  }

  showParticleLab = false;
  manualSurge = false;
  cellSize = 3;
  gapSize = 3;
  speed = 1;
  baseEnergy = 0.28;
  sparksCount = 42;

  promptText = '';
  isStreaming = false;

  turns: ChatTurn[] = [
    {
      question: '¿En qué te puedo ayudar hoy con tus materias y vacantes?',
      answer:
        'Soy Tutora IA, tu único Agente Principal. Estoy conectada a todas tus materias, archivos de referencia, notas y tu búsqueda de empleo. En el futuro podrás crear más agentes personalizados.',
      streaming: false,
      meta: 'Agente Principal único · conectado a todas las materias',
      citations: [],
    },
  ];

  get surgeActive(): boolean {
    return this.isStreaming || this.manualSurge;
  }

  private wait(ms: number): Promise<void> {
    return new Promise((res) => setTimeout(res, ms));
  }

  private scrollToBottom(): void {
    const el = this.feedRef?.nativeElement;
    if (el) el.scrollTop = el.scrollHeight;
  }

  async submitPrompt(customText?: string): Promise<void> {
    if (this.isStreaming) return;
    const question = (customText ?? this.promptText).trim();
    if (!question) return;

    this.promptText = '';
    this.isStreaming = true;
    this.syncTheme();
    // Registra la conversación en el apartado "Todo" del sidebar sin bloquear el primer frame
    setTimeout(() => this.academic.addConversation(question.slice(0, 38)), 0);

    const turn: ChatTurn = {
      question,
      answer: '',
      streaming: true,
      meta: '',
      citations: [],
    };
    this.turns.push(turn);
    requestAnimationFrame(() => this.scrollToBottom());

    try {
      const subs = this.academic.subjects();
      const summary = subs
        .map((s) => `${s.name}: ${this.academic.formatScore(s)}/${s.maxScore} ${s.unit} (${s.files.length} arch.)`)
        .join(' · ');

      turn.tool = {
        name: 'academic_rag.search_all',
        status: 'running',
        payload: { materias: subs.length, archivos: this.academic.totalFiles(), empleos: true },
      };
      requestAnimationFrame(() => this.scrollToBottom());
      await this.wait(700);
      turn.tool.status = 'done';
      turn.tool.duration = 36;

      const fullText =
        `Consulté tus ${subs.length} materia(s) y ${this.academic.totalFiles()} archivo(s): ` +
        `${summary || 'aún no tienes materias cargadas'}. ` +
        `Puedo cruzar tus apuntes con tus notas y las vacantes activas desde el Dashboard.`;

      turn.citations = subs.slice(0, 3).map((s) => `[${s.name}]`);

      // Streaming fluido por bloques pequeños (evita saturar NgZone a 80+ ciclos/seg)
      const chunkSize = 3;
      for (let i = 0; i < fullText.length; i += chunkSize) {
        turn.answer += fullText.slice(i, i + chunkSize);
        this.scrollToBottom();
        await this.wait(22);
      }

      turn.meta = `Agente Principal único · ${subs.length} materias · endTurn`;
    } finally {
      turn.streaming = false;
      await this.wait(280);
      this.isStreaming = false;
      this.syncTheme();
      requestAnimationFrame(() => this.scrollToBottom());
    }
  }

  runQuickDemo(): void {
    void this.submitPrompt('Dame un resumen de todas mis materias, notas y archivos cargados.');
  }
}
