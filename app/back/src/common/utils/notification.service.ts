import { Injectable, Logger } from '@nestjs/common';
import { createHmac } from 'crypto';
import { Job } from '../../modules/jobs/entities/job.entity';
import { requireJwtSecret } from '../config/jwt-secret';

/**
 * Notificaciones push vía ntfy (https://ntfy.sh) — gratis, sin API key.
 *
 * Sobre el nombre del topic: en ntfy no hay registro de usuarios, así que el
 * topic ES la contraseña. La documentación lo dice así: "By default, the ntfy
 * server is open for everyone, meaning everyone can read and write to any topic
 * (this is how ntfy.sh is configured)".
 *
 * Por eso el topic no puede ser `worker-ia-{userId}`: eso es una secuencia que
 * cualquiera recorre con `curl https://ntfy.sh/worker-ia-1/json` y lee las
 * notificaciones de todos los usuarios. Le pegamos un sufijo derivado con HMAC
 * del JWT_SECRET, que sin el secreto es impredecible pero sigue siendo
 * determinista, así que no hace falta guardar nada en la base ni añadir
 * columna.
 */
@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  private readonly baseUrl = (process.env.NTFY_BASE_URL ?? 'https://ntfy.sh').trim();
  private readonly secret = requireJwtSecret();

  getTopic(userId: number): string {
    return `worker-ia-${userId}-${this.suffixFor(userId)}`;
  }

  /** Sufijo aleatorio pero estable: el mismo usuario siempre da el mismo topic. */
  private suffixFor(userId: number): string {
    return createHmac('sha256', this.secret).update(`ntfy-topic-${userId}`).digest('hex').slice(0, 12);
  }

  async sendWelcome(userId: number): Promise<boolean> {
    return this.send(
      userId,
      '¡Listo! A partir de ahora te avisaré cuando encuentre empleos con alto match para ti.',
    );
  }

  async sendJobsNotification(userId: number, jobs: Job[]): Promise<boolean> {
    const HIGH_MATCH_THRESHOLD = 75;
    const highMatchJobs = jobs
      .filter((job) => (job.matchPercent ?? 0) >= HIGH_MATCH_THRESHOLD)
      .sort((a, b) => (b.matchPercent ?? 0) - (a.matchPercent ?? 0));
    if (highMatchJobs.length === 0) {
      this.logger.log('No hay empleos con match alto para notificar');
      return false;
    }
    const top = highMatchJobs.slice(0, 3);
    const lines = [
      `Encontré ${highMatchJobs.length} empleos con alto match para ti:`,
      '',
      ...top.map(
        (job, i) =>
          `${i + 1}. ${job.title} — ${job.company ?? 'empresa'} (${job.matchPercent ?? '?'}% match)\n${job.url ?? ''}`,
      ),
    ];
    return this.send(userId, lines.join('\n'));
  }

  async send(userId: number, text: string): Promise<boolean> {
    const topic = this.getTopic(userId);
    try {
      const response = await fetch(`${this.baseUrl}/${topic}`, {
        method: 'POST',
        headers: {
          Title: 'Worker IA',
          Priority: 'high',
          Tags: 'robot',
        },
        body: text,
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        this.logger.warn(`ntfy respondió ${response.status}`);
        return false;
      }
      this.logger.log(`Notificación enviada al topic ${topic}`);
      return true;
    } catch (error) {
      this.logger.error(`Error enviando notificación ntfy: ${error}`);
      return false;
    }
  }
}
