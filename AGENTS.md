<!-- nx configuration start-->
<!-- Leave the start & end comments to automatically receive updates. -->

# General Guidelines for working with Nx

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- Prefix nx commands with the workspace's package manager (e.g., `pnpm nx build`, `npm exec nx test`) - avoids using globally installed CLI
- You have access to the Nx MCP server and its tools, use them to help the user
- For Nx plugin best practices, check `node_modules/@nx/<plugin>/PLUGIN.md`. Not all plugins have this file - proceed without one if unavailable.
- NEVER guess CLI flags - always check nx_docs or `--help` first when unsure
## Scaffolding & Generators

- For scaffolding tasks (creating apps, libs, project structure, setup), ALWAYS invoke the `nx-generate` skill FIRST before exploring or calling MCP tools

## When to use nx_docs

- USE for: advanced config options, unfamiliar flags, migration guides, plugin configuration, edge cases
- DON'T USE for: basic generator syntax (`nx g @nx/react:app`), standard commands, things you already know
- The `nx-generate` skill handles generator discovery internally - don't call nx_docs just to look up generator syntax

## Base de datos: UNA sola migración

**Este proyecto tiene exactamente UNA migración: `back-app/src/database/migrations/20260929000000-InitialSchema.ts`. Todo el esquema vive ahí.**

Reglas, sin excepciones:

- **NUNCA crees un segundo archivo en `back-app/src/database/migrations/`.** Para agregar una tabla, columna, índice o clave foránea, edita ese único archivo.
- La migración es **idempotente a propósito**: `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, y las FKs dentro de bloques `DO` que chequean `pg_constraint`. Postgres no tiene `ADD CONSTRAINT IF NOT EXISTS`, de ahí el bloque.
- Esto no es solo estilo: las bases reales ya tienen aplicadas 10 migraciones anteriores cuyo nombre sigue registrado en la tabla `migrations`. Como `render.yaml` ejecuta `npm run typeorm:run` en cada build, una migración con `CREATE TABLE` normal fallaría con "relation already exists" y **rompería el despliegue de producción**. La idempencia es lo que permite que la migración única corra tanto sobre una base nueva (crea todo) como sobre una existente (solo agrega lo que falte).
- Si agregas una columna, usa `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` **y** agrégala también dentro del `CREATE TABLE IF NOT EXISTS`, para que una base nueva la nazca ya completa.
- Mantén la entidad de TypeORM alineada con la migración: `synchronize: false`, así que la base no se ajusta sola y cualquier diferencia aparece como error en runtime.
- Comandos: `npm run typeorm -- migration:show` (ver), `npm run typeorm:run` (aplicar), `npm run typeorm:revert` (deshacer). **La base del `.env` es de producción: no corras `typeorm:run` sin autorización explícita del usuario.**
- `npm run typeorm:run` funciona en Windows, Linux y macOS gracias a `back-app/scripts/typeorm-cli.js`. Si lo reemplazas por un prefijo POSIX (`TS_NODE_PROJECT=... typeorm-ts-node-commonjs`), se rompe en Windows otra vez.
- Las 10 migraciones antiguas (CreateWorkers, JobSearchApp, AddWhatsappColumns, AddPostedAtToJobs, ApplicationsKeepOnJobDelete, AddApplyUrlToJobs, AddMinMatchPercentToWorkerConfigs, AddLastSeenAtToJobs, RemoveWhatsappApiKey, RemoveWhatsappPhone) están **aplicadas y borradas**. Sus nombres siguen en la tabla `migrations` como huérfanos inofensivos: TypeORM no vuelve a ejecutarlas y nunca las ejecutará aunque sus archivos ya no existan. No hace falta limpiarlas, y borrarlas a mano es opcional.
- Para inspeccionar el estado sin escribir nada: `node back-app/test/inspect-migrations.js` (migraciones aplicadas) y `node back-app/test/check-schema.js` (compara el esquema real con las entidades). Los dos son JS puro y no necesitan ts-node.
- Para probar idempotencia sin dejar rastro, necesita ts-node y su tsconfig propio:
  `$env:TS_NODE_PROJECT="back-app/test/tsconfig.verify.json"; $env:TS_NODE_TRANSPILE_ONLY="true"; node --require ts-node/register "back-app/test/verify-migration.js"`
  Corre el `up()` dentro de una transacción y hace ROLLBACK.

<!-- nx configuration end-->