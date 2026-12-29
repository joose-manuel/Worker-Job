import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AgentChatDto } from './dto/agent.dto';

export interface AgentSource {
  documentId: string;
  subjectId: string;
  name: string;
  score: number;
}

export interface AgentResult {
  runId: string;
  sessionId: string;
  status: 'done' | 'needs_approval';
  answer: string;
  steps: Array<{ tool: string; args?: unknown; status: 'ok' | 'error' | 'denied' }>;
  sources: AgentSource[];
  approval?: { id: string; tool: string; description: string; args?: unknown };
  usage: { inputTokens: number; outputTokens: number };
}

export interface AgentDocument {
  id: string;
  name: string;
  subjectId: string;
  chunks: number;
  createdAt: string;
}

/** Errores del harness que el usuario puede entender y corregir. */
const PASS_THROUGH = new Set([400, 404, 409, 413]);

/**
 * Cliente del harness en Go (app/agent-harness).
 *
 * NestJS valida al usuario y el harness confía en el `userId` que recibe de
 * aquí; por eso la llamada va firmada con HARNESS_API_KEY y el navegador nunca
 * habla con el harness directamente.
 */
@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);

  constructor(private readonly config: ConfigService) {}

  chat(userId: number, dto: AgentChatDto): Promise<AgentResult> {
    return this.request('POST', '/chat', {
      userId: String(userId),
      prompt: dto.prompt,
      subjectId: dto.subjectId,
      sessionId: dto.sessionId,
    });
  }

  resolveApproval(userId: number, id: string, approved: boolean): Promise<AgentResult> {
    return this.request('POST', `/approvals/${encodeURIComponent(id)}`, { userId: String(userId), approved });
  }

  ingest(userId: number, subjectId: string, name: string, text: string): Promise<AgentDocument> {
    return this.request('POST', '/ingest', { userId: String(userId), subjectId, name, text });
  }

  listDocuments(userId: number, subjectId?: string): Promise<AgentDocument[]> {
    return this.request('GET', `/documents?${this.query(userId, subjectId)}`);
  }

  deleteDocument(userId: number, subjectId: string, id: string): Promise<{ deleted: boolean }> {
    return this.request('DELETE', `/documents/${encodeURIComponent(id)}?${this.query(userId, subjectId)}`);
  }

  private query(userId: number, subjectId = ''): string {
    return new URLSearchParams({ userId: String(userId), subjectId }).toString();
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const baseUrl = this.config.get<string>('HARNESS_URL')?.trim().replace(/\/+$/, '');
    const apiKey = this.config.get<string>('HARNESS_API_KEY')?.trim();
    if (!baseUrl || !apiKey) {
      this.logger.error('Faltan HARNESS_URL o HARNESS_API_KEY en el entorno');
      throw new ServiceUnavailableException('El agente no está configurado');
    }

    let response: Response;
    let text: string;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        // Algo mayor que AGENT_TIMEOUT_SECONDS, para que corte primero el harness.
        signal: AbortSignal.timeout(Number(this.config.get<string>('HARNESS_TIMEOUT_MS')) || 130_000),
      });
      text = await response.text();
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new GatewayTimeoutException('El agente tardó demasiado');
      }
      this.logger.error(`No se pudo conectar con el harness: ${error}`);
      throw new ServiceUnavailableException('El agente no está disponible');
    }

    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      this.logger.error(`El harness devolvió algo que no es JSON (${response.status})`);
      throw new BadGatewayException('Respuesta inválida del agente');
    }
    if (response.ok) return data as T;

    const message = (data as { error?: string }).error ?? 'Error del agente';
    this.logger.warn(`Harness ${response.status}: ${message}`);
    if (PASS_THROUGH.has(response.status)) throw new HttpException(message, response.status);
    if (response.status === 504) throw new GatewayTimeoutException(message);
    // Un 401 aquí es una clave mal puesta en el servidor, no culpa del usuario.
    throw new BadGatewayException(
      response.status === 401 ? 'El agente no está bien configurado' : message,
    );
  }
}
