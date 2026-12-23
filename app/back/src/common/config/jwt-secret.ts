/**
 * Lectura del secreto con el que se firman los JWT.
 *
 * Antes cada consumidor hacía `config.get('JWT_SECRET', 'dev-secret-change-me')`.
 * Eso es peligroso: si la variable falta en un despliegue, la app arranca
 * igual pero todos los tokens quedan firmados con una clave que está escrita en
 * este repositorio, y cualquiera puede forjar un `sub` a su gusto.
 *
 * Ahora no hay valor por defecto. Si el secreto no está, se cae el arranque.
 * Es preferible no arrancar que arrancar abierto.
 */
export function requireJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();

  if (!secret) {
    throw new Error(
      'JWT_SECRET no está definido. Genera uno con ' +
        '`node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))"` ' +
        'y guárdalo en el entorno antes de arrancar.',
    );
  }

  if (secret === 'dev-secret-change-me') {
    throw new Error('JWT_SECRET tiene el valor de ejemplo. Pon uno generado al azar, no este.');
  }

  if (secret.length < 32) {
    throw new Error(`JWT_SECRET es demasiado corto (${secret.length} caracteres). Usa al menos 32.`);
  }

  return secret;
}
