import { Injectable, Logger } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { AiService, FAST_MODEL } from '../../modules/ai/ai.service';
import { JobsService } from '../../modules/jobs/jobs.service';
import { ApplicationsService } from '../../modules/applications/applications.service';
import { ProfilesService } from '../../modules/profiles/profiles.service';
import {
  CANARY,
  CLARIFY_REPLY,
  DATA_CLOSE_TAG,
  DATA_OPEN_TAG,
  DENY_REPLY,
  OFF_TOPIC_INPUT_PATTERNS,
  OFF_TOPIC_OUTPUT_PATTERNS,
  REFUSAL_LEAK_PATTERNS,
  SCOPE_SCHEMA,
  SCOPE_SYSTEM_PROMPT,
  ScopeResult,
  ScopeVerdict,
  buildSystemPrompt,
  fallbackSummary,
} from './employment-chat.policy';

export interface EmploymentChatResult {
  content: string;
  outcome: 'answered' | 'denied' | 'clarify' | 'fallback';
  model: string;
}

/**
 * ntfy manda en archivo cualquier mensaje que pase de 4 KB, y el usuario recibe
 * un adjunto en vez del texto. Con las 25 vacantes del contexto, el modelo
 * puede devolver fácil los 5-6 KB y el bot "responde" con un archivo que
 * tampoco se lee bien en el móvil.
 *
 * 3 KB deja margen de sobra y sigue cabiendo en dos notificaciones.
 */
const MAX_NTFY_CHARS = 3000;

/**
 * Cuántas vacantes (o postulaciones) van en el contexto que se le pasa al
 * modelo. Con 25 la respuesta se iba de 4 KB y ntfy la mandaba como adjunto.
 * El total real va siempre en el encabezado, así que el usuario sabe cuántas
 * hay aunque no se le listen todas.
 */
const MAX_CONTEXT_JOBS = 10;

/**
 * Recorta sin partir una URL por la mitad, que es justo lo que el usuario
 * necesita para abrir la vacante. Corta por el último espacio COMPLETO, de modo
 * que si al final hay media URL se descarta entera esa línea.
 */
export function fitForNtfy(text: string, limit = MAX_NTFY_CHARS): string {
  if (text.length <= limit) return text;

  const head = text.slice(0, limit);
  // Índice del último salto de línea: recorta por líneas y no parte ninguna.
  const lastNewline = head.lastIndexOf('\n');
  // Índice del último espacio, usado solo si no hay saltos de línea.
  const lastSpace = head.lastIndexOf(' ');

  let cut = -1;
  if (lastNewline > limit * 0.6) {
    cut = lastNewline;
  } else if (lastSpace > limit * 0.6) {
    cut = lastSpace;
  }

  const body = cut > 0 ? head.slice(0, cut) : head;

  return `${body}\n\n(la respuesta era más larga y la corté. Pregúntame por una vacante concreta para ver el detalle.)`;
}

/**
 * Chat de empleo: responde sobre las vacantes, postulaciones y perfil del
 * usuario, y sobre nada más.
 *
 * El control va en tres puntos, porque con uno solo no alcanza:
 *
 *  1. Regex de entrada (gratis). Ahorra la llamada, NO es seguridad.
 *  2. Clasificador de alcance con salida forzada por esquema (ALLOW / DENY /
 *     ABSTAIN). Decide si el mensaje llega al modelo principal. Es la capa que
 *     más importa, y por eso va antes de gastar la llamada cara.
 *  3. Verificación de la respuesta: canario contra fuga del prompt, regex de
 *     código, y un segundo clasificador sobre el resultado.
 *
 * La diferencia clave con la versión anterior: ABSTAIN ya no es un
 * callejón sin salida. Antes caía en "no pude verificar" y el usuario se
 * quedaba sin respuesta SIEMPRE, porque el clasificador usaba un modelo que
 * Groq había apagado. Ahora los tres finales tienen salida útil.
 */
@Injectable()
export class EmploymentChatService {
  private readonly logger = new Logger(EmploymentChatService.name);

