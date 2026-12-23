import { isPlatformBrowser } from '@angular/common';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { ApiService } from './api.service';
import { ApiUser, AuthResult } from '@core/interfaces';
import { STORAGE_KEYS } from '@core/const';
import { isTokenExpired } from '@core/utils/jwt.utils';

const TOKEN_KEY = STORAGE_KEYS.token;
const USER_KEY = STORAGE_KEYS.user;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly isBrowser: boolean;
  readonly currentUser$ = new BehaviorSubject<ApiUser | null>(null);

  constructor(
    private readonly api: ApiService,
    @Inject(PLATFORM_ID) platformId: object,
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
    if (this.isBrowser) {
      this.restoreSession();
    }
  }

  /**
   * Recupera la sesión guardada, pero solo si el token sigue vivo.
   *
   * Antes se leía el usuario sin mirar el token, así que al vencerlo la app
   * seguía "conectada": el guard dejaba pasar, todas las peticiones volvían 401
   * y la pantalla se llenaba de errores sin salida. Ahora una sesión caducada
   * se limpia al cargar y el usuario cae al login limpio.
   */
  private restoreSession(): void {
    const token = localStorage.getItem(TOKEN_KEY);

    if (!token) return;

    if (isTokenExpired(token)) {
      this.clearStorage();
      return;
    }

    const saved = localStorage.getItem(USER_KEY);
    if (!saved) {
      this.clearStorage();
      return;
    }

    try {
      this.currentUser$.next(JSON.parse(saved) as ApiUser);
    } catch {
      // Dato corrupto: mejor tirar la sesión que romper la app al arrancar.
      this.clearStorage();
    }
  }

  /** El token vigente, o `null` si no hay sesión o ya venció. */
  get token(): string | null {
    if (!this.isBrowser) return null;
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    if (isTokenExpired(token)) {
      this.clearStorage();
      this.currentUser$.next(null);
      return null;
    }
    return token;
  }

  get isLoggedIn(): boolean {
    return !!this.token;
  }

  register(name: string, email: string, password: string): Observable<AuthResult> {
    return this.api.post<AuthResult>('/auth/register', { name, email, password }).pipe(tap((result) => this.saveSession(result)));
  }

  login(email: string, password: string): Observable<AuthResult> {
    return this.api.post<AuthResult>('/auth/login', { email, password }).pipe(tap((result) => this.saveSession(result)));
  }

  logout(): void {
    this.clearStorage();
    this.currentUser$.next(null);
  }

  /**
   * Cierra la sesión sin tocar la UI. Lo usa el interceptor de 401, que ya
   * está redirigiendo por su cuenta.
   */
  clearSessionSilently(): void {
    this.clearStorage();
    this.currentUser$.next(null);
  }

  private saveSession(result: AuthResult): void {
    if (this.isBrowser) {
      localStorage.setItem(TOKEN_KEY, result.token);
      localStorage.setItem(USER_KEY, JSON.stringify(result.user));
    }
    this.currentUser$.next(result.user);
  }

  private clearStorage(): void {
    if (this.isBrowser) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }
  }
}
