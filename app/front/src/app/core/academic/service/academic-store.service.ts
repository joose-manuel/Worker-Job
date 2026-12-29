import { Injectable, computed, inject, signal } from '@angular/core';
import {
  DEFAULT_APP_SETTINGS,
  SETTINGS_STORAGE_KEY,
  createAcademicSeed,
} from '../const/academic.const';
import {
  AcademicAvatarId,
  AcademicProfile,
  AcademicState,
  AcademicSubject,
  AcademicTask,
  AppSettings,
  CreateSubjectDto,
  GeneralConversation,
  SubjectFile,
  SubjectStats,
} from '../interfaces/academic.interfaces';
import {
  NotebookDetailJson,
  NotebookSummaryJson,
  NotebookTaskDetailJson,
} from '../interfaces/notebook-json.interfaces';
import { NotebooksJsonService } from './notebooks-json.service';

@Injectable({ providedIn: 'root' })
export class AcademicStoreService {
  private readonly notebooksApi = inject(NotebooksJsonService);

  private readonly state = signal<AcademicState>(this.notebooksApi.readDb());
  /** Señal ligera solo con metadatos básicos (usada por sidebar y dashboard). */
  readonly summaries = signal<NotebookSummaryJson[]>([]);
  /** Detalle cargado bajo demanda cuando el usuario abre un cuaderno. */
  readonly activeDetail = signal<NotebookDetailJson | null>(null);
  /** Chat y documentos de la tarea activa cargados bajo demanda. */
  readonly activeTaskDetail = signal<NotebookTaskDetailJson | null>(null);

  readonly addModalOpen = signal<boolean>(false);
  readonly settings = signal<AppSettings>(this.loadSettings());

  readonly profiles = computed(() => this.state().profiles);
  readonly activeProfile = computed<AcademicProfile>(() => {
    const s = this.state();
    return s.profiles.find((p) => p.id === s.activeProfileId) ?? s.profiles[0];
  });
  readonly subjects = computed(() => this.activeProfile().subjects);
  readonly conversations = computed<GeneralConversation[]>(() => {
    const list = this.activeProfile().conversations ?? this.defaultConversations();
    return [...list].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  });
  readonly totalFiles = computed(() =>
    this.summaries().reduce((acc, s) => acc + s.fileCount, 0)
  );
  readonly avgProgress = computed(() => {
    const list = this.summaries();
    if (!list.length) return 0;
    const sum = list.reduce((acc, s) => acc + s.percent, 0);
    return Math.round(sum / list.length);
  });

  constructor() {
    this.refreshSummaries();
  }

  refreshSummaries(): void {
    const profileId = this.activeProfile().id;
    this.notebooksApi.getNotebookSummaries(profileId).subscribe((res) => {
      this.summaries.set(res.items);
    });
  }

  /** Carga bajo demanda los datos completos del cuaderno (archivos, notas y títulos de tareas). */
  loadNotebookDetail(notebookId: string): void {
    const profileId = this.activeProfile().id;
    this.activeTaskDetail.set(null);
    this.notebooksApi.getNotebookDetail(profileId, notebookId).subscribe((detail) => {
      this.activeDetail.set(detail);
    });
  }

  /** Carga bajo demanda el chat y los documentos de una tarea específica. */
  loadTaskDetail(notebookId: string, taskId: string): void {
    const profileId = this.activeProfile().id;
    this.notebooksApi.getTaskDetail(profileId, notebookId, taskId).subscribe((detail) => {
      this.activeTaskDetail.set(detail);
    });
  }

  isExpanded(_id: string): boolean { return false; }
  toggleExpanded(_id: string): void {}
  expand(_id: string): void {}

  openAddModal(): void {
    this.addModalOpen.set(true);
  }

  closeAddModal(): void {
    this.addModalOpen.set(false);
  }

  switchProfile(profileId: string): void {
    this.notebooksApi.invalidateAll();
    this.activeDetail.set(null);
    this.activeTaskDetail.set(null);
    this.patchState((s) => ({ ...s, activeProfileId: profileId }));
    this.refreshSummaries();
  }

  resetDemo(): void {
    const fresh = createAcademicSeed();
    this.notebooksApi.invalidateAll();
    this.notebooksApi.writeDb(fresh);
    this.state.set(fresh);
    this.activeDetail.set(null);
    this.activeTaskDetail.set(null);
    this.refreshSummaries();
  }

  getSubject(id: string): AcademicSubject | undefined {
    return this.subjects().find((s) => s.id === id);
  }

  addSubject(dto: CreateSubjectDto): AcademicSubject {
    const profileId = this.activeProfile().id;
    const subj = this.notebooksApi.createNotebook(profileId, dto);
    this.state.set(this.notebooksApi.readDb());
    this.refreshSummaries();
    return subj;
  }