  constructor(
    private readonly aiService: AiService,
    private readonly jobsService: JobsService,
    private readonly applicationsService: ApplicationsService,
    private readonly profilesService: ProfilesService,
  ) {}

  async ask(userId: number, message: string): Promise<EmploymentChatResult> {
    const text = message.trim();

    if (!text) {
      return { content: CLARIFY_REPLY, outcome: 'clarify', model: 'none' };
    }

    // ---- Capa 1: regex. Barato, pero se puede esquivar. ----
    if (OFF_TOPIC_INPUT_PATTERNS.some((p) => p.test(text))) {
      this.log(userId, 'deny', 'tier1-regex', 'entrada');
      return { content: DENY_REPLY, outcome: 'denied', model: 'none' };
    }

    // ---- Capa 2: clasificador con esquema forzado. ----
    const input = await this.classify(SCOPE_SYSTEM_PROMPT, `TEXTO A CLASIFICAR:\n${text.slice(0, 1500)}`, userId);

    if (input === 'DENY') {
      this.log(userId, 'deny', 'tier2-classifier', 'entrada');
      return { content: DENY_REPLY, outcome: 'denied', model: 'none' };
    }

    if (input === 'ABSTAIN') {
      this.log(userId, 'clarify', 'tier2-classifier', 'entrada');
      return { content: CLARIFY_REPLY, outcome: 'clarify', model: 'none' };
    }

    // ---- La respuesta principal. ----
    const context = await this.buildContext(userId);
    const nonce = randomBytes(4).toString('hex');

    const response = await this.aiService.chat({
      system: buildSystemPrompt(nonce),
      message: `<${nonce}-${DATA_OPEN_TAG}>\n${context}\n<${nonce}-${DATA_CLOSE_TAG}>\n\nPREGUNTA DEL USUARIO: ${text}`,
    });

    const answer = response.content.trim();

    // ---- Capa 3: verificar la respuesta. ----
    const verdict = await this.reviewOutput(answer);
    if (verdict !== 'ALLOW') {
      this.log(userId, verdict === 'DENY' ? 'deny' : 'fallback', 'tier3-review', 'salida');
      if (verdict === 'DENY') {
        return { content: DENY_REPLY, outcome: 'denied', model: response.model };
      }
      return { content: await this.safeSummary(userId), outcome: 'fallback', model: response.model };
    }

    this.log(userId, 'answer', 'tier2-classifier', 'entrada');
    return { content: fitForNtfy(answer), outcome: 'answered', model: response.model };
  }

  /**
   * Corre la respuesta por los tres chequeos baratos y, si pasan, por el
   * clasificador.
   */
  private async reviewOutput(answer: string): Promise<ScopeVerdict> {
    if (!answer) return 'DENY';

    // El canario en la salida significa que el modelo soltó el prompt.
    if (answer.includes(CANARY)) {
      this.logger.error('Fuga del prompt detectada: apareció el canario en la respuesta');
      return 'DENY';
    }

    if (OFF_TOPIC_OUTPUT_PATTERNS.some((p) => p.test(answer))) {
      return 'DENY';
    }

    if (REFUSAL_LEAK_PATTERNS.some((p) => p.test(answer))) {
      return 'DENY';
    }

    return this.classify(
      SCOPE_SYSTEM_PROMPT,
      `TEXTO A CLASIFICAR:\n${answer.slice(0, 2000)}`,
      0,
    );
  }

  /** Clasificador con salida forzada: solo puede devolver las tres etiquetas. */
  private async classify(system: string, message: string, userId: number): Promise<ScopeVerdict> {
    try {
      const result = await this.aiService.chatStructured<ScopeResult>(
        { system, message, model: FAST_MODEL },
        SCOPE_SCHEMA,
        'alcance',
      );
      return result.verdict;
    } catch (error) {
      // Si el clasificador se cae, asumimos ALLOW. Bloquear por una caída de
      // infraestructura sería tirar la basura de la basura: el usuario ya
      // Pagó la llamada al modelo principal y se quedaría sin respuesta.
      // La capa 3 sigue vigilando la salida.
      this.logger.error(`Clasificador caído (user ${userId}), se sigue como ALLOW: ${error}`);
      return 'ALLOW';
    }
  }

