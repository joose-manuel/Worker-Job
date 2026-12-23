import { Logger } from '@nestjs/common';
import { Budget, PortalScraper, ScrapedJob } from './types';
import { politeFetch } from './http';
import { clip, decodeHtml, isNonTechRole } from './html-utils';

const logger = new Logger('PortalScrapers');

function buildElempleoSearchUrl(query: string, location: string): string {
  const city = (location || 'colombia').toLowerCase().split(',')[0].trim();
  return `https://www.elempleo.com/co/ofertas-empleo/busqueda?q=${encodeURIComponent(query)}&ciudad=${encodeURIComponent(city)}`;
}

export function parseElempleoHtml(html: string): ScrapedJob[] {
  const parts = html.split('result-info-container-item').slice(1);
  const jobs: ScrapedJob[] = [];
  const seen = new Set<string>();

  for (const part of parts) {
    const titleMatch = part.match(/data-offer-title="([^"]+)"/);
    const companyMatch = part.match(/data-offer-companyname="([^"]+)"/);
    const urlMatch = part.match(/data-offer-url="([^"]+)"/);
    const salaryMatch = part.match(/data-offer-salary="([^"]+)"/);
    const descMatch = part.match(/data-offer-description="([\s\S]*?)"\s+data-/);
    if (!titleMatch || !urlMatch) continue;

    const title = clip(decodeHtml(titleMatch[1]), 200);
    if (!title || title.includes('{{') || isNonTechRole(title)) continue;

    const url = clip(urlMatch[1], 500);
    if (seen.has(url)) continue;
    seen.add(url);

    const company = companyMatch ? clip(decodeHtml(companyMatch[1]), 200) : null;
    const locationMatch = part.match(/class="[^"]*js-offer-city[^"]*"[^>]*>\s*([^<]+)/i);
    const location = locationMatch ? clip(decodeHtml(locationMatch[1]), 100) : null;
    const text = decodeHtml(part.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' '));
    const modalityMatch = text.match(/(Remoto|Presencial|H[ií]brido|Presencial y remoto)/i);
    const description = descMatch ? clip(decodeHtml(descMatch[1]), 1200) : null;

    jobs.push({
      title,
      company: company || undefined,
      location: location || undefined,
      url,
      applyUrl: url,
      description: description || clip([company, location, salaryMatch?.[1], modalityMatch?.[1]].filter(Boolean).join(' · ') || '', 500) || undefined,
      salary: salaryMatch?.[1],
      modality: modalityMatch?.[1] ?? undefined,
      postedAt: new Date().toISOString().slice(0, 10),
    });
  }

  return jobs;
}

export const elempleoScraper: PortalScraper = {
  name: 'El Empleo',
  async search(query: string, location: string, budget: Budget): Promise<ScrapedJob[]> {
    const url = buildElempleoSearchUrl(query, location);
    logger.log(`Scrape El Empleo: ${url}`);
    const response = await politeFetch(url, { budget });
    return parseElempleoHtml(await response.text());
  },
};
