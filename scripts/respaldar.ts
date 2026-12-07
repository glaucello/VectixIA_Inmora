// pnpm respaldar → respaldo cifrado de la base (DB_NAME) y de los archivos subidos (UPLOADS_DIR).
// Lo deja en RESPALDO_DIR (por defecto ./respaldos) y conserva los últimos RESPALDO_CONSERVAR (14).
// RESPALDO_DIR puede ser la carpeta que sincroniza Google Drive: así la copia queda fuera de la PC.
// Clave: RESPALDO_CLAVE (pnpm respaldo:clave). Sin esa clave el respaldo no se puede abrir.
import { existsSync } from 'node:fs';
import { opcionesDesdeEntorno } from './respaldo/entorno';
import { respaldar } from './respaldo/operaciones';

for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f); // .env.local manda

export async function respaldarYContar(): Promise<void> {
  const inicio = Date.now();
  const r = await respaldar(opcionesDesdeEntorno());
  const archivos = r.manifiesto.entradas.length - 1;
  console.log(`[respaldo] Listo: ${r.archivo}`);
  console.log(`[respaldo] Base ${r.manifiesto.base} (esquema ${r.manifiesto.esquema}), ${archivos} archivo(s) subido(s). Verificado. ${((Date.now() - inicio) / 1000).toFixed(1)} s.`);
  if (r.borrados.length) console.log(`[respaldo] Borré ${r.borrados.length} respaldo(s) viejo(s) por la retención.`);
}

// Solo si se ejecuta directo (no cuando lo importa el respaldo programado).
if (process.argv[1] && /respaldar\.(ts|mjs)$/.test(process.argv[1])) {
  respaldarYContar().catch((e) => {
    console.error('[respaldo] Error:', e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
