// pnpm restaurar <archivo.inmrsp> [opciones]
//   (sin opciones)          solo verifica el respaldo: clave, integridad y hash de cada entrada
//   --base NOMBRE           carga la base en NOMBRE (tiene que existir; el usuario de la app debe tener permisos)
//   --archivos CARPETA      deja los archivos subidos en CARPETA
//   --reemplazar            permite vaciar una base o carpeta que ya tiene datos
// Nunca restaura sobre la base de la app por omisión: la base de destino se escribe a mano.
import { existsSync } from 'node:fs';
import { leerClave } from './respaldo/formato';
import { restaurar } from './respaldo/operaciones';

for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f); // .env.local manda

function argumentos() {
  const a = process.argv.slice(2);
  const o: { archivo?: string; base?: string; archivos?: string; reemplazar: boolean } = { reemplazar: false };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--base') o.base = a[++i];
    else if (a[i] === '--archivos') o.archivos = a[++i];
    else if (a[i] === '--reemplazar') o.reemplazar = true;
    else if (!a[i]!.startsWith('--') && !o.archivo) o.archivo = a[i];
    else throw new Error(`Opción desconocida: ${a[i]}`);
  }
  if (!o.archivo) throw new Error('Uso: pnpm restaurar <archivo.inmrsp> [--base NOMBRE] [--archivos CARPETA] [--reemplazar]');
  if (o.base !== undefined && !/^[A-Za-z0-9_]{1,64}$/.test(o.base)) throw new Error('Nombre de base inválido.');
  return o;
}

async function main() {
  const o = argumentos();
  const env = (k: string) => {
    const v = process.env[k];
    if (v === undefined) throw new Error(`Falta la variable ${k}`);
    return v;
  };
  const r = await restaurar({
    archivo: o.archivo!,
    clave: leerClave(process.env.RESPALDO_CLAVE),
    conexion: o.base ? { host: env('DB_HOST'), port: Number(env('DB_PORT')), user: env('DB_USER'), password: env('DB_PASSWORD') } : undefined,
    base: o.base,
    carpetaArchivos: o.archivos,
    reemplazar: o.reemplazar,
  });
  const m = r.manifiesto;
  console.log(`[restaurar] Respaldo íntegro: base ${m.base}, esquema ${m.esquema}, creado ${m.creadoEn}, ${m.entradas.length} entrada(s).`);
  if (o.base) console.log(`[restaurar] Base ${o.base} cargada: ${r.tablas} tablas, esquema ${r.esquema}.`);
  if (o.archivos) console.log(`[restaurar] ${r.archivos} archivo(s) en ${o.archivos}.`);
  if (!o.base && !o.archivos) console.log('[restaurar] Solo verifiqué (no cargué nada). Usá --base y/o --archivos para restaurar.');
}

main().catch((e) => {
  console.error('[restaurar] Error:', e instanceof Error ? e.message : e);
  process.exit(1);
});
