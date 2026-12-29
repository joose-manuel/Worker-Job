import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiCardComponent } from '@components/ui-card/ui-card.component';
import { UiKpiCardComponent } from '@components/ui-kpi-card/ui-kpi-card.component';
import { UiInputComponent } from '@components/ui-input/ui-input.component';
import { UiSelectComponent } from '@components/ui-select/ui-select.component';
import { UiButtonComponent } from '@components/ui-button/ui-button.component';
import { UiBadgeComponent } from '@components/ui-badge/ui-badge.component';
import { UiToggleComponent } from '@components/ui-toggle/ui-toggle.component';
import { UiSliderComponent } from '@components/ui-slider/ui-slider.component';
import { UiProgressBarComponent } from '@components/ui-progress-bar/ui-progress-bar.component';
import { UiModalComponent } from '@components/ui-modal/ui-modal.component';
import { UiPaginationComponent } from '@components/ui-pagination/ui-pagination.component';
import { UiTextareaComponent } from '@components/ui-textarea/ui-textarea.component';
import { UiToastComponent } from '@components/ui-toast/ui-toast.component';
import { UiToastService } from '@components/ui-toast/service/ui-toast.service';
import { AdminStoreService } from './service/admin-store.service';
import {
  ADMIN_TABS,
  EDIT_PLAN_OPTIONS,
  EDIT_ROLE_OPTIONS,
  MODEL_OPTIONS,
  PLAN_OPTIONS,
  ROLE_OPTIONS,
  SEVERITY_OPTIONS,
  STATUS_OPTIONS,
} from './const/admin.const';
import {
  AdminPlatformConfig,
  AdminTab,
  AdminUser,
  DailyMetricPoint,
  InviteUserDraft,
  UserPlan,
  UserRole,
  UserStatus,
} from './interfaces/admin.interfaces';

@Component({
  selector: 'app-admin-page',
  standalone: true,
  imports: [
    CommonModule,
    UiCardComponent,
    UiKpiCardComponent,
    UiInputComponent,
    UiSelectComponent,
    UiButtonComponent,
    UiBadgeComponent,
    UiToggleComponent,
    UiSliderComponent,
    UiProgressBarComponent,
    UiModalComponent,
    UiPaginationComponent,
    UiTextareaComponent,
    UiToastComponent,
  ],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.css',
})
export class AdminComponent {
  readonly store = inject(AdminStoreService);
  readonly toast = inject(UiToastService);

  readonly tabs = ADMIN_TABS;
  readonly roleOptions = ROLE_OPTIONS;
  readonly editRoleOptions = EDIT_ROLE_OPTIONS;
  readonly statusOptions = STATUS_OPTIONS;
  readonly planOptions = PLAN_OPTIONS;
  readonly editPlanOptions = EDIT_PLAN_OPTIONS;
  readonly modelOptions = MODEL_OPTIONS;
  readonly severityOptions = SEVERITY_OPTIONS;

  activeTab = signal<AdminTab>('overview');
  readonly maxDailyTokens = computed(() => this.store.maxDailyTokens());
  readonly totalRangeTokens = computed(() =>
    this.store.visibleDailyMetrics().reduce((acc, pt) => acc + pt.tokens, 0),
  );
  hoveredDay = signal<DailyMetricPoint | null>(null);

  // Filtros de usuarios
  searchQuery = signal('');
  roleFilter = signal('all');
  statusFilter = signal('all');
  planFilter = signal('all');
  sortBy = signal<'tokensMonth' | 'tokensToday' | 'errorRatePct' | 'name'>('tokensMonth');
  page = signal(1);
  readonly pageSize = 6;

  // Filtros de auditoría
  logSearch = signal('');
  logSeverity = signal('all');

  // Modales
  selectedUser = signal<AdminUser | null>(null);
  editingUser = signal<AdminUser | null>(null);
  inviteOpen = signal(false);
  inviteDraft = signal<InviteUserDraft>({
    name: '',
    email: '',
    role: 'student',
    plan: 'free',
    preferredModel: 'gemini-2.5-flash',
    dailyQuota: 60000,
    ragAccess: true,
    jobsAccess: true,
  });

