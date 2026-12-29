import { Component, DoCheck, ElementRef, OnDestroy, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AcademicStoreService } from '@core/academic/service/academic-store.service';
import {
  ACADEMIC_AVATARS,
  ACADEMIC_COLORS,
  SUBJECT_ICONS,
} from '@core/academic/const/academic.const';
import {
  AcademicAvatarId,
  AcademicSubject,
  AcademicTask,
  SubjectFile,
} from '@core/academic/interfaces/academic.interfaces';
import { UiPixelArenaService } from '@components/ui-pixel-arena/service/ui-pixel-arena.service';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';

interface NotebookPalette {
  active: string[];
  secondary: string[];
}

const NOTEBOOK_PALETTES: Record<string, NotebookPalette> = {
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
  selector: 'app-materia',
  standalone: true,
  imports: [CommonModule, FormsModule, AgentSpriteComponent],
  templateUrl: './materia.component.html',
  styleUrl: './materia.component.css',
})
export class MateriaComponent implements DoCheck, OnDestroy {
  readonly academic = inject(AcademicStoreService);
  private readonly arena = inject(UiPixelArenaService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  @ViewChild('feedRef') feedRef?: ElementRef<HTMLDivElement>;

  ngDoCheck(): void {
    const pal = this.palette;
    this.arena.setTheme({
      variant: 'aurora',
      surge: this.surgeActive,
      activePalette: pal.active,
      secondaryPalette: pal.secondary,
      cellSize: 3,
      gapSize: 4,
      speed: 0.9,
      baseEnergy: 0.32,
      sparksCount: 48,
    });
  }

  ngOnDestroy(): void {
    this.arena.setGlobalSurge(false);
  }

  subjectId = '';
  activeTaskId: string | null = null;
  isStreaming = false;
  manualSurge = false;
  streamingText = '';

  readonly icons = SUBJECT_ICONS;
  readonly colors = ACADEMIC_COLORS;
  readonly avatars = ACADEMIC_AVATARS;

  // Modals
  showSourcesModal = false;
  showGradesModal = false;
  showTaskFilesModal = false;
  showCustomizeModal = false;

  // Inputs
  quickQuestion = '';
  taskChatDraft = '';
  fileName = '';
  fileType: SubjectFile['type'] = 'PDF';
  fileRef = '';
  taskFileName = '';
  taskFileType: SubjectFile['type'] = 'PDF';
  taskFileRef = '';
  gradeTitle = '';
  gradeScore: number | null = null;
  gradeMax: number | null = null;

  constructor() {
    this.route.paramMap.subscribe((p) => {
      this.subjectId = p.get('id') ?? '';
      this.activeTaskId = null;
      this.isStreaming = false;
      this.streamingText = '';
      if (this.subjectId) {
        this.academic.loadNotebookDetail(this.subjectId);
      }
      const s = this.subject;
      if (s) this.gradeMax = s.maxScore;
    });
    this.route.queryParamMap.subscribe((q) => {
      const tab = q.get('tab');
      if (tab === 'files') this.showSourcesModal = true;
      else if (tab === 'grades') this.showGradesModal = true;
    });
  }

  get subject(): AcademicSubject | undefined {
    return this.academic.getSubject(this.subjectId);
  }

  get stats() {
    return this.subject ? this.academic.calcStats(this.subject) : null;
  }

  get activeTask(): AcademicTask | undefined {
    if (!this.activeTaskId || !this.subject) return undefined;
    return this.subject.tasks.find((t) => t.id === this.activeTaskId);
  }

  get nextTaskLabel(): string {
    const count = this.subject?.tasks.length ?? 0;
    return `Tarea ${count + 1}`;
  }

  get surgeActive(): boolean {
    return this.isStreaming || this.manualSurge;
  }

  get palette(): NotebookPalette {
    const c = this.subject?.color ?? '#22d3ee';
    return NOTEBOOK_PALETTES[c] ?? NOTEBOOK_PALETTES['#22d3ee'];
  }

  private wait(ms: number): Promise<void> {
    return new Promise((res) => setTimeout(res, ms));
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const el = this.feedRef?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  async startQuickConversation(): Promise<void> {
    const s = this.subject;
    const q = this.quickQuestion.trim();
    if (!s || !q || this.isStreaming) return;
    this.quickQuestion = '';
    const created = this.academic.createTask(s.id, q.slice(0, 42));
    if (!created) return;
    this.activeTaskId = created.id;
    await this.streamReply(s, created.id, q);
  }

  createNewTask(): void {
    const s = this.subject;
    if (!s) return;
    const created = this.academic.createTask(s.id, this.nextTaskLabel);
    if (created) this.activeTaskId = created.id;
  }

  openTask(taskId: string): void {
    this.activeTaskId = taskId;
    if (this.subjectId) {
      this.academic.loadTaskDetail(this.subjectId, taskId);
    }
  }

  backToOverview(): void {
    this.activeTaskId = null;
    this.isStreaming = false;
    this.streamingText = '';
  }

  deleteTask(taskId: string, event: Event): void {
    event.stopPropagation();
    if (!this.subject) return;
    this.academic.deleteTask(this.subject.id, taskId);
    if (this.activeTaskId === taskId) this.activeTaskId = null;
  }

  async sendTaskMsg(): Promise<void> {
    const msg = this.taskChatDraft.trim();
    if (!this.subject || !this.activeTask || !msg || this.isStreaming) return;
    this.taskChatDraft = '';
    await this.streamReply(this.subject, this.activeTask.id, msg);
  }

  private async streamReply(s: AcademicSubject, taskId: string, userMsg: string): Promise<void> {
    this.isStreaming = true;
    this.streamingText = '';
    this.scrollToBottom();

    try {
      await this.wait(420);
      const task = s.tasks.find((t) => t.id === taskId);
      const total = s.files.length + (task?.files.length ?? 0);
      const preview =
        `Analizando tu consulta en ${s.name} (${total} fuente(s) en contexto)... ` +
        `Tu nota actual es ${this.academic.formatScore(s)} / ${s.maxScore} ${s.unit}. ` +
        `Puedes subir los documentos de esta tarea y registrar la nota cuando termines.`;

      for (const ch of preview) {
        this.streamingText += ch;
        this.scrollToBottom();
        await this.wait(11);
      }

      this.academic.sendTaskMessage(s.id, taskId, userMsg);
    } finally {
      this.streamingText = '';
      await this.wait(260);
      this.isStreaming = false;
      this.scrollToBottom();
    }
  }

  onPickSourceFiles(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!this.subject || !input.files?.length) return;
    for (const file of Array.from(input.files)) {
      const ext = file.name.split('.').pop()?.toUpperCase();
      const type: SubjectFile['type'] =
        ext === 'DOCX' || ext === 'DOC' ? 'DOCX'
          : ext === 'XLSX' || ext === 'XLS' ? 'XLSX'
            : ext === 'MD' || ext === 'TXT' ? 'MD'
              : 'PDF';
      this.academic.addFile(this.subject.id, file.name, type, 'local');
    }
    input.value = '';
  }

  addSourceManual(): void {
    if (!this.subject || !this.fileName.trim()) return;
    this.academic.addFile(this.subject.id, this.fileName, this.fileType, this.fileRef);
    this.fileName = '';
    this.fileRef = '';
  }

  removeSource(fileId: string): void {
    if (!this.subject) return;
    this.academic.removeFile(this.subject.id, fileId);
  }

  onPickTaskFiles(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!this.subject || !this.activeTask || !input.files?.length) return;
    for (const file of Array.from(input.files)) {
      const ext = file.name.split('.').pop()?.toUpperCase();
      const type: SubjectFile['type'] =
        ext === 'DOCX' || ext === 'DOC' ? 'DOCX'
          : ext === 'XLSX' || ext === 'XLS' ? 'XLSX'
            : ext === 'MD' || ext === 'TXT' ? 'MD'
              : 'PDF';
      this.academic.addTaskFile(this.subject.id, this.activeTask.id, file.name, type, 'local');
    }
    input.value = '';
  }

