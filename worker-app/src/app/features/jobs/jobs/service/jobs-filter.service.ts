import { Injectable } from '@angular/core';
import { Application, Job } from '@core/interfaces';
import { applyLinkOf, daysSince, jobDateValue, jobSeenAt, jobSourceKey } from '@core/utils/job.utils';
import { JobFilters } from '../interfaces';

/**
 * Filtrado, orden y paginación del listado de empleos.
 *
 * Es lógica pura sobre arrays: no toca la API ni guarda estado, así que se
 * puede probar pasando ofertas y filtros.
 */
@Injectable({ providedIn: 'root' })
export class JobsFilterService {
  /** Aplica los filtros y ordena según `filters.sortBy`. */
  apply(jobs: Job[], filters: JobFilters, applications: Application[]): Job[] {
    const statusOf = (jobId: number) => applications.find((a) => a.jobId === jobId)?.status ?? 'found';
    const q = filters.text.trim().toLowerCase();

    return jobs
      .filter((job) => {
        const textOk =
          !q ||
          [job.title, job.company, job.location, job.applyUrl, job.url].some((v) => v?.toLowerCase().includes(q));
        const statusOk = !filters.status || statusOf(job.id) === filters.status;
        const matchOk = !filters.match || (job.matchPercent ?? 0) >= +filters.match;
        const sourceOk = this.matchesSource(job, filters.source);
        const hasLinkOk = this.matchesLink(job, filters.hasLink);
        const dateAgeOk = !filters.dateAge || daysSince(jobDateValue(job)) <= +filters.dateAge;
        return textOk && statusOk && matchOk && sourceOk && hasLinkOk && dateAgeOk;
      })
      .sort((a, b) => this.compare(a, b, filters.sortBy));
  }

  /** Recorta la página pedida del listado ya filtrado. */
  paginate(jobs: Job[], page: number, pageSize: number): Job[] {
    const start = (page - 1) * pageSize;
    return jobs.slice(start, start + pageSize);
  }

  /** Cuántas páginas necesita el listado. Siempre al menos una. */
  pageCount(total: number, pageSize: number): number {
    return Math.max(1, Math.ceil(total / pageSize));
  }

  /** "1–6", "7–12"… para el pie de la tabla. */
  rangeLabel(total: number, page: number, pageSize: number): string {
    if (total === 0) return '0–0';
    const from = (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, total);
    return `${from}–${to}`;
  }

  private matchesSource(job: Job, wanted: string): boolean {
    if (!wanted) return true;
    const source = jobSourceKey(job).toLowerCase();
    return wanted === 'other' ? source === 'other' : source === wanted;
  }

  private matchesLink(job: Job, wanted: string): boolean {
    if (wanted === 'yes') return !!applyLinkOf(job);
    if (wanted === 'no') return !applyLinkOf(job);
    return true;
  }

  private compare(a: Job, b: Job, sortBy: string): number {
    if (sortBy === 'match') {
      return (b.matchPercent ?? 0) - (a.matchPercent ?? 0);
    }
    if (sortBy === 'smart') {
      const dateDiff = new Date(jobSeenAt(b)).getTime() - new Date(jobSeenAt(a)).getTime();
      if (dateDiff !== 0) return dateDiff;
      return (b.matchPercent ?? 0) - (a.matchPercent ?? 0);
    }
    const dateA = new Date(jobDateValue(a)).getTime();
    const dateB = new Date(jobDateValue(b)).getTime();
    return sortBy === 'oldest' ? dateA - dateB : dateB - dateA;
  }
}
