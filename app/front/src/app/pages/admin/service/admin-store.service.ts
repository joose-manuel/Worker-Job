import { Injectable, computed, signal } from '@angular/core';
import {
  AdminAuditLog,
  AdminPlatformConfig,
  AdminUser,
  InviteUserDraft,
  LogSeverity,
  TimeRange,
} from '../interfaces/admin.interfaces';
import {
  DAILY_METRICS_14D,
  INITIAL_ADMIN_USERS,
  INITIAL_AUDIT_LOGS,
  INITIAL_MODEL_STATS,
  INITIAL_PLATFORM_CONFIG,
  INITIAL_TOOL_STATS,
} from '../const/admin.const';

/**
 * Estado local reactivo del panel de administración (solo frontend / datos mock).
 * Cuando el backend exponga `/api/admin/*`, basta reemplazar las mutaciones aquí.
 */
@Injectable({ providedIn: 'root' })
export class AdminStoreService {
  readonly users = signal<AdminUser[]>(structuredClone(INITIAL_ADMIN_USERS));
  readonly config = signal<AdminPlatformConfig>(structuredClone(INITIAL_PLATFORM_CONFIG));
  readonly logs = signal<AdminAuditLog[]>(structuredClone(INITIAL_AUDIT_LOGS));
  readonly modelStats = signal(INITIAL_MODEL_STATS);
  readonly toolStats = signal(INITIAL_TOOL_STATS);
  readonly range = signal<TimeRange>('14d');

  readonly visibleDailyMetrics = computed(() => {
    const all = DAILY_METRICS_14D;
    return this.range() === '7d' ? all.slice(-7) : all;
  });

  readonly maxDailyTokens = computed(() =>
    Math.max(1, ...this.visibleDailyMetrics().map((d) => d.tokens)),
  );

  readonly kpis = computed(() => {
    const list = this.users();
    const active = list.filter((u) => u.status === 'active').length;
    const suspended = list.filter((u) => u.status === 'suspended').length;
    const pending = list.filter((u) => u.status === 'pending').length;
    const tokensToday = list.reduce((acc, u) => acc + u.tokensToday, 0);
    const tokensMonth = list.reduce((acc, u) => acc + u.tokensMonth, 0);
    const requestsToday = list.reduce((acc, u) => acc + u.requestsToday, 0);
    const docsTotal = list.reduce((acc, u) => acc + u.docsCount, 0);
    const chunksTotal = list.reduce((acc, u) => acc + u.chunksCount, 0);
    const costMonth = list.reduce((acc, u) => acc + u.estimatedCostUsd, 0);
    const activeSessions = list.reduce((acc, u) => acc + u.activeSessions, 0);
    const activeWithLatency = list.filter((u) => u.avgLatencyMs > 0);
    const avgLatency = activeWithLatency.length
      ? Math.round(activeWithLatency.reduce((acc, u) => acc + u.avgLatencyMs, 0) / activeWithLatency.length)
      : 0;
    const errorRate = list.length
      ? Number((list.reduce((acc, u) => acc + u.errorRatePct, 0) / list.length).toFixed(1))
      : 0;

    return {
      totalUsers: list.length,
      activeUsers: active,
      suspendedUsers: suspended,
      pendingUsers: pending,
      tokensToday,
      tokensMonth,
      requestsToday,
      docsTotal,
      chunksTotal,
      costMonth: Number(costMonth.toFixed(2)),
      activeSessions,
      avgLatency,
      errorRate,
    };
  });

  readonly topTokenUsers = computed(() =>
    [...this.users()]
      .sort((a, b) => b.tokensMonth - a.tokensMonth)
      .slice(0, 6),
  );

  readonly maxUserMonthTokens = computed(() =>
    Math.max(1, ...this.topTokenUsers().map((u) => u.tokensMonth)),
  );

  toggleUserStatus(userId: string): AdminUser | undefined {
    let updated: AdminUser | undefined;
    this.users.update((list) =>
      list.map((u) => {
        if (u.id !== userId) return u;
        const nextStatus = u.status === 'active' ? 'suspended' : 'active';
        updated = {
          ...u,
          status: nextStatus,
          activeSessions: nextStatus === 'suspended' ? 0 : u.activeSessions,
        };
        return updated;
      }),
    );
    if (updated) {
      this.pushLog(
        updated.status === 'active' ? 'info' : 'warn',
        'admin-panel',
        updated.status === 'active' ? 'Cuenta activada' : 'Cuenta desactivada',
        `${updated.email} cambió a estado ${updated.status}.`,
      );
    }
    return updated;
  }

