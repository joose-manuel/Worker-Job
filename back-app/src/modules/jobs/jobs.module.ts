import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { ScanRunsService } from './scan-runs.service';
import { ScanRunner } from './scan-runner.service';
import { Job } from './entities/job.entity';
import { ScanRun } from './entities/scan-run.entity';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthModule } from '../auth/auth.module';
import { ProfilesModule } from '../profiles/profiles.module';
import { WorkerConfigsModule } from '../worker-configs/worker-configs.module';
import { AiModule } from '../ai/ai.module';
import { NotificationService } from '../../common/utils/notification.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Job, ScanRun]),
    AuthModule,
    ProfilesModule,
    WorkerConfigsModule,
    AiModule,
  ],
  controllers: [JobsController],
  providers: [JobsService, ScanRunsService, ScanRunner, NotificationService, JwtAuthGuard],
  exports: [JobsService, ScanRunsService],
})
export class JobsModule {}
