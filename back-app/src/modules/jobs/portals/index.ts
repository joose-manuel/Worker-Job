import { PortalScraper } from './types';
import { computrabajoScraper } from './computrabajo.portal';
import { elempleoScraper } from './elempleo.portal';
import { linkedinScraper } from './linkedin.portal';
import { trabajoOrgScraper } from './trabajo-org.portal';

export * from './types';
export { politeFetch } from './http';
export {
  clip,
  decodeHtml,
  dedupeParts,
  isNonTechRole,
  isRemoteJob,
  looksLikeLinkedInChallenge,
  parseSalaryToNumber,
} from './html-utils';
export {
  canonicalizeLinkedinUrl,
  linkedinJobId,
  parseLinkedinHtml,
  parseLinkedinPostingHtml,
} from './linkedin.portal';

export interface PortalInfo {
  key: string;
  label: string;
  enabled: boolean;
  reason?: string;
}

/**
 * Fuente única de verdad para la UI: el front ya no mantiene su propia lista
 * de portales ni su mapa de alias, así que agregar un scraper no obliga a
 * tocar el front.
 */
export const PORTAL_CATALOG: PortalInfo[] = [
  { key: 'computrabajo', label: 'Computrabajo', enabled: true },
  { key: 'elempleo', label: 'El Empleo', enabled: true },
  { key: 'trabajo.org', label: 'Trabajo.org', enabled: true },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    enabled: true,
    reason:
      'Usa el endpoint público sin login. Bloquea por IP si hay mucho tráfico: si empieza a devolver 0, configura RESIDENTIAL_PROXY_URL.',
  },
];

/**
 * Alias que un usuario pudo guardar antes de normalizar los nombres. Se
 * conservan para que una configuración vieja no quede con portales inválidos.
 */
const PORTAL_ALIASES: Record<string, string> = {
  'el empleo': 'elempleo',
};

export const PORTAL_SCRAPERS: Record<string, PortalScraper> = {
  computrabajo: computrabajoScraper,
  elempleo: elempleoScraper,
  'trabajo.org': trabajoOrgScraper,
  linkedin: linkedinScraper,
};

/** Registro completo, canónicos más alias, para resolver por nombre guardado. */
export function resolvePortal(name: string): PortalScraper | null {
  const key = normalizePortalName(name);
  if (PORTAL_SCRAPERS[key]) return PORTAL_SCRAPERS[key];
  const canonical = PORTAL_ALIASES[key];
  return canonical ? PORTAL_SCRAPERS[canonical] ?? null : null;
}

export function listPortals(): PortalInfo[] {
  return PORTAL_CATALOG.filter((portal) => Boolean(PORTAL_SCRAPERS[portal.key])).map((portal) => ({ ...portal }));
}

export function scraperForUrl(url: string): PortalScraper | null {
  const u = url.toLowerCase();
  if (u.includes('computrabajo')) return computrabajoScraper;
  if (u.includes('elempleo')) return elempleoScraper;
  if (u.includes('trabajo.org')) return trabajoOrgScraper;
  if (u.includes('linkedin.com')) return linkedinScraper;
  return null;
}

export function normalizePortalName(name: string): string {
  return name.toLowerCase().trim();
}

/** Etiqueta legible de un portal, para logs y respuestas de error. */
export function portalLabel(key: string): string {
  return PORTAL_CATALOG.find((p) => p.key === normalizePortalName(key))?.label ?? key;
}
