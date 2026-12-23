/**
 * Valida la migración ÚNICA contra la base REAL sin dejar rastro.
 *
 * Abre una transacción, ejecuta el `up()` completo, inspecciona el esquema
 * resultante y hace ROLLBACK. Postgres tiene DDL transaccional, así que la base
 * queda exactamente como estaba. Sirve para probar el caso difícil: una base
 * que ya tiene las 10 migraciones antiguas aplicadas.
 *
 * Solo lectura efectiva: cualquier error inesperado hace ROLLBACK.
 *
 *   node back-app/test/verify-migration.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const { Client } = require('pg');
const { InitialSchema20260929000000 } = require('../src/database/migrations/20260929000000-InitialSchema');

const EXPECTED = [
  'applications',
  'jobs',
  'profiles',
  'scan_runs',
  'users',
  'worker_configs',
  'workers',
];

function connection() {
  return process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT) || 5432,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
      };
}

async function columnsOf(client, table) {
  const res = await client.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema='public' AND table_name=$1 ORDER BY column_name`,
    [table],
  );
  return res.rows.map((r) => r.column_name);
}

async function main() {
  const client = new Client(connection());
  await client.connect();
  const runner = {
    query: (sql, params) => client.query(sql, params),
  };

  const before = await columnsOf(client, 'jobs');
  console.log('jobs antes :', before.join(', '));

  try {
    await client.query('BEGIN');
    const migration = new InitialSchema20260929000000();
    await migration.up(runner);
    console.log('\nup() ejecutado sin error sobre la base existente');

    const tables = await client.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name`,
    );
    const names = tables.rows.map((r) => r.table_name);
    const missing = EXPECTED.filter((t) => !names.includes(t));
    console.log('tablas    :', names.join(', '));
    if (missing.length) throw new Error(`faltan tablas: ${missing.join(', ')}`);

    const jobsAfter = await columnsOf(client, 'jobs');
    console.log('jobs después:', jobsAfter.join(', '));
    for (const col of ['applyUrl', 'postedAt', 'lastSeenAt']) {
      if (!jobsAfter.includes(col)) throw new Error(`jobs.${col} no existe`);
    }

    const wc = await columnsOf(client, 'worker_configs');
    if (!wc.includes('minMatchPercent') || !wc.includes('notifyWhatsapp')) {
      throw new Error('worker_configs incompleto');
    }
    for (const gone of ['whatsappPhone', 'whatsappApiKey']) {
      if (wc.includes(gone)) throw new Error(`worker_configs.${gone} no debería existir`);
    }
    console.log('worker_configs: ok (minMatchPercent, notifyWhatsapp; sin columnas whatsapp*)');

    const fks = await client.query(
      `SELECT conname FROM pg_constraint WHERE contype='f' ORDER BY conname`,
    );
    console.log('FKs        :', fks.rows.map((r) => r.conname).join(', '));

    // Segunda pasada: la idempotencia tiene que aguantar re-ejecución.
    await migration.up(runner);
    console.log('\nup() ejecutado una SEGUNDA vez: también sin error (idempotente)');

    await client.query('ROLLBACK');
    const after = await columnsOf(client, 'jobs');
    console.log('\nROLLBACK hecho. jobs:', after.join(', '));
    if (after.join(',') !== before.join(',')) {
      throw new Error('el rollback no devolvió la base al estado inicial');
    }
    const stillHas = await client.query(
      `SELECT to_regclass('public.scan_runs') AS t`,
    );
    console.log('scan_runs tras rollback:', stillHas.rows[0].t ?? 'no existe (correcto)');
    console.log('\nVALIDACIÓN OK — la base quedó sin cambios.');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('\nFALLÓ:', error.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main();
