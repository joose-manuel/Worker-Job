import { ScrapedJob } from './types';

export function decodeHtml(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&hellip;/g, '...')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&times;/g, 'x')
    .replace(/&deg;/g, '°')
    .replace(/\s+/g, ' ')
    .trim();
}

export function clip(value: string, max: number): string {
  const cleaned = value.replace(/\s+/g, ' ').trim();
  return cleaned.length > max ? cleaned.slice(0, max) : cleaned;
}

export function dedupeParts(value: string): string {
  const parts = value
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 1 && /[a-záéíóúñ]/i.test(p));
  const seen = new Set<string>();
  const unique = parts.filter((p) => {
    const key = p.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.join(', ');
}

export function isNonTechRole(title: string): boolean {
  const t = title.toLowerCase();
  const devish = /(desarroll|programad|full\s*stack|frontend|front-end|backend|back-end|software|sistemas|ingenier[oa]\s*(de\s*)?sistemas|\bweb\b|\bdev\b|nube|cloud)/i.test(t);
  if (!devish) return true;
  const block = [
    'comercial',
    'ventas',
    'vendedor',
    'optómetra',
    'optometra',
    'enfermer',
    'cnc',
    'negocios clientes',
    'consumo masivo',
    'seo',
    'marketing',
    'recursos humanos',
    'rrhh',
    'contador',
    'auxiliar contable',
    'call center',
    'teleoperador',
    'lavander',
    'operario',
    'promotor',
    'auxiliar de',
    'conductor',
    'mensajero',
    'mesero',
    'cajero',
    'recepcionist',
    'seguridad',
    'vigilante',
    'barbero',
    'esteticista',
    'cocina',
    'chef',
    'doméstica',
    'domestica',
    'aseo',
    'bodega',
    'cargue',
    'técnico en salud',
    'salud ocupacional',
    'administrativo',
    'impuestos',
    'servicio al cliente',
    'mercadeo',
    'gestión humana',
    'gestion humana',
    'logística',
    'logistica',
    'electromecánico',
    'electromecanico',
    'mecanico',
    'mecánico',
    'electrico',
    'eléctrico',
    'soldador',
    'operativo',
    'distribución',
    'distribucion',
    'contabilidad',
    'financiero',
    'auditor',
    'diseñador grafico',
    'diseñador gráfico',
    'de mayoristas',
    'de mercado',
    'de negocios',
    'organizacional',
    'formación',
    'formacion',
    'capacitaci',
    'reclutam',
    'talento humano',
    'investigación y desarrollo',
    'investigacion y desarrollo',
    'analista de proyectos',
    'jardinero',
    'piscinero',
    'droguer',
    'transferenc',
    'automotriz',
    'supervisor',
    'cash management',
    'consultor',
    'representante',
    'soporte',
    'atencion al cliente',
    'atención al cliente',
  ];
  return block.some((w) => t.includes(w));
}

export function parseSalaryToNumber(salary: string | undefined): number | null {
  if (!salary) return null;
  const match = salary.replace(/\./g, '').match(/\$\s*([\d.,]+)/);
  if (!match) return null;
  const raw = parseFloat(match[1].replace(/,/g, '.'));
  if (isNaN(raw)) return null;
  // Rangos tipo "$2 a $2,5" o "$2,5 millones" son millones de COP
  return raw < 200 ? Math.round(raw * 1_000_000) : Math.round(raw);
}

export function isRemoteJob(job: ScrapedJob): boolean {
  return /remoto/i.test(`${job.modality ?? ''} ${job.description ?? ''} ${job.location ?? ''}`);
}

/** ¿El texto parece un interstitial anti-bot de LinkedIn en vez de un listado? */
export function looksLikeLinkedInChallenge(html: string): boolean {
  return (
    !/base-search-card__title/.test(html) &&
    (/authwall/i.test(html) || /sign in|sign up|iniciar sesi/i.test(html))
  );
}
