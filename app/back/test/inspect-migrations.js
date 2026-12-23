/**
 * Sonda de SOLO LECTURA: informa qué migraciones ya están aplicadas.
 * No escribe nada. Útil para saber si una migración consolidada se puede
 * aplicar sobre una base existente sin reventar.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const { Client } = require('pg');

async function main() {
  const connection = process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT) || 5432,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
      };
  const client = new Client(connection);
  await client.connect();
  try {
    const tables = await client.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name`,
    );
    console.log('tablas:', tables.rows.map((r) => r.table_name).join(', ') || '(ninguna)');

    const applied = await client.query(
      `SELECT name, timestamp FROM migrations ORDER BY timestamp, name`,
    );
    console.log('\nmigraciones aplicadas:', applied.rows.length);
    for (const row of applied.rows) {
      console.log('  -', row.name);
    }
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});