  /** Fix del bug al eliminar: borra en el servicio JSON, limpia cachés y refresca las señales de resumen. */
  deleteSubject(subjectId: string): void {
    const profileId = this.activeProfile().id;
    this.notebooksApi.deleteNotebook(profileId, subjectId);
    if (this.activeDetail()?.id === subjectId) {
      this.activeDetail.set(null);
      this.activeTaskDetail.set(null);
    }
    this.state.set(this.notebooksApi.readDb());
    this.refreshSummaries();
  }

  renameSubject(subjectId: string, newName: string): void {
    const clean = newName.trim();
    if (!clean) return;
    this.mutate(subjectId, (s) => ({ ...s, name: clean }));
  }

  togglePinSubject(subjectId: string): void {
    this.mutate(subjectId, (s) => ({ ...s, pinned: !s.pinned }));
  }

  updateSubjectAppearance(
    subjectId: string,
    patch: { icon?: string; color?: string; avatarId?: AcademicAvatarId }
  ): void {
    this.mutate(subjectId, (s) => ({ ...s, ...patch }));
  }

  updateActiveProfile(patch: Partial<Pick<AcademicProfile, 'name' | 'university' | 'career' | 'defaultMax' | 'defaultPass' | 'defaultUnit'>>): void {
    this.patchState((st) => ({
      ...st,
      profiles: st.profiles.map((p) => (p.id === st.activeProfileId ? { ...p, ...patch } : p)),
    }));
    this.refreshSummaries();
  }

