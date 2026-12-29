import { CanActivateFn } from '@angular/router';

// TODO: TEMPORAL - seguridad de login desactivada para editar la interfaz.
export const authGuard: CanActivateFn = () => true;

export const guestGuard: CanActivateFn = () => true;
