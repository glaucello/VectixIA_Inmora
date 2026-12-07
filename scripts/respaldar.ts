// pnpm respaldar → respaldo cifrado de la base (DB_NAME) y de los archivos subidos (UPLOADS_DIR).
// Lo deja en RESPALDO_DIR (por defecto ./respaldos) y conserva los últimos RESPALDO_CONSERVAR (14).
// RESPALDO_DIR puede ser la carpeta que sincroniza Google Drive: así la copia queda fuera de la PC.
// Clave: RESPALDO_CLAVE (pnpm respaldo:clave). Sin esa clave el respaldo no se puede abrir.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { leerClave } from './respaldo/formato';
import { respaldar } from './respaldo/operaciones';

for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f); // .env.local manda

const req = (k: string) => {
  const v = process.env[k];
  if (v === undefined) throw new Error(`Falta la variable ${k}`);
  return v;
};

async function main() {
  const inicio = Date.now();
  const r = await respaldar({
    conexion: { host: req('DB_HOST'), port: Number(req('DB_PORT')), user: req('DB_USER'), password: req('DB_PASSWORD') },
    base: req('DB_NAME'),
    carpetaArchivos: path.resolve(process.env.UPLOADS_DIR || 'uploads'),
    destino: path.resolve(process.env.RESPALDO_DIR || 'respaldos'),
    clave: leerClave(process.env.RESPALDO_CLAVE),
    conservar: Number(process.env.RESPALDO_CONSERVAR || 14),
  });
  const archivos = r.manifiesto.entradas.length - 1;
  console.log(`[respaldo] Listo: ${r.archivo}`);
  console.log(`[respaldo] Base ${r.manifiesto.base} (esquema ${r.manifiesto.esquema}), ${archivos} archivo(s) subido(s). Verificado. ${((Date.now() - inicio) / 1000).toFixed(1)} s.`);
  if (r.borrados.length) console.log(`[respaldo] Borré ${r.borrados.length} respaldo(s) viejo(s) por la retención.`);
}

main().catch((e) => {
  console.error('[respaldo] Error:', e instanceof Error ? e.message : e);
  process.exit(1);
});