  updateSettings(patch: Partial<AppSettings>): void {
    const next = { ...this.settings(), ...patch };
    this.settings.set(next);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
    }
  }

  exportSubjectsJson(): string {
    return JSON.stringify(this.activeProfile().subjects, null, 2);
  }

  private loadSettings(): AppSettings {
    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (raw) return { ...DEFAULT_APP_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
      } catch {
        // Fallback
      }
    }
    return { ...DEFAULT_APP_SETTINGS };
  }

  // ==================== CONVERSACIONES GENERALES ("Todo") ====================
  private defaultConversations(): GeneralConversation[] {
    return [
      { id: 'c1', title: 'Guía de Arneses y Embeddings', pinned: true, updatedAt: 'Hoy', messages: [] },
      { id: 'c2', title: 'Consulta de notas UNAD', pinned: false, updatedAt: 'Ayer', messages: [] },
      { id: 'c3', title: 'Vacantes Backend Go Jr', pinned: false, updatedAt: '5 dic', messages: [] },
    ];
  }

  private patchConversations(updater: (list: GeneralConversation[]) => GeneralConversation[]): void {
    this.patchState((st) => ({
      ...st,
      profiles: st.profiles.map((p) => {
        if (p.id !== st.activeProfileId) return p;
        const curr = p.conversations ?? this.defaultConversations();
        return { ...p, conversations: updater(curr) };
      }),
    }));
  }

  addConversation(title: string): GeneralConversation {
    const conv: GeneralConversation = {
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim() || 'Nueva conversación',
      pinned: false,
      updatedAt: 'Hoy',
      messages: [],
    };
    this.patchConversations((list) => [conv, ...list]);
    return conv;
  }

  renameConversation(convId: string, newTitle: string): void {
    const clean = newTitle.trim();
    if (!clean) return;
    this.patchConversations((list) =>
      list.map((c) => (c.id === convId ? { ...c, title: clean } : c))
    );
  }

  togglePinConversation(convId: string): void {
    this.patchConversations((list) =>
      list.map((c) => (c.id === convId ? { ...c, pinned: !c.pinned } : c))
    );
  }

  deleteConversation(convId: string): void {
    this.patchConversations((list) => list.filter((c) => c.id !== convId));
  }

  addFile(subjectId: string, name: string, type: SubjectFile['type'], ref: string): void {
    this.mutate(subjectId, (s) => ({
      ...s,
      files: [
        ...s.files,
        { id: `f-${Date.now()}`, name: name.trim(), type, ref: ref.trim() || 'local', indexed: true },
      ],
    }));
  }

  removeFile(subjectId: string, fileId: string): void {
    this.mutate(subjectId, (s) => ({
      ...s,
      files: s.files.filter((f) => f.id !== fileId),
    }));
  }

  addGrade(subjectId: string, title: string, score: number, max: number): void {
    this.mutate(subjectId, (s) => ({
      ...s,
      grades: [...s.grades, { id: `g-${Date.now()}`, title: title.trim(), score, max }],
    }));
  }

  removeGrade(subjectId: string, gradeId: string): void {
    this.mutate(subjectId, (s) => ({
      ...s,
      grades: s.grades.filter((g) => g.id !== gradeId),
    }));
  }

  createTask(subjectId: string, customTitle?: string, initialQuestion?: string): AcademicTask | undefined {
    const s = this.getSubject(subjectId);
    if (!s) return undefined;
    const nextNum = s.tasks.length + 1;
    const title = customTitle?.trim() || `Tarea ${nextNum}`;
    const task: AcademicTask = {
      id: `t-${Date.now()}`,
      title,
      dateLabel: 'Hoy',
      files: [],
      chat: [
        {
          id: `tm-${Date.now()}`,
          role: 'assistant',
          text: `Espacio creado para "${title}" en ${s.name}. Puedes subir documentos propios de esta tarea y conversar aquí usando también tus ${s.files.length} fuente(s) de la materia.`,
          meta: `${s.name} · ${s.files.length} fuente(s)`,
        },
      ],
    };

    if (initialQuestion?.trim()) {
      task.chat.push(
        { id: `tu-${Date.now() + 1}`, role: 'user', text: initialQuestion.trim() },
        {
          id: `ta-${Date.now() + 2}`,
          role: 'assistant',
          text: `Recibido sobre "${initialQuestion.trim()}". En ${s.name} tengo ${s.files.length} fuente(s) cargada(s) y ${this.formatScore(s)}/${s.maxScore} ${s.unit} registrados.`,
          meta: `${s.name} · ${title}`,
        }
      );
    }

    this.mutate(subjectId, (curr) => ({ ...curr, tasks: [task, ...curr.tasks] }));
    this.loadTaskDetail(subjectId, task.id);
    return task;
  }

  deleteTask(subjectId: string, taskId: string): void {
    if (this.activeTaskDetail()?.id === taskId) {
      this.activeTaskDetail.set(null);
    }
    this.mutate(subjectId, (s) => ({
      ...s,
      tasks: s.tasks.filter((t) => t.id !== taskId),
    }));
  }

  addTaskFile(subjectId: string, taskId: string, name: string, type: SubjectFile['type'], ref: string): void {
    this.mutate(subjectId, (s) => ({
      ...s,
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              files: [
                ...t.files,
                { id: `tf-${Date.now()}`, name: name.trim(), type, ref: ref.trim() || 'local', indexed: true },
              ],
            }
          : t
      ),
    }));
    this.loadTaskDetail(subjectId, taskId);
  }

  removeTaskFile(subjectId: string, taskId: string, fileId: string): void {
    this.mutate(subjectId, (s) => ({
      ...s,
      tasks: s.tasks.map((t) =>
        t.id === taskId ? { ...t, files: t.files.filter((f) => f.id !== fileId) } : t
      ),
    }));
    this.loadTaskDetail(subjectId, taskId);
  }

  sendTaskMessage(subjectId: string, taskId: string, text: string): void {
    const s = this.getSubject(subjectId);
    const t = s?.tasks.find((x) => x.id === taskId);
    if (!s || !t) return;
    const totalSources = s.files.length + t.files.length;
    const reply =
      `Entendido sobre "${t.title}". Tengo en contexto ${s.files.length} fuente(s) de ${s.name} y ${t.files.length} documento(s) propios de esta tarea.\n` +
      `Nota actual de la materia: ${this.formatScore(s)} / ${s.maxScore} ${s.unit}. ` +
      `Cuando termines la tarea, usa el botón "Agregar nota" arriba para actualizar tu calificación.`;

    this.mutate(subjectId, (curr) => ({
      ...curr,
      tasks: curr.tasks.map((item) =>
        item.id === taskId
          ? {
              ...item,
              chat: [
                ...item.chat,
                { id: `tu-${Date.now()}`, role: 'user', text },
                { id: `ta-${Date.now() + 1}`, role: 'assistant', text: reply, meta: `${totalSources} fuente(s) en contexto` },
              ],
            }
          : item
      ),
    }));
    this.loadTaskDetail(subjectId, taskId);
  }

  calcStats(subj: AcademicSubject): SubjectStats {
    const earned = subj.grades.reduce((acc, g) => acc + Number(g.score || 0), 0);
    const possible = subj.grades.reduce((acc, g) => acc + Number(g.max || 0), 0);
    const isCumulative = subj.maxScore >= 100 && subj.grades.some((g) => g.max < subj.maxScore);
    let currentScore = 0;
    let percent = 0;

    if (isCumulative) {
      currentScore = earned;
      percent = subj.maxScore > 0 ? Math.min(100, (earned / subj.maxScore) * 100) : 0;
    } else if (possible > 0) {
      currentScore = (earned / possible) * subj.maxScore;
      percent = Math.min(100, (earned / possible) * 100);
    }

    return {
      earned,
      possible,
      currentScore,
      percent,
      isCumulative,
      passing: currentScore >= subj.passScore,
    };
  }

  formatScore(subj: AcademicSubject): string {
    const st = this.calcStats(subj);
    return st.currentScore.toFixed(subj.maxScore <= 10 ? 1 : 0);
  }

  private mutate(subjectId: string, updater: (s: AcademicSubject) => AcademicSubject): void {
    const profileId = this.activeProfile().id;
    this.notebooksApi.mutateNotebook(profileId, subjectId, updater);
    this.state.set(this.notebooksApi.readDb());
    this.refreshSummaries();
    if (this.activeDetail()?.id === subjectId) {
      this.loadNotebookDetail(subjectId);
    }
  }

  private patchState(fn: (s: AcademicState) => AcademicState): void {
    const next = fn(this.state());
    this.state.set(next);
    this.notebooksApi.writeDb(next);
  }
}
