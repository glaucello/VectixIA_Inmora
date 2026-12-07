// Formato de los respaldos de Inmora (.inmrsp), versión 1:
//
//   [8 bytes "INMRSP01"][12 bytes IV] [contenido cifrado con AES-256-GCM] [16 bytes etiqueta GCM]
//
// El contenido es un gzip de una secuencia de entradas: una línea JSON {"nombre","tamano"} seguida
// de esos bytes. La primera entrada es manifiesto.json (fecha, base, versión del esquema y el SHA-256
// de cada entrada). La cabecera va autenticada (AAD): cambiar un solo byte del archivo, o usar otra
// clave, hace fallar el descifrado antes de tocar nada.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, open, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';

export const EXTENSION = '.inmrsp';
const MAGICO = Buffer.from('INMRSP01');
const LARGO_IV = 12;
const LARGO_ETIQUETA = 16;
const LARGO_CABECERA = MAGICO.length + LARGO_IV;

export interface Entrada {
  /** Nombre dentro del respaldo, con barras '/': base.sql, archivos/marca/logo.png… */
  nombre: string;
  /** Archivo en disco con el contenido. */
  ruta: string;
}

export interface Manifiesto {
  formato: 1;
  creadoEn: string;
  base: string;
  esquema: string | null;
  version: string;
  entradas: { nombre: string; tamano: number; sha256: string }[];
}

/** Clave del respaldo: 32 bytes en base64 (RESPALDO_CLAVE). Distinta de los secretos de la app. */
export function leerClave(valor: string | undefined): Buffer {
  const clave = Buffer.from(valor ?? '', 'base64');
  if (clave.length !== 32) {
    throw new Error('Falta RESPALDO_CLAVE (32 bytes en base64). Generala con: pnpm respaldo:clave');
  }
  return clave;
}

export const nuevaClave = () => randomBytes(32).toString('base64');

function nombreSeguro(nombre: string): string {
  const n = path.posix.normalize(nombre);
  if (!n || n.startsWith('/') || n.startsWith('..') || n.includes('\0') || /^[a-zA-Z]:/.test(n)) {
    throw new Error(`Nombre de entrada inválido en el respaldo: ${nombre}`);
  }
  return n;
}

export async function sha256DeArchivo(ruta: string): Promise<{ sha256: string; tamano: number }> {
  const h = createHash('sha256');
  let tamano = 0;
  for await (const c of createReadStream(ruta)) {
    h.update(c as Buffer);
    tamano += (c as Buffer).length;
  }
  return { sha256: h.digest('hex'), tamano };
}

/** Arma el manifiesto con el hash y el tamaño de cada entrada. */
export async function armarManifiesto(datos: Omit<Manifiesto, 'formato' | 'entradas'>, entradas: Entrada[]): Promise<Manifiesto> {
  const lista = [];
  for (const e of entradas) lista.push({ nombre: nombreSeguro(e.nombre), ...(await sha256DeArchivo(e.ruta)) });
  return { formato: 1, ...datos, entradas: lista };
}

async function* secuencia(manifiesto: Manifiesto, entradas: Entrada[]): AsyncGenerator<Buffer> {
  const m = Buffer.from(JSON.stringify(manifiesto));
  yield Buffer.from(JSON.stringify({ nombre: 'manifiesto.json', tamano: m.length }) + '\n');
  yield m;
  for (const [i, e] of entradas.entries()) {
    yield Buffer.from(JSON.stringify({ nombre: manifiesto.entradas[i]!.nombre, tamano: manifiesto.entradas[i]!.tamano }) + '\n');
    for await (const c of createReadStream(e.ruta)) yield c as Buffer;
  }
}

/** Escribe el respaldo cifrado en `destino`. */
export async function escribirRespaldo(destino: string, clave: Buffer, manifiesto: Manifiesto, entradas: Entrada[]): Promise<void> {
  const iv = randomBytes(LARGO_IV);
  const cabecera = Buffer.concat([MAGICO, iv]);
  const cifrador = createCipheriv('aes-256-gcm', clave, iv);
  cifrador.setAAD(cabecera);
  const salida = createWriteStream(destino, { mode: 0o600 });
  salida.write(cabecera);
  await pipeline(Readable.from(secuencia(manifiesto, entradas)), createGzip({ level: 6 }), cifrador, salida, { end: false });
  await new Promise<void>((ok, mal) => salida.end(cifrador.getAuthTag(), (e?: Error | null) => (e ? mal(e) : ok())));
}

/**
 * Descifra y verifica el respaldo completo, extrayendo cada entrada en `carpeta`.
 * Primero comprueba la etiqueta GCM (archivo íntegro y clave correcta) y después el SHA-256 de cada
 * entrada contra el manifiesto. Si algo no coincide, lanza un error.
 */
