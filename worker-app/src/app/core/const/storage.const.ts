/**
 * Claves con las que el front guarda cosas en `localStorage`.
 *
 * No cambiar estos valores a la ligera: si cambian, los usuarios que ya
 * aceptaron cookies o tienen sesión iniciada quedan deslogueados y pierden
 * la preferencia.
 */
export const STORAGE_KEYS = {
  token: 'worker_job_token',
  user: 'worker_job_user',
  cookieConsent: 'worker-job-cookie-consent',
} as const;
