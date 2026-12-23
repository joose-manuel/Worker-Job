/**
 * Lectura del JWT guardado en el navegador.
 *
 * Solo se DECODIFICA el payload, no se verifica la firma: eso lo hace el back
 * y es lo único que cuenta para la seguridad. Aquí únicamente necesitamos
 * saber si el token ya expiró, para no dejar al usuario viendo una pantalla
 * llena de errores que no se van a recuperar.
 *
 * Se hace a mano en vez de con una librería porque son cuatro líneas y evita
 * meter una dependencia para leer un campo.
 */

interface JwtPayload {
  /** `sub`, el id del usuario. */
  sub?: number;
  /** Expiración, en segundos desde epoch. */
  exp?: number;
}

/** Margen de seguridad: se considera caducado un poco antes de que lo sea. */
const EXPIRY_MARGIN_MS = 10_000;

/** Convierte base64url a texto normal. Los JWT usan base64url, no base64. */
function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return atob(padded);
}

/**
 * Saca el payload del token, o `null` si el token está corrupto.
 *
 * Que devuelva `null` es importante: si alguien manipula el `localStorage`, lo
 * tratamos como "sin token" en vez de confiar en un payload inventado.
 */
export function decodeJwt(token: string | null | undefined): JwtPayload | null {
  if (!token) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1]));
    return typeof payload === 'object' && payload !== null ? (payload as JwtPayload) : null;
  } catch {
    return null;
  }
}

/** `true` si el token ya venció, o si no se puede leer su expiración. */
export function isTokenExpired(token: string | null | undefined, now = Date.now()): boolean {
  const payload = decodeJwt(token);
  if (!payload?.exp) return true; // sin `exp` no se puede saber: mejor cerrar sesión
  return payload.exp * 1000 - EXPIRY_MARGIN_MS <= now;
}

/** Segundos que le quedan al token, o `0` si ya no queda nada. */
export function secondsUntilExpiry(token: string | null | undefined, now = Date.now()): number {
  const payload = decodeJwt(token);
  if (!payload?.exp) return 0;
  return Math.max(0, Math.floor((payload.exp * 1000 - now) / 1000));
}
