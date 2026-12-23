import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkerConfig } from '../worker-configs/entities/worker-config.entity';
import { ScanRunsService } from '../jobs/scan-runs.service';
import { JobsService } from '../jobs/jobs.service';

/**
 * Decide a quién le toca escanear y encola el trabajo. Ya no ejecuta el scan
 * aquí: hacerlo bloqueaba este tick durante minutos por cada usuario con el
 * worker habilitado y, si Render se dormía, el scan se perdía a medias.
 */
@Injectable()
export class WorkerScheduler {
  private readonly logger = new Logger(WorkerScheduler.name);

  constructor(
    @InjectRepository(WorkerConfig)
    private readonly configsRepository: Repository<WorkerConfig>,
    private readonly jobsService: JobsService,
    private readonly scanRunsService: ScanRunsService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    const configs = await this.configsRepository.find({ where: { enabled: true } });
    const now = Date.now();
    for (const config of configs) {
      const due =
        !config.lastRunAt ||
        now - new Date(config.lastRunAt).getTime() >= config.intervalMinutes * 60_000;
      if (!due) continue;
      try {
        // hasActiveRun evita duplicar la cola si un scan anterior sigue vivo.
        if (await this.scanRunsService.hasActiveRun(config.userId)) continue;
        const portals = await this.jobsService.getConfiguredPortals(config.userId);
        const run = await this.scanRunsService.enqueue(config.userId, portals);
        this.logger.log(`Scan automático encolado: run ${run.id} para user ${config.userId}`);
      } catch (error) {
        this.logger.error(`No se pudo encolar el scan de user ${config.userId}: ${error}`);
      }
    }
  }
}
