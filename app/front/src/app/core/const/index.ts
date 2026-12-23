/**
 * Punto de entrada de las constantes compartidas.
 *
 * Importar desde `@core/const` en vez de acordarse de qué archivo tiene cada
 * cosa evita imports cruzados entre dominios. Las constantes que solo usa un
 * componente se importan desde la carpeta `const` de ese componente.
 */
export * from './app-text.const';
export * from './application-status.const';
export * from './portal.const';
export * from './storage.const';
export * from './ui.const';
