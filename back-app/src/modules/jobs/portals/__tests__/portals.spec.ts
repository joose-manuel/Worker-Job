import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  canonicalizeLinkedinUrl,
  linkedinJobId,
  parseLinkedinHtml,
  parseLinkedinPostingHtml,
} from '../linkedin.portal';
import { decodeHtml, isNonTechRole, looksLikeLinkedInChallenge, parseSalaryToNumber } from '../html-utils';
import { parseComputrabajoHtml } from '../computrabajo.portal';
import { parseElempleoHtml } from '../elempleo.portal';
import { parseTrabajoOrgHtml } from '../trabajo-org.portal';
import { PORTAL_CATALOG, PORTAL_SCRAPERS, listPortals, resolvePortal, scraperForUrl } from '../index';

const fixture = (name: string) => readFileSync(join(__dirname, '..', '__fixtures__', name), 'utf8');

describe('LinkedIn: listado', () => {
  const jobs = parseLinkedinHtml(fixture('linkedin-listado.html'));

  test('extrae las vacantes tech del fragmento real', () => {
    // La fixture tiene 10 <li>; 1 se descarta por el filtro de roles no-tech.
    assert.equal(fixture('linkedin-listado.html').split('<li').length - 1, 10);
    assert.equal(jobs.length, 9);
  });

  test('lee título, empresa, ubicación y fecha de la primera card', () => {
    const first = jobs[0];
    assert.equal(first.title, 'Senior Angular Software Developer III');
    assert.equal(first.company, 'Caseware');
    assert.equal(first.location, 'Medellin, Antioquia, Colombia');
    assert.equal(first.postedAt, '2026-09-22');
  });

  test('canonicaliza la URL y elimina los parámetros de tracking', () => {
    for (const job of jobs) {
      assert.match(
        job.url,
        /^https:\/\/co\.linkedin\.com\/jobs\/view\/[a-z0-9%\-]+$/i,
        `URL con tracking: ${job.url}`,
      );
      assert.ok(!job.url.includes('refId'), `refId survived: ${job.url}`);
      assert.ok(!job.url.includes('trackingId'), `trackingId survived: ${job.url}`);
    }
  });

  test('el endpoint público no publica salario, así que no se inventa', () => {
    assert.ok(jobs.every((job) => job.salary === undefined));
  });

  test('detecta modalidad remota aunque la ubicación solo diga el país', () => {
    // LinkedIn pone "Remoto" en el título y deja location = "Colombia",
    // así que mirar solo la ubicación se pierde estas vacantes.
    const remoto = jobs.find((j) => /remoto|remote/i.test(j.title));
    assert.ok(remoto, 'la fixture debería traer al menos una vacante remota');
    assert.equal(remoto.location, 'Colombia');
    assert.equal(remoto.modality, 'Remoto');
  });

  test('no produce URLs duplicadas', () => {
    assert.equal(new Set(jobs.map((j) => j.url)).size, jobs.length);
  });

  test('el id se extrae del final de la URL', () => {
    assert.equal(linkedinJobId('https://co.linkedin.com/jobs/view/x-at-y-4470648084'), '4470648084');
    assert.equal(linkedinJobId('https://co.linkedin.com/jobs/view/sin-id'), null);
  });

  test('canonicalize descarta URLs que no son de vacantes', () => {
    assert.equal(canonicalizeLinkedinUrl('https://www.linkedin.com/feed/'), null);
    assert.equal(
      canonicalizeLinkedinUrl('https://co.linkedin.com/jobs/view/a-at-b-123456?refId=X%3D%3D'),
      'https://co.linkedin.com/jobs/view/a-at-b-123456',
    );
  });
});

