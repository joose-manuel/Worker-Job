import { config as loadEnv } from 'dotenv';
import { join } from 'path';
import { DataSource } from 'typeorm';

loadEnv({ path: join(__dirname, '..', '..', '.env') });

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  // Las entidades se autoregistran con autoLoadEntities: true en app.module.
  // La tabla `workers` quedó sin uso cuando la auth pasó a `users`; no se
  // borra de la migración porque en producción ya existe y no hace falta
  // tocar el esquema para nada.
  entities: [],
  migrations: [__dirname + '/migrations/*.ts'],
  synchronize: false,
});
