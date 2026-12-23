import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { COPY_FEEDBACK_MS, T, classForStatus, labelForStatus } from '@core/const';
import { Application, Job } from '@core/interfaces';
import { applyLinkOf, daysSince, jobDateLabel, jobDateValue, jobSourceKey, jobSourceLabel, toLocalInput } from '@core/utils/job.utils';
import { ApplicationsService } from './applications/service';
import { APPLICATION_STATUS_OPTIONS, APPLICATION_STATUS_UPDATE_OPTIONS } from './applications/const';

@Component({
  selector: 'app-applications',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './applications/applications.component.html',
  styleUrl: './applications/applications.component.css',
})
export class ApplicationsComponent implements OnInit {
  private readonly service = inject(ApplicationsService);

  applications: Application[] = [];
  copying: number | null = null;
  copied: Record<number, boolean> = {};
  loadError: string | null = null;

  readonly t = T.applications;
  readonly statusOptions = APPLICATION_STATUS_OPTIONS;
  readonly updateOptions = APPLICATION_STATUS_UPDATE_OPTIONS;
  readonly interviewTitle = T.applications.interviewTitle;

  readonly toLocal = toLocalInput;
  readonly jobDateValue = jobDateValue;
  readonly jobDateLabel = jobDateLabel;
  readonly daysSince = daysSince;
  readonly sourceLabel = jobSourceLabel;
  readonly jobSourceKey = jobSourceKey;

  ngOnInit() {
    this.load();
  }

  load() {
    this.service.list().subscribe({
      next: (data) => (this.applications = data),
      error: (err) => (this.loadError = err?.error?.message ?? T.errors.loadApplications),
    });
  }

  update(id: number, dto: Record<string, unknown>) {
    this.service.update(id, dto).subscribe(() => this.load());
  }

  remove(id: number) {
    this.service.remove(id).subscribe(() => this.load());
  }

  statusLabel(status: string): string {
    return labelForStatus(status);
  }

  statusClass(status: string): string {
    return classForStatus(status);
  }

  /** Copia el link de la oferta postulada, con fallback sin clipboard. */
  async copyApplyLink(job: Job) {
    const link = applyLinkOf(job);
    if (!link) return;
    this.copying = job.id;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const el = document.createElement('textarea');
      el.value = link;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      el.remove();
    }
    this.copied[job.id] = true;
    setTimeout(() => (this.copied[job.id] = false), COPY_FEEDBACK_MS);
    this.copying = null;
  }
}