  // Borrador editable de configuración global
  configDraft: AdminPlatformConfig = structuredClone(this.store.config());

  readonly sortOptions = [
    { label: 'Mayor consumo mensual', value: 'tokensMonth' },
    { label: 'Mayor consumo hoy', value: 'tokensToday' },
    { label: 'Mayor tasa de error', value: 'errorRatePct' },
    { label: 'Nombre (A–Z)', value: 'name' },
  ];

  readonly filteredUsers = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const role = this.roleFilter();
    const status = this.statusFilter();
    const plan = this.planFilter();
    const sort = this.sortBy();

    return [...this.store.users()]
      .filter((u) => {
        if (role !== 'all' && u.role !== role) return false;
        if (status !== 'all' && u.status !== status) return false;
        if (plan !== 'all' && u.plan !== plan) return false;
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.preferredModel.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sort === 'name') return a.name.localeCompare(b.name);
        return b[sort] - a[sort];
      });
  });

  readonly pagedUsers = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return this.filteredUsers().slice(start, start + this.pageSize);
  });

  readonly filteredLogs = computed(() => {
    const q = this.logSearch().trim().toLowerCase();
    const sev = this.logSeverity();
    return this.store.logs().filter((l) => {
      if (sev !== 'all' && l.severity !== sev) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.detail.toLowerCase().includes(q) ||
        l.source.toLowerCase().includes(q) ||
        l.actor.toLowerCase().includes(q)
      );
    });
  });

  formatK(value: number): string {
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
    if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
    return String(value);
  }

  barHeightPct(tokens: number): number {
    return Math.max(6, Math.round((tokens / this.store.maxDailyTokens()) * 100));
  }

  userBarPct(tokens: number): number {
    return Math.max(4, Math.round((tokens / this.store.maxUserMonthTokens()) * 100));
  }

  quotaPct(u: AdminUser): number {
    if (u.dailyQuota <= 0) return 0;
    return Math.min(100, Math.round((u.tokensToday / u.dailyQuota) * 100));
  }

  kpiQuotaTone(u: AdminUser): 'green' | 'amber' {
    return this.quotaPct(u) >= 70 ? 'amber' : 'green';
  }

  quotaTone(u: AdminUser): 'green' | 'amber' | 'red' {
    const pct = this.quotaPct(u);
    if (pct >= 90) return 'red';
    if (pct >= 70) return 'amber';
    return 'green';
  }

  statusTone(status: UserStatus): 'green' | 'amber' | 'red' {
    if (status === 'active') return 'green';
    if (status === 'pending') return 'amber';
    return 'red';
  }

  statusLabel(status: UserStatus): string {
    if (status === 'active') return 'ACTIVO';
    if (status === 'pending') return 'PENDIENTE';
    return 'INACTIVO';
  }

  roleTone(role: UserRole): 'violet' | 'cyan' | 'neutral' {
    if (role === 'admin') return 'violet';
    if (role === 'mentor') return 'cyan';
    return 'neutral';
  }

  logTone(severity: 'info' | 'warn' | 'error'): 'cyan' | 'amber' | 'red' {
    if (severity === 'error') return 'red';
    if (severity === 'warn') return 'amber';
    return 'cyan';
  }

  setFilter(kind: 'search' | 'role' | 'status' | 'plan' | 'sort', value: string): void {
    this.page.set(1);
    if (kind === 'search') this.searchQuery.set(value);
    else if (kind === 'role') this.roleFilter.set(value);
    else if (kind === 'status') this.statusFilter.set(value);
    else if (kind === 'plan') this.planFilter.set(value);
    else this.sortBy.set(value as 'tokensMonth' | 'tokensToday' | 'errorRatePct' | 'name');
  }

  toggleStatus(user: AdminUser): void {
    const updated = this.store.toggleUserStatus(user.id);
    if (!updated) return;
    if (this.selectedUser()?.id === updated.id) this.selectedUser.set(updated);
    this.toast.show(
      updated.status === 'active' ? 'Cuenta activada' : 'Cuenta desactivada',
      `${updated.name} ahora está ${this.statusLabel(updated.status).toLowerCase()}.`,
      updated.status === 'active' ? 'green' : 'amber',
    );
  }

  openDetail(user: AdminUser): void {
    this.selectedUser.set(user);
  }

  openEdit(user: AdminUser): void {
    this.editingUser.set({ ...user });
  }

  saveEdit(): void {
    const draft = this.editingUser();
    if (!draft || !draft.name.trim() || !draft.email.trim()) return;
    this.store.updateUser(draft);
    if (this.selectedUser()?.id === draft.id) this.selectedUser.set({ ...draft });
    this.editingUser.set(null);
    this.toast.show('Usuario actualizado', `Cambios guardados para ${draft.email}.`, 'green');
  }

  resetQuota(user: AdminUser): void {
    const updated = this.store.resetUserQuota(user.id);
    if (!updated) return;
    if (this.selectedUser()?.id === updated.id) this.selectedUser.set(updated);
    this.toast.show('Cuota reiniciada', `Tokens de hoy en 0 para ${updated.email}.`, 'cyan');
  }

  revokeSessions(user: AdminUser): void {
    const updated = this.store.revokeUserSessions(user.id);
    if (!updated) return;
    if (this.selectedUser()?.id === updated.id) this.selectedUser.set(updated);
    this.toast.show('Sesiones revocadas', `Se cerraron las sesiones activas de ${updated.email}.`, 'amber');
  }

  removeUser(user: AdminUser): void {
    const removed = this.store.deleteUser(user.id);
    if (!removed) return;
    if (this.selectedUser()?.id === removed.id) this.selectedUser.set(null);
    this.editingUser.set(null);
    this.toast.show('Cuenta eliminada', `${removed.email} fue removida del listado local.`, 'red');
  }

  submitInvite(): void {
    const draft = this.inviteDraft();
    if (!draft.name.trim() || !draft.email.trim()) {
      this.toast.show('Faltan datos', 'Ingresa nombre y correo para invitar al usuario.', 'amber');
      return;
    }
    const created = this.store.inviteUser(draft);
    this.inviteOpen.set(false);
    this.inviteDraft.set({
      name: '',
      email: '',
      role: 'student',
      plan: 'free',
      preferredModel: 'gemini-2.5-flash',
      dailyQuota: this.store.config().defaultDailyQuota,
      ragAccess: true,
      jobsAccess: true,
    });
    this.toast.show('Invitación creada', `${created.email} agregado en estado pendiente.`, 'green');
  }

  setEditRole(value: string): void {
    const u = this.editingUser();
    if (u) this.editingUser.set({ ...u, role: value as UserRole });
  }

  setEditPlan(value: string): void {
    const u = this.editingUser();
    if (u) this.editingUser.set({ ...u, plan: value as UserPlan });
  }

  setEditStatus(value: string): void {
    const u = this.editingUser();
    if (u) this.editingUser.set({ ...u, status: value as UserStatus });
  }

  setEditField<K extends keyof AdminUser>(key: K, value: AdminUser[K]): void {
    const u = this.editingUser();
    if (u) this.editingUser.set({ ...u, [key]: value });
  }

  setInviteField<K extends keyof InviteUserDraft>(key: K, value: InviteUserDraft[K]): void {
    this.inviteDraft.update((d) => ({ ...d, [key]: value }));
  }

  saveConfig(): void {
    this.store.saveConfig(this.configDraft);
    this.toast.show('Configuración guardada', 'Límites y flags globales actualizados (mock local).', 'green');
  }

  exportCsv(): void {
    const csv = this.store.exportUsersCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nexo-usuarios-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    this.toast.show('CSV descargado', 'Exportación de métricas por usuario completada.', 'cyan');
  }
}
