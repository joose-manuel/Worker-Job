import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JobsService } from './jobs.service';
import { ScanRunsService } from './scan-runs.service';
import { Job } from './entities/job.entity';
import { WorkerConfigsService } from '../worker-configs/worker-configs.service';
import { NotificationService } from '../../common/utils/notification.service';

/**
 * Toma scans de la cola y los ejecuta fuera del ciclo del request. El endpoint
 * responde 202 de inmediato y el front sondea el progreso.
 *
 * El work puede tardar varios minutos (scraping con pausas + llamadas a la IA),
 * así que se procesa de a uno: así el rate-limit por host de politeFetch y los
 * límites de la IA se respetan igual que antes.
 */
@Injectable()
export class ScanRunner {
  private readonly logger = new Logger(ScanRunner.name);
  private busy = false;
  /** Si la migración no está aplicada, no tiene sentido reintentar cada 10s. */
  private queueUnavailable = false;

  constructor(
    private readonly scanRunsService: ScanRunsService,
    private readonly jobsService: JobsService,
    private readonly configsService: WorkerConfigsService,
    private readonly notifications: NotificationService,
  ) {}

  @Cron(CronExpression.EVERY_10_SECONDS)
  async tick(): Promise<void> {
    if (this.busy || this.queueUnavailable) return;
    this.busy = true;
    try {
      await this.scanRunsService.reclaimStale();
      const run = await this.scanRunsService.claimNext();
      if (run) await this.execute(run.id, run.userId);
    } catch (error) {
      this.handleTickError(error);
    } finally {
      this.busy = false;
    }
  }

  private handleTickError(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    if (/scan_runs.*does not exist|relation "scan_runs"/i.test(message)) {
      this.queueUnavailable = true;
      this.logger.error(
        'La tabla scan_runs no existe: falta aplicar la migración 20260929000000-InitialSchema. ' +
          'El escaneo manual y el automático quedan desactivados hasta entonces.',
      );
      return;
    }
    this.logger.error(`Fallo en el ciclo del runner: ${message}`);
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanup(): Promise<void> {
    try {
      const purged = await this.scanRunsService.purgeOld();
      if (purged) this.logger.log(`${purged} scan(s) antiguos eliminados`);
    } catch (error) {
      this.logger.error(`No se pudo limpiar la cola: ${error}`);
    }
  }

  private async execute(runId: number, userId: number): Promise<void> {
    if (!Number.isInteger(runId) || !Number.isInteger(userId)) {
      // Sin este chequeo, markError(runId) reventaba y el run se quedaba en
      // 'running' para siempre, dejando al front con "Ya hay un escaneo en curso".
      this.logger.error(
        `Run inválido devuelto por claimNext (id=${JSON.stringify(runId)}, user=${JSON.stringify(userId)}): se descarta.`,
      );
      return;
    }
    const startedAt = Date.now();
    this.logger.log(`Ejecutando scan ${runId} para user ${userId}`);
    try {
      const result = await this.jobsService.scan(userId);
      await this.scanRunsService.markDone(runId, { debug: result.debug, jobs: result.jobs }, result.jobs.length);
      this.logger.log(`Scan ${runId} completado en ${Date.now() - startedAt}ms`);
      // La notificación vivía en el scheduler, pero ahora el scheduler solo
      // encola: el que sabe que terminó es el runner.
      await this.notifyIfEnabled(userId, result.jobs);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.scanRunsService.markError(runId, message);
      this.logger.warn(`Scan ${runId} falló tras ${Date.now() - startedAt}ms: ${message}`);
    }
  }

  private async notifyIfEnabled(userId: number, jobs: Job[]): Promise<void> {
    try {
      const config = await this.configsService.get(userId);
      if (config?.notifyWhatsapp && jobs.length > 0) {
        await this.notifications.sendJobsNotification(userId, jobs);
      }
    } catch (error) {
      this.logger.warn(`No se pudo notificar al user ${userId}: ${error}`);
    }
  }
}
