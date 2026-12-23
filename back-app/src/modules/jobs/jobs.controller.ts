import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthRequest, JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { JobsService } from './jobs.service';
import { ScanRunsService } from './scan-runs.service';
import { listPortals } from './portals';

@UseGuards(JwtAuthGuard)
@Controller('jobs')
export class JobsController {
  constructor(
    private readonly jobsService: JobsService,
    private readonly scanRunsService: ScanRunsService,
  ) {}

  @Get()
  findAll(@Req() req: AuthRequest) {
    return this.jobsService.findByUser(req.user.sub);
  }

  @Get('portals')
  portals() {
    return listPortals();
  }

  /**
   * Encola el scan y devuelve 202. Antes esto corría todo el scraping y el
   * scoring dentro del request, que Ray/render cortaba por timeout y el front
   * solo veía un error genérico.
   */
  @Post('scan')
  @HttpCode(HttpStatus.ACCEPTED)
  async scan(@Req() req: AuthRequest, @Body() body?: { portals?: string[] }) {
    const userId = req.user.sub;
    try {
      if (await this.scanRunsService.hasActiveRun(userId)) {
        const active = await this.scanRunsService.latestForUser(userId);
        throw new HttpException(
          { message: 'Ya hay un escaneo en curso', runId: active?.id ?? null },
          HttpStatus.CONFLICT,
        );
      }
      const config = await this.jobsService.getConfiguredPortals(userId);
      const portals = body?.portals?.length ? body.portals.map((p) => p.toLowerCase().trim()) : config;
      const run = await this.scanRunsService.enqueue(userId, portals);
      return { runId: run.id, status: run.status, portals: run.portals };
    } catch (error) {
      throw this.rethrow(error);
    }
  }

  /** Sin la tabla scan_runs el 500 opaco no dice nada útil; esto sí. */
  private rethrow(error: unknown): unknown {
    if (error instanceof HttpException) return error;
    const message = error instanceof Error ? error.message : String(error);
    if (/scan_runs.*does not exist|relation "scan_runs"/i.test(message)) {
      return new HttpException(
        'Falta aplicar la migración 20260929000000-InitialSchema en la base de datos; el escaneo en segundo plano no está disponible todavía.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return error;
  }

  @Get('scan/latest')
  async latestScan(@Req() req: AuthRequest) {
    const run = await this.scanRunsService.latestForUser(req.user.sub);
    return run ? this.serialize(run) : null;
  }

  @Get('scan/:id')
  async scanStatus(@Req() req: AuthRequest, @Param('id', ParseIntPipe) id: number) {
    const run = await this.scanRunsService.findForUser(req.user.sub, id);
    if (!run) {
      throw new HttpException('Escaneo no encontrado', HttpStatus.NOT_FOUND);
    }
    return this.serialize(run);
  }

  @Get(':id/check')
  check(@Req() req: AuthRequest, @Param('id', ParseIntPipe) id: number) {
    return this.jobsService.checkJob(req.user.sub, id);
  }

  @Post(':id/letter')
  letter(@Req() req: AuthRequest, @Param('id', ParseIntPipe) id: number) {
    return this.jobsService.generateLetter(req.user.sub, id);
  }

  @Delete(':id')
  remove(@Req() req: AuthRequest, @Param('id', ParseIntPipe) id: number) {
    return this.jobsService.remove(req.user.sub, id);
  }

  /** Solo se manda `jobs` cuando el scan terminó bien, para no inflar el polling. */
  private serialize(run: {
    id: number;
    status: string;
    portals: string[];
    jobsFound: number;
    result: Record<string, unknown> | null;
    error: string | null;
    startedAt: Date | null;
    finishedAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: run.id,
      status: run.status,
      portals: run.portals,
      jobsFound: run.jobsFound,
      error: run.error,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
      createdAt: run.createdAt,
      debug: run.status === 'done' ? run.result?.debug ?? null : null,
      jobs: run.status === 'done' ? run.result?.jobs ?? [] : undefined,
    };
  }
}
