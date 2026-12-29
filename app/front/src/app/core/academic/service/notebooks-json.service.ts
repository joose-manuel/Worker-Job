import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { ACADEMIC_STORAGE_KEY, createAcademicSeed } from '../const/academic.const';
import {
  AcademicState,
  AcademicSubject,
  AcademicTask,
  CreateSubjectDto,
  SubjectFile,
} from '../interfaces/academic.interfaces';
import {
  NotebookDetailJson,
  NotebookListResponseJson,
  NotebookSummaryJson,
  NotebookTaskDetailJson,
} from '../interfaces/notebook-json.interfaces';

/**
 * Servicio provisional de Cuadernos/Materias que extrae la semilla desde `data/notebooks.mock.json`
 * y persiste cambios en localStorage con deduplicación estricta por ID.
 */
@Injectable({ providedIn: 'root' })
export class NotebooksJsonService {
  private readonly detailCache = new Map<string, NotebookDetailJson>();
  private readonly taskCache = new Map<string, NotebookTaskDetailJson>();
  private idCounter = 0;

  private nextId(prefix: string): string {
    this.idCounter += 1;
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}-${crypto.randomUUID()}`;
    }
    return `${prefix}-${Date.now()}-${this.idCounter}-${Math.random().toString(36).slice(2, 7)}`;
  }

  private dedupeSubjects(subjects: AcademicSubject[]): AcademicSubject[] {
    const seenIds = new Set<string>();
    const result: AcademicSubject[] = [];
    for (const s of subjects) {
      if (!s || !s.id || seenIds.has(s.id)) continue;
      seenIds.add(s.id);
      result.push(s);
    }
    return result;
  }

  private sanitizeDb(state: AcademicState): AcademicState {
    const seenProfiles = new Set<string>();
    const profiles = (state.profiles ?? [])
      .filter((p) => {
        if (!p || !p.id || seenProfiles.has(p.id)) return false;
        seenProfiles.add(p.id);
        return true;
      })
      .map((p) => ({
        ...p,
        subjects: this.dedupeSubjects(p.subjects ?? []),
      }));
    return {
      activeProfileId: state.activeProfileId || profiles[0]?.id || 'p1',
      profiles: profiles.length ? profiles : createAcademicSeed().profiles,
    };
  }

  getNotebookSummaries(profileId: string): Observable<NotebookListResponseJson> {
    const db = this.readDb();
    const profile = db.profiles.find((p) => p.id === profileId) ?? db.profiles[0];
    const items = this.dedupeSubjects(profile.subjects)
      .map((s) => this.toSummary(profile.id, s))
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
    return of({
      profileId: profile.id,
      items,
      total: items.length,
      source: 'mock-json',
    });
  }

  getNotebookDetail(profileId: string, notebookId: string): Observable<NotebookDetailJson | null> {
    const cacheKey = `${profileId}:${notebookId}`;
    const cached = this.detailCache.get(cacheKey);
    if (cached) return of(cached);

    const db = this.readDb();
    const profile = db.profiles.find((p) => p.id === profileId);
    const subj = profile?.subjects.find((s) => s.id === notebookId);
    if (!subj) return of(null);

    const detail: NotebookDetailJson = {
      id: subj.id,
      profileId,
      files: [...subj.files],
      grades: [...subj.grades],
      tasks: subj.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        dateLabel: t.dateLabel,
        fileCount: t.files.length,
      })),
    };
    this.detailCache.set(cacheKey, detail);
    return of(detail);
  }

  getTaskDetail(
    profileId: string,
    notebookId: string,
    taskId: string
  ): Observable<NotebookTaskDetailJson | null> {
    const cacheKey = `${profileId}:${notebookId}:${taskId}`;
    const cached = this.taskCache.get(cacheKey);
    if (cached) return of(cached);

    const db = this.readDb();
    const subj = db.profiles
      .find((p) => p.id === profileId)
      ?.subjects.find((s) => s.id === notebookId);
    const task = subj?.tasks.find((t) => t.id === taskId);
    if (!task) return of(null);

    const detail: NotebookTaskDetailJson = {
      id: task.id,
      notebookId,
      title: task.title,
      dateLabel: task.dateLabel,
      files: [...task.files],
      chat: [...task.chat],
    };
    this.taskCache.set(cacheKey, detail);
    return of(detail);
  }

  createNotebook(profileId: string, dto: CreateSubjectDto): AcademicSubject {
    const db = this.readDb();
    const profile = db.profiles.find((p) => p.id === profileId);
    const subj: AcademicSubject = {
      id: this.nextId('s'),
      name: dto.name.trim(),
      desc: dto.desc.trim(),
      avatarId: dto.avatarId,
      icon: dto.icon || 'pi pi-book',
      color: dto.color,
      maxScore: dto.maxScore > 0 ? dto.maxScore : 500,
      passScore: dto.passScore >= 0 ? dto.passScore : 0,
      unit: dto.unit.trim() || 'pts',
      files: [],
      grades: [],
      tasks: [],
      chat: [],
    };
    if (profile) {
      profile.subjects = this.dedupeSubjects([...profile.subjects, subj]);
      this.writeDb(db);
    }
    this.invalidateNotebook(profileId, subj.id);
    return subj;
  }

  deleteNotebook(profileId: string, notebookId: string): boolean {
    const db = this.readDb();
    const profile = db.profiles.find((p) => p.id === profileId);
    if (!profile) return false;

    const before = profile.subjects.length;
    profile.subjects = profile.subjects.filter((s) => s.id !== notebookId);
    const deleted = profile.subjects.length < before;
    if (deleted) {
      this.writeDb(db);
      this.invalidateNotebook(profileId, notebookId);
    }
    return deleted;
  }

  invalidateNotebook(profileId: string, notebookId: string): void {
    this.detailCache.delete(`${profileId}:${notebookId}`);
    for (const key of Array.from(this.taskCache.keys())) {
      if (key.startsWith(`${profileId}:${notebookId}:`)) {
        this.taskCache.delete(key);
      }
    }
  }

  invalidateAll(): void {
    this.detailCache.clear();
    this.taskCache.clear();
  }

  mutateNotebook(
    profileId: string,
    notebookId: string,
    updater: (s: AcademicSubject) => AcademicSubject
  ): void {
    const db = this.readDb();
    const profile = db.profiles.find((p) => p.id === profileId);
    if (!profile) return;
    profile.subjects = this.dedupeSubjects(
      profile.subjects.map((s) => (s.id === notebookId ? updater(s) : s))
    );
    this.writeDb(db);
    this.invalidateNotebook(profileId, notebookId);
  }

  readDb(): AcademicState {
    if (typeof localStorage === 'undefined') {
      return createAcademicSeed();
    }
    try {
      const raw = localStorage.getItem(ACADEMIC_STORAGE_KEY);
      if (raw) {
        return this.sanitizeDb(JSON.parse(raw) as AcademicState);
      }
    } catch {
      // Fallback
    }
    const seed = this.sanitizeDb(createAcademicSeed());
    this.writeDb(seed);
    return seed;
  }

  writeDb(state: AcademicState): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(ACADEMIC_STORAGE_KEY, JSON.stringify(this.sanitizeDb(state)));
    } catch {
      // Ignore storage errors
    }
  }

  private toSummary(profileId: string, s: AcademicSubject): NotebookSummaryJson {
    const earned = s.grades.reduce((acc, g) => acc + Number(g.score || 0), 0);
    const possible = s.grades.reduce((acc, g) => acc + Number(g.max || 0), 0);
    const isCumulative = s.maxScore >= 100 && s.grades.some((g) => g.max < s.maxScore);
    let currentScore = 0;
    let percent = 0;
    if (isCumulative) {
      currentScore = earned;
      percent = s.maxScore > 0 ? Math.min(100, (earned / s.maxScore) * 100) : 0;
    } else if (possible > 0) {
      currentScore = (earned / possible) * s.maxScore;
      percent = Math.min(100, (earned / possible) * 100);
    }

    return {
      id: s.id,
      profileId,
      name: s.name,
      desc: s.desc,
      avatarId: s.avatarId,
      icon: s.icon || 'pi pi-book',
      color: s.color,
      maxScore: s.maxScore,
      passScore: s.passScore,
      unit: s.unit,
      fileCount: s.files.length,
      gradeCount: s.grades.length,
      taskCount: s.tasks.length,
      currentScore,
      percent,
      passing: currentScore >= s.passScore,
      pinned: !!s.pinned,
      updatedAt: new Date().toISOString(),
    };
  }
}

export type { AcademicTask, SubjectFile };
