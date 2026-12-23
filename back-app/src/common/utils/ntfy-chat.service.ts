import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkerConfig } from '../../modules/worker-configs/entities/worker-config.entity';
import { EmploymentChatService } from './employment-chat.service';
import { NotificationService } from './notification.service';

/**
 * Bot de chat vía ntfy: escucha los mensajes que el usuario escribe en su topic
 * (WebSocket de ntfy.sh) y responde con Groq usando sus empleos guardados,
 * postulaciones y perfil como contexto.
 *
 * Este servicio ya no arma el prompt ni toca los datos: delega todo en
 * `EmploymentChatService`, que es quien aplica el límite de alcance.
 */
@Injectable()
export class NtfyChatService implements OnModuleInit {
  private readonly logger = new Logger(NtfyChatService.name);
  private readonly wsBase = 'wss://ntfy.sh';
  private readonly connected = new Set<string>();

  constructor(
    @InjectRepository(WorkerConfig)
    private readonly configsRepository: Repository<WorkerConfig>,
    private readonly notifications: NotificationService,
    private readonly employmentChat: EmploymentChatService,
  ) {}

  async onModuleInit(): Promise<void> {
    const configs = await this.configsRepository.find({
      where: { enabled: true, notifyWhatsapp: true },
    });
    for (const config of configs) {
      this.listen(config.userId, this.notifications.getTopic(config.userId));
    }
    if (configs.length) {
      this.logger.log(`Bot ntfy activo para ${configs.length} usuario(s)`);
    }
  }

  private listen(userId: number, topic: string): void {
    if (this.connected.has(topic)) return;
    this.connected.add(topic);

    const connect = () => {
      let ws: WebSocket;
      try {
        ws = new WebSocket(`${this.wsBase}/${topic}/ws`);
      } catch (error) {
        this.logger.warn(`No se pudo abrir WS para ${topic}: ${error}`);
        this.connected.delete(topic);
        return;
      }

      ws.onopen = () => this.logger.log(`Escuchando mensajes en ${topic}`);
      ws.onerror = () => this.logger.warn(`Error de conexión WS en ${topic}`);
      ws.onclose = () => {
        this.logger.warn(`WS cerrado en ${topic}, reconectando en 10s...`);
        setTimeout(connect, 10_000);
      };
      ws.onmessage = (event: MessageEvent) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(event.data as string);
        } catch {
          return;
        }
        if (data.event !== 'message' || data.title === 'Worker IA' || !data.message) return;
        const text = String(data.message).trim();
        if (!text) return;
        this.handleIncoming(userId, topic, text).catch((error) => {
          this.logger.error(`Error procesando mensaje de ${topic}: ${error}`);
        });
      };
    };

    connect();
  }

  /**
   * Un mensaje cualquiera en el topic lo dispara. El topic funciona como
   * credencial: se llama `worker-ia-{userId}-{HMAC}`, así que sin conocer el
   * `JWT_SECRET` no se puede adivinar a quién pertenece.
   */
  private async handleIncoming(userId: number, topic: string, text: string): Promise<void> {
    this.logger.log(`Mensaje recibido de ${topic}: ${text.slice(0, 60)}`);

    const result = await this.employmentChat.ask(userId, text);
    this.logger.log(
      `Respuesta (${result.outcome}, capa ${result.model}) para ${topic}: ${result.content.slice(0, 80)}`,
    );

    await this.notifications.send(userId, result.content);
  }
}
