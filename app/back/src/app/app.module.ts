import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AgentModule } from '../modules/agent/agent.module';
import { AiModule } from '../modules/ai/ai.module';
import { AuthModule } from '../modules/auth/auth.module';
import { ProfilesModule } from '../modules/profiles/profiles.module';
import { WorkerConfigsModule } from '../modules/worker-configs/worker-configs.module';
import { JobsModule } from '../modules/jobs/jobs.module';
import { ApplicationsModule } from '../modules/applications/applications.module';
import { WorkerScheduler } from '../modules/worker-configs/worker.scheduler';
import { WorkerConfig } from '../modules/worker-configs/entities/worker-config.entity';
import { NotificationService } from '../common/utils/notification.service';
import { NtfyChatService } from '../common/utils/ntfy-chat.service';
import { EmploymentChatService } from '../common/utils/employment-chat.service';

@Module({
  imports: [
    ConfigModule.forRoot({ envFilePath: join(__dirname, '..', '..', '.env'), isGlobal: true }),
    /**
     * Cota global de peticiones. No es un límite estricto de seguridad, es una
     * red que evita que un bucle de runaway queme la cuota de la API de Groq.
     * Los endpoints sensibles (login/register) llevan además su propio límite
     * más bajo, declarado en su controller con @Throttle.
     */
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          // El nombre importa: los @Throttle de los controllers lo referencian.
          name: 'auth',
          ttl: 60_000,
          limit: Number(config.get<string>('THROTTLE_LIMIT_PER_MIN', '120')),
        },
      ],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const databaseUrl = config.get<string>('DATABASE_URL');
        if (databaseUrl) {
          return {
            type: 'postgres',
            url: databaseUrl,
            autoLoadEntities: true,
            synchronize: false,
          };
        }
        return {
          type: 'postgres',
          host: config.get<string>('DB_HOST'),
          port: config.get<number>('DB_PORT', 5432),
          username: config.get<string>('DB_USER'),
          password: config.get<string>('DB_PASSWORD'),
          database: config.get<string>('DB_NAME'),
          autoLoadEntities: true,
          synchronize: false,
        };
      },
    }),
    ScheduleModule.forRoot(),
    AuthModule,
    ProfilesModule,
    WorkerConfigsModule,
    JobsModule,
    ApplicationsModule,
    AiModule,
    AgentModule,
    TypeOrmModule.forFeature([WorkerConfig]),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    WorkerScheduler,
    NotificationService,
    EmploymentChatService,
    NtfyChatService,
    // Guard global: se aplica a todos los endpoints sin tener que acordarse de
    // ponerlo uno por uno, que es como se suelen olvidar los huecos.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
