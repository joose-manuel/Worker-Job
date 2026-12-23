import { Logger } from '@nestjs/common';
import { Budget, PortalScraper, ScrapedJob } from './types';
import { politeFetch } from './http';
import { clip, decodeHtml, dedupeParts, isNonTechRole } from './html-utils';

const logger = new Logger('PortalScrapers');

function buildComputrabajoSearchUrl(query: string, location: string): string {
  const firstTerm =
    query
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .split('-')
      .find(Boolean) || 'empleo';
  const city = (location || 'colombia').toLowerCase().split(',')[0].trim();
  return `https://co.computrabajo.com/trabajo-de-${firstTerm}?q=${encodeURIComponent(query)}&l=${encodeURIComponent(city)}`;
}

export function parseComputrabajoHtml(html: string): ScrapedJob[] {
  const parts = html.split('data-offers-grid-offer-item-container').slice(1);
  const jobs: ScrapedJob[] = [];
  const seen = new Set<string>();

  for (const part of parts) {
    const linkMatch = part.match(
      /class="js-o-link[^"]*"[^>]*href="([^"]*oferta-de-trabajo[^"#]*)(?:#[^"]*)?"[^>]*>\s*([^<]+)/i,
    );
    if (!linkMatch) continue;

    const path = linkMatch[1].trim();
    const title = clip(decodeHtml(linkMatch[2]), 200);
    if (!title || /b[uú]squeda de empleos/i.test(title) || title.includes('{{')) continue;
    if (isNonTechRole(title)) continue;

    const absoluteUrl = clip(path.startsWith('http') ? path : `https://co.computrabajo.com${path}`, 500);
    if (seen.has(absoluteUrl)) continue;
    seen.add(absoluteUrl);

    const companyMatch = part.match(/class="fc_base t_ellipsis[^"]*"[^>]*>\s*([^<]+)/i);
    const company = companyMatch ? clip(decodeHtml(companyMatch[1]), 200) : null;

    const locationMatch = part.match(/class="mr10"[^>]*>\s*([^<]+)/i);
    const location = locationMatch ? clip(dedupeParts(decodeHtml(locationMatch[1])), 100) : null;

    const text = decodeHtml(part.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' '));
    const salaryMatch = text.match(/\$\s*[\d.]+(?:,\d+)?(?:\s*\([^)]+\))?/);
    const modalityMatch = text.match(/(Remoto|Presencial|H[ií]brido|Presencial y remoto)/i);

    jobs.push({
      title,
      company: company || undefined,
      location: location || undefined,
      url: absoluteUrl,
      applyUrl: absoluteUrl,
      description: clip([company, location, salaryMatch?.[0], modalityMatch?.[0]].filter(Boolean).join(' · ') || '', 500) || undefined,
      salary: salaryMatch?.[0],
      modality: modalityMatch?.[1] ?? undefined,
      postedAt: new Date().toISOString().slice(0, 10),
    });
  }

  return jobs;
}

function extractComputrabajoDescription(html: string): string | null {
  const start = html.indexOf('div-link="oferta"');
  if (start === -1) return null;
  const open = html.lastIndexOf('<div', start);
  if (open === -1) return null;
  const tagRe = /<div[\s\S]*?>|<\/div>/g;
  tagRe.lastIndex = open;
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
  const raw = html.slice(open, end);
  const cleaned = raw
    .replace(/<h3[^>]*>Descripci[oó]n de la oferta<\/h3>/gi, '')
    .replace(/<span class="tag base mb10">[\s\S]*?<\/span>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ');
  return clip(decodeHtml(cleaned), 1200) || null;
}

export const computrabajoScraper: PortalScraper = {
  name: 'Computrabajo',
  async search(query: string, location: string, budget: Budget): Promise<ScrapedJob[]> {
    const url = buildComputrabajoSearchUrl(query, location);
    logger.log(`Scrape Computrabajo: ${url}`);
    const response = await politeFetch(url, { budget });
    return parseComputrabajoHtml(await response.text());
  },
  async extractDescription(url: string, budget: Budget): Promise<string | null> {
    const response = await politeFetch(url, { budget });
    return extractComputrabajoDescription(await response.text());
  },
};
