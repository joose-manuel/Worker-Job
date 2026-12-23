/**
 * Launcher del CLI de TypeORM.
 *
 * El script original en package.json usaba el prefijo POSIX
 * `TS_NODE_PROJECT=... typeorm-ts-node-commonjs`, que solo funciona en Linux.
 * En Windows fallaba con '"TS_NODE_PROJECT" no se reconoce como comando', y
 * como `render.yaml` invoca `npm run typeorm:run` en cada build, era fácil que
 * alguien probara el comando en local y creyera que la migración estaba mal.
 *
 * Configurar el tsconfig desde aquí funciona igual en Windows, Linux y macOS.
 * Las opciones viven en la sección "ts-node" de back-app/tsconfig.typeorm.json.
 */
const path = require('node:path');

process.env.TS_NODE_PROJECT = path.join(__dirname, '..', 'tsconfig.typeorm.json');
process.env.TS_NODE_TRANSPILE_ONLY = 'true';

require('ts-node').register();
require('typeorm/cli');
