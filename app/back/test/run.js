/**
 * Runner de tests del back. Usa el test runner nativo de Node (node:test) y el
 * ts-node que ya estaba en devDependencies: no agrega dependencias nuevas.
 *
 * Los tsconfig de test y app se mantienen separados porque el build de
 * producción compila con module=esnext y este runner necesita CommonJS.
 */
const path = require('node:path');
const fs = require('node:fs');

const backRoot = path.join(__dirname, '..');
process.env.TS_NODE_PROJECT = path.join(backRoot, 'tsconfig.test.json');
process.env.TS_NODE_TRANSPILE_ONLY = 'true';

require('ts-node/register');

function findSpecs(dir) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...findSpecs(full));
    else if (entry.name.endsWith('.spec.ts')) found.push(full);
  }
  return found;
}

const specs = findSpecs(path.join(backRoot, 'src'));
if (specs.length === 0) {
  console.error('No se encontraron archivos *.spec.ts');
  process.exit(1);
}
for (const spec of specs) {
  require(spec);
}
