export interface ScrapedJob {
  title: string;
  company?: string;
  location?: string;
  url: string;
  applyUrl: string;
  description?: string;
  salary?: string;
  modality?: string;
  postedAt?: string;
  matchPercent?: number;
  matchReason?: string;
}

/**
 * Presupuesto de peticiones HTTP para un scan. Cada portal recibe el suyo
 * propio (ver JobsService) para que uno lento o abusivo no agote el resto.
 */
export interface Budget {
  used: number;
  max: number;
}

export interface PortalStatus {
  name: string;
  ok: boolean;
  count: number;
  error?: string;
}

export interface PortalScraper {
  name: string;
  search(query: string, location: string, budget: Budget): Promise<ScrapedJob[]>;
  extractDescription?(url: string, budget: Budget): Promise<string | null>;
}
