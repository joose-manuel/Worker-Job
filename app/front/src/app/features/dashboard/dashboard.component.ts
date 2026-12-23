import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '@core/services/auth.service';
import { MATCH_OPTIONS, NO_APPLICATION_BADGE, T, badgeForStatus } from '@core/const';
import { Application, Job, StatusBadge, WorkerConfig } from '@core/interfaces';
import { daysSince } from '@core/utils/job.utils';
import { DashboardService } from './dashboard/service';
import { DASHBOARD_PAGE_SIZE } from './dashboard/const';
import { DashboardFilters } from './dashboard/interfaces';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: './dashboard/dashboard.component.html',
  styleUrl: './dashboard/dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  private readonly service = inject(DashboardService);
  private readonly auth = inject(AuthService);

  jobs: Job[] = [];
  applications: Application[] = [];
  config: WorkerConfig | null = null;
  user: { name: string } | null = null;
  filters: DashboardFilters = { text: '', status: '', match: 0 };
  page = 1;
  pageSize = DASHBOARD_PAGE_SIZE;

  readonly t = T.dashboard;
  readonly tPrev = T.common.prev;
  readonly tNext = T.common.next;
  readonly matchOptions = MATCH_OPTIONS;
  readonly dateFormat = T.jobs.dateFormat;
  readonly interviewFormat = T.dashboard.interviewFormat;
  readonly daysSince = daysSince;

  ngOnInit() {
    this.service.loadJobs().subscribe((data) => (this.jobs = data));
    this.service.loadApplications().subscribe((data) => (this.applications = data));
    this.service.loadConfig().subscribe((data) => (this.config = data));
    this.auth.currentUser$.subscribe((u) => (this.user = u));
  }

  get interviews() {
    return this.applications.filter((a) => a.status === 'interview' && a.interviewAt);
  }

  appFor(jobId: number): Application | undefined {
    return this.applications.find((a) => a.jobId === jobId);
  }

  statusBadge(job: Job): StatusBadge {
    const app = this.appFor(job.id);
    if (!app) return NO_APPLICATION_BADGE;
    return badgeForStatus(app.status);
  }

  get filteredJobs(): Job[] {
    const q = this.filters.text.trim().toLowerCase();
    return this.jobs.filter((job) => {
      const textOk = !q || [job.title, job.company, job.location, job.status].some((v) => v?.toLowerCase().includes(q));
      const statusOk = !this.filters.status || job.status === this.filters.status;
      const matchOk = !this.filters.match || (job.matchPercent ?? 0) >= +this.filters.match;
      return textOk && statusOk && matchOk;
    });
  }

  get totalPages() {
    return Math.max(1, Math.ceil(this.filteredJobs.length / this.pageSize));
  }

  get pageJobs(): Job[] {
    const start = (this.page - 1) * this.pageSize;
    return this.filteredJobs.slice(start, start + this.pageSize);
  }

  remove(id: number) {
    this.service.removeJob(id).subscribe(() => {
      this.jobs = this.jobs.filter((j) => j.id !== id);
    });
  }
}
