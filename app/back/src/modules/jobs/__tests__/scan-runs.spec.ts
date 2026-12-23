import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ScanRunsService } from '../scan-runs.service';
import { ScanRun } from '../entities/scan-run.entity';

/**
 * Tests de la cola de scans con dobles de repositorio: sin base de datos.
 *
 * El bug que estos tests cubren: `claimNext` usaba `DataSource.query()` con un
 * UPDATE...RETURNING crudo. Para un UPDATE esa API devuelve la tupla
 * `[rows, affected]`, así que `rows[0]` era `[]` (truthy pero vacío), el runner
 * creía que había un run y `run.id` llegaba `undefined`. El scan quedaba
 * atascado en 'running' y el front respondía "Ya hay un escaneo en curso" para
 * siempre.
 */

interface FakeQueryBuilder {
  lock?: string;
  onLocked?: string;
  where?: { sql: string; params: unknown };
  order?: { column: string; direction: string };
  getOne: () => Promise<ScanRun | null>;
  sql: () => string;
}

function makeRepo(stored: ScanRun | null) {
  const saved: ScanRun[] = [];
  const builder: FakeQueryBuilder = {
    async getOne() {
      return stored;
    },
    sql() {
      // Reproduce lo que TypeORM emitiría de verdad: `FOR UPDATE SKIP LOCKED`.
      const lock = builder.lock === 'pessimistic_write' ? 'FOR UPDATE' : (builder.lock ?? '').toUpperCase();
      const onLocked = builder.onLocked === 'skip_locked' ? 'SKIP LOCKED' : (builder.onLocked ?? '').toUpperCase();
      return `SELECT ... ${lock} ${onLocked}`;
    },
  };
  return {
    builder,
    repo: {
      createQueryBuilder: () => {
        const b = {
          setLock(lock: string) {
            builder.lock = lock;
            return b;
          },
          setOnLocked(mode: string) {
            builder.onLocked = mode;
            return b;
          },
          where(sql: string, params: unknown) {
            builder.where = { sql, params };
            return b;
          },
          orderBy(column: string, direction: string) {
            builder.order = { column, direction };
            return b;
          },
          getOne: () => builder.getOne(),
        };
        return b;
      },
      save: async (run: ScanRun) => {
        saved.push(run);
        return run;
      },
      findOneBy: async ({ id }: { id: number }) => saved.find((r) => r.id === id) ?? null,
      update: async () => ({ affected: 1 }),
      create: (partial: Partial<ScanRun>) => partial as ScanRun,
    },
  };
}

function makeService(stored: ScanRun | null) {
  const { repo, builder } = makeRepo(stored);
  const dataSource = {
    transaction: async (cb: (m: unknown) => unknown) => cb({ getRepository: () => repo }),
  };
  const service = new ScanRunsService(repo as never, dataSource as never);
  return { service, builder, repo };
}

test('claimNext devuelve null cuando no hay nada en cola', async () => {
  const { service } = makeService(null);
  assert.equal(await service.claimNext(), null);
});

test('claimNext devuelve el run con id y userId válidos', async () => {
  const queued = { id: 7, userId: 2, status: 'queued' } as ScanRun;
  const { service } = makeService(queued);
  const claimed = await service.claimNext();
  assert.ok(claimed, 'debería devolver el run');
  assert.equal(claimed!.id, 7);
  assert.equal(claimed!.userId, 2);
});

test('claimNext marca el run como running con startedAt', async () => {
  const queued = { id: 7, userId: 2, status: 'queued' } as ScanRun;
  const { service } = makeService(queued);
  const claimed = await service.claimNext();
  assert.equal(claimed!.status, 'running');
  assert.ok(claimed!.startedAt instanceof Date);
});

test('claimNext usa FOR UPDATE SKIP LOCKED sobre los más viejos', async () => {
  const { service, builder } = makeService({ id: 1, userId: 1, status: 'queued' } as ScanRun);
  await service.claimNext();
  assert.equal(builder.lock, 'pessimistic_write');
  assert.equal(builder.onLocked, 'skip_locked');
  assert.match(builder.sql(), /FOR UPDATE.*SKIP LOCKED/);
  assert.equal(builder.where?.params && (builder.where.params as { status: string }).status, 'queued');
  assert.equal(builder.order?.direction, 'ASC');
});

test('markDone y markError rechazan un id inválido con un mensaje claro', async () => {
  const { service } = makeService(null);
  // Antes esto reventaba con "Undefined value encountered in property 'id' of a
  // where condition", que no dice nada útil.
  await assert.rejects(() => service.markDone(undefined as unknown as number, {}, 0), /id de scan inválido/);
  await assert.rejects(() => service.markError(NaN, 'x'), /id de scan inválido/);
});
