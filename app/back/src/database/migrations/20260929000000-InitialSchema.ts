import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * ÚNICA migración del proyecto. Contiene el esquema completo.
 *
 * Por qué una sola y por qué idempotente:
 * - El proyecto-policy es una única migración: todo el esquema vive aquí. Para
 *   agregar una columna o una tabla se edita ESTE archivo, no se crea otro.
 * - Es idempotente a propósito (IF NOT EXISTS + bloques DO para las FK). Las
 *   10 migraciones anteriores a esta YA están aplicadas en las bases reales, y
 *   sus nombres siguen en la tabla `migrations`. Al borrar esos archivos, esta
 *   migración corre una sola vez contra una base que ya tiene casi todo: si
 *   usara CREATE TABLE normal, reventaría con "relation already exists" y,
 *   como `render.yaml` ejecuta `npm run typeorm:run` en cada build, rompería
 *   el despliegue de producción.
 * - Así funciona igual sobre una base nueva (crea todo) y sobre una existente
 *   (solo agrega lo que falte, hoy `scan_runs`).
 *
 * Orden de dependencias: users y workers primero; luego profiles,
 * worker_configs, jobs, applications y scan_runs; al final las FKs.
 */
export class InitialSchema20260929000000 implements MigrationInterface {
  name = 'InitialSchema20260929000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ------------------------------------------------------------------
    // users / workers
    // ------------------------------------------------------------------
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "users" ("id" SERIAL NOT NULL, "name" character varying(100) NOT NULL, "email" character varying(150) NOT NULL, "password" character varying(100) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_users_id" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_users_email" ON "users" ("email")`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "workers" ("id" SERIAL NOT NULL, "name" character varying(100) NOT NULL, "email" character varying(150) NOT NULL, "phone" character varying(20), "address" text, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_workers_id" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_workers_email" ON "workers" ("email")`,
    );

    // ------------------------------------------------------------------
    // profiles
    // ------------------------------------------------------------------
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "profiles" ("id" SERIAL NOT NULL, "userId" integer NOT NULL, "phone" character varying(20), "summary" text, "skills" text array NOT NULL DEFAULT '{}', "experience" text, "education" text, "location" character varying(100), "desiredRole" character varying(50), "desiredSalary" integer, "modality" character varying(50), "cvFilePath" character varying(255), "cvOriginalName" character varying(255), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_profiles_id" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_profiles_userId" ON "profiles" ("userId")`,
    );

    // ------------------------------------------------------------------
    // worker_configs
    // whatsappPhone y whatsappApiKey ya no existen: se agregaron y se quitaron.
    // ------------------------------------------------------------------
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "worker_configs" ("id" SERIAL NOT NULL, "userId" integer NOT NULL, "keywords" text array NOT NULL DEFAULT '{}', "portals" text array NOT NULL DEFAULT '{}', "intervalMinutes" integer NOT NULL DEFAULT 60, "minSalary" integer, "minMatchPercent" integer NOT NULL DEFAULT 40, "modality" character varying(50), "model" character varying(100) NOT NULL DEFAULT 'llama-3.3-70b-versatile', "enabled" boolean NOT NULL DEFAULT false, "autoApply" boolean NOT NULL DEFAULT false, "notifyWhatsapp" boolean NOT NULL DEFAULT false, "lastRunAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_worker_configs_id" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_worker_configs_userId" ON "worker_configs" ("userId")`,
    );
    // Columnas que llegaron en migraciones posteriores: en una base vieja
    // IF NOT EXISTS no las crea, así que se agregan por separado.
    await queryRunner.query(
      `ALTER TABLE "worker_configs" ADD COLUMN IF NOT EXISTS "minMatchPercent" integer NOT NULL DEFAULT 40`,
    );
    await queryRunner.query(
      `ALTER TABLE "worker_configs" ADD COLUMN IF NOT EXISTS "notifyWhatsapp" boolean NOT NULL DEFAULT false`,
    );

    // ------------------------------------------------------------------
    // jobs
    // ------------------------------------------------------------------
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "jobs" ("id" SERIAL NOT NULL, "userId" integer NOT NULL, "title" character varying(200) NOT NULL, "company" character varying(200), "location" character varying(100), "url" character varying(500), "applyUrl" character varying(500), "description" text, "matchPercent" integer, "matchReason" text, "status" character varying(50) NOT NULL DEFAULT 'found', "postedAt" TIMESTAMP WITH TIME ZONE, "lastSeenAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_jobs_id" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_jobs_userId" ON "jobs" ("userId")`);
    await queryRunner.query(`ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "applyUrl" character varying(500)`);
    await queryRunner.query(`ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "postedAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP WITH TIME ZONE`);
    // Respalda lastSeenAt con createdAt para que el filtro "nuevas" no marque
    // todo como viejo en las filas anteriores a esa columna.
    await queryRunner.query(`UPDATE "jobs" SET "lastSeenAt" = "createdAt" WHERE "lastSeenAt" IS NULL`);

    // ------------------------------------------------------------------
    // applications
    // jobId es nullable con ON DELETE SET NULL: si se borra la vacante, la
    // postulación se conserva y solo se suelta el vínculo.
    // ------------------------------------------------------------------
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "applications" ("id" SERIAL NOT NULL, "userId" integer NOT NULL, "jobId" integer, "status" character varying(50) NOT NULL DEFAULT 'applied', "interviewAt" TIMESTAMP WITH TIME ZONE, "notes" text, "appliedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_applications_id" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_applications_userId" ON "applications" ("userId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "applications" ALTER COLUMN "jobId" DROP NOT NULL`,
    );

    // ------------------------------------------------------------------
    // scan_runs: cola de escaneos en segundo plano
    // ------------------------------------------------------------------
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "scan_runs" ("id" SERIAL NOT NULL, "userId" integer NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'queued', "portals" text array NOT NULL DEFAULT '{}', "jobsFound" integer NOT NULL DEFAULT 0, "result" jsonb, "error" text, "startedAt" TIMESTAMP WITH TIME ZONE, "finishedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_scan_runs_id" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_scan_runs_userId" ON "scan_runs" ("userId")`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_scan_runs_status_createdAt" ON "scan_runs" ("status", "createdAt")`,
    );

    // ------------------------------------------------------------------
    // Claves foráneas. Postgres no tiene "ADD CONSTRAINT IF NOT EXISTS",
    // por eso se envuelve cada una en un bloque DO.
    // ------------------------------------------------------------------
    await this.addFk(
      queryRunner,
      'FK_profiles_userId',
      `ALTER TABLE "profiles" ADD CONSTRAINT "FK_profiles_userId" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await this.addFk(
      queryRunner,
      'FK_worker_configs_userId',
      `ALTER TABLE "worker_configs" ADD CONSTRAINT "FK_worker_configs_userId" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await this.addFk(
      queryRunner,
      'FK_applications_jobId',
      `ALTER TABLE "applications" ADD CONSTRAINT "FK_applications_jobId" FOREIGN KEY ("jobId") REFERENCES "jobs"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "scan_runs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "applications"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "jobs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "worker_configs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "profiles"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "workers"`);
  }

  private async addFk(queryRunner: QueryRunner, name: string, ddl: string): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${name}') THEN
          ${ddl};
        END IF;
      END $$;
    `);
  }
}