  addTaskFileManual(): void {
    if (!this.subject || !this.activeTask || !this.taskFileName.trim()) return;
    this.academic.addTaskFile(
      this.subject.id,
      this.activeTask.id,
      this.taskFileName,
      this.taskFileType,
      this.taskFileRef
    );
    this.taskFileName = '';
    this.taskFileRef = '';
  }

  removeTaskFile(fileId: string): void {
    if (!this.subject || !this.activeTask) return;
    this.academic.removeTaskFile(this.subject.id, this.activeTask.id, fileId);
  }

  addGrade(): void {
    if (!this.subject || !this.gradeTitle.trim() || this.gradeScore === null) return;
    const max = Number(this.gradeMax ?? this.subject.maxScore);
    if (max <= 0) return;
    this.academic.addGrade(this.subject.id, this.gradeTitle, Number(this.gradeScore), max);
    this.gradeTitle = '';
    this.gradeScore = null;
  }

  removeGrade(gradeId: string): void {
    if (!this.subject) return;
    this.academic.removeGrade(this.subject.id, gradeId);
  }

  deleteSubject(): void {
    if (!this.subject) return;
    this.academic.deleteSubject(this.subject.id);
    this.router.navigate(['/dashboard']);
  }

  setIcon(icon: string): void {
    if (!this.subject) return;
    this.academic.updateSubjectAppearance(this.subject.id, { icon });
  }

  setColor(color: string): void {
    if (!this.subject) return;
    this.academic.updateSubjectAppearance(this.subject.id, { color });
  }

  setAvatar(avatarId: AcademicAvatarId): void {
    if (!this.subject) return;
    this.academic.updateSubjectAppearance(this.subject.id, { avatarId });
  }
}