  updateUser(patch: AdminUser): void {
    this.users.update((list) => list.map((u) => (u.id === patch.id ? { ...patch } : u)));
    this.pushLog(
      'info',
      'admin-panel',
      'Usuario editado',
      `${patch.email} · rol=${patch.role} · plan=${patch.plan} · cuota=${patch.dailyQuota.toLocaleString()}`,
    );
  }

  inviteUser(draft: InviteUserDraft): AdminUser {
    const now = new Date();
    const created: AdminUser = {
      id: `usr-${Date.now().toString(36)}`,
      name: draft.name.trim(),
      email: draft.email.trim().toLowerCase(),
      role: draft.role,
      status: 'pending',
      plan: draft.plan,
      preferredModel: draft.preferredModel,
      tokensToday: 0,
      tokensMonth: 0,
      dailyQuota: draft.dailyQuota,
      requestsToday: 0,
      docsCount: 0,
      chunksCount: 0,
      subjectsCount: 0,
      activeSessions: 0,
      errorRatePct: 0,
      avgLatencyMs: 0,
      estimatedCostUsd: 0,
      ragAccess: draft.ragAccess,
      jobsAccess: draft.jobsAccess,
      byokConfigured: draft.plan === 'byok',
      lastActive: 'Sin ingresos',
      createdAt: now.toISOString().slice(0, 10),
    };
    this.users.update((list) => [created, ...list]);
    this.pushLog('info', 'admin-panel', 'Usuario invitado', `Invitación enviada a ${created.email} (${created.role}).`);
    return created;
  }

  resetUserQuota(userId: string): AdminUser | undefined {
    let target: AdminUser | undefined;
    this.users.update((list) =>
      list.map((u) => {
        if (u.id !== userId) return u;
        target = { ...u, tokensToday: 0, requestsToday: 0 };
        return target;
      }),
    );
    if (target) {
      this.pushLog('info', 'quota-guard', 'Cuota diaria reiniciada', `Se reinició el contador de ${target.email}.`);
    }
    return target;
  }

  revokeUserSessions(userId: string): AdminUser | undefined {
    let target: AdminUser | undefined;
    this.users.update((list) =>
      list.map((u) => {
        if (u.id !== userId) return u;
        target = { ...u, activeSessions: 0 };
        return target;
      }),
    );
    if (target) {
      this.pushLog('warn', 'auth-guard', 'Sesiones revocadas', `Se cerraron las sesiones activas de ${target.email}.`);
    }
    return target;
  }

  deleteUser(userId: string): AdminUser | undefined {
    const target = this.users().find((u) => u.id === userId);
    if (!target) return undefined;
    this.users.update((list) => list.filter((u) => u.id !== userId));
    this.pushLog('warn', 'admin-panel', 'Cuenta eliminada', `Se eliminó la cuenta ${target.email} (mock local).`);
    return target;
  }

  saveConfig(next: AdminPlatformConfig): void {
    this.config.set({ ...next });
    this.pushLog(
      next.maintenanceMode ? 'warn' : 'info',
      'platform-config',
      'Configuración guardada',
      `cuota=${next.defaultDailyQuota} · rateLimit=${next.rateLimitPerMin}/min · mantenimiento=${next.maintenanceMode ? 'ON' : 'OFF'}`,
    );
  }

  exportUsersCsv(): string {
    const headers = [
      'id', 'name', 'email', 'role', 'status', 'plan', 'preferredModel',
      'tokensToday', 'tokensMonth', 'dailyQuota', 'requestsToday',
      'docsCount', 'chunksCount', 'errorRatePct', 'avgLatencyMs', 'estimatedCostUsd',
    ];
    const rows = this.users().map((u) =>
      headers
        .map((k) => `"${String(u[k as keyof AdminUser] ?? '').replace(/"/g, '""')}"`)
        .join(','),
    );
    this.pushLog('info', 'admin-panel', 'Exportación CSV', `Se exportaron ${this.users().length} usuarios.`);
    return [headers.join(','), ...rows].join('\n');
  }

  private pushLog(severity: LogSeverity, source: string, action: string, detail: string): void {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const timestamp = `${pad(now.getDate())}/${pad(now.getMonth() + 1)} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const entry: AdminAuditLog = {
      id: `log-${Date.now().toString(36)}`,
      timestamp,
      severity,
      source,
      actor: 'admin@nexo.edu',
      action,
      detail,
    };
    this.logs.update((list) => [entry, ...list]);
  }
}
