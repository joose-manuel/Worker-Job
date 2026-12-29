import { isPlatformBrowser } from '@angular/common';
import { Inject, Injectable, NgZone, PLATFORM_ID } from '@angular/core';

export interface FrameContext {
  /** Tiempo transcurrido normalizado a 60 FPS (1.0 ≈ 16.67 ms). */
  dt: number;
  /** Tiempo en ms desde el frame anterior (limitado a 50 ms). */
  deltaMs: number;
  /** Factor adaptativo de calidad (1 = 60 FPS estables, 0.7 = dispositivo lento). */
  quality: number;
  /** Timestamp actual de performance.now(). */
  now: number;
}

export type FrameSubscriber = (frame: FrameContext) => void;

/**
 * Motor reutilizable de animaciones a 60 FPS fuera de NgZone.
 * - Comparte un único requestAnimationFrame para toda la app.
 * - Normaliza velocidad con deltaTime (velocidad constante aunque cambien los Hz del monitor).
 * - Se pausa automáticamente al ocultar la pestaña (visibilitychange) o si no hay suscriptores activos.
 * - Ajusta `quality` automáticamente si detecta caídas sostenidas de FPS.
 */
@Injectable({ providedIn: 'root' })
export class FrameLoopService {
  private readonly isBrowser: boolean;
  private readonly subscribers = new Set<FrameSubscriber>();
  private rafId: number | null = null;
  private lastTs = 0;
  private hidden = false;
  private avgFrameMs = 16.67;
  private quality = 1;

  constructor(
    private readonly zone: NgZone,
    @Inject(PLATFORM_ID) platformId: object,
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
    if (this.isBrowser) {
      this.hidden = document.hidden;
      document.addEventListener('visibilitychange', this.handleVisibility);
    }
  }

  /** Registra un callback de animación y devuelve una función `unsubscribe()`. */
  subscribe(fn: FrameSubscriber): () => void {
    if (!this.isBrowser) return () => {};
    this.subscribers.add(fn);
    this.ensureRunning();
    return () => {
      this.subscribers.delete(fn);
      if (this.subscribers.size === 0) {
        this.stop();
      }
    };
  }

  private readonly handleVisibility = (): void => {
    this.hidden = document.hidden;
    if (this.hidden) {
      this.stop();
    } else if (this.subscribers.size > 0) {
      this.lastTs = 0;
      this.ensureRunning();
    }
  };

  private ensureRunning(): void {
    if (this.rafId !== null || this.hidden || this.subscribers.size === 0) return;
    this.lastTs = 0;
    this.zone.runOutsideAngular(() => {
      this.rafId = requestAnimationFrame(this.tick);
    });
  }

  private stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTs = 0;
  }

  private readonly tick = (now: number): void => {
    if (this.hidden || this.subscribers.size === 0) {
      this.rafId = null;
      return;
    }

    const rawDelta = this.lastTs ? now - this.lastTs : 16.67;
    this.lastTs = now;
    const deltaMs = Math.min(50, Math.max(4, rawDelta));
    const dt = deltaMs / 16.6667;

    // Suavizado exponencial del tiempo de frame para ajuste adaptativo de calidad
    this.avgFrameMs = this.avgFrameMs * 0.92 + deltaMs * 0.08;
    if (this.avgFrameMs > 24 && this.quality > 0.7) {
      this.quality = 0.7;
    } else if (this.avgFrameMs < 18 && this.quality < 1) {
      this.quality = 1;
    }

    const ctx: FrameContext = { dt, deltaMs, quality: this.quality, now };
    this.subscribers.forEach((fn) => fn(ctx));

    this.rafId = requestAnimationFrame(this.tick);
  };
}