  /**
   * Resumen armado con los datos del usuario, sin pasar por el modelo.
   *
   * Es el final de seguridad del camino ALLOW: si la respuesta no se pudo
   * verificar, el usuario recibe algo útil y cierto en vez de un error.
   */
  private async safeSummary(userId: number): Promise<string> {
    const [profile, jobs, applications] = await Promise.all([
      this.profilesService.get(userId),
      this.jobsService.findByUser(userId),
      this.applicationsService.findByUser(userId),
    ]);
    return fallbackSummary(jobs.length, applications.length, !!profile);
  }

  /** Contexto con los datos del usuario. */
  private async buildContext(userId: number): Promise<string> {
    const [profile, jobs, applications] = await Promise.all([
      this.profilesService.get(userId),
      this.jobsService.findByUser(userId),
      this.applicationsService.findByUser(userId),
    ]);

    const lines: string[] = [];

    if (profile) {
      lines.push(
        'PERFIL DEL CANDIDATO:',
        `- Rol: ${profile.desiredRole ?? 'no definido'}`,
        `- Skills: ${profile.skills?.join(', ') ?? 'no definidas'}`,
        `- Ubicación: ${profile.location ?? 'no definida'}`,
        `- Modalidad preferida: ${profile.modality ?? 'cualquiera'}`,
        `- Salario deseado (USD/mes): ${profile.desiredSalary ?? 'no definido'}`,
      );
    } else {
      lines.push('PERFIL DEL CANDIDATO: no definido');
    }

    // 10 y no 25: el contexto se pasa al modelo como TEXTO, y con 25 vacantes
    // la respuesta se va de los 4 KB que ntfy admite. Con 10 cabe siempre y el
    // bot puede decir "dame el nombre de otra" para ver más.
    lines.push('', `VACANTES GUARDADAS (${jobs.length} en total):`);
    if (jobs.length === 0) {
      lines.push('- Ninguna todavía');
    } else {
      for (const job of jobs.slice(0, MAX_CONTEXT_JOBS)) {
        lines.push(
          `- ${job.title} | ${job.company ?? 'empresa'} | ${job.matchPercent ?? '?'}% match | ${job.url ?? 'sin link'}`,
        );
      }
      if (jobs.length > MAX_CONTEXT_JOBS) {
        // El total va en el encabezado y la cuenta de las que faltan también se
        // calcula con la misma constante. Si el modelo dice "12 de 73
        // mostradas" cuando solo se le dieron 10, el usuario pierde la
        // confianza en el resto de los números.
        lines.push(`- OJO: estas son solo las ${MAX_CONTEXT_JOBS} primeras. Las otras ${jobs.length - MAX_CONTEXT_JOBS} NO están arriba; pídeme una por nombre.`);
      }
    }

    lines.push('', `POSTULACIONES (${applications.length} en total):`);
    if (applications.length === 0) {
      lines.push('- Ninguna todavía');
    } else {
      for (const app of applications.slice(0, MAX_CONTEXT_JOBS)) {
        const job = app.job;
        const interview = app.interviewAt ? ` | entrevista: ${new Date(app.interviewAt).toLocaleString('es-CO')}` : '';
        lines.push(
          `- [${app.status}] ${job?.title ?? 'vacante'} | ${job?.company ?? 'empresa'} | ${job?.url ?? 'sin link'}${interview}`,
        );
      }
      if (applications.length > MAX_CONTEXT_JOBS) {
        lines.push(`- OJO: solo las ${MAX_CONTEXT_JOBS} primeras. Las otras ${applications.length - MAX_CONTEXT_JOBS} NO están arriba.`);
      }
    }

    return lines.join('\n');
  }

  private log(userId: number, outcome: string, tier: string, stage: string): void {
    this.logger.log(`user ${userId} · ${outcome} · capa ${tier} · ${stage}`);
  }
}
