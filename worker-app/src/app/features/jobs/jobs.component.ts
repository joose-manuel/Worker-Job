import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { COPY_FEEDBACK_MS, MATCH_OPTIONS, NO_APPLICATION_BADGE, T, badgeForStatus } from '@core/const';
import { Application, Job, StatusBadge, WorkerConfig } from '@core/interfaces';
import { applyLinkOf, daysSince, jobDateLabel, jobDateValue, jobSeenAt, jobSourceKey, jobSourceLabel } from '@core/utils/job.utils';
import { JobsFilterService, JobsService, ScanService } from './jobs/service';
import {
  DATE_AGE_OPTIONS,
  EMPTY_JOB_FILTERS,
  JOB_SOURCE_OPTIONS,
  JOB_STATUS_OPTIONS,
  MATCH_CLASSES,
  MATCH_THRESHOLDS,
  OPEN_COOLDOWN_MS,
  PAGE_SIZE_OPTIONS,
  SORT_OPTIONS,
  ScanText,
} from './jobs/const';
import { JobFilters, ScanDebug, ScanEvents } from './jobs/interfaces';

@Component({
  selector: 'app-jobs',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './jobs/jobs.component.html',
  styleUrl: './jobs/jobs.component.css',
})
export class JobsComponent implements OnInit, OnDestroy {
  private readonly jobsService = inject(JobsService);
  private readonly scanService = inject(ScanService);
  private readonly filter = inject(JobsFilterService);

  jobs: Job[] = [];
  applications: Application[] = [];
  scanning = false;
  scanError: string | null = null;
  loadError: string | null = null;
  checkError: string | null = null;
  debug: ScanDebug | null = null;
  copying: number | null = null;
  copied: Record<number, boolean> = {};
  previewJob: Job | null = null;
  openCooldownUntil = 0;
  openCountdown = 0;
  openingId: number | null = null;
  runId: number | null = null;
  scanStatusLabel = '';
  queuedPortals: string[] = [];
  lastRunAt: string | null = null;
  filtersOpen = false;
  page = 1;
  pageSize = PAGE_SIZE_OPTIONS[0].value;
  filters: JobFilters = { ...EMPTY_JOB_FILTERS };
  pendingFilters: JobFilters = { ...EMPTY_JOB_FILTERS };
  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  /** Textos y opciones expuestos a la plantilla. */
  readonly t = T.jobs;
  readonly tPrev = T.common.prev;
  readonly tNext = T.common.next;
  readonly dbg = T.jobsDebug;
  readonly f = T.jobsFilters;
  readonly card = T.jobCard;
  readonly statusOptions = T.status;
  readonly dateAgeOptions = DATE_AGE_OPTIONS;
  readonly matchOptions = MATCH_OPTIONS;
  readonly sortOptions = SORT_OPTIONS;
  readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  readonly sourceOptions = JOB_SOURCE_OPTIONS;
  readonly jobStatusOptions = JOB_STATUS_OPTIONS;

  readonly jobDateValue = jobDateValue;
  readonly jobDateLabel = jobDateLabel;
  readonly daysSince = daysSince;
  readonly sourceLabel = jobSourceLabel;
  readonly jobSourceKey = jobSourceKey;
  readonly jobSeenAt = jobSeenAt;

  ngOnInit() {
    this.load();
    this.refreshLastRun();
    this.refreshApplications();
  }

  ngOnDestroy() {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    this.scanService.stop();
  }

  // ------------------------------------------------------------------ datos

  load() {
    this.loadError = null;
    this.jobsService.loadJobs().subscribe({
      next: (data) => (this.jobs = data),
      error: (err) => {
        this.loadError = err?.error?.message ?? err?.message ?? T.errors.loadJobs;
      },
    });
  }

  private refreshApplications() {
    this.jobsService.loadApplications().subscribe((data) => (this.applications = data));
  }

  private refreshLastRun() {
    this.jobsService.loadWorkerConfig().subscribe((data: WorkerConfig) => {
      this.lastRunAt = data?.lastRunAt ?? null;
    });
  }

  remove(id: number) {
    this.jobsService.removeJob(id).subscribe(() => this.load());
  }

  // ------------------------------------------------------- postulaciones

  appFor(jobId: number): Application | undefined {
    return this.applications.find((a) => a.jobId === jobId);
  }

  isSaved(job: Job): boolean {
    return !!this.appFor(job.id);
  }

