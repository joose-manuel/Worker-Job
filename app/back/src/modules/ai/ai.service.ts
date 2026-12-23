import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatDto } from './dto/chat.dto';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

/**
 * Modelo principal. Flagship de Groq, 500 tps, $0.15/$0.60 por 1M de tokens.
 */
export const DEFAULT_MODEL = 'openai/gpt-oss-120b';

/**
 * Modelo barato para clasificar: $0.075/$0.30 por 1M, o sea 2x más barato que
 * el principal en entrada y 2x en salida, y el doble de rápido (1000 tps).
 *
 * IMPORTANTE: antes aquí estaba `llama-3.1-8b-instant`, que Groq apagó el
 * 16/08/2026 para los planes free y developer. Con ese modelo el clasificador
 * devolvía 404 y el chat entero terminaba siempre en "no pude verificar".
 * Este es el reemplazo oficial que recomienda Groq.
 */
export const FAST_MODEL = 'openai/gpt-oss-20b';

/**
 * Modelos que se pueden pedir. Cualquier otra cosa cae al de por defecto.
 *
 * Antes `ChatDto.model` venía del cuerpo de la petición en un endpoint público
 * sin autenticación, así que cualquiera elegía modelo y gastaba tu cuota. Ese
 * endpoint ya no existe; esta lista es la red de seguridad para que ningún
 * llamador interno futuro se cuelgue un modelo carísimo por accidente.
 */
const ALLOWED_MODELS = new Set([DEFAULT_MODEL, FAST_MODEL]);

/**
 * Modelos que la base de datos puede tener guardados y que ya no existen.
 *
 * `worker_configs.model` tiene `llama-3.3-70b-versatile` como valor por defecto
 * en la migración, así que hay filas en producción con ese valor. No se puede
 * cambiar con un ALTER TABLE (no altera el default de una columna existente), y
 * borrarlos de la base exigiría una migración con autorización. En vez de eso
 * se traducen aquí: el usuario tiene su preferencia guardada y el sistema la
 * respeta con un modelo que existe.
 */
const DEPRECATED_MODEL_ALIASES: Record<string, string> = {
  'llama-3.3-70b-versatile': DEFAULT_MODEL,
  'llama-3.1-8b-instant': FAST_MODEL,
};

export interface ChatResponse {
  content: string;
  model: string;
}

/** Subconjunto de JSON Schema que acepta `strict: true` en Groq. */
export interface JsonSchemaSpec {
  type: 'object';
  properties: Record<string, unknown>;
  required: string[];
  additionalProperties: false;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(private readonly config: ConfigService) {}

  /**
   * Traduce modelos viejos a los vigentes.
   *
   * `llama-3.1-8b-instant` y `llama-3.3-70b-versatile` dejaron de existir en
   * Groq el 16/08/2026, así que pedirlos tal cual devuelve 404.
   */
  resolveModel(requested?: string): string {
    if (!requested) return DEFAULT_MODEL;

    const alias = DEPRECATED_MODEL_ALIASES[requested];
    if (alias) {
      this.logger.log(`Modelo "${requested}" está deprecado en Groq, se usa "${alias}"`);
      return alias;
    }

    if (ALLOWED_MODELS.has(requested)) return requested;

    this.logger.warn(`Modelo no permitido "${requested}", se usa ${DEFAULT_MODEL}`);
    return DEFAULT_MODEL;
  }

  async chat(dto: ChatDto): Promise<ChatResponse> {
    return this.post(dto, undefined);
  }

  /**
   * Igual que `chat`, pero obliga a que la respuesta sea JSON con esta forma.
   *
   * Con `strict: true` Groq usa decodificación restringida: el modelo solo
   * puede emitir tokens que completen el esquema, así que no puede inventarse
   * una etiqueta extra, devolver texto suelto ni meter markdown. Eso elimina de
   * raíz el parseo frágil tipo `respuesta.startsWith('SI')`, que fallaba con
   * "Sí" con tilde, con texto antes, o con vallas de código.
   */
  async chatStructured<T>(dto: ChatDto, schema: JsonSchemaSpec, name = 'respuesta'): Promise<T> {
    const response = await this.post(
      dto,
      { type: 'json_schema', json_schema: { name, strict: true, schema } },
      // Un esquema estricto genera JSON largo; 30s sobra y no hay que esperar
      // el minuto entero si algo se cuelga.
      30000,
    );

    try {
      return JSON.parse(response.content) as T;
    } catch {
      // Con strict:true esto no debería pasar, pero si pasa es mejor saberlo
      // que devolver undefined y que reviente más lejos.
      this.logger.error(`Groq devolvió algo que no es JSON válido (${name}): ${response.content.slice(0, 200)}`);
      throw new Error('La respuesta de Groq no respetó el esquema solicitado');
    }
  }

  private async post(
    dto: ChatDto,
    responseFormat?: Record<string, unknown>,
    timeoutMs = 60000,
  ): Promise<ChatResponse> {
    const apiKey = this.config.get<string>('GROQ_API_KEY');
    const model = this.resolveModel(dto.model);

    const messages: Array<{ role: string; content: string }> = [];
    if (dto.system) {
      messages.push({ role: 'system', content: dto.system });
    }
    messages.push({ role: 'user', content: dto.message });

    this.logger.log(`Groq request · modelo ${model} · ${messages.length} mensajes`);

    const response = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        // `reasoning_effort: low` porque los modelos gpt-oss razonan antes de
        // responder y, para clasificar o resumir, ese razonamiento es gasto
        // tirado. El modelo principal lo deja en su valor por defecto.
        ...(responseFormat ? { response_format: responseFormat, reasoning_effort: 'low' } : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      const body = await response.text();
      this.logger.error(`Groq HTTP ${response.status}: ${body}`);
      throw new Error(`Groq API error ${response.status}: ${body}`);
    }

    const data = (await response.json()) as {
      choices: Array<{ message: { content: string | null } }>;
      model: string;
    };

    const content = data.choices[0]?.message?.content ?? '';
    this.logger.log(`Groq response OK · modelo ${data.model} · ${content.length} chars`);

    return { content, model: data.model };
  }
}
