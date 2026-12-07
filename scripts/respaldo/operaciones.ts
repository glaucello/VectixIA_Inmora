// Respaldar y restaurar una instalación: la base MySQL completa y los archivos subidos (UPLOADS_DIR).
import { readdir, readFile, mkdir, mkdtemp, rename, rm, cp, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { seguridadConexion } from '../migrate-lib.mjs';
import { abrirRespaldo, armarManifiesto, escribirRespaldo, EXTENSION, type Entrada, type Manifiesto } from './formato';
import { cargar, volcar, type Conexion } from './mysql';

// Correos guardados en la PC (pueden tener enlaces con token): no van al respaldo.
const EXCLUIR = new Set(['correos-locales']);

async function listarArchivos(raiz: string, relativa = ''): Promise<Entrada[]> {
  const dir = path.join(raiz, relativa);
  if (!existsSync(dir)) return [];
  const r: Entrada[] = [];
  for (const d of await readdir(dir, { withFileTypes: true })) {
    const rel = relativa ? `${relativa}/${d.name}` : d.name;
    if (!relativa && EXCLUIR.has(d.name)) continue;
    if (d.isDirectory()) r.push(...(await listarArchivos(raiz, rel)));
    else if (d.isFile()) r.push({ nombre: `archivos/${rel}`, ruta: path.join(dir, d.name) });
  }
  return r;
}

async function conectar(c: Conexion, base: string) {
  return mysql.createConnection({ ...c, database: base, ...seguridadConexion(c.host), timezone: 'Z' });
}

async function versionEsquema(c: Conexion, base: string): Promise<string | null> {
  const cx = await conectar(c, base);
  try {
    const [f] = await cx.query('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1');
    return (f as { version: string }[])[0]?.version ?? null;
  } catch {
    return null;
  } finally {
    await cx.end();
  }
}

const marcaDeTiempo = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

export interface OpcionesRespaldo {
  conexion: Conexion;
  base: string;
  carpetaArchivos: string;
  destino: string;
  clave: Buffer;
  /** Cuántos respaldos de esta base se conservan en `destino` (los más viejos se borran). */
  conservar: number;
}

/** Hace un respaldo cifrado, lo verifica abriéndolo de nuevo y aplica la retención. Devuelve la ruta. */
export async function respaldar(o: OpcionesRespaldo): Promise<{ archivo: string; manifiesto: Manifiesto; borrados: string[] }> {
  const temp = await mkdtemp(path.join(tmpdir(), 'inmora-respaldo-'));
  try {
    const sql = path.join(temp, 'base.sql');
    await volcar(o.conexion, o.base, sql);
    const entradas: Entrada[] = [{ nombre: 'base.sql', ruta: sql }, ...(await listarArchivos(o.carpetaArchivos))];
    const pkg = JSON.parse(await readFile('package.json', 'utf8').catch(() => '{}')) as { version?: string };
    const ahora = new Date();
    const manifiesto = await armarManifiesto(
      { creadoEn: ahora.toISOString(), base: o.base, esquema: await versionEsquema(o.conexion, o.base), version: pkg.version ?? 'desconocida' },
      entradas,
    );

    await mkdir(o.destino, { recursive: true });
    const archivo = path.join(o.destino, `inmora-${o.base}-${marcaDeTiempo(ahora)}${EXTENSION}`);
    const parcial = `${archivo}.parcial`;
    await escribirRespaldo(parcial, o.clave, manifiesto, entradas);
    // Un respaldo que no se puede abrir no sirve: se verifica antes de darlo por bueno.
    await abrirRespaldo(parcial, o.clave, path.join(temp, 'verificacion'));
    await rename(parcial, archivo);

    const propios = (await readdir(o.destino)).filter((f) => f.startsWith(`inmora-${o.base}-`) && f.endsWith(EXTENSION)).sort();
    const borrados = propios.slice(0, Math.max(0, propios.length - Math.max(1, o.conservar)));
    for (const f of borrados) await unlink(path.join(o.destino, f));
    return { archivo, manifiesto, borrados };
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

export interface OpcionesRestaurar {
  archivo: string;
  clave: Buffer;
  /** Sin conexión/base: solo verifica el respaldo. */
  conexion?: Conexion;
  base?: string;
  /** Carpeta donde dejar los archivos subidos (opcional). */
  carpetaArchivos?: string;
  /** Permite vaciar una base o carpeta que ya tiene datos. */
  reemplazar?: boolean;
}

async function tablasDe(c: Conexion, base: string): Promise<{ nombre: string; tipo: string }[]> {
  const cx = await conectar(c, base);
  try {
    const [f] = await cx.query("SELECT TABLE_NAME AS nombre, TABLE_TYPE AS tipo FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()");
    return f as { nombre: string; tipo: string }[];
  } finally {
    await cx.end();
  }
}

async function vaciarBase(c: Conexion, base: string): Promise<void> {
  const tablas = await tablasDe(c, base);
  if (!tablas.length) return;
  const cx = await conectar(c, base);
  try {
    await cx.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const t of tablas.filter((x) => x.tipo === 'VIEW')) await cx.query(`DROP VIEW IF EXISTS \`${t.nombre}\``);
    for (const t of tablas.filter((x) => x.tipo !== 'VIEW')) await cx.query(`DROP TABLE IF EXISTS \`${t.nombre}\``);
  } finally {
    await cx.end();
  }
}

/** Verifica el respaldo y, si se indica, lo carga en una base y/o una carpeta. */
export async function restaurar(o: OpcionesRestaurar): Promise<{ manifiesto: Manifiesto; tablas?: number; esquema?: string | null; archivos?: number }> {
  const temp = await mkdtemp(path.join(tmpdir(), 'inmora-restaurar-'));
  try {
    const manifiesto = await abrirRespaldo(o.archivo, o.clave, temp);
    const r: Awaited<ReturnType<typeof restaurar>> = { manifiesto };

    if (o.carpetaArchivos) {
      const destino = path.resolve(o.carpetaArchivos);
      if (existsSync(destino) && (await readdir(destino)).length && !o.reemplazar) {
        throw new Error(`La carpeta ${destino} no está vacía. Usá --reemplazar para pisarla.`);
      }
    }
    if (o.conexion && o.base) {
      if ((await tablasDe(o.conexion, o.base)).length && !o.reemplazar) {
        throw new Error(`La base ${o.base} ya tiene tablas. Usá --reemplazar para vaciarla y cargar el respaldo.`);
      }
      await vaciarBase(o.conexion, o.base);
      await cargar(o.conexion, o.base, path.join(temp, 'base.sql'));
      r.tablas = (await tablasDe(o.conexion, o.base)).length;
      r.esquema = await versionEsquema(o.conexion, o.base);
      if (r.esquema !== manifiesto.esquema) throw new Error(`La base restaurada quedó en el esquema ${r.esquema}, pero el respaldo dice ${manifiesto.esquema}.`);
    }
    if (o.carpetaArchivos) {
      const destino = path.resolve(o.carpetaArchivos);
      await rm(destino, { recursive: true, force: true });
      await mkdir(destino, { recursive: true });
      const origen = path.join(temp, 'archivos');
      if (existsSync(origen)) await cp(origen, destino, { recursive: true });
      r.archivos = manifiesto.entradas.filter((e) => e.nombre.startsWith('archivos/')).length;
    }
    return r;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
