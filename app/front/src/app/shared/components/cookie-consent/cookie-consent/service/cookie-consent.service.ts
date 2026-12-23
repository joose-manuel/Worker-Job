import { Injectable } from '@angular/core';
import { STORAGE_KEYS } from '@core/const';
import { COOKIE_CONSENT_VALUES } from '../const';

/**
 * Lee y guarda la preferencia de cookies.
 *
 * Vive en un servicio y no en el componente para que el banner sea puramente
 * visual y el `localStorage` quede en un solo sitio.
 */
@Injectable({ providedIn: 'root' })
export class CookieConsentService {
  private readonly storageKey = STORAGE_KEYS.cookieConsent;

  /** `true` si el usuario todavía no ha contestado. */
  isPending(): boolean {
    if (typeof localStorage === 'undefined') return false;
    return !localStorage.getItem(this.storageKey);
  }

  accept(): void {
    this.save(COOKIE_CONSENT_VALUES.accepted);
  }

  reject(): void {
    this.save(COOKIE_CONSENT_VALUES.rejected);
  }

  private save(value: string): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(this.storageKey, value);
    }
  }
}
