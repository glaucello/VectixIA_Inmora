// Levanta Next (`dev` o `start`) en el puerto de esta instalación.
//   node scripts/next-puerto.mjs dev | start
// Puerto: PORT si está definida (la usa el contenedor); si no, el puerto de APP_URL en .env.local
// (en la PC: APP_URL=http://127.0.0.1:3010, para no chocar con el CRM, que usa el 3000 y el 3001);
// si APP_URL no trae puerto, el 3000.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const modo = process.argv[2];
if (modo !== 'dev' && modo !== 'start') {
  console.error('Uso: node scripts/next-puerto.mjs dev|start [opciones de next]');
  process.exit(1);
}

function appUrl() {
  if (process.env.APP_URL) return process.env.APP_URL;
  for (const archivo of ['.env.local', '.env']) {
    if (!existsSync(archivo)) continue;
    const linea = readFileSync(archivo, 'utf8').match(/^\s*APP_URL\s*=\s*["']?([^"'\r\n#]+)/m);
    if (linea) return linea[1].trim();
  }
  return null;
}

// El worker del mapa del portal se sirve desde public/vendor (ver copiar-worker-mapa.mjs).
await import('./copiar-worker-mapa.mjs');

const extra = process.argv.slice(3);
const args = [modo, ...extra];
if (!extra.some((a) => a === '-p' || a === '--port' || a.startsWith('--port='))) {
  let puerto = process.env.PORT;
  let host = null;
  if (!puerto) {
    try {
      const url = new URL(appUrl() ?? '');
      puerto = url.port || '3000';
      // En la PC, si APP_URL usa 127.0.0.1, el servidor escucha solo ahí (n8n lo llama por esa dirección).
      if (url.hostname === '127.0.0.1') host = '127.0.0.1';
    } catch {
      puerto = '3000';
    }
  }
  args.push('-p', puerto);
  if (host && !extra.some((a) => a === '-H' || a === '--hostname')) args.push('-H', host);
}

const next = createRequire(import.meta.url).resolve('next/dist/bin/next');
console.log(`[next-puerto] next ${args.join(' ')}`);
const hijo = spawn(process.execPath, [next, ...args], { stdio: 'inherit' });
for (const senal of ['SIGINT', 'SIGTERM']) process.on(senal, () => hijo.kill(senal));
hijo.on('exit', (codigo, senal) => process.exit(senal ? 1 : (codigo ?? 0)));
