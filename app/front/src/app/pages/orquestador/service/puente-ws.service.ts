import { isPlatformBrowser } from '@angular/common';
import { Injectable, OnDestroy, PLATFORM_ID, computed, inject, signal } from '@angular/core';

export interface PuenteProviderStatus {
  id: string;
  name: string;
  color: string;
  command: string;
  connection: string;
  installed: boolean;
  ready: boolean;
  authHint: string;
  version: string;
  path: string;
  via?: string;
  models: string[];
  modelsLive: boolean;
  error?: string;
  lastChecked: string;
}

export interface PuenteTokenUsage {
  input: number;
  output: number;
  total: number;
  estimated: boolean;
}

export interface PuenteClientInfo {
  id: string;
  name: string;
  origin: string;
  connectedAt: string;
}

export interface PuenteTaskInfo {
  id: string;
  providerId: string;
  model: string;
  prompt: string;
  status: 'running' | 'done' | 'error' | 'cancelled';
  startedAt: string;
  endedAt?: string;
  durationMs: number;
  output: string;
  logs: string[];
  error?: string;
  usage: PuenteTokenUsage;
  workingDir: string;
}

export interface PuenteSnapshot {
  version: string;
  host: string;
  os: string;
  arch: string;
  port: number;
  startedAt: string;
  scanning: boolean;
  authorizedDirs: string[];
  clients: PuenteClientInfo[];
  providers: PuenteProviderStatus[];
  totalUsage: PuenteTokenUsage;
  usageByProvider: Record<string, PuenteTokenUsage>;
  usageByModel: Record<string, PuenteTokenUsage>;
  activeTasks: PuenteTaskInfo[];
  recentTasks: PuenteTaskInfo[];
  timestamp: string;
}

export type EstadoConexionPuente = 'desconectado' | 'conectando' | 'conectado';

const DEFAULT_WS_URL = 'ws://127.0.0.1:4317/ws';
const RECONNECT_MS = 3500;

/**
 * Conexión WebSocket directa con el Puente local (app/bridge en Go).
 * Recibe estado en tiempo real de CLIs detectados, modelos, clientes y tokens.
 */
@Injectable({ providedIn: 'root' })
export class PuenteWsService implements OnDestroy {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private ws?: WebSocket;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private destroyed = false;

  readonly wsUrl = signal(DEFAULT_WS_URL);
  readonly estado = signal<EstadoConexionPuente>('desconectado');
  readonly snapshot = signal<PuenteSnapshot | null>(null);
  readonly ultimoError = signal('');

  readonly conectado = computed(() => this.estado() === 'conectado');
  readonly proveedores = computed(() => this.snapshot()?.providers ?? []);
  readonly listos = computed(() => this.proveedores().filter((p) => p.ready));
  readonly clientes = computed(() => this.snapshot()?.clients ?? []);
  readonly tareasActivas = computed(() => this.snapshot()?.activeTasks ?? []);
  readonly tareasRecientes = computed(() => this.snapshot()?.recentTasks ?? []);
  readonly tokensTotales = computed<PuenteTokenUsage>(
    () => this.snapshot()?.totalUsage ?? { input: 0, output: 0, total: 0, estimated: false },
  );

  constructor() {
    if (this.isBrowser) {
      this.conectar();
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.limpiar();
  }

  conectar(url?: string): void {
    if (!this.isBrowser || this.destroyed) return;
    if (url?.trim()) this.wsUrl.set(url.trim());
    this.limpiar();

    const target = `${this.wsUrl()}?client=${encodeURIComponent('NEXO Angular')}`;
    this.estado.set('conectando');

    try {
      const sock = new WebSocket(target);
      this.ws = sock;

      sock.onopen = () => {
        if (this.ws !== sock) return;
        this.estado.set('conectado');
        this.ultimoError.set('');
        this.enviar({ type: 'hello', clientName: 'NEXO Angular' });
      };

      sock.onmessage = (ev) => {
        if (this.ws !== sock) return;
        try {
          const msg = JSON.parse(String(ev.data)) as { type: string; payload?: unknown };
          if (msg.type === 'state' && msg.payload) {
            this.snapshot.set(msg.payload as PuenteSnapshot);
          } else if (msg.type === 'error' && msg.payload) {
            const err = (msg.payload as { message?: string }).message;
            if (err) this.ultimoError.set(err);
          }
        } catch {
          // Ignora mensajes no JSON.
        }
      };

      sock.onerror = () => {
        // El cierre programará la reconexión silenciosa.
      };

      sock.onclose = () => {
        if (this.ws !== sock) return;
        this.ws = undefined;
        this.estado.set('desconectado');
        this.programarReconexion();
      };
    } catch {
      this.estado.set('desconectado');
      this.programarReconexion();
    }
  }

  reescanear(): void {
    this.enviar({ type: 'scan' });
  }

  probarProveedor(providerId: string, model = '', prompt = ''): void {
    this.ultimoError.set('');
    this.enviar({ type: 'test_provider', providerId, model, prompt });
  }

  cancelarTarea(taskId: string): void {
    this.enviar({ type: 'cancel_task', taskId });
  }

  proveedor(id: string): PuenteProviderStatus | undefined {
    return this.proveedores().find((p) => p.id === id);
  }

  formatoTokens(n: number, estimated = false): string {
    const base = n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n || 0);
    return estimated && n > 0 ? `~${base}` : base;
  }

  private enviar(payload: Record<string, unknown>): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private programarReconexion(): void {
    if (this.destroyed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.conectar();
    }, RECONNECT_MS);
  }

  private limpiar(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    if (this.ws) {
      const old = this.ws;
      this.ws = undefined;
      try {
        old.close();
      } catch {
        // noop
      }
    }
  }
}
