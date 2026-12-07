// Copia el worker de MapLibre a public/vendor/ para servirlo desde el propio dominio (sin CDN).
// MapLibre 6 lo busca al lado de su módulo, que el empaquetador mueve; el portal le indica esta
// dirección con setWorkerUrl. Se corre al levantar Next (dev/start) y antes del build.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const raiz = path.dirname(require.resolve('maplibre-gl/package.json'));
const origen = path.join(raiz, 'dist', 'maplibre-gl-worker.mjs');
const destino = path.join(process.cwd(), 'public', 'vendor', 'maplibre-gl-worker.mjs');

const igual = existsSync(destino) && statSync(destino).size === statSync(origen).size && readFileSync(destino).equals(readFileSync(origen));
if (!igual) {
  mkdirSync(path.dirname(destino), { recursive: true });
  copyFileSync(origen, destino);
  console.log('[mapa] worker de MapLibre copiado a public/vendor/');
}