describe('LinkedIn: descripción', () => {
  const desc = parseLinkedinPostingHtml(fixture('linkedin-jobposting.html'));

  test('extrae el cuerpo real de la oferta', () => {
    assert.ok(desc);
    assert.ok(desc.length > 400, `descripción demasiado corta: ${desc?.length}`);
    assert.match(desc, /Caseware/);
    assert.match(desc, /design system/i);
  });

  test('decodifica entidades HTML que antes quedaban literales', () => {
    assert.ok(!desc.includes('&apos;'), 'quedó &apos; sin decodificar');
    assert.ok(!desc.includes('&amp;'), 'quedó &amp; sin decodificar');
    assert.match(desc, /Canada's original Fintech/);
  });

  test('devuelve null cuando no hay bloque de descripción', () => {
    assert.equal(parseLinkedinPostingHtml('<html><body>nada</body></html>'), null);
  });
});

describe('LinkedIn: detección de bloqueo', () => {
  test('reconoce el muro de autenticación', () => {
    assert.equal(looksLikeLinkedInChallenge('<html>authwall please sign in</html>'), true);
  });

  test('no marca un listado válido como bloqueo', () => {
    assert.equal(looksLikeLinkedInChallenge(fixture('linkedin-listado.html')), false);
  });
});

describe('html-utils', () => {
  test('decodeHtml cubre entidades nombradas y numéricas', () => {
    assert.equal(decodeHtml('a&apos;b &amp; c &quot;d&quot; &#39;e&#39;'), `a'b & c "d" 'e'`);
    assert.equal(decodeHtml('x&#x2014;y'), 'x—y');
    assert.equal(decodeHtml('a  \n  b'), 'a b');
  });

  test('parseSalaryToNumber interpreta millones de COP', () => {
    assert.equal(parseSalaryToNumber('$2 a $2,5 millones'), 2_000_000);
    assert.equal(parseSalaryToNumber('$3.500.000'), 3_500_000);
    assert.equal(parseSalaryToNumber('sin salario'), null);
    assert.equal(parseSalaryToNumber(undefined), null);
  });

  test('isNonTechRole separa roles técnicos de los que no', () => {
    assert.equal(isNonTechRole('Desarrollador Angular Senior'), false);
    assert.equal(isNonTechRole('Ingeniero de software'), false);
    assert.equal(isNonTechRole('Vendedor'), true);
    assert.equal(isNonTechRole('Auxiliar contable'), true);
  });
});

describe('portales existentes: no regresan', () => {
  const cases = [
    ['Computrabajo', parseComputrabajoHtml],
    ['El Empleo', parseElempleoHtml],
    ['Trabajo.org', parseTrabajoOrgHtml],
  ] as const;

  for (const [name, parse] of cases) {
    test(`${name}: devuelve lista vacía ante HTML vacío o ajeno`, () => {
      assert.deepEqual(parse(''), []);
      assert.deepEqual(parse('<html><body><p>no hay nada</p></body></html>'), []);
    });
  }
});

describe('registro de portales', () => {
  test('todo el catálogo tiene scraper registrado', () => {
    for (const portal of PORTAL_CATALOG) {
      assert.ok(PORTAL_SCRAPERS[portal.key], `falta scraper para ${portal.key}`);
    }
  });

  test('el catálogo coincide con los scrapers registrados', () => {
    assert.deepEqual(listPortals().map((p) => p.key).sort(), Object.keys(PORTAL_SCRAPERS).sort());
  });

  test('los alias de portales antiguos siguen resolviendo', () => {
    assert.equal(resolvePortal('el empleo')?.name, 'El Empleo');
    assert.equal(resolvePortal('El Empleo')?.name, 'El Empleo');
    assert.equal(resolvePortal('  LINKEDIN ')?.name, 'LinkedIn');
    assert.equal(resolvePortal('indeed'), null);
  });

  test('scraperForUrl resuelve los cuatro portales', () => {
    assert.equal(scraperForUrl('https://co.computrabajo.com/oferta/x')?.name, 'Computrabajo');
    assert.equal(scraperForUrl('https://www.elempleo.com/co/oferta-x')?.name, 'El Empleo');
    assert.equal(scraperForUrl('https://co.trabajo.org/empleo-x')?.name, 'Trabajo.org');
    assert.equal(scraperForUrl('https://co.linkedin.com/jobs/view/x-at-y-123456')?.name, 'LinkedIn');
    assert.equal(scraperForUrl('https://example.com/x'), null);
  });

  test('LinkedIn ofrece extracción de descripción', () => {
    // sin esto JobsService no podría enriquecer las vacantes de LinkedIn
    assert.equal(typeof PORTAL_SCRAPERS.linkedin.extractDescription, 'function');
  });
});
