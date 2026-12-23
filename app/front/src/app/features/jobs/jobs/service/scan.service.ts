import { Injectable, inject } from '@angular/core';
import { T } from '@core/const';
import { JobsService } from './jobs.service';
import { SCAN_POLL_MS, SCAN_TIMEOUT_MS, ScanText } from '../const';
import { ScanDebug, ScanEnqueueResponse, ScanEvents, ScanRun } from '../interfaces';


/**
 * Ciclo de vida de un escaneo: encola, sigue el progreso y avisa cuando acaba.
 *
 * Vive aparte del componente porque es la parte con estado timers y reintentos;
 * así se puede probar sin montar la vista.
 */
@Injectable({ providedIn: 'root' })
export class ScanService {
  private readonly jobs = inject(JobsService);

  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private startedAt = 0;
  private active = false;

  /** `true` mientras hay un escaneo en marcha. */
  isRunning(): boolean {
    return this.active;
  }

  start(events: ScanEvents): void {
    this.stop();
    this.active = true;
    this.startedAt = Date.now();
    events.onStatus(ScanText.enqueuing);

    this.jobs.enqueueScan().subscribe({
      next: (res) => {
        events.onEnqueued(res);
        this.schedule(res.runId, events);
      },
      error: (err) => this.fail(events, err?.error?.message ?? err?.message ?? T.errors.scanUnknown, err?.error?.debug ?? null),
    });
  }

  stop(): void {
    this.active = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private schedule(runId: number, events: ScanEvents): void {
    this.pollTimer = setTimeout(() => this.poll(runId, events), SCAN_POLL_MS);
  }

  private poll(runId: number, events: ScanEvents): void {
    if (!this.active) return;

    if (Date.now() - this.startedAt > SCAN_TIMEOUT_MS) {
      this.stop();
      events.onError(T.errors.scanTimeout, null);
      return;
    }

    this.jobs.getScanRun(runId).subscribe({
      next: (run) => {
        switch (run.status) {
          case 'queued':
            events.onStatus(ScanText.queued);
            break;
          case 'running':
            events.onStatus(ScanText.running(run.portals.join(', ')));
            break;
          case 'done':
            this.stop();
            events.onDone(run);
            return;
          case 'error':
            this.stop();
            events.onError(run.error ?? T.errors.scanFailed, run.debug ?? null);
            return;
          default:
            break;
        }
        this.schedule(runId, events);
      },
      error: (err) => this.fail(events, err?.error?.message ?? T.errors.scanLost, null),
    });
  }

  private fail(events: ScanEvents, message: string, debug: ScanDebug | null): void {
    this.stop();
    events.onError(message, debug);
  }
}