  toggleSave(job: Job) {
    const app = this.appFor(job.id);
    if (app) {
      this.jobsService.deleteApplication(app.id).subscribe(() => {
        this.applications = this.applications.filter((a) => a.id !== app.id);
      });
    } else {
      this.jobsService.saveApplication(job.id).subscribe((created) => {
        this.applications = [created, ...this.applications];
      });
    }
  }

  statusBadge(job: Job): StatusBadge {
    const app = this.appFor(job.id);
    if (!app) return NO_APPLICATION_BADGE;
    return badgeForStatus(app.status);
  }

  // -------------------------------------------------------------- escaneo

  scan() {
    this.scanning = true;
    this.scanError = null;
    this.debug = null;

    const events: ScanEvents = {
      onEnqueued: (res) => {
        this.runId = res.runId;
        this.queuedPortals = res.portals ?? [];
      },
      onStatus: (label) => (this.scanStatusLabel = label),
      onDone: (run) => {
        this.scanning = false;
        this.debug = run.debug ?? null;
        if (run.jobs?.length) {
          this.jobs = run.jobs;
        } else {
          this.load();
        }
        this.refreshLastRun();
        this.refreshApplications();
      },
      onError: (message, debug) => {
        this.scanning = false;
        this.scanError = message;
        this.debug = debug;
      },
    };

    this.scanService.start(events);
  }

  isNew(job: Job): boolean {
    if (!job.lastSeenAt || !this.lastRunAt) return false;
    return new Date(job.lastSeenAt).getTime() >= new Date(this.lastRunAt).getTime();
  }

  // --------------------------------------------------------- abrir oferta

  openOffer(job: Job) {
    if (this.openCountdown > 0 || this.openingId !== null) return;
    const link = applyLinkOf(job);
    if (!link) return;
    this.openingId = job.id;
    this.checkError = null;
    this.jobsService.checkOffer(job.id).subscribe({
      next: (res) => {
        this.openingId = null;
        if (res.ok) {
          window.open(res.url || link, '_blank', 'noopener');
          this.checkError = null;
        } else {
          this.checkError = res.status === 403 ? T.errors.offerBlocked : ScanText.offerFailed(res.status);
        }
        this.startCooldown();
      },
      error: (err) => {
        this.openingId = null;
        this.checkError = err?.error?.message ?? T.errors.offerCheck;
        this.startCooldown();
      },
    });
  }

  private startCooldown() {
    this.openCooldownUntil = Date.now() + OPEN_COOLDOWN_MS;
    this.updateCountdown();
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
    }
    this.countdownTimer = setInterval(() => {
      if (!this.updateCountdown()) {
        clearInterval(this.countdownTimer!);
        this.countdownTimer = null;
      }
    }, 1000);
  }

  private updateCountdown(): boolean {
    const remaining = Math.max(0, Math.ceil((this.openCooldownUntil - Date.now()) / 1000));
    this.openCountdown = remaining;
    return remaining > 0;
  }

  /** Copia el link de postulación con fallback para navegadores sin clipboard. */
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

  // ------------------------------------------------------------------ vista

  togglePreview(job: Job) {
    this.previewJob = this.previewJob === job ? null : job;
  }

  matchClass(job: Job): string {
    const score = job.matchPercent ?? 0;
    if (score >= MATCH_THRESHOLDS.high) return MATCH_CLASSES.high;
    if (score >= MATCH_THRESHOLDS.mid) return MATCH_CLASSES.mid;
    return MATCH_CLASSES.low;
  }

  get filteredJobs(): Job[] {
    return this.filter.apply(this.jobs, this.filters, this.applications);
  }

  applyFilters() {
    this.filters = { ...this.pendingFilters };
    this.goToPage(1);
  }

  goToPage(p: number) {
    this.page = Math.max(1, Math.min(p, this.totalPages));
  }

  prevPage() {
    this.goToPage(this.page - 1);
  }

  nextPage() {
    this.goToPage(this.page + 1);
  }

  get totalPages() {
    return this.filter.pageCount(this.filteredJobs.length, this.pageSize);
  }

  get pageJobs(): Job[] {
    return this.filter.paginate(this.filteredJobs, this.page, this.pageSize);
  }

  get pageRange(): string {
    return this.filter.rangeLabel(this.filteredJobs.length, this.page, this.pageSize);
  }
}
