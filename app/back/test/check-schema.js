/**
 * Compara el esquema real de la base con las entidades de TypeORM.
 * Solo lectura. Sirve para confirmar que `synchronize: false` no va a dejar
 *Columnas faltantes o de más en runtime.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const { Client } = require('pg');

const EXPECTED = {
  scan_runs: [
    'id', 'userId', 'status', 'portals', 'jobsFound', 'result', 'error',
    'startedAt', 'finishedAt', 'createdAt',
  ],
  jobs: [
    'id', 'userId', 'title', 'company', 'location', 'url', 'applyUrl',
    'description', 'matchPercent', 'matchReason', 'status', 'postedAt',
    'lastSeenAt', 'createdAt',
  ],
  worker_configs: [
    'id', 'userId', 'keywords', 'portals', 'intervalMinutes', 'minSalary',
    'minMatchPercent', 'modality', 'model', 'enabled', 'autoApply',
    'notifyWhatsapp', 'lastRunAt', 'createdAt', 'updatedAt',
  ],
  users: ['id', 'name', 'email', 'password', 'createdAt', 'updatedAt'],
  profiles: [
    'id', 'userId', 'phone', 'summary', 'skills', 'experience', 'education',
    'location', 'desiredRole', 'desiredSalary', 'modality', 'cvFilePath',
    'cvOriginalName', 'createdAt', 'updatedAt',
  ],
  applications: [
    'id', 'userId', 'jobId', 'status', 'interviewAt', 'notes', 'appliedAt', 'updatedAt',
  ],
  workers: ['id', 'name', 'email', 'phone', 'address', 'createdAt', 'updatedAt'],
};

async function main() {
  const client = new Client(
    process.env.DATABASE_URL
      ? { connectionString: process.env.DATABASE_URL }
      : {
          host: process.env.DB_HOST,
          port: Number(process.env.DB_PORT) || 5432,
          user: process.env.DB_USER,
          password: process.env.DB_PASSWORD,
          database: process.env.DB_NAME,
        },
  );
  await client.connect();
  let bad = 0;
  for (const [table, expected] of Object.entries(EXPECTED)) {
    const res = await client.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema='public' AND table_name=$1 ORDER BY column_name`,
      [table],
    );
    const actual = res.rows.map((r) => r.column_name);
    const missing = expected.filter((c) => !actual.includes(c));
    const extra = actual.filter((c) => !expected.includes(c));
    if (missing.length || extra.length) bad += 1;
    console.log(
      `${table.padEnd(16)} ${missing.length === 0 && extra.length === 0 ? 'OK' : 'DIFIERE'}` +
        (missing.length ? ` faltan=[${missing}]` : '') +
        (extra.length ? ` sobran=[${extra}]` : ''),
    );
  }
  await client.end();
  process.exitCode = bad === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
