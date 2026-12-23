import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ScanRun } from './entities/scan-run.entity';

const RUN_RETENTION_DAYS = 7;
/** Un scan no debería tardar más que esto; si lo hace, la instancia se durmió a mitad. */
const STALE_RUN_MINUTES = 15;

@Injectable()
export class ScanRunsService {
  private readonly logger = new Logger(ScanRunsService.name);

  constructor(
    @InjectRepository(ScanRun)
    private readonly runsRepository: Repository<ScanRun>,
    private readonly dataSource: DataSource,
  ) {}

  async enqueue(userId: number, portals: string[]): Promise<ScanRun> {
    const run = this.runsRepository.create({ userId, portals, status: 'queued' });
    const saved = await this.runsRepository.save(run);
    this.logger.log(`Scan encolado: run ${saved.id} para user ${userId} · ${portals.join(', ')}`);
    return saved;
  }

  findForUser(userId: number, id: number): Promise<ScanRun | null> {
    return this.runsRepository.findOneBy({ id, userId });
  }

  latestForUser(userId: number): Promise<ScanRun | null> {
    return this.runsRepository.findOne({ where: { userId }, order: { id: 'DESC' } });
  }

  hasActiveRun(userId: number): Promise<boolean> {
    return this.runsRepository
      .createQueryBuilder('run')
      .where('run.userId = :userId', { userId })
      .andWhere('run.status IN (:...statuses)', { statuses: ['queued', 'running'] })
      .getExists();
  }

  /**
   * Reclama el scan más viejo en cola y lo marca como running.
   *
   * Va con la API de query builder y no con SQL crudo a propósito: para un
   * UPDATE, `DataSource.query()` devuelve la tupla `[rows, affected]`, no las
   * filas peladas. Con SQL crudo, `rows[0]` venía siendo `[]` (truthy pero
   * vacío), el runner creía que había un run, y `run.id` llegaba `undefined`,
   * dejando el scan trabado en 'running' para siempre.
   *
   * SKIP LOCKED evita que dos runners (o dos réplicas) tomen el mismo run.
   */
  async claimNext(): Promise<ScanRun | null> {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(ScanRun);
      const run = await repository
        .createQueryBuilder('run')
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .where('run.status = :status', { status: 'queued' })
        .orderBy('run.createdAt', 'ASC')
        .getOne();
      if (!run) return null;
      run.status = 'running';
      run.startedAt = new Date();
      return repository.save(run);
    });
  }

  async markDone(id: number, result: Record<string, unknown>, jobsFound: number): Promise<void> {
    this.assertId(id, 'markDone');
    await this.runsRepository.update(
      { id },
      { status: 'done', result, jobsFound, error: null, finishedAt: new Date() },
    );
  }

  async markError(id: number, error: string): Promise<void> {
    this.assertId(id, 'markError');
    await this.runsRepository.update({ id }, { status: 'error', error: error.slice(0, 2000), finishedAt: new Date() });
  }

  /** Evita que un id inválido reviente con el error críptico de TypeORM. */
  private assertId(id: number, method: string): void {
    if (!Number.isInteger(id)) {
      throw new Error(`${method}: id de scan inválido (${JSON.stringify(id)})`);
    }
  }

  /**
   * Devuelve a la cola los runs que quedaron en running. Sin esto, un scan que
   * empezó justo antes de que la instancia se durmiera se quedaría colgado para
   * siempre y el front haría polling indefinidamente.
   */
  async reclaimStale(): Promise<number> {
    const result = await this.runsRepository
      .createQueryBuilder()
      .update()
      .set({ status: 'queued', startedAt: null })
      .where('"status" = :status', { status: 'running' })
      .andWhere(`"startedAt" < now() - interval '${STALE_RUN_MINUTES} minutes'`)
      .execute();
    if (result.affected) {
      this.logger.warn(`${result.affected} scan(s) atascado(s) devueltos a la cola`);
    }
    return result.affected ?? 0;
  }

  async purgeOld(): Promise<number> {
    const result = await this.runsRepository
      .createQueryBuilder()
      .delete()
      .where(`"createdAt" < now() - interval '${RUN_RETENTION_DAYS} days'`)
      .execute();
    return result.affected ?? 0;
  }
}
