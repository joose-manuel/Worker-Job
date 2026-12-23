import { Logger } from '@nestjs/common';
import { Budget, PortalScraper, ScrapedJob } from './types';
import { politeFetch } from './http';
import { clip, decodeHtml, isNonTechRole, looksLikeLinkedInChallenge } from './html-utils';

const logger = new Logger('PortalScrapers');

const LISTING_ENDPOINT = 'https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search';
const POSTING_ENDPOINT = 'https://www.linkedin.com/jobs-guest/jobs/api/jobPosting';
const PAGE_STEP = 25;
const MAX_PAGES = 4;

/** LinkedIn devuelve un fragmento HTML solo si la petición parecevenir de un navegador real. */
const listingHeaders: Record<string, string> = {
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'es-CO,es;q=0.9,en;q=0.8',
  'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"',
  'sec-fetch-dest': 'document',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-site': 'none',
  'sec-fetch-user': '?1',
  'upgrade-insecure-requests': '1',
};

function buildLinkedinSearchUrl(query: string, location: string, start: number): string {
  return (
    `${LISTING_ENDPOINT}?keywords=${encodeURIComponent(query)}` +
    `&location=${encodeURIComponent(location || 'Colombia')}` +
    '&f_TPR=r604800' +
    `&start=${start}`
  );
}

/**
 * Quita los parámetros de tracking para que la URL sea estable entre escaneos.
 * Sin esto la misma vacante cambia de identidad en cada corrida y el dedupe
 * por URL (JobsService.normalizeJobUrl) no la reconoce.
 */
export function canonicalizeLinkedinUrl(href: string): string | null {
  const clean = decodeHtml(href).split('#')[0].trim();
  const match = clean.match(/(https?:\/\/[a-z.]*linkedin\.com\/jobs\/view\/[^?]+)/i);
  if (!match) return null;
  return match[1];
}

export function linkedinJobId(url: string): string | null {
  const match = url.match(/-(\d{6,})(?:\/|$|\?)/);
  return match ? match[1] : null;
}

export function parseLinkedinHtml(html: string): ScrapedJob[] {
  const cards = html.split('<li').slice(1);
  const jobs: ScrapedJob[] = [];
  const seen = new Set<string>();

  for (const card of cards) {
    const urnMatch = card.match(/urn:li:jobPosting:(\d+)/);
    if (!urnMatch) continue;
    const id = urnMatch[1];

    const hrefMatch = card.match(/class="base-card__full-link[^"]*"[^>]*href="([^"]+)"/);
    if (!hrefMatch) continue;
    const url = canonicalizeLinkedinUrl(hrefMatch[1]);
    if (!url || seen.has(id)) continue;

    const titleMatch = card.match(/<h3 class="base-search-card__title"[^>]*>([\s\S]*?)<\/h3>/i);
    if (!titleMatch) continue;
    const title = clip(decodeHtml(titleMatch[1].replace(/<[^>]+>/g, ' ')), 200);
    if (!title || isNonTechRole(title)) continue;

    const companyMatch = card.match(/<h4 class="base-search-card__subtitle"[^>]*>([\s\S]*?)<\/h4>/i);
    const company = companyMatch
      ? clip(decodeHtml(companyMatch[1].replace(/<[^>]+>/g, ' ')), 200) || undefined
      : undefined;

    const locationMatch = card.match(/<span class="job-search-card__location"[^>]*>([\s\S]*?)<\/span>/i);
    const location = locationMatch
      ? clip(decodeHtml(locationMatch[1].replace(/<[^>]+>/g, ' ')), 100) || undefined
      : undefined;

    const dateMatch = card.match(/<time[^>]*datetime="(\d{4}-\d{2}-\d{2})"/i);
    const postedAt = dateMatch?.[1];

    seen.add(id);
    jobs.push({
      title,
      company,
      location,
      url,
      applyUrl: url,
      description: clip([company, location].filter(Boolean).join(' · '), 300) || undefined,
      // El endpoint público nunca publica salario, así que se deja vacío
      // en vez de inventarlo; el scoring lo trata como "no publicado".
      salary: undefined,
      // LinkedIn suele poner "Remoto"/"Remote" en el título y dejar la
      // ubicación como solo el país, así que se mira en ambos sitios.
      modality: /remoto|remote|remota/i.test(`${title} ${location ?? ''}`) ? 'Remoto' : undefined,
      postedAt,
    });
  }

  return jobs;
}

export function parseLinkedinPostingHtml(html: string): string | null {
  const marker = html.indexOf('show-more-less-html__markup');
  if (marker === -1) return null;
  const open = html.indexOf('>', marker);
  if (open === -1) return null;
  const tagRe = /<div[\s\S]*?>|<\/div>/g;
  tagRe.lastIndex = open + 1;
  let depth = 0;
  let m: RegExpExecArray | null;
  let end = -1;
  while ((m = tagRe.exec(html))) {
    if (m[0] === '</div>') depth--;
    else depth++;
    if (depth === 0) {
      end = m.index + m[0].length;
      break;
    }
  }
  if (end === -1) return null;
  const raw = html.slice(open + 1, end);
  const cleaned = raw
    .replace(/<ul[^>]*>/gi, ' • ')
    .replace(/<\/li>/gi, '; ')
    .replace(/<li[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, '. ')
    .replace(/<\/(p|h\d|div)>/gi, '. ')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ');
  return clip(decodeHtml(cleaned), 1200) || null;
}

export const linkedinScraper: PortalScraper = {
  name: 'LinkedIn',
  async search(query: string, location: string, budget: Budget): Promise<ScrapedJob[]> {
    const jobs: ScrapedJob[] = [];
    const seen = new Set<string>();
    const politeness = { minDelay: 2000, maxDelay: 4000, retries: 2 };

    for (let page = 0; page < MAX_PAGES; page++) {
      const url = buildLinkedinSearchUrl(query, location, page * PAGE_STEP);
      logger.log(`Scrape LinkedIn (start=${page * PAGE_STEP}): ${url}`);
      const response = await politeFetch(url, {
        budget,
        ...politeness,
        headers: listingHeaders,
        challengeMarker: 'authwall',
      });
      const html = await response.text();

      if (looksLikeLinkedInChallenge(html)) {
        throw new Error('LinkedIn respondió con muro de autenticación (bloqueo por IP o rate limit)');
      }

      let added = 0;
      for (const job of parseLinkedinHtml(html)) {
        const id = linkedinJobId(job.url);
        const key = id ?? job.url;
        if (seen.has(key)) continue;
        seen.add(key);
        jobs.push(job);
        added += 1;
      }
      if (added === 0) break;
    }

    if (jobs.length === 0) {
      logger.warn(`LinkedIn devolvió 0 vacantes para "${query}" en ${location}`);
    }
    return jobs;
  },

  async extractDescription(url: string, budget: Budget): Promise<string | null> {
    const id = linkedinJobId(url);
    if (!id) return null;
    const response = await politeFetch(`${POSTING_ENDPOINT}/${id}`, {
      budget,
      minDelay: 2000,
      maxDelay: 4000,
      retries: 2,
      headers: listingHeaders,
      challengeMarker: 'authwall',
    });
    return parseLinkedinPostingHtml(await response.text());
  },
};
