import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';

import { routes } from './app.routes';
import { provideClientHydration } from '@angular/platform-browser';
import { authInterceptor } from './core/services/auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideClientHydration(),
    // El interceptor es lo que convierte un 401 en una redirección al login.
    // Sin él, cuando el token vencía la pantalla se quedaba llena de errores
    // sin salida y había que cerrar y abrir sesión a mano.
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
  ],
};
