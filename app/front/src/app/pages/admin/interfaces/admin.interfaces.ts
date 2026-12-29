export type AdminTab = 'overview' | 'users' | 'config' | 'audit';
export type UserRole = 'admin' | 'student' | 'mentor';
export type UserStatus = 'active' | 'suspended' | 'pending';
export type UserPlan = 'byok' | 'free' | 'pro';
export type TimeRange = '7d' | '14d';
export type LogSeverity = 'info' | 'warn' | 'error';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  plan: UserPlan;
  preferredModel: string;
  tokensToday: number;
  tokensMonth: number;
  dailyQuota: number;
  requestsToday: number;
  docsCount: number;
  chunksCount: number;
  subjectsCount: number;
  activeSessions: number;
  errorRatePct: number;
  avgLatencyMs: number;
  estimatedCostUsd: number;
  ragAccess: boolean;
  jobsAccess: boolean;
  byokConfigured: boolean;
  lastActive: string;
  createdAt: string;
  notes?: string;
}

export interface DailyMetricPoint {
  date: string;
  label: string;
  tokens: number;
  requests: number;
  errors: number;
  avgLatencyMs: number;
}

export interface ModelUsageStat {
  model: string;
  provider: string;
  tokens: number;
  sharePct: number;
  avgLatencyMs: number;
  costUsd: number;
  tone: 'green' | 'cyan' | 'amber' | 'violet';
}

export interface ToolUsageStat {
  tool: string;
  calls: number;
  successPct: number;
  avgMs: number;
  tone: 'green' | 'cyan' | 'amber' | 'violet';
}

export interface AdminAuditLog {
  id: string;
  timestamp: string;
  severity: LogSeverity;
  source: string;
  actor: string;
  action: string;
  detail: string;
}

export interface AdminPlatformConfig {
  defaultDailyQuota: number;
  maxDocsPerUser: number;
  maxFileSizeMb: number;
  rateLimitPerMin: number;
  agentMaxSteps: number;
  agentTimeoutSec: number;
  streamingEnabled: boolean;
  byokEnabled: boolean;
  googleOAuthEnabled: boolean;
  jobScraperEnabled: boolean;
  ntfyBotEnabled: boolean;
  hitlApprovalsEnabled: boolean;
  allowNewRegistrations: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface InviteUserDraft {
  name: string;
  email: string;
  role: UserRole;
  plan: UserPlan;
  preferredModel: string;
  dailyQuota: number;
  ragAccess: boolean;
  jobsAccess: boolean;
}
