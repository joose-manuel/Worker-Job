import { Module } from '@nestjs/common';
import { AiService } from './ai.service';

/**
 * Antes este módulo exponía `POST /api/ai/chat` sin autenticación, y el
 * cliente podía mandar su propio `system` y elegir modelo. Se eliminó el
 * controller: el front nunca lo usó y los consumidores reales (escaneo, parser
 * de hoja de vida y el bot de ntfy) llaman a `AiService` por dentro.
 *
 * `EmploymentChatService` NO vive aquí a propósito: depende de JobsService,
 * ApplicationsService y ProfilesService, y esos módulos ya importan este. Si lo
 * añadiera, Nest pediría un ciclo de módulos. Está en `common/utils` y se
 * registra en `app.module`, junto al bot que lo usa.
 */
@Module({
  providers: [AiService],
  exports: [AiService],
})
export class AiModule {}
