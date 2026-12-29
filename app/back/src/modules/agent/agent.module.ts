import { Module } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthModule } from '../auth/auth.module';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';

/** Puerta de entrada al harness agéntico en Go. */
@Module({
  imports: [AuthModule],
  controllers: [AgentController],
  providers: [AgentService, JwtAuthGuard],
  exports: [AgentService],
})
export class AgentModule {}
