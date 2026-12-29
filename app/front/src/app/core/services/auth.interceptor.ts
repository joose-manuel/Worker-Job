import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Rutas donde un 401 es lo normal y no hay que reaccionar (nunca se está). */
const IS_LOGIN = /^\/api\/auth\/(login|register)$/;

/**
 * Reacciona a un 401 cerrando la sesión y llevando al login.
 *
 * Sin esto pasaba esto: el token vencía, el guard dejaba pasar igual porque
 * solo miraba que el token existiera, y cada pantalla se quedaba enseñando su
 * propio "error al cargar". El usuario tenía que adivinar que cerrando y
 * abriendo sesión se arreglaba.
 *
 * Con esto, el 401 se convierte en una salida clara: se limpia el token, se
 * avisa por qué y se redirige a /login.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && !IS_LOGIN.test(req.url)) {
        // TODO: TEMPORAL - redirección a /login en 401 desactivada para editar la interfaz.
        void auth;
        void router;
        // auth.clearSessionSilently();
        // void router.navigate(['/login'], { queryParams: { expired: 1 } });
      }
      return throwError(() => error);
    }),
  );
};