export async function abrirRespaldo(origen: string, clave: Buffer, carpeta: string): Promise<Manifiesto> {
  const { size } = await stat(origen);
  if (size < LARGO_CABECERA + LARGO_ETIQUETA) throw new Error('El archivo es demasiado chico para ser un respaldo.');
  const f = await open(origen, 'r');
  const cabecera = Buffer.alloc(LARGO_CABECERA);
  const etiqueta = Buffer.alloc(LARGO_ETIQUETA);
  try {
    await f.read(cabecera, 0, LARGO_CABECERA, 0);
    await f.read(etiqueta, 0, LARGO_ETIQUETA, size - LARGO_ETIQUETA);
  } finally {
    await f.close();
  }
  if (!cabecera.subarray(0, MAGICO.length).equals(MAGICO)) throw new Error('No es un respaldo de Inmora (o es de un formato desconocido).');

  // 1) Descifrar a un archivo intermedio: nada se interpreta hasta que la etiqueta GCM valide.
  await mkdir(carpeta, { recursive: true });
  const gz = path.join(carpeta, '.contenido.gz');
  const descifrador = createDecipheriv('aes-256-gcm', clave, cabecera.subarray(MAGICO.length));
  descifrador.setAAD(cabecera);
  descifrador.setAuthTag(etiqueta);
  try {
    await pipeline(createReadStream(origen, { start: LARGO_CABECERA, end: size - LARGO_ETIQUETA - 1 }), descifrador, createWriteStream(gz, { mode: 0o600 }));
  } catch {
    throw new Error('No se pudo descifrar: la clave no es la de este respaldo o el archivo está dañado.');
  }

  // 2) Extraer las entradas y verificar cada hash contra el manifiesto.
  let manifiesto: Manifiesto | null = null;
  const vistos = new Map<string, { sha256: string; tamano: number }>();
  let pendiente: Buffer = Buffer.alloc(0);
  let actual: { nombre: string; resta: number; hash: ReturnType<typeof createHash>; tamano: number; partes: Buffer[]; salida: ReturnType<typeof createWriteStream> | null } | null = null;

  const cerrarActual = async () => {
    const a = actual!;
    actual = null;
    if (a.nombre === 'manifiesto.json') {
      manifiesto = JSON.parse(Buffer.concat(a.partes).toString('utf8')) as Manifiesto;
      if (manifiesto.formato !== 1) throw new Error(`Formato de respaldo ${manifiesto.formato} no soportado.`);
      return;
    }
    await new Promise<void>((ok, mal) => a.salida!.end((e?: Error | null) => (e ? mal(e) : ok())));
    vistos.set(a.nombre, { sha256: a.hash.digest('hex'), tamano: a.tamano });
  };

  const procesar = new Writable({
    async write(chunk: Buffer, _enc, listo) {
      try {
        pendiente = pendiente.length ? Buffer.concat([pendiente, chunk]) : chunk;
        while (pendiente.length) {
          if (!actual) {
            const fin = pendiente.indexOf(0x0a);
            if (fin < 0) break;
            const h = JSON.parse(pendiente.subarray(0, fin).toString('utf8')) as { nombre: string; tamano: number };
            pendiente = pendiente.subarray(fin + 1);
            const nombre = h.nombre === 'manifiesto.json' ? h.nombre : nombreSeguro(h.nombre);
            if (nombre !== 'manifiesto.json' && !manifiesto) throw new Error('El respaldo no empieza con el manifiesto.');
            let salida = null;
            if (nombre !== 'manifiesto.json') {
              const ruta = path.join(carpeta, ...nombre.split('/'));
              await mkdir(path.dirname(ruta), { recursive: true });
              salida = createWriteStream(ruta, { mode: 0o600 });
            }
            actual = { nombre, resta: h.tamano, hash: createHash('sha256'), tamano: 0, partes: [], salida };
            if (h.tamano === 0) await cerrarActual();
            continue;
          }
          const a = actual as NonNullable<typeof actual>;
          const parte = pendiente.subarray(0, a.resta);
          pendiente = pendiente.subarray(parte.length);
          a.resta -= parte.length;
          a.tamano += parte.length;
          if (a.salida) {
            a.hash.update(parte);
            if (!a.salida.write(parte)) await new Promise<void>((r) => a.salida!.once('drain', () => r()));
          } else a.partes.push(Buffer.from(parte));
          if (a.resta === 0) await cerrarActual();
        }
        listo();
      } catch (e) {
        listo(e as Error);
      }
    },
  });
  await pipeline(createReadStream(gz), createGunzip(), procesar);
  await unlink(gz);

  if (!manifiesto || actual || pendiente.length) throw new Error('El respaldo está incompleto.');
  const m = manifiesto as Manifiesto;
  if (m.entradas.length !== vistos.size) throw new Error('El respaldo no tiene todas las entradas del manifiesto.');
  for (const e of m.entradas) {
    const v = vistos.get(e.nombre);
    if (!v || v.sha256 !== e.sha256 || v.tamano !== e.tamano) throw new Error(`La entrada ${e.nombre} no coincide con el manifiesto.`);
  }
  return m;
}
