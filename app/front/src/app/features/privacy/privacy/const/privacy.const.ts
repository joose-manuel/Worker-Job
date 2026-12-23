import { T } from '@core/const';
import { PrivacySection } from '../interfaces';

/**
 * Las secciones salen del diccionario en vez de estar escritas en el HTML.
 * Así el texto queda centralizado y la plantilla solo se ocupa de maquetar.
 */
export const PRIVACY_SECTIONS: PrivacySection[] = [
  { id: 'datos', title: T.privacy.sections.data.title, body: T.privacy.sections.data.body },
  { id: 'uso', title: T.privacy.sections.usage.title, body: T.privacy.sections.usage.body },
  { id: 'ia', title: T.privacy.sections.ai.title, body: T.privacy.sections.ai.body },
  { id: 'cookies', title: T.privacy.sections.cookies.title, body: T.privacy.sections.cookies.body },
  { id: 'retencion', title: T.privacy.sections.retention.title, body: T.privacy.sections.retention.body },
  { id: 'seguridad', title: T.privacy.sections.security.title, body: T.privacy.sections.security.body },
  { id: 'derechos', title: T.privacy.sections.rights.title, body: T.privacy.sections.rights.body },
  { id: 'contacto', title: T.privacy.sections.contact.title, body: T.privacy.sections.contact.body },
];

/** Formato con el que se imprime la fecha de última actualización. */
export const LAST_UPDATED_FORMAT = 'longDate';
