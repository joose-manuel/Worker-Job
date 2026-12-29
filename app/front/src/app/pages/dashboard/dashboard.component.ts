import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AcademicStoreService } from '@core/academic/service/academic-store.service';
import { AcademicSubject } from '@core/academic/interfaces/academic.interfaces';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { UiKpiCardComponent } from '@components/ui-kpi-card/ui-kpi-card.component';
import { UiCardComponent } from '@components/ui-card/ui-card.component';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiBadgeComponent } from '@components/ui-badge/ui-badge.component';
import { UiProgressBarComponent } from '@components/ui-progress-bar/ui-progress-bar.component';
import { UiPixelDevBgComponent } from '@components/ui-pixel-dev-bg/ui-pixel-dev-bg.component';

interface SubjectTelemetry {
  subject: AcademicSubject;
  tokens: number;
  sessions: number;
  files: number;
  percent: number;
  currentFormatted: string;
  missingToPass: number;
  missingFormatted: string;
  passing: boolean;
  priority: 'CRÍTICO' | 'REFUERZO' | 'AL DÍA';
  usageShare: number;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    AgentSpriteComponent,
    UiKpiCardComponent,
    UiCardComponent,
    UiButtonComponent,
    UiBadgeComponent,
    UiProgressBarComponent,
    UiPixelDevBgComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent {
  readonly academic = inject(AcademicStoreService);
  private readonly router = inject(Router);

  readonly contextLimit = 128000;

  readonly telemetry = computed<SubjectTelemetry[]>(() => {
    const subs = this.academic.subjects();
    const raw = subs.map((s) => {
      const st = this.academic.calcStats(s);
      const taskMsgs = s.tasks.reduce((acc, t) => acc + t.chat.length, 0);
      const taskFiles = s.tasks.reduce((acc, t) => acc + t.files.length, 0);
      const tokens =
        s.files.length * 1850 +
        taskFiles * 920 +
        s.tasks.length * 640 +
        taskMsgs * 410 +
        480;
      const missing = Math.max(0, s.passScore - st.currentScore);
      const dec = s.maxScore <= 10 ? 1 : 0;
      const priority: 'CRÍTICO' | 'REFUERZO' | 'AL DÍA' =
        st.percent < 45 ? 'CRÍTICO' : !st.passing ? 'REFUERZO' : 'AL DÍA';

      return {
        subject: s,
        tokens,
        sessions: s.tasks.length,
        files: s.files.length + taskFiles,
        percent: Math.round(st.percent),
        currentFormatted: st.currentScore.toFixed(dec),
        missingToPass: missing,
        missingFormatted: missing.toFixed(dec),
        passing: st.passing,
        priority,
        usageShare: 0,
      };
    });

    const maxTok = Math.max(1, ...raw.map((r) => r.tokens));
    return raw.map((r) => ({
      ...r,
      usageShare: Math.round((r.tokens / maxTok) * 100),
    }));
  });

  readonly byUsage = computed(() =>
    [...this.telemetry()].sort((a, b) => b.tokens - a.tokens)
  );

  readonly byStudyPriority = computed(() =>
    [...this.telemetry()].sort((a, b) => a.percent - b.percent)
  );

  readonly totalTokens = computed(() => {
    const subjTok = this.telemetry().reduce((acc, t) => acc + t.tokens, 0);
    const generalTok = this.academic.conversations().length * 760;
    return subjTok + generalTok;
  });

  readonly tokenBudgetPct = computed(() =>
    Math.min(100, Math.round((this.totalTokens() / this.contextLimit) * 100))
  );

  readonly totalSessions = computed(() =>
    this.telemetry().reduce((acc, t) => acc + t.sessions, 0) +
    this.academic.conversations().length
  );

  readonly passingCount = computed(() =>
    this.telemetry().filter((t) => t.passing).length
  );

  readonly topUsed = computed(() => this.byUsage()[0] ?? null);
  readonly topPriority = computed(() => this.byStudyPriority()[0] ?? null);

  priorityTone(priority: 'CRÍTICO' | 'REFUERZO' | 'AL DÍA'): 'red' | 'amber' | 'green' {
    if (priority === 'CRÍTICO') return 'red';
    if (priority === 'REFUERZO') return 'amber';
    return 'green';
  }

  progressTone(priority: 'CRÍTICO' | 'REFUERZO' | 'AL DÍA'): 'red' | 'amber' | 'green' {
    return this.priorityTone(priority);
  }

  formatTokens(n: number): string {
    if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
    return String(n);
  }

  openAddSubject(): void {
    this.router.navigate(['/materias/nueva']);
  }

  openSubject(subjectId: string): void {
    this.router.navigate(['/materias', subjectId]);
  }
}
