import { Logger } from '@nestjs/common';
import { Budget } from './types';

const logger = new Logger('PortalHttp');

const browserUa =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const randomBetween = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

/**
 * Cola de serialización por host. Antes era una sola cadena global, que hacía
 * que un portal lento bloqueara las acciones de usuario de todos los demás.
 * Por host un portal lento ya no frena a los demás, y dos escaneos
 * simultáneos contra el mismo portal siguen yendo de uno en uno.
 */
const chains = new Map<string, Promise<unknown>>();

let proxyDispatcher: unknown;
let proxyResolverDone = false;
let proxyUnavailableWarned = false;

function resolveProxyDispatcher(): unknown {
  if (proxyResolverDone) return proxyDispatcher;
  proxyResolverDone = true;
  const proxyUrl = process.env.RESIDENTIAL_PROXY_URL?.trim();
  if (!proxyUrl) return null;
  try {
    // "undici" es una dependencia opcional: se resuelve en runtime y no en
    // build, para que webpack no intente empaquetarlo (nifallar el build) si
    // el proyecto no lo tiene instalado.
    const optionalRequire = eval('require') as NodeRequire;
    const { ProxyAgent } = optionalRequire('undici');
    proxyDispatcher = new ProxyAgent(proxyUrl);
    logger.log(`Proxy residencial activo (${new URL(proxyUrl).host})`);
  } catch {
    proxyDispatcher = null;
    if (!proxyUnavailableWarned) {
      proxyUnavailableWarned = true;
      logger.warn(
        'RESIDENTIAL_PROXY_URL está definido pero el paquete "undici" no está instalado: ' +
          'se usará fetch directo. Instálalo con `npm i undici` en back-app para activarlo.',
      );
    }
  }
  return proxyDispatcher;
}

export interface PoliteFetchOptions {
  budget?: Budget;
  minDelay?: number;
  maxDelay?: number;
  retries?: number;
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** Texto que, si aparece en la respuesta, indica bloqueo en vez de contenido. */
  challengeMarker?: string;
}

export async function politeFetch(url: string, opts: PoliteFetchOptions = {}): Promise<Response> {
  const { budget, minDelay = 1500, maxDelay = 3000, retries = 1, headers, timeoutMs = 25000, challengeMarker } = opts;
  if (budget && budget.used >= budget.max) {
    throw new Error('presupuesto de peticiones agotado para este scan');
  }

  const host = safeHost(url);
  const previous = chains.get(host) ?? Promise.resolve();
  const run = previous.then(async () => {
    if (budget) budget.used += 1;
    await sleep(randomBetween(minDelay, maxDelay));
    let lastError: (Error & { status?: number }) | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt > 0) {
        await sleep(randomBetween(3000, 5000));
      }
      const dispatcher = resolveProxyDispatcher();
      const response = await fetch(url, {
        headers: {
          'User-Agent': browserUa,
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'es-CO,es;q=0.9',
          ...headers,
        },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
        ...(dispatcher ? { dispatcher } : {}),
      } as RequestInit);

      if (response.ok) {
        if (challengeMarker) {
          const body = await response.text();
          if (body.includes(challengeMarker)) {
            lastError = new Error('bloqueo anti-bot del portal (respuesta sin resultados)') as Error & { status?: number };
            lastError.status = 429;
            logger.warn(`Bloqueo anti-bot (intento ${attempt + 1}): ${host}`);
            await response.body?.cancel().catch(() => undefined);
            continue;
          }
          return new Response(body, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers,
          });
        }
        return response;
      }
      if (response.status === 403 || response.status === 429 || response.status >= 500) {
        lastError = new Error(`HTTP ${response.status}`) as Error & { status?: number };
        lastError.status = response.status;
        logger.warn(`HTTP ${response.status} (intento ${attempt + 1}): ${host}`);
        await response.body?.cancel().catch(() => undefined);
        continue;
      }
      return response;
    }
    throw lastError ?? new Error('fetch falló');
  });
  chains.set(host, run.catch(() => undefined));
  return run as Promise<Response>;
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
